from datetime import date

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone

from .formats import cents_to_input, format_money, parse_money_to_cents
from .models import Client, Payment, Project

User = get_user_model()


class MoneyTests(TestCase):
    def test_parse(self):
        cases = {
            "1500": 150000,
            "1.500": 150000,
            "1.500.000": 150000000,
            "1.500,50": 150050,
            "1,500.50": 150050,
            "1500.5": 150050,
            "USD 200": 20000,
            "0": 0,
        }
        for raw, cents in cases.items():
            self.assertEqual(parse_money_to_cents(raw), cents, raw)
        for bad in ["", "abc", "12.345,678", "-5"]:
            self.assertIsNone(parse_money_to_cents(bad), bad)

    def test_format(self):
        self.assertEqual(format_money(150000, "USD"), "US$ 1.500")
        self.assertEqual(format_money(150050, "ARS"), "$ 1.500,50")
        self.assertEqual(cents_to_input(150050), "1500.50")
        self.assertEqual(cents_to_input(150000), "1500")


class AppTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user("ramiro", password="clave-de-prueba-123", first_name="Ramiro Test")
        self.client.login(username="ramiro", password="clave-de-prueba-123")
        self.cli = Client.objects.create(name="Fidalgo Studio", phone="+54 9 11 1234-5678")
        self.project = Project.objects.create(
            client=self.cli, name="Web", status="en_curso", currency="USD", budget_cents=100000, owner=self.user
        )
        today = timezone.localdate()
        Payment.objects.create(project=self.project, amount_cents=30000, date=today, status="cobrado", created_by=self.user)
        Payment.objects.create(project=self.project, amount_cents=20000, date=date(2020, 1, 1), status="pendiente")

    def test_requires_login(self):
        self.client.logout()
        for name in ["dashboard", "client_list", "project_list", "payment_list", "account"]:
            r = self.client.get(reverse(name))
            self.assertEqual(r.status_code, 302, name)
            self.assertIn(reverse("login"), r["Location"])
        self.assertEqual(self.client.get(reverse("login")).status_code, 200)
        self.assertEqual(self.client.get(reverse("register")).status_code, 200)

    def test_pages_render(self):
        urls = [
            reverse("dashboard"),
            reverse("client_list"),
            reverse("client_create"),
            reverse("client_detail", args=[self.cli.pk]),
            reverse("client_edit", args=[self.cli.pk]),
            reverse("project_list"),
            reverse("project_list") + "?estado=en_curso",
            reverse("project_create") + f"?cliente={self.cli.pk}",
            reverse("project_detail", args=[self.project.pk]),
            reverse("project_edit", args=[self.project.pk]),
            reverse("payment_list"),
            reverse("payment_list") + "?estado=pendiente&moneda=USD",
            reverse("account"),
        ]
        for url in urls:
            self.assertEqual(self.client.get(url).status_code, 200, url)

    def test_dashboard_totals(self):
        r = self.client.get(reverse("dashboard"))
        self.assertEqual(r.context["counts"], {"clients": 1, "active": 1, "proposals": 0})
        self.assertEqual(r.context["collected_this_month"], {"USD": 30000})
        self.assertEqual(r.context["outstanding"], {"USD": 70000})
        self.assertContains(r, "US$ 700")
        self.assertContains(r, "Hola, Ramiro")

    def test_project_totals(self):
        p = Project.objects.with_totals().get(pk=self.project.pk)
        self.assertEqual((p.paid_cents, p.pending_cents), (30000, 20000))

    def test_client_crud(self):
        r = self.client.post(reverse("client_create"), {"name": "Nuevo SA", "email": "mal"})
        self.assertEqual(r.status_code, 200)
        self.assertContains(r, "Introduzca una dirección de email válida", status_code=200)
        r = self.client.post(reverse("client_create"), {"name": "Nuevo SA", "email": "a@b.com"})
        new = Client.objects.get(name="Nuevo SA")
        self.assertRedirects(r, reverse("client_detail", args=[new.pk]))
        self.assertEqual(self.client.get(reverse("client_delete", args=[new.pk])).status_code, 405)
        self.client.post(reverse("client_delete", args=[new.pk]))
        self.assertFalse(Client.objects.filter(pk=new.pk).exists())

    def test_project_create_parses_budget(self):
        data = {
            "name": "App", "client": self.cli.pk, "owner": "", "status": "propuesta",
            "currency": "ARS", "budget": "1.500,50", "start_date": "", "due_date": "2030-01-31", "description": "",
        }  # fmt: skip
        r = self.client.post(reverse("project_create"), data)
        p = Project.objects.get(name="App")
        self.assertRedirects(r, reverse("project_detail", args=[p.pk]))
        self.assertEqual(p.budget_cents, 150050)
        self.assertEqual(p.due_date, date(2030, 1, 31))
        self.assertIsNone(p.owner)
        r = self.client.post(reverse("project_edit", args=[p.pk]), {**data, "budget": "abc"})
        self.assertContains(r, "Monto inválido")

    def test_cascade_delete(self):
        self.client.post(reverse("client_delete", args=[self.cli.pk]))
        self.assertEqual(Project.objects.count(), 0)
        self.assertEqual(Payment.objects.count(), 0)

    def test_payments(self):
        url = reverse("payment_add", args=[self.project.pk])
        r = self.client.post(url, {"amount": "0", "date": "2030-01-01", "status": "cobrado", "method": "efectivo", "concept": ""})
        self.assertEqual(r.status_code, 400)
        self.assertContains(r, "El monto debe ser mayor a 0", status_code=400)
        r = self.client.post(url, {"amount": "250", "date": "2030-01-01", "status": "pendiente", "method": "efectivo", "concept": "Cuota"})
        self.assertRedirects(r, reverse("project_detail", args=[self.project.pk]))
        pay = Payment.objects.get(concept="Cuota")
        self.assertEqual((pay.amount_cents, pay.created_by), (25000, self.user))
        self.client.post(reverse("payment_collect", args=[pay.pk]), {"next": reverse("payment_list")})
        pay.refresh_from_db()
        self.assertEqual(pay.status, "cobrado")
        r = self.client.post(reverse("payment_delete", args=[pay.pk]), {"next": "https://evil.example/"})
        self.assertRedirects(r, reverse("payment_list"))  # next externo se ignora
        self.assertFalse(Payment.objects.filter(pk=pay.pk).exists())

    def test_login_is_case_insensitive_and_logout_is_post(self):
        self.client.logout()
        r = self.client.post(reverse("login"), {"username": " RAMIRO ", "password": "clave-de-prueba-123"})
        self.assertRedirects(r, reverse("dashboard"))
        self.assertEqual(self.client.get(reverse("logout")).status_code, 405)
        self.client.post(reverse("logout"))
        r = self.client.post(reverse("login"), {"username": "ramiro", "password": "mala"})
        self.assertContains(r, "Usuario o contraseña incorrectos")

    @override_settings(REGISTRATION_CODE="KEI-secreto")
    def test_register(self):
        self.client.logout()
        data = {"name": "Ana Pérez", "username": "Ana.P", "password": "una-clave-larga-1", "confirm": "una-clave-larga-1", "code": "KEI-secreto"}
        bad = self.client.post(reverse("register"), {**data, "code": "otro"})
        self.assertContains(bad, "El código de acceso no es correcto")
        short = self.client.post(reverse("register"), {**data, "password": "corta", "confirm": "corta"})
        self.assertContains(short, "por lo menos 10 caracteres")
        ok = self.client.post(reverse("register"), data)
        self.assertRedirects(ok, reverse("dashboard"))
        u = User.objects.get(username="ana.p")
        self.assertEqual(u.first_name, "Ana Pérez")
        dup = self.client.post(reverse("register"), data)
        self.assertEqual(dup.status_code, 302)  # ya logueada → al resumen

    @override_settings(REGISTRATION_CODE="")
    def test_register_disabled_without_code(self):
        self.client.logout()
        r = self.client.post(
            reverse("register"),
            {"name": "Ana", "username": "ana", "password": "una-clave-larga-1", "confirm": "una-clave-larga-1", "code": "x"},
        )
        self.assertContains(r, "La creación de cuentas está deshabilitada")
        self.assertFalse(User.objects.filter(username="ana").exists())

    def test_change_password(self):
        r = self.client.post(
            reverse("account"),
            {"old_password": "clave-de-prueba-123", "new_password1": "otra-clave-larga-9", "new_password2": "otra-clave-larga-9"},
        )
        self.assertRedirects(r, reverse("account"))
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("otra-clave-larga-9"))
        bad = self.client.post(reverse("account"), {"old_password": "x", "new_password1": "otra-clave-larga-9", "new_password2": "otra-clave-larga-9"})
        self.assertContains(bad, "La contraseña actual no es correcta")
