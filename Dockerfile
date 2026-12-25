FROM python:3.12-slim
COPY --from=ghcr.io/astral-sh/uv:latest /uv /bin/uv
WORKDIR /app
COPY pyproject.toml uv.lock .python-version ./
RUN uv sync --locked --no-dev
COPY . .
CMD ["/app/.venv/bin/uvicorn", "api:app", "--host", "127.0.0.1", "--port", "8000"]
