# KEI Management Studio

Sistema interno de KEI Software para gestionar **clientes** (con su contacto), **proyectos** y **pagos**.
Cada integrante crea su cuenta en `/registro/` con el **código de acceso** del equipo.

## Stack

- Django 6 (vistas + templates) con Tailwind CSS 4 (CSS compilado y commiteado en `static/css/app.css`)
- Postgres en **Supabase** (`psycopg` + `dj-database-url`)
- Login con `django.contrib.auth` (sesiones por cookie). Todo exige sesión salvo `/login/` y `/registro/`
- Despliegue en **Vercel** (runtime de Python, entrada `config/wsgi.py`), estáticos con WhiteNoise
- Design system claro de la marca KEI: tokens en `static/src/tailwind.css` (Glacial Indifference + Montserrat)

## Primeros pasos

```bash
python -m venv .venv
.venv\Scripts\activate            # en Linux/Mac: source .venv/bin/activate
pip install -r requirements.txt
python scripts/setup_env.py       # crea .env.local (clave, código de registro, 3 usuarios)
# → editá .env.local y pegá tu DATABASE_URL de Supabase
python manage.py migrate
python manage.py seed_users       # crea los usuarios de KEI_USERS
python manage.py runserver        # http://localhost:8000
```

### Base de datos (Supabase)

`DATABASE_URL` es la cadena de conexión de Supabase (Project Settings → Database → Connection string → URI).
En Vercel usá la del **pooler** (puerto `6543`): el código desactiva los cursores del lado del servidor
automáticamente cuando detecta el pooler. SSL queda en `require`.

### Variables de entorno

| Variable | Para qué |
|---|---|
| `DATABASE_URL` | Postgres de Supabase (obligatoria) |
| `DJANGO_SECRET_KEY` | Firma de sesiones (obligatoria fuera de debug) |
| `DJANGO_DEBUG` | `True` solo en tu máquina |
| `REGISTRATION_CODE` | Código para `/registro/`. Sin definir, el registro queda deshabilitado |
| `KEI_USERS` | `usuario\|Nombre\|contraseña,…` para `seed_users` (opcional) |
| `DJANGO_ALLOWED_HOSTS`, `DJANGO_CSRF_TRUSTED_ORIGINS` | Dominios propios, separados por coma (los `*.vercel.app` ya están) |

### Estilos

El CSS compilado va commiteado. Si cambiás clases o tokens:

```bash
npm install
npm run build:css      # o npm run watch:css
```

### Tests

```bash
python manage.py test studio
```

Los tests corren contra la `DATABASE_URL` configurada (Django crea una base `test_…`). Para correrlos sin Postgres:
`DATABASE_URL=sqlite:///test.sqlite3`.

## Deploy en Vercel

1. Importá el repo en Vercel (se detecta Django por `manage.py` + `config/wsgi.py`).
2. Cargá las variables de la tabla de arriba (con `DJANGO_DEBUG` sin definir).
3. Corré las migraciones contra Supabase una vez: `python manage.py migrate` (con la `DATABASE_URL` de producción).

## Funcionalidades

- **Resumen**: clientes, proyectos en curso, propuestas, cobrado del mes y saldo por cobrar (por moneda),
  pagos pendientes (vencidos en rojo) y últimos cobros.
- **Clientes**: contacto (persona, email, teléfono con link a WhatsApp, web, ubicación, notas) y sus proyectos.
- **Proyectos**: estado, responsable, moneda (USD/ARS), presupuesto, fechas, alcance y avance de cobro.
- **Pagos**: se registran desde cada proyecto como *cobrado* o *pendiente*. Listado general con filtros.
- **Admin** de Django en `/admin/` (requiere un superusuario: `python manage.py createsuperuser`).
