from neurodocs import llm
from neurodocs.ingest import file_id, split_pages
from neurodocs.llm import build_prompt, strip_think


def test_split_keeps_page_numbers():
    chunks = split_pages(["first page", "", "third page"], "abc", "p.pdf")
    assert [c["meta"]["page"] for c in chunks] == [1, 3]


def test_same_file_gets_same_id():
    assert file_id(b"abc") == file_id(b"abc")
    assert file_id(b"abc") != file_id(b"xyz")


def test_strip_think_across_tokens():
    tokens = ["Hi <thi", "nk>secret</th", "ink> there"]
    assert "".join(strip_think(tokens)) == "Hi  there"


def test_prompt_numbers_sources():
    hit = {"name": "p.pdf", "page": 2, "text": "x"}
    assert "[1] (p.pdf, page 2)" in build_prompt("q?", [hit])


def test_answer_without_papers_sends_plain_question(monkeypatch):
    sent = {}

    class FakeClient:
        def __init__(self, host):
            pass

        def chat(self, **kwargs):
            sent.update(kwargs)
            return [{"message": {"content": "hello"}}]

    monkeypatch.setattr(llm.ollama, "Client", FakeClient)

    assert "".join(llm.answer("What is photosynthesis?", [], [])) == "hello"
    assert sent["messages"][0]["content"] == llm.SYSTEM
    assert "When no paper excerpts are provided, answer normally" in llm.SYSTEM
    assert sent["messages"][-1] == {
        "role": "user",
        "content": "What is photosynthesis?",
    }
