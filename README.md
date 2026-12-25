# NeuroDocs: AI-Powered Document Retrieval

## Run
```bash
ollama pull gemma4:e2b
ollama pull nomic-embed-text
uv sync
uv run uvicorn api:app --host 127.0.0.1 --port 8000
```
Open http://localhost:8000

## Test
```bash
uv run python -m pytest
```

## Docker (Linux)
```bash
docker compose up --build
```
