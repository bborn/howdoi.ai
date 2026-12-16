import { readFileSync } from "node:fs";
import { homedir } from "node:os";
const action = process.argv[2];
if (!["on", "off", "status"].includes(action))
  throw Error("Use on, off or status");
const token = readFileSync(
  homedir() + "/.config/howdoi.ai/control",
  "utf8",
).trim();
const response = await fetch("https://howdoi.ai/control/" + action, {
  method: "POST",
  redirect: "error",
  headers: { Authorization: "Bearer " + token },
});
if (!response.ok) throw Error("Control failed: " + response.status);
console.log((await response.json()).enabled ? "AI enabled" : "AI paused");
