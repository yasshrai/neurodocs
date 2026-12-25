import hashlib
import io

from langchain_text_splitters import RecursiveCharacterTextSplitter
from pypdf import PdfReader

from . import config


def file_id(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()[:16]


def split_pages(pages: list[str], doc_id: str, name: str) -> list[dict]:
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=config.CHUNK_SIZE, chunk_overlap=config.CHUNK_OVERLAP
    )
    chunks = []
    for page_no, text in enumerate(pages, start=1):
        for i, piece in enumerate(splitter.split_text(text)):
            chunks.append(
                {
                    "id": f"{doc_id}-{page_no}-{i}",
                    "text": piece,
                    "meta": {"doc_id": doc_id, "name": name, "page": page_no},
                }
            )
    return chunks


def load_pdf(data: bytes, name: str) -> list[dict]:
    reader = PdfReader(io.BytesIO(data))
    pages = [page.extract_text() or "" for page in reader.pages]
    chunks = split_pages(pages, file_id(data), name)
    if not chunks:
        raise ValueError("No text found. Scanned PDFs need OCR first.")
    return chunks
