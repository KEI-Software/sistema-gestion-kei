from django.conf import settings
from django.db import models
from django.db.models import Case, IntegerField, Q, Sum, Value, When
from django.db.models.functions import Coalesce


class Currency(models.TextChoices):
    USD = "USD", "USD"
    ARS = "ARS", "ARS"


class Client(models.Model):
    name = models.CharField("Cliente / Empresa", max_length=200)
    contact_name = models.CharField("Persona de contacto", max_length=200, blank=True)
    email = models.EmailField("Email", blank=True)
    phone = models.CharField("Teléfono / WhatsApp", max_length=60, blank=True)
    website = models.CharField("Sitio web / Instagram", max_length=200, blank=True)
    location = models.CharField("Ubicación", max_length=200, blank=True)
    notes = models.TextField("Notas", blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class ProjectQuerySet(models.QuerySet):
    def with_totals(self):
        """Agrega paid_cents / pending_cents (suma de pagos cobrados / pendientes)."""
        return self.annotate(
            paid_cents=Coalesce(Sum("payments__amount_cents", filter=Q(payments__status="cobrado")), 0),
            pending_cents=Coalesce(Sum("payments__amount_cents", filter=Q(payments__status="pendiente")), 0),
        )

    def by_status_priority(self):
        order = Case(
            When(status="en_curso", then=Value(0)),
            When(status="propuesta", then=Value(1)),
            When(status="pausado", then=Value(2)),
            When(status="terminado", then=Value(3)),
            default=Value(4),
            output_field=IntegerField(),
        )
        return self.order_by(order, "-created_at")


class Project(models.Model):
    class Status(models.TextChoices):
        PROPUESTA = "propuesta", "Propuesta"
        EN_CURSO = "en_curso", "En curso"
        PAUSADO = "pausado", "Pausado"
        TERMINADO = "terminado", "Terminado"
        CANCELADO = "cancelado", "Cancelado"

    client = models.ForeignKey(Client, on_delete=models.CASCADE, related_name="projects")
    name = models.CharField("Nombre del proyecto", max_length=200)
    description = models.TextField("Descripción / alcance", blank=True)
    status = models.CharField("Estado", max_length=20, choices=Status.choices, default=Status.PROPUESTA)
    currency = models.CharField("Moneda", max_length=3, choices=Currency.choices, default=Currency.USD)
    # Montos en centavos para evitar errores de redondeo.
    budget_cents = models.BigIntegerField(default=0)
    start_date = models.DateField("Fecha de inicio", null=True, blank=True)
    due_date = models.DateField("Fecha de entrega", null=True, blank=True)
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="owned_projects"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    objects = ProjectQuerySet.as_manager()

    def __str__(self):
        return self.name


class Payment(models.Model):
    class Method(models.TextChoices):
        TRANSFERENCIA = "transferencia", "Transferencia"
        EFECTIVO = "efectivo", "Efectivo"
        MERCADO_PAGO = "mercado_pago", "Mercado Pago"
        CRIPTO = "cripto", "Cripto"
        PAYPAL = "paypal", "PayPal"
        OTRO = "otro", "Otro"

    class Status(models.TextChoices):
        COBRADO = "cobrado", "Cobrado"
        PENDIENTE = "pendiente", "Pendiente"

    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name="payments")
    amount_cents = models.BigIntegerField()
    date = models.DateField("Fecha")  # fecha de cobro o de vencimiento
    method = models.CharField("Medio", max_length=20, choices=Method.choices, default=Method.TRANSFERENCIA)
    status = models.CharField("Estado", max_length=20, choices=Status.choices, default=Status.COBRADO)
    concept = models.CharField("Concepto", max_length=200, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="payments_created"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-date", "-id"]

    def __str__(self):
        return f"{self.project} · {self.amount_cents / 100:.2f}"
