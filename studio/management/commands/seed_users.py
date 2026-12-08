"""Crea los usuarios definidos en KEI_USERS si todavía no existen.

Formato: usuario|Nombre visible|contraseña, separados por coma.
Uso: python manage.py seed_users
"""

import os

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError


class Command(BaseCommand):
    help = "Crea los usuarios de KEI_USERS (los que ya existen no se tocan)."

    def handle(self, *args, **options):
        raw = os.environ.get("KEI_USERS", "")
        if not raw:
            raise CommandError("Falta KEI_USERS en .env.local (corré: python scripts/setup_env.py)")
        User = get_user_model()
        for entry in (e.strip() for e in raw.split(",") if e.strip()):
            parts = entry.split("|")
            if len(parts) != 3 or not all(parts):
                raise CommandError(f'Entrada inválida en KEI_USERS: "{parts[0]}"')
            username, name, password = parts
            if User.objects.filter(username=username).exists():
                self.stdout.write(f"- {username}: ya existe, sin cambios")
                continue
            user = User(username=username, first_name=name)
            user.set_password(password)
            user.save()
            self.stdout.write(f"- {username}: creado")
