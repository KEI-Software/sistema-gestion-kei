"""Formato y parseo de montos (en centavos) y fechas, al estilo es-AR."""

import re
from datetime import date

NBSP = " "
CURRENCY_SYMBOL = {"USD": "US$", "ARS": "$"}
MONTHS = [
    "enero", "febrero", "marzo", "abril", "mayo", "junio",
    "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
]  # fmt: skip


def format_money(cents: int | None, currency: str) -> str:
    cents = int(cents or 0)
    sign = "-" if cents < 0 else ""
    cents = abs(cents)
    whole, frac = divmod(cents, 100)
    number = f"{whole:,}".replace(",", ".")
    if frac:
        number += f",{frac:02d}"
    return f"{sign}{CURRENCY_SYMBOL.get(currency, currency)}{NBSP}{number}"


def parse_money_to_cents(value: str) -> int | None:
    """'1.500,50' | '1500.50' | '1500' → centavos. None si no es un número válido."""
    s = re.sub(r"\s|\$|usd|ars", "", value.strip(), flags=re.IGNORECASE)
    if not s:
        return None
    if "," in s and "." in s:
        if s.rfind(",") > s.rfind("."):
            s = s.replace(".", "").replace(",", ".")
        else:
            s = s.replace(",", "")
    elif "," in s:
        s = s.replace(",", ".")
    elif s.count(".") > 1 or re.fullmatch(r"\d{1,3}\.\d{3}", s):
        s = s.replace(".", "")  # "1.500" o "1.500.000" = miles
    if not re.fullmatch(r"\d+(\.\d{1,2})?", s):
        return None
    whole, _, frac = s.partition(".")
    return int(whole) * 100 + int((frac + "00")[:2])


def cents_to_input(cents: int) -> str:
    whole, frac = divmod(int(cents), 100)
    return str(whole) if not frac else f"{whole}.{frac:02d}"


def format_date(value: date | None) -> str:
    return value.strftime("%d/%m/%Y") if value else "—"


def month_name(value: date) -> str:
    return MONTHS[value.month - 1]
