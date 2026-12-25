from collections.abc import Iterable, Iterator

import ollama

from . import config

SYSTEM = (
    "You are NeuroDocs, a friendly assistant for research papers. "
    "You may be given excerpts from the user's papers as context. "
    "If they are relevant to the question, answer from them and cite like [1] or [2]. "
    "If the message is small talk or the excerpts are not relevant, ignore them and "
    "reply normally without citations. If you answer a factual question from general "
    "knowledge, say that it is not from the papers. Never invent what a paper says."
)


def build_prompt(question: str, hits: list[dict]) -> str:
    context = "\n\n".join(
        f"[{i}] ({h['name']}, page {h['page']})\n{h['text']}"
        for i, h in enumerate(hits, start=1)
    )
    return f"Context:\n{context}\n\nQuestion: {question}"


def strip_think(tokens: Iterable[str]) -> Iterator[str]:
    """Hide <think>...</think> blocks, even when tags are split across tokens."""
    buf, thinking = "", False
    for token in tokens:
        buf += token
        while True:
            if thinking:
                end = buf.find("</think>")
                if end < 0:
                    buf = buf[-7:]
                    break
                buf, thinking = buf[end + 8 :], False
            else:
                start = buf.find("<think>")
                if start >= 0:
                    yield buf[:start]
                    buf, thinking = buf[start + 7 :], True
                    continue
                keep = next(
                    (n for n in range(6, 0, -1) if buf.endswith("<think>"[:n])), 0
                )
                yield buf[: len(buf) - keep]
                buf = buf[len(buf) - keep :]
                break
    if not thinking:
        yield buf


def answer(question: str, hits: list[dict], history: list[dict]) -> Iterator[str]:
    client = ollama.Client(host=config.OLLAMA_HOST)
    content = build_prompt(question, hits) if hits else question
    stream = client.chat(
        model=config.LLM_MODEL,
        messages=[
            {"role": "system", "content": SYSTEM},
            *history[-6:],
            {"role": "user", "content": content},
        ],
        options={"num_ctx": config.NUM_CTX, "temperature": 0.2 if hits else 0.7},
        think=False,
        stream=True,
    )
    yield from strip_think(part["message"]["content"] or "" for part in stream)
