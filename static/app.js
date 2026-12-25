const $ = (id) => document.getElementById(id);
const chatHistory = [];

function el(tag, text = "", className = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
}

async function loadDocs() {
  const docs = await (await fetch("/api/documents")).json();
  $("docs").replaceChildren(
    ...Object.entries(docs).map(([id, name]) => {
      const li = el("li");
      const box = el("input");
      box.type = "checkbox";
      box.checked = true;
      box.value = id;
      box.style.width = "auto";
      const del = el("button", "✕");
      del.onclick = async () => {
        await fetch(`/api/documents/${id}`, { method: "DELETE" });
        loadDocs();
      };
      li.append(box, el("span", name), del);
      return li;
    }),
  );
}

$("files").onchange = async (e) => {
  const errors = [];
  for (const file of e.target.files) {
    $("status").textContent = `Indexing ${file.name}...`;
    const data = new FormData();
    data.append("file", file);
    const res = await fetch("/api/documents", { method: "POST", body: data });
    if (!res.ok) errors.push(`${file.name}: ${(await res.json()).detail}`);
  }
  $("status").textContent = errors.join(", ") || "Done";
  e.target.value = "";
  loadDocs();
};

function handle(event, answer) {
  if (event.token) answer.text.textContent += event.token;
  if (event.error) {
    answer.failed = true;
    answer.text.textContent = `Error: ${event.error}`;
  }
  if (event.sources) {
    const details = el("details");
    details.append(el("summary", "Sources"));
    event.sources.forEach((s, i) =>
      details.append(
        el("p", `[${i + 1}] ${s.name}, page ${s.page}\n${s.text}`),
      ),
    );
    answer.box.append(details);
  }
  $("chat").scrollTop = $("chat").scrollHeight;
}

$("form").onsubmit = async (e) => {
  e.preventDefault();
  const question = $("question").value.trim();
  if (!question) return;
  const doc_ids = [...document.querySelectorAll("#docs input:checked")].map(
    (b) => b.value,
  );

  const answer = { box: el("div", "", "msg"), text: el("div") };
  answer.box.append(answer.text);
  $("chat").append(el("div", question, "msg user"), answer.box);
  $("question").value = "";
  $("send").disabled = true;

  try {
    const res = await fetch("/api/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question, doc_ids, history: chatHistory }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      const lines = buffer.split("\n");
      buffer = lines.pop();
      lines.filter(Boolean).forEach((line) => handle(JSON.parse(line), answer));
    }

    if (!/\[\d+/.test(answer.text.textContent)) {
      answer.box.querySelector("details")?.remove();
    }
    if (!answer.failed) {
      chatHistory.push(
        { role: "user", content: question },
        { role: "assistant", content: answer.text.textContent },
      );
    }
  } catch (err) {
    handle({ error: err.message }, answer);
  } finally {
    $("send").disabled = false;
  }
};

loadDocs();
