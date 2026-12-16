import { DurableObject } from "cloudflare:workers";
export class Budget extends DurableObject {
  control(action) {
    const store = this.ctx.storage.kv;
    if (action === "off" || action === "on")
      store.put("paused", action === "off");
    return { enabled: !store.get("paused") };
  }

  take(visitor) {
    if (this.ctx.storage.kv.get("paused")) return "paused";
    const day = new Date().toISOString().slice(0, 10);
    const store = this.ctx.storage.kv;
    const prev = store.get("usage");
    const count = prev?.day === day ? prev.count : 0;
    if (count >= 180) return false;
    const visitors = prev?.day === day ? (prev.visitors ?? {}) : {};
    const used = visitors[visitor] ?? 0;
    if (used >= 25) return false;
    visitors[visitor] = used + 1;
    store.put("usage", { day, count: count + 1, visitors });
    return true;
  }
}
const error = (message, status = 400) =>
  Response.json({ error: message }, { status });
async function verify(request, env, ip, action, hostname) {
  const token = request.headers.get("X-Turnstile-Token");
  if (!token || token.length > 2048 || !env.TURNSTILE_SECRET) return false;
  const response = await fetch(
    "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    {
      method: "POST",
      signal: AbortSignal.timeout(10000),
      body: new URLSearchParams({
        secret: env.TURNSTILE_SECRET,
        response: token,
        remoteip: ip,
      }),
    },
  );
  if (!response.ok) return false;
  const result = await response.json();
  return (
    result.success === true &&
    result.action === action &&
    result.hostname === hostname
  );
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const chat = url.pathname === "/chat";
    const editor = url.pathname === "/editor";
    if (
      request.method === "POST" &&
      /^\/control\/(on|off|status)$/.test(url.pathname)
    ) {
      const auth = request.headers.get("Authorization") || "";
      const bytes = new TextEncoder();
      const expected = bytes.encode("Bearer " + env.CONTROL_TOKEN);
      const supplied = bytes.encode(auth);
      if (
        !env.CONTROL_TOKEN ||
        expected.length !== supplied.length ||
        !crypto.subtle.timingSafeEqual(expected, supplied)
      )
        return error("Forbidden", 403);
      return Response.json(
        await env.BUDGET.getByName("daily").control(url.pathname.split("/")[2]),
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    if (!chat && !editor) return new Response("Not found", { status: 404 });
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
          : "You are HowdoI, a practical guide. Answer directly, in the language of the question. Use concise plain text and numbered steps when helpful. No intro or sign-off. You cannot browse or access live information. Be honest about uncertainty.",
      },
    ];
    let left = 4500 - data.prompt.length;
    let context = [];
    if (chat && Array.isArray(data.history)) {
      for (const turn of data.history.slice(-5).reverse()) {
        const pair = { question: turn?.prompt, answer: turn?.response };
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
    const ip = request.headers.get("CF-Connecting-IP");
    if (!ip || !env.CONTROL_TOKEN) return error("Unavailable", 503);
    if (!(await env.LIMIT.limit({ key: ip })).success)
      return error("Please wait a minute before asking again.", 429);
    try {
      if (
        !(await verify(
          request,
          env,
          ip,
          chat ? "chat" : "editor",
          url.hostname,
        ))
      )
        return error("Verification failed. Please try again.", 403);
      const key = await crypto.subtle.importKey(
        "raw",
        new TextEncoder().encode(env.CONTROL_TOKEN),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign"],
      );
      const signature = await crypto.subtle.sign(
        "HMAC",
        key,
        new TextEncoder().encode(
          new Date().toISOString().slice(0, 10) + ":" + ip,
        ),
      );
      const visitor = btoa(String.fromCharCode(...new Uint8Array(signature)));
      const allowed = await env.BUDGET.getByName("daily").take(visitor);
      if (allowed === "paused") return error("AI is temporarily paused.", 503);
      if (allowed !== true)
        return error("Daily limit reached. Try again after midnight UTC.", 429);
      const result = await env.AI.run(
        "@cf/meta/llama-3.1-8b-instruct-fp8-fast",
        { messages, max_tokens: 600 },
      );
      if (!result.response?.trim()) throw Error();
      return Response.json(
        {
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
        },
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
