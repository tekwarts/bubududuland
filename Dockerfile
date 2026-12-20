# One container for Cloud Run: the built React shop + the FastAPI API.

# ---- 1. Build the frontend ----
FROM node:22-alpine AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
COPY config/ /config/
RUN npm run build

# ---- 2. API + static files ----
FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 \
    STATIC_DIR=/app/static KV_BACKEND=firestore
WORKDIR /app
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/app ./app
COPY config/ ./config/
COPY --from=web /web/dist ./static
RUN useradd --uid 10001 --no-create-home shop && chown -R shop /app
USER shop
# Cloud Run sets $PORT; proxy headers so redirects/IPs use the real client values.
CMD exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8080} --proxy-headers --forwarded-allow-ips='*'
