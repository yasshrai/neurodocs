import os

OLLAMA_HOST = os.getenv("OLLAMA_HOST", "http://127.0.0.1:11434")
LLM_MODEL = os.getenv("LLM_MODEL", "gemma4:e2b")
EMBED_MODEL = os.getenv("EMBED_MODEL", "nomic-embed-text")
DB_DIR = os.getenv("DB_DIR", "data/chroma")

NUM_CTX = int(os.getenv("NUM_CTX", "8192"))
CHUNK_SIZE = 1000  # characters
CHUNK_OVERLAP = 150
TOP_K = 5
