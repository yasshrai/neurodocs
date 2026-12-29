# NeuroDocs: AI-Powered Document Retrieval

NeuroDocs lets you upload PDFs, index them locally, and chat about their contents.
The default setup uses Ollama with **Gemma 4 e2b** for chat and **nomic-embed-text**
for indexing and search embeddings. These are local Ollama models; Gemini is not
currently configured as a model provider.

## Run with Docker (Linux and Windows)

This is the recommended setup. Docker Compose starts the app and Ollama, downloads
both required models the first time, and keeps the models and indexed documents in
persistent storage. Later starts reuse the downloaded models.

### Requirements

- Docker Engine with the Compose plugin on Linux, or Docker Desktop on Windows.
- At least 8 GB of available memory is recommended for the models.
- Internet access on first startup to download the container images and models.

### Linux

From a terminal in the project directory:

```bash
docker compose up --build
```

### Windows (PowerShell)

Install and start Docker Desktop (using its WSL 2 backend), then open PowerShell
in the project directory and run:

```powershell
docker compose up --build
```

Open [http://localhost:8000](http://localhost:8000) after the containers start.
The first startup can take a while while Ollama downloads the models. Leave this
terminal running; press `Ctrl+C` to stop the app. Start it again with the same
command. Uploaded documents are stored in `data/`, and downloaded models remain
in Docker's `ollama_data` volume.

To restart only the app after the containers have been started:

```bash
docker compose restart app
```

If you stopped the stack with `Ctrl+C` or `docker compose down`, start it again
without rebuilding:

```bash
docker compose up -d
```

The models remain in the `ollama_data` volume, so you do not need to download
them again. Use `docker compose up --build` only when you want to rebuild the app
image, such as after changing application code or dependencies.

To stop the containers without deleting data:

```bash
docker compose down
```

To rebuild after changing application code or dependencies:

```bash
docker compose up --build
```

Optional: set `LLM_MODEL` and `EMBED_MODEL` in a `.env` file in the project
directory to use different Ollama model tags. Both models must be available in
Ollama. For example:

```dotenv
LLM_MODEL=gemma4:e2b
EMBED_MODEL=nomic-embed-text
```

## Run locally without Docker

Install Node.js, Ollama, and `uv`, start Ollama, and run these commands from the
project directory:

```bash
npm ci
npm run build
ollama pull gemma4:e2b
ollama pull nomic-embed-text
uv sync
uv run uvicorn api:app --host 127.0.0.1 --port 8000
```

Open [http://localhost:8000](http://localhost:8000).

## Test

```bash
uv run python -m pytest
```
