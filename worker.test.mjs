import { registerHooks } from "node:module";
import test from "node:test";
import assert from "node:assert/strict";
registerHooks({
  resolve(name, ctx, next) {
    if (name === "cloudflare:workers")
      return {
        url: "data:text/javascript,export class DurableObject {}",
        shortCircuit: true,
      };
    return next(name, ctx);
  },
});
const { Budget, default: worker } = await import("./worker.mjs");
test("daily budget resets after UTC rollover", () => {
  const budget = new Budget();
  const kv = new Map([["usage", { day: "2000-01-01", count: 180 }]]);
  kv.put = kv.set;
  budget.ctx = { storage: { kv } };
  for (let i = 0; i < 180; i++) assert.equal(budget.take(String(i)), true);
  assert.equal(budget.take("other"), false);
});
function ask(data, env, path = "/chat") {
  const body = JSON.stringify(data);
  return worker.fetch(
    new Request("https://example.org" + path, {
      method: "POST",
      body,
      headers: {
        "CF-Connecting-IP": "192.0.2.1",
        "content-type": "application/json",
        "content-length": String(Buffer.byteLength(body)),
      },
    }),
    env,
  );
}
test("rejects oversized prompts before inference", async () => {
  assert.equal((await ask({ prompt: "x".repeat(2501) }, {})).status, 400);
});
test("budget exhaustion blocks inference", async () => {
  const env = {
    CONTROL_TOKEN: "test-only",
    LIMIT: { limit: () => ({ success: true }) },
    BUDGET: { getByName: () => ({ take: () => false }) },
  };
  assert.equal((await ask({ prompt: "hello" }, env)).status, 429);
});
function inference(messages) {
  return {
    CONTROL_TOKEN: "test-only",
    LIMIT: { limit: () => ({ success: true }) },
    BUDGET: { getByName: () => ({ take: () => true }) },
    AI: {
      run: (_, input) => {
        messages.push(...input.messages);
        return { response: "violet" };
      },
    },
  };
}
test("original chat keeps prior turns and returns text and language", async () => {
  const messages = [];
  const res = await ask(
    {
      prompt: "Quelle couleur ?",
      language: "fr-FR",
      history: [{ prompt: "Couleur ?", response: "violet" }],
    },
    inference(messages),
    "/chat",
  );
  assert.deepEqual(await res.json(), { text: "violet", language: "fr-FR" });
  assert.deepEqual(messages.slice(1), [
    { role: "user", content: "Couleur ?" },
    { role: "assistant", content: "violet" },
    { role: "user", content: "Quelle couleur ?" },
  ]);
});
test("original editor sends the selection and instruction together", async () => {
  const messages = [];
  const res = await ask(
    { prompt: "A >>>blue<<< flower", instruction: "Use purple" },
    inference(messages),
    "/editor",
  );
  assert.equal((await res.json()).text, "violet");
  assert.equal(
    messages.at(-1).content,
    "Instruction: Use purple\nDocument: A >>>blue<<< flower",
  );
});
test("daily visitor limit, pause and resume preserve the shared count", () => {
  const budget = new Budget();
  const kv = new Map();
  kv.put = kv.set;
  budget.ctx = { storage: { kv } };
  for (let i = 0; i < 25; i++) assert.equal(budget.take("one"), true);
  assert.equal(budget.take("one"), false);
  budget.control("off");
  assert.equal(budget.take("two"), "paused");
  budget.control("on");
  assert.equal(budget.take("one"), false);
  assert.equal(budget.take("two"), true);
  assert.equal(kv.get("usage").count, 26);
});
test("retired endpoint and unauthenticated control cannot invoke AI", async () => {
  assert.equal((await ask({}, {}, "/ask")).status, 404);
  assert.equal(
    (await ask({}, { CONTROL_TOKEN: "test-only" }, "/control/off")).status,
    403,
  );
});
