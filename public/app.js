const el = (id) => document.getElementById(id);
const write = location.pathname.startsWith("/write");
const promptBox = el("prompt"),
  draft = el("draft"),
  form = document.querySelector("form"),
  statusLine = el("status");
const historyPairs = [];
document
  .querySelectorAll("nav a")
  [Number(write)].setAttribute("aria-current", "page");
if (write) {
  document.title = "HowdoI.ai — Write";
  document.querySelector("h1").textContent = "Write with me.";
  document.querySelector("h2").textContent = "Quick edits";
  draft.hidden = false;
  promptBox.maxLength = 350;
  promptBox.placeholder = "What should I change?";
  promptBox.setAttribute("aria-label", "Editing instruction");
}
function button(parent, label, action) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = label;
  b.onclick = action;
  parent.append(b);
  return b;
}
const examples = write
  ? ["Make it more concise", "Fix spelling and grammar", "Continue writing"]
  : [
      "How do I keep basil alive indoors?",
      "How do I take better photos at night?",
      "How do I negotiate a raise?",
    ];
for (const example of examples)
  button(el("examples"), example, () => {
    promptBox.value = example;
    resize();
    promptBox.focus();
  });
function resize() {
  promptBox.style.height = "auto";
  promptBox.style.height = promptBox.scrollHeight + "px";
}
promptBox.oninput = resize;
promptBox.onkeydown = (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    form.requestSubmit();
  }
};
el("reset").onclick = () => {
  form.reset();
  location.reload();
};
function showAnswer(question, answer) {
  const article = document.createElement("article");
  const heading = document.createElement("h3"),
    body = document.createElement("p");
  heading.textContent = question;
  body.textContent = answer;
  article.append(heading, body);
  const copy = button(article, "Copy", async () => {
    try {
      await navigator.clipboard.writeText(answer);
      copy.textContent = "Copied";
    } catch {
      copy.textContent = "Select text to copy";
    }
  });
  if (write && answer.length <= draft.maxLength)
    button(article, "Use as draft", () => {
      draft.value = answer;
      draft.focus();
    });
  if ("speechSynthesis" in window)
    button(article, "Read aloud", () => {
      if (speechSynthesis.speaking) {
        speechSynthesis.cancel();
        return;
      }
      speechSynthesis.speak(new SpeechSynthesisUtterance(answer));
    });
  el("thread").append(article);
  el("intro").hidden = el("examples").hidden = true;
  el("reset").hidden = false;
  heading.scrollIntoView({ block: "start" });
}
form.onsubmit = async (e) => {
  e.preventDefault();
  const question = promptBox.value.trim();
  if (!question || promptBox.disabled) return;
  statusLine.textContent = write ? "Editing…" : "Thinking…";
  promptBox.disabled = draft.disabled = el("send").disabled = true;
  try {
    const prompt = write
      ? "Instruction: " + question + "\nDraft: " + draft.value
      : question;
    const response = await fetch("/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt,
        mode: write ? "write" : "ask",
        history: historyPairs,
      }),
    });
    const { answer, error } = await response.json();
    if (error) {
      statusLine.textContent = error;
      return;
    }
    if (!answer) throw Error();
    if (!write) {
      historyPairs.push({ question, answer });
      while (JSON.stringify(historyPairs).length > 3000) historyPairs.shift();
    }
    promptBox.value = "";
    if (!write) promptBox.placeholder = "Ask a follow-up…";
    resize();
    statusLine.textContent = "";
    showAnswer(question, answer);
  } catch {
    statusLine.textContent = "Could not get an answer. Please try again.";
  } finally {
    promptBox.disabled = draft.disabled = el("send").disabled = false;
  }
};
