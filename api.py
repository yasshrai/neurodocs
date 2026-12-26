import json
from pathlib import Path

from fastapi import FastAPI, HTTPException, UploadFile
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from neurodocs import ingest, llm
from neurodocs.store import VectorStore

app = FastAPI(title="NeuroDocs")
store = VectorStore()


class Ask(BaseModel):
    question: str
    doc_ids: list[str] = []
    history: list[dict] = []


@app.get("/api/documents")
def list_documents():
    return store.documents()


@app.post("/api/documents")
def upload(file: UploadFile):
    try:
        store.add(ingest.load_pdf(file.file.read(), file.filename))
    except Exception as e:
        raise HTTPException(400, str(e))
    return {"name": file.filename}


@app.delete("/api/documents/{doc_id}")
def delete(doc_id: str):
    store.delete(doc_id)
    return {"ok": True}


@app.post("/api/ask")
def ask(body: Ask):
    def events():
        try:
            if body.doc_ids:
                yield json.dumps({"status": "Searching your selected papers..."}) + "\n"
            else:
                yield json.dumps(
                    {"status": "No papers selected. Preparing a general answer..."}
                ) + "\n"
            hits = store.search(body.question, body.doc_ids)
            if hits:
                yield json.dumps({"sources": hits}) + "\n"
                status = f"Found {len(hits)} relevant passages. Gemma is drafting your answer..."
            elif body.doc_ids:
                status = "No matching passages found. Gemma is drafting a general answer..."
            else:
                status = "Gemma is drafting your answer..."
            yield json.dumps({"status": status}) + "\n"
            for token in llm.answer(body.question, hits, body.history):
                yield json.dumps({"token": token}) + "\n"
        except Exception as e:
            yield json.dumps({"error": str(e)}) + "\n"

    return StreamingResponse(events(), media_type="application/x-ndjson")


@app.get("/health")
def health():
    try:
        names = [m.model for m in store.client.list().models]
    except Exception as e:
        raise HTTPException(503, f"Ollama not reachable: {e}")
    missing = [
        want
        for want in (llm.config.LLM_MODEL, llm.config.EMBED_MODEL)
        if not any(n == want or n == f"{want}:latest" for n in names)
    ]
    if missing:
        raise HTTPException(503, f"Missing models: {missing}")
    return {"status": "ok"}


static = Path(__file__).parent / "static"
app.mount("/", StaticFiles(directory=static, html=True))
