# syntax=docker/dockerfile:1
# Build context = repository root (see docker-compose.yml and .github/workflows/cicd.yml).

# ---- build stage: install dependencies into a virtualenv, then run the unit tests (the build fails if they fail) ----
FROM python:3.12-slim AS build
ENV PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /src
RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"
COPY src/backend/requirements.txt .
RUN pip install -r requirements.txt
COPY src/backend/ ./
RUN DATABASE_ENGINE=sqlite DJANGO_DEBUG=True python manage.py test

# ---- runtime stage: slim image with the virtualenv and the code only, running as a non-root user ----
FROM python:3.12-slim AS runtime
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PATH="/opt/venv/bin:$PATH"
ARG APP_VERSION=dev
ENV APP_VERSION=$APP_VERSION
WORKDIR /app
COPY --from=build /opt/venv /opt/venv
COPY src/backend/ /app/
RUN useradd --create-home --uid 1000 app && mkdir -p /app/media && chown -R app:app /app
USER app
EXPOSE 8000
HEALTHCHECK --interval=15s --timeout=5s --start-period=40s --retries=5 \
  CMD python -c "import urllib.request as u; u.urlopen(u.Request('http://127.0.0.1:8000/api/health/', headers={'Host':'localhost','X-Forwarded-Proto':'https'}), timeout=4)" || exit 1
# ONE worker + threads: keeps the in-process Prometheus counters complete (Kubernetes scales by adding pods).
CMD ["gunicorn", "config.wsgi:application", "--bind", "0.0.0.0:8000", "--workers", "1", "--threads", "4", "--timeout", "60", "--access-logfile", "-", "--error-logfile", "-"]
