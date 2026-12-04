FROM python:3.12-slim

COPY --from=ghcr.io/astral-sh/uv:latest /uv /bin/uv

ENV PYTHONDONTWRITEBYTECODE=1 \
  PYTHONUNBUFFERED=1 \
  UV_PYTHON_DOWNLOADS=0 \
  ENV=PROD \
  DATA_DIR=/data \
  PATH="/app/.venv/bin:$PATH"

WORKDIR /app

COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev --no-install-project

COPY main.py .
COPY src ./src
COPY assets ./assets

RUN useradd --system --uid 10001 --no-create-home api \
  && mkdir -p /data \
  && chown api /data

USER api

EXPOSE 8000

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
