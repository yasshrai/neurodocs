import chromadb
import ollama

from . import config


class VectorStore:
    def __init__(self):
        self.client = ollama.Client(host=config.OLLAMA_HOST)
        db = chromadb.PersistentClient(path=config.DB_DIR)
        self.col = db.get_or_create_collection(
            "papers", metadata={"hnsw:space": "cosine"}
        )

    def _embed(self, texts: list[str]) -> list[list[float]]:
        return self.client.embed(model=config.EMBED_MODEL, input=texts)["embeddings"]

    def add(self, chunks: list[dict], batch: int = 32) -> None:
        for start in range(0, len(chunks), batch):
            part = chunks[start : start + batch]
            self.col.upsert(
                ids=[c["id"] for c in part],
                documents=[c["text"] for c in part],
                metadatas=[c["meta"] for c in part],
                embeddings=self._embed(["search_document: " + c["text"] for c in part]),
            )

    def documents(self) -> dict[str, str]:
        metas = self.col.get(include=["metadatas"])["metadatas"]
        return {m["doc_id"]: m["name"] for m in metas}

    def delete(self, doc_id: str) -> None:
        self.col.delete(where={"doc_id": doc_id})

    def search(
        self, query: str, doc_ids: list[str], k: int = config.TOP_K
    ) -> list[dict]:
        if not doc_ids:
            return []
        res = self.col.query(
            query_embeddings=self._embed(["search_query: " + query]),
            n_results=k,
            where={"doc_id": {"$in": doc_ids}},
        )
        return [
            {"text": text, **meta}
            for text, meta in zip(res["documents"][0], res["metadatas"][0])
        ]
