"""Genera .env.local con claves aleatorias y 3 usuarios con contraseñas aleatorias.

No pisa un .env.local existente. Después hay que completar DATABASE_URL (Supabase).
Uso: python scripts/setup_env.py
"""

import secrets
import sys
from pathlib import Path

path = Path(__file__).resolve().parent.parent / ".env.local"
if path.exists():
    print(".env.local ya existe, no se modifica.")
    sys.exit(0)

users = ",".join(
    f"{u}|{n}|{secrets.token_urlsafe(12)}"
    for u, n in [("ramiro", "Ramiro"), ("socio2", "Socio 2"), ("socio3", "Socio 3")]
)

path.write_text(
    f"""# Postgres de Supabase: Project Settings > Database > Connection string (URI).
# En Vercel usa la del pooler (puerto 6543). Reemplaza [YOUR-PASSWORD].
DATABASE_URL=postgresql://postgres.xxxx:[YOUR-PASSWORD]@aws-0-us-east-1.pooler.supabase.com:6543/postgres

# Clave para firmar sesiones. No la compartas.
DJANGO_SECRET_KEY={secrets.token_urlsafe(50)}

# True solo en tu maquina (muestra errores detallados y desactiva cookies seguras).
DJANGO_DEBUG=True

# Codigo que hay que ingresar en /registro. Compartilo solo con el equipo.
REGISTRATION_CODE=KEI-{secrets.token_urlsafe(6)}

# Usuarios iniciales (usuario|Nombre|contrasena, separados por coma).
# Se crean con: python manage.py seed_users
KEI_USERS={users}
""",
    encoding="utf-8",
)
print("Creado .env.local. Completa DATABASE_URL con tu cadena de Supabase.")
