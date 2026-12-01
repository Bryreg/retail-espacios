# ─────────────────────────────────────────────────────────────────────────────
# Stage 1: Build del frontend (React + Vite)
# ─────────────────────────────────────────────────────────────────────────────
FROM node:20-slim AS frontend-build

WORKDIR /app/frontend

COPY frontend/package*.json ./
# `npm ci` y no `npm install` (auditoría P2-9): instala EXACTAMENTE el
# package-lock.json, igual que CI, y falla si el lock no coincide con
# package.json. Con `install`, cada build podía resolver otro árbol.
# --legacy-peer-deps: drei@10 pide fiber@^9 y el editor 3D está en fiber@8.
RUN npm ci --legacy-peer-deps

COPY frontend/ ./

# Config PÚBLICA de Firebase para el build de Vite: las VITE_* se hornean en
# el bundle, así que tienen que existir cuando corre `npm run build`. Render
# pasa sus variables de entorno como build-args al build de Docker, pero
# Docker solo entrega las que el Dockerfile declara con ARG — sin este bloque,
# Vite construye sin Firebase y la pantalla de ingreso queda sin puerta: el
# acceso por clave compartida está apagado desde 2026-10-01.
ARG VITE_FIREBASE_API_KEY
ARG VITE_FIREBASE_AUTH_DOMAIN
ARG VITE_FIREBASE_PROJECT_ID
ENV VITE_FIREBASE_API_KEY=$VITE_FIREBASE_API_KEY \
    VITE_FIREBASE_AUTH_DOMAIN=$VITE_FIREBASE_AUTH_DOMAIN \
    VITE_FIREBASE_PROJECT_ID=$VITE_FIREBASE_PROJECT_ID

# El SITIO PÚBLICO (2026-11-23). El build dibuja la portada y las páginas de
# contenido como HTML, con su canonical, su sitemap y sus datos estructurados
# (`frontend/scripts/sitio/`). Todo esto se lee EN EL BUILD, igual que lo de
# arriba, y todo es opcional: sin ninguna, sale con la dirección de hoy, sin
# precio publicado y sin verificación. Ninguna es un secreto.
#   SITIO_URL                la dirección pública (la misma variable que lee el
#                            backend para los correos y la redirección).
#   PLAN_PRECIO_COP          el valor del plan pago al mes, en pesos enteros, y
#   PLAN_PRECIO_UNIDAD       de qué (supermercado_mes o sede_mes): las MISMAS
#                            variables que lee la app. Vacía la primera, la
#                            página no dice ningún número.
#   SITIO_*                  el correo de contacto y el pie legal.
#   GOOGLE/BING_SITE_VERIFICATION  la meta de Search Console y de Bing.
#   ROBOTS_IA_ENTRENAMIENTO  «permitir» (por defecto) o «bloquear».
ARG SITIO_URL
ARG PLAN_PRECIO_COP
ARG PLAN_PRECIO_UNIDAD
ARG SITIO_CORREO_CONTACTO
ARG SITIO_RAZON_SOCIAL
ARG SITIO_NIT
ARG SITIO_CIUDAD
ARG SITIO_CORREO_DATOS
ARG GOOGLE_SITE_VERIFICATION
ARG BING_SITE_VERIFICATION
ARG ROBOTS_IA_ENTRENAMIENTO
# El descuento por cantidad de sedes, y el pago en línea (2026-11-25): la
# página pública muestra los dos precios sólo con PLAN_PRECIO_EN_LINEA_COP y
# la llave PÚBLICA de Wompi (no es un secreto). Los dos secretos de Wompi no
# entran al build: los lee sólo el servidor.
ARG PLAN_DESCUENTO_DESDE_SEDE
ARG PLAN_DESCUENTO_PCT
ARG PLAN_COTIZAR_MAS_DE_SEDES
ARG PLAN_PRECIO_EN_LINEA_COP
ARG WOMPI_PUBLIC_KEY
# La integración con el ERP (2026-11-26): con la variable encendida, las
# páginas públicas dicen que el plan pago la trae. La misma que lee la app.
ARG INTEGRACION_ERP
# El chat de ayuda (2026-12-01): con la variable encendida, la portada y las
# páginas públicas lo anuncian. La misma que lee la app.
ARG CHAT_DE_SERVICIO
ENV SITIO_URL=$SITIO_URL \
    PLAN_PRECIO_COP=$PLAN_PRECIO_COP \
    PLAN_PRECIO_UNIDAD=$PLAN_PRECIO_UNIDAD \
    PLAN_DESCUENTO_DESDE_SEDE=$PLAN_DESCUENTO_DESDE_SEDE \
    PLAN_DESCUENTO_PCT=$PLAN_DESCUENTO_PCT \
    PLAN_COTIZAR_MAS_DE_SEDES=$PLAN_COTIZAR_MAS_DE_SEDES \
    PLAN_PRECIO_EN_LINEA_COP=$PLAN_PRECIO_EN_LINEA_COP \
    WOMPI_PUBLIC_KEY=$WOMPI_PUBLIC_KEY \
    INTEGRACION_ERP=$INTEGRACION_ERP \
    CHAT_DE_SERVICIO=$CHAT_DE_SERVICIO \
    SITIO_CORREO_CONTACTO=$SITIO_CORREO_CONTACTO \
    SITIO_RAZON_SOCIAL=$SITIO_RAZON_SOCIAL \
    SITIO_NIT=$SITIO_NIT \
    SITIO_CIUDAD=$SITIO_CIUDAD \
    SITIO_CORREO_DATOS=$SITIO_CORREO_DATOS \
    GOOGLE_SITE_VERIFICATION=$GOOGLE_SITE_VERIFICATION \
    BING_SITE_VERIFICATION=$BING_SITE_VERIFICATION \
    ROBOTS_IA_ENTRENAMIENTO=$ROBOTS_IA_ENTRENAMIENTO

RUN npm run build

# ─────────────────────────────────────────────────────────────────────────────
# Stage 2: Runtime — backend Python + frontend compilado
# ─────────────────────────────────────────────────────────────────────────────
FROM python:3.11-slim

WORKDIR /app

# `pg_dump` y `gnupg`: el respaldo nocturno se toma desde adentro del servicio,
# porque la base no acepta conexiones de afuera (`services/respaldo_interno.py`,
# `POST /api/interno/respaldo`). pg_dump tiene que ser de la versión mayor del
# servidor o MÁS NUEVA, y no sabemos cuál corre Render: por eso el cliente sale
# del repositorio oficial de PostgreSQL (`postgresql-client` = la última mayor),
# no del de Debian, que puede quedar atrás de una base recién creada.
RUN apt-get update \
    && apt-get install -y --no-install-recommends curl ca-certificates gnupg postgresql-common \
    && (/usr/share/postgresql-common/pgdg/apt.postgresql.org.sh -y \
        || echo "Sin el repositorio de PostgreSQL: queda el cliente de Debian") \
    && apt-get install -y --no-install-recommends postgresql-client \
    && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY backend/ ./backend/

# Frontend compilado (main.py lo busca en /app/frontend/dist)
COPY --from=frontend-build /app/frontend/dist ./frontend/dist

# Directorio de datos (se sobreescribirá con volumen en producción)
RUN mkdir -p ./backend/data

WORKDIR /app/backend

EXPOSE 8000

# Liveness: `/api/health` no toca la base (reiniciar el contenedor no arregla
# una base caída). La readiness —`SELECT 1` en el registro— es
# `/api/health/ready`, y es la que mira Render (`healthCheckPath` en render.yaml).
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
    CMD curl -f http://localhost:${PORT:-8000}/api/health || exit 1

CMD uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1
