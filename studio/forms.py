import hashlib
import hmac
import re

from django import forms
from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.forms import AuthenticationForm, PasswordChangeForm
from django.contrib.auth.password_validation import validate_password

from .formats import cents_to_input, parse_money_to_cents
from .models import Client, Payment, Project

User = get_user_model()

INPUT_CLASS = (
    "w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-faint "
    "outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20"
)


class StyledFormMixin:
    """Aplica las clases del design system a todos los widgets."""

    def _style(self):
        for field in self.fields.values():
            widget = field.widget
            if isinstance(widget, forms.CheckboxInput):
                continue
            widget.attrs["class"] = f"{widget.attrs.get('class', '')} {INPUT_CLASS}".strip()


class MoneyField(forms.CharField):
    """Monto escrito como '1.500,50' → centavos (int)."""

    def __init__(self, *, allow_zero=True, **kwargs):
        self.allow_zero = allow_zero
        kwargs.setdefault("widget", forms.TextInput(attrs={"inputmode": "decimal", "placeholder": "0"}))
        super().__init__(**kwargs)

    def to_python(self, value):
        value = super().to_python(value)
        if value in (None, ""):
            return 0 if not self.required else None
        cents = parse_money_to_cents(value)
        if cents is None:
            raise forms.ValidationError("Monto inválido")
        if not self.allow_zero and cents <= 0:
            raise forms.ValidationError("El monto debe ser mayor a 0")
        return cents


# ---------- Auth ----------


class LoginForm(StyledFormMixin, AuthenticationForm):
    error_messages = {
        **AuthenticationForm.error_messages,
        "invalid_login": "Usuario o contraseña incorrectos",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["username"].label = "Usuario"
        self.fields["password"].label = "Contraseña"
        self.fields["username"].widget.attrs.update({"autocomplete": "username", "autofocus": True})
        self._style()

    def clean_username(self):
        return self.cleaned_data["username"].strip().lower()


class RegisterForm(StyledFormMixin, forms.Form):
    name = forms.CharField(label="Nombre", min_length=2, max_length=60, widget=forms.TextInput(attrs={"placeholder": "Ej: Ramiro"}))
    username = forms.CharField(
        label="Usuario",
        help_text="Con esto vas a ingresar. Letras, números, punto o guion.",
    )
    password = forms.CharField(label="Contraseña", help_text="Mínimo 10 caracteres", widget=forms.PasswordInput(attrs={"autocomplete": "new-password"}))
    confirm = forms.CharField(label="Repetir contraseña", widget=forms.PasswordInput(attrs={"autocomplete": "new-password"}))
    code = forms.CharField(label="Código de acceso", widget=forms.PasswordInput)

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._style()

    def clean_username(self):
        username = self.cleaned_data["username"].strip().lower()
        if not re.fullmatch(r"[a-z0-9._-]{3,30}", username):
            raise forms.ValidationError(
                "El usuario debe tener entre 3 y 30 caracteres: letras, números, punto, guion o guion bajo"
            )
        if User.objects.filter(username__iexact=username).exists():
            raise forms.ValidationError("Ese usuario ya existe, elegí otro")
        return username

    def clean_code(self):
        expected = settings.REGISTRATION_CODE
        if not expected:
            raise forms.ValidationError("La creación de cuentas está deshabilitada.")
        given = hashlib.sha256(self.cleaned_data["code"].strip().encode()).digest()
        wanted = hashlib.sha256(expected.encode()).digest()
        if not hmac.compare_digest(given, wanted):
            raise forms.ValidationError("El código de acceso no es correcto")
        return self.cleaned_data["code"]

    def clean(self):
        data = super().clean()
        password, confirm = data.get("password"), data.get("confirm")
        if password and confirm and password != confirm:
            self.add_error("confirm", "Las contraseñas no coinciden")
        elif password:
            try:
                validate_password(password)
            except forms.ValidationError as e:
                self.add_error("password", e)
        return data

    def save(self):
        d = self.cleaned_data
        user = User(username=d["username"], first_name=d["name"].strip())
        user.set_password(d["password"])
        user.save()
        return user


class AccountPasswordForm(StyledFormMixin, PasswordChangeForm):
    error_messages = {
        **PasswordChangeForm.error_messages,
        "password_incorrect": "La contraseña actual no es correcta",
        "password_mismatch": "Las contraseñas nuevas no coinciden",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["old_password"].label = "Contraseña actual"
        self.fields["new_password1"].label = "Nueva contraseña"
        self.fields["new_password1"].help_text = "Mínimo 10 caracteres"
        self.fields["new_password2"].label = "Repetir nueva contraseña"
        self.fields["old_password"].widget.attrs.pop("autofocus", None)
        self._style()


# ---------- Clientes ----------


class ClientForm(StyledFormMixin, forms.ModelForm):
    class Meta:
        model = Client
        fields = ["name", "contact_name", "email", "phone", "website", "location", "notes"]
        widgets = {
            "name": forms.TextInput(attrs={"placeholder": "Ej: Fidalgo Studio"}),
            "contact_name": forms.TextInput(attrs={"placeholder": "Nombre y apellido"}),
            "email": forms.EmailInput(attrs={"placeholder": "contacto@empresa.com"}),
            "phone": forms.TextInput(attrs={"placeholder": "+54 9 11 1234-5678"}),
            "website": forms.TextInput(attrs={"placeholder": "empresa.com"}),
            "location": forms.TextInput(attrs={"placeholder": "Ciudad, país"}),
            "notes": forms.Textarea(
                attrs={"rows": 3, "placeholder": "Cómo llegó, preferencias, datos de facturación…"}
            ),
        }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["name"].label = "Cliente / Empresa *"
        self._style()


# ---------- Proyectos ----------


class ProjectForm(StyledFormMixin, forms.ModelForm):
    budget = MoneyField(label="Presupuesto total", required=False)

    class Meta:
        model = Project
        fields = ["name", "client", "owner", "status", "currency", "start_date", "due_date", "description"]
        widgets = {
            "name": forms.TextInput(attrs={"placeholder": "Ej: Landing page + tienda online"}),
            "start_date": forms.DateInput(attrs={"type": "date"}, format="%Y-%m-%d"),
            "due_date": forms.DateInput(attrs={"type": "date"}, format="%Y-%m-%d"),
            "description": forms.Textarea(attrs={"rows": 4, "placeholder": "Qué incluye, entregables, stack, links…"}),
        }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["name"].label = "Nombre del proyecto *"
        self.fields["client"].label = "Cliente *"
        self.fields["client"].empty_label = "Elegí un cliente…"
        self.fields["owner"].label = "Responsable"
        self.fields["owner"].empty_label = "Sin asignar"
        self.fields["owner"].queryset = User.objects.order_by("id")
        self.fields["owner"].label_from_instance = lambda u: u.first_name or u.username
        if self.instance.pk:
            self.fields["budget"].initial = cents_to_input(self.instance.budget_cents)
        self._style()

    def save(self, commit=True):
        self.instance.budget_cents = self.cleaned_data.get("budget") or 0
        return super().save(commit=commit)


# ---------- Pagos ----------


class PaymentForm(StyledFormMixin, forms.ModelForm):
    amount = MoneyField(label="Monto *", allow_zero=False)

    class Meta:
        model = Payment
        fields = ["date", "status", "method", "concept"]
        widgets = {
            "date": forms.DateInput(attrs={"type": "date"}, format="%Y-%m-%d"),
            "concept": forms.TextInput(attrs={"placeholder": "Ej: Anticipo 50%"}),
        }

    field_order = ["amount", "date", "status", "method", "concept"]

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["date"].label = "Fecha *"
        self.fields["status"].initial = Payment.Status.COBRADO
        self._style()

    def save(self, commit=True):
        self.instance.amount_cents = self.cleaned_data["amount"]
        return super().save(commit=commit)
