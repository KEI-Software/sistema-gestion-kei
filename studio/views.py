from collections import defaultdict

from django.contrib import messages
from django.contrib.auth import get_user_model, login, update_session_auth_hash
from django.contrib.auth.decorators import login_not_required
from django.db.models import Count, Q, Sum
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse
from django.utils import timezone
from django.utils.http import url_has_allowed_host_and_scheme
from django.views.decorators.http import require_POST

from .forms import AccountPasswordForm, ClientForm, PaymentForm, ProjectForm, RegisterForm
from .models import Client, Currency, Payment, Project

User = get_user_model()


def _safe_next(request, default):
    target = request.POST.get("next") or request.GET.get("next") or ""
    if target and url_has_allowed_host_and_scheme(target, allowed_hosts={request.get_host()}, require_https=request.is_secure()):
        return target
    return default


def _totals_by_currency(rows):
    """[(currency, total)] → {currency: total} solo con valores distintos de cero."""
    return {cur: total for cur, total in rows if total}


# ---------- Registro ----------


@login_not_required
def register(request):
    if request.user.is_authenticated:
        return redirect("dashboard")
    form = RegisterForm(request.POST or None)
    if request.method == "POST" and form.is_valid():
        user = form.save()
        login(request, user)
        return redirect("dashboard")
    return render(request, "registration/register.html", {"form": form})


def account(request):
    form = AccountPasswordForm(request.user, request.POST or None)
    if request.method == "POST" and form.is_valid():
        user = form.save()
        update_session_auth_hash(request, user)
        messages.success(request, "Contraseña actualizada")
        return redirect("account")
    return render(request, "studio/account.html", {"form": form})


# ---------- Resumen ----------


def dashboard(request):
    today = timezone.localdate()

    projects = Project.objects.all()
    counts = {
        "clients": Client.objects.count(),
        "active": projects.filter(status="en_curso").count(),
        "proposals": projects.filter(status="propuesta").count(),
    }

    month_rows = (
        Payment.objects.filter(status="cobrado", date__year=today.year, date__month=today.month)
        .values_list("project__currency")
        .annotate(total=Sum("amount_cents"))
    )

    # Saldo por cobrar de proyectos en curso / pausados / terminados: presupuesto − cobrado (nunca negativo).
    outstanding: dict[str, int] = defaultdict(int)
    open_projects = (
        Project.objects.filter(status__in=["en_curso", "pausado", "terminado"]).with_totals()
    )
    for p in open_projects:
        outstanding[p.currency] += max(p.budget_cents - p.paid_cents, 0)

    payments = Payment.objects.select_related("project__client")
    context = {
        "counts": counts,
        "collected_this_month": _totals_by_currency(month_rows),
        "outstanding": _totals_by_currency(outstanding.items()),
        "upcoming": payments.filter(status="pendiente").order_by("date", "id")[:6],
        "recent": payments.filter(status="cobrado")[:6],
        "active": Project.objects.filter(status="en_curso").with_totals().select_related("client", "owner").by_status_priority(),
        "today": today,
    }
    return render(request, "studio/dashboard.html", context)


# ---------- Clientes ----------


def client_list(request):
    clients = Client.objects.annotate(
        project_count=Count("projects", distinct=True),
        active_count=Count("projects", filter=Q(projects__status="en_curso"), distinct=True),
    )
    return render(request, "studio/client_list.html", {"clients": clients})


def client_detail(request, pk):
    client = get_object_or_404(Client, pk=pk)
    projects = client.projects.with_totals().select_related("owner").by_status_priority()
    digits = "".join(ch for ch in client.phone if ch.isdigit())
    site = client.website
    context = {
        "client": client,
        "projects": projects,
        "whatsapp": f"https://wa.me/{digits}" if len(digits) >= 8 else None,
        "website_href": site if site.lower().startswith(("http://", "https://")) else f"https://{site}",
    }
    return render(request, "studio/client_detail.html", context)


def client_form(request, pk=None):
    client = get_object_or_404(Client, pk=pk) if pk else None
    form = ClientForm(request.POST or None, instance=client)
    if request.method == "POST" and form.is_valid():
        saved = form.save()
        return redirect("client_detail", pk=saved.pk)
    return render(request, "studio/client_form.html", {"form": form, "client": client})


@require_POST
def client_delete(request, pk):
    get_object_or_404(Client, pk=pk).delete()
    return redirect("client_list")


# ---------- Proyectos ----------


def project_list(request):
    status = request.GET.get("estado")
    if status not in Project.Status.values:
        status = None
    projects = Project.objects.with_totals().select_related("client", "owner")
    if status:
        projects = projects.filter(status=status)
    return render(
        request,
        "studio/project_list.html",
        {
            "projects": projects.by_status_priority(),
            "active_status": status or "todos",
            "tabs": [("todos", "Todos", reverse("project_list"))]
            + [(v, label, f"{reverse('project_list')}?estado={v}") for v, label in Project.Status.choices],
        },
    )


def project_detail(request, pk):
    project = get_object_or_404(Project.objects.with_totals().select_related("client", "owner"), pk=pk)
    balance = max(project.budget_cents - project.paid_cents, 0)
    payment_form = PaymentForm(initial={"date": timezone.localdate(), "status": Payment.Status.COBRADO})
    context = {
        "p": project,
        "balance": balance,
        "payments": project.payments.select_related("created_by"),
        "payment_form": payment_form,
        "today": timezone.localdate(),
    }
    return render(request, "studio/project_detail.html", context)


def project_form(request, pk=None):
    project = get_object_or_404(Project, pk=pk) if pk else None
    if request.method == "POST":
        form = ProjectForm(request.POST, instance=project)
        if form.is_valid():
            saved = form.save()
            return redirect("project_detail", pk=saved.pk)
    else:
        initial = {}
        if not project:
            initial["owner"] = request.user.pk
            client_id = request.GET.get("cliente")
            if client_id and client_id.isdigit():
                initial["client"] = int(client_id)
        form = ProjectForm(instance=project, initial=initial)
    return render(
        request,
        "studio/project_form.html",
        {"form": form, "project": project, "has_clients": Client.objects.exists()},
    )


@require_POST
def project_delete(request, pk):
    get_object_or_404(Project, pk=pk).delete()
    return redirect("project_list")


# ---------- Pagos ----------


def payment_list(request):
    status = request.GET.get("estado")
    currency = request.GET.get("moneda")
    status = status if status in Payment.Status.values else None
    currency = currency if currency in Currency.values else None

    payments = Payment.objects.select_related("project__client", "created_by")
    if status:
        payments = payments.filter(status=status)
    if currency:
        payments = payments.filter(project__currency=currency)
    rows = list(payments)

    totals: dict[tuple[str, str], int] = defaultdict(int)
    for r in rows:
        totals[(r.status, r.project.currency)] += r.amount_cents

    def href(**changes):
        params = {"estado": status, "moneda": currency, **changes}
        query = "&".join(f"{k}={v}" for k, v in params.items() if v)
        return f"{reverse('payment_list')}?{query}" if query else reverse("payment_list")

    return render(
        request,
        "studio/payment_list.html",
        {
            "payments": rows,
            "totals": [(st, cur, v) for (st, cur), v in totals.items()],
            "status_tabs": [("todos", "Todos", href(estado=None))]
            + [(v, label, href(estado=v)) for v, label in Payment.Status.choices],
            "currency_tabs": [("todas", "Todas las monedas", href(moneda=None))]
            + [(v, label, href(moneda=v)) for v, label in Currency.choices],
            "active_status": status or "todos",
            "active_currency": currency or "todas",
            "today": timezone.localdate(),
        },
    )


@require_POST
def payment_add(request, project_pk):
    project = get_object_or_404(Project.objects.with_totals().select_related("client", "owner"), pk=project_pk)
    form = PaymentForm(request.POST)
    if form.is_valid():
        payment = form.save(commit=False)
        payment.project = project
        payment.created_by = request.user
        payment.save()
        messages.success(request, "Pago registrado")
        return redirect("project_detail", pk=project.pk)
    balance = max(project.budget_cents - project.paid_cents, 0)
    return render(
        request,
        "studio/project_detail.html",
        {
            "p": project,
            "balance": balance,
            "payments": project.payments.select_related("created_by"),
            "payment_form": form,
            "today": timezone.localdate(),
        },
        status=400,
    )


@require_POST
def payment_collect(request, pk):
    payment = get_object_or_404(Payment, pk=pk)
    payment.status = Payment.Status.COBRADO
    payment.save(update_fields=["status"])
    return redirect(_safe_next(request, reverse("payment_list")))


@require_POST
def payment_delete(request, pk):
    payment = get_object_or_404(Payment, pk=pk)
    payment.delete()
    return redirect(_safe_next(request, reverse("payment_list")))
