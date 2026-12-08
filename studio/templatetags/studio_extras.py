from django import template

from .. import formats

register = template.Library()

# Clases de Tailwind (el CSS las detecta escaneando este archivo).
PROJECT_TONES = {
    "propuesta": "bg-brand/10 text-info ring-brand/30",
    "en_curso": "bg-success/10 text-success ring-success/25",
    "pausado": "bg-warning/10 text-warning ring-warning/25",
    "terminado": "bg-ice text-muted ring-line-strong",
    "cancelado": "bg-danger/10 text-danger ring-danger/25",
}
PAYMENT_TONES = {
    "cobrado": "bg-success/10 text-success ring-success/25",
    "pendiente": "bg-warning/10 text-warning ring-warning/25",
}


@register.filter
def money(cents, currency):
    return formats.format_money(cents, currency)


@register.filter
def fdate(value):
    return formats.format_date(value)


@register.filter
def project_tone(status):
    return PROJECT_TONES.get(status, "")


@register.filter
def payment_tone(status):
    return PAYMENT_TONES.get(status, "")


@register.filter
def first_word(value):
    parts = (value or "").split()
    return parts[0] if parts else ""


@register.filter
def display_name(user):
    return user.first_name or user.username


@register.filter
def month_es(value):
    return formats.MONTHS[value.month - 1]


@register.inclusion_tag("partials/progress.html")
def progress(value, maximum):
    pct = min(100, round(value / maximum * 100)) if maximum and maximum > 0 else 0
    return {"pct": pct}


@register.inclusion_tag("partials/field.html")
def field(bound, extra_class=""):
    return {"field": bound, "extra_class": extra_class}
