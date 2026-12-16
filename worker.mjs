import { DurableObject } from "cloudflare:workers";
export class Budget extends DurableObject {
  take() {
    const day = new Date().toISOString().slice(0, 10);
    const store = this.ctx.storage.kv;
    const prev = store.get("usage");
    const count = prev?.day === day ? prev.count : 0;
    if (count >= 180) return false;
    store.put("usage", { day, count: count + 1 });
    return true;
  }
}
const error = (message, status = 400) =>
  Response.json({ error: message }, { status });
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const chat = url.pathname === "/chat";
    const editor = url.pathname === "/editor";
    if (!chat && !editor && url.pathname !== "/ask")
      return new Response("Not found", { status: 404 });
    if (request.method !== "POST") return error("POST required", 405);
    if (
      request.headers.get("Origin") &&
      request.headers.get("Origin") !== url.origin
    )
      return error("Invalid origin", 403);
    if (
      request.headers.get("content-type")?.split(";")[0] !==
        "application/json" ||
      !(Number(request.headers.get("content-length") ?? Infinity) <= 24000)
    )
      return error("Send a shorter question.");
    const data = await request.json().catch(() => null);
    if (
      typeof data?.prompt !== "string" ||
      !data.prompt.trim() ||
      data.prompt.length > 2500
    )
      return error("Enter up to 2,500 characters.");
    const write = editor || (!chat && data.mode === "write");
    if (
      editor &&
      (typeof data.instruction !== "string" || data.instruction.length > 500)
    )
      return error("Use a shorter instruction.");
    const prompt = editor
      ? "Instruction: " +
        (data.instruction || "Continue the passage") +
        "\nDocument: " +
        data.prompt
      : data.prompt;
    const messages = [
      {
        role: "system",
        content: editor
          ? "Return only the text to insert between >>> and <<< in the document. Replace the marked selection according to the instruction. If empty, supply the requested addition. Do not repeat surrounding text, markers, or commentary."
          : write
            ? "You are a writing editor. Apply the requested edit to the draft. Return only the resulting text, without commentary. Preserve facts and voice."
            : "You are HowdoI, a practical guide. Answer directly, in the language of the question. Use concise plain text and numbered steps when helpful. No intro or sign-off. You cannot browse or access live information. Be honest about uncertainty.",
      },
    ];
    let left = 4500 - data.prompt.length;
    let context = [];
    if (!write && Array.isArray(data.history)) {
      for (const turn of data.history.slice(-5).reverse()) {
        const pair = chat
          ? { question: turn?.prompt, answer: turn?.response }
          : turn;
        if (
          typeof pair?.question !== "string" ||
          typeof pair.answer !== "string"
        )
          break;
        left -= pair.question.length + pair.answer.length;
        if (left < 0) break;
        context.unshift(
          { role: "user", content: pair.question },
          { role: "assistant", content: pair.answer },
        );
      }
    }
    messages.push(...context, { role: "user", content: prompt });
    if (
      !(
        await env.LIMIT.limit({
          key: request.headers.get("CF-Connecting-IP") || "local",
        })
      ).success
    )
      return error("Please wait a minute before asking again.", 429);
    try {
      if (!(await env.BUDGET.getByName("daily").take()))
        return error("Daily limit reached. Try again after midnight UTC.", 429);
      const result = await env.AI.run(
        "@cf/meta/llama-3.1-8b-instruct-fp8-fast",
        { messages, max_tokens: 600 },
      );
      if (!result.response?.trim()) throw Error();
      return Response.json(
        chat || editor
          ? {
              text: result.response.trim(),
              language: [
                "en-US",
                "es-ES",
                "fr-FR",
                "de-DE",
                "it-IT",
                "ja-JP",
                "ko-KR",
                "pt-BR",
                "ru-RU",
                "zh-CN",
              ].includes(data.language)
                ? data.language
                : "en-US",
            }
          : { answer: result.response.trim() },
        { headers: { "Cache-Control": "no-store" } },
      );
    } catch {
      return error(
        "The assistant is unavailable. Please try again shortly.",
        503,
      );
    }
  },
};
