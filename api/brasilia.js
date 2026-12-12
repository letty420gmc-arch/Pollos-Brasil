"use strict";
/* Brasil-IA: tool-calling ordering assistant. POST { messages, state, channel } → NDJSON event stream. */
const { TOOL_DEFS, Session, isYes } = require("./_tools.js");
const { STATIC, liveContext } = require("./_prompt.js");

const MAX_ROUNDS = 6;
const hits = new Map(); // best-effort per-instance rate limit
function limited(ip) {
  const now = Date.now(), win = 60000;
  const arr = (hits.get(ip) || []).filter((t) => now - t < win);
  arr.push(now); hits.set(ip, arr);
  if (hits.size > 5000) hits.clear();
  return arr.length > 15;
}
function provider() {
  const f = (process.env.BRASILIA_PROVIDER || "").toLowerCase();
  if (f === "anthropic" && process.env.ANTHROPIC_API_KEY) return "anthropic";
  if (f === "nvidia" && process.env.NVIDIA_API_KEY) return "nvidia";
  if (f) return null;
  if (process.env.NVIDIA_API_KEY) return "nvidia";
  if (process.env.ANTHROPIC_API_KEY) return "anthropic";
  return null;
}
function cleanMessages(m) {
  return (Array.isArray(m) ? m : []).filter((x) => x && (x.role === "user" || x.role === "assistant") && typeof x.content === "string" && x.content.trim())
    .slice(-16).map((x) => ({ role: x.role, content: x.content.slice(0, 1200) }))
    .filter((x, i, a) => !(i === 0 && x.role === "assistant") || a.length === 1);
}

async function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") { try { return JSON.parse(req.body); } catch (e) { return {}; } }
  const chunks = []; for await (const c of req) chunks.push(c);
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"); } catch (e) { return {}; }
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") { res.statusCode = 405; res.setHeader("allow", "POST"); return res.end(JSON.stringify({ error: "method_not_allowed" })); }
  const prov = provider();
  if (!prov) { res.statusCode = 503; res.setHeader("content-type", "application/json"); return res.end(JSON.stringify({ error: "not_configured" })); }
  const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "?").split(",")[0].trim();
  if (limited(ip)) { res.statusCode = 429; return res.end(JSON.stringify({ error: "rate_limited" })); }

  const body = await readBody(req);
  const channel = body.channel === "voice" ? "voice" : "text";
  let messages = cleanMessages(body.messages);
  if (!messages.length || messages[messages.length - 1].role !== "user") { res.statusCode = 400; return res.end(JSON.stringify({ error: "bad_request" })); }
  while (messages.length && messages[0].role !== "user") messages.shift();

  res.statusCode = 200;
  res.setHeader("content-type", "application/x-ndjson; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.setHeader("x-accel-buffering", "no");
  const write = (ev) => res.write(JSON.stringify(ev) + "\n");

  const s = new Session(body.state);
  let flushed = 0;
  const flush = () => { while (flushed < s.events.length) write(s.events[flushed++]); };

  // Guard 1: confirmation enforced by the server.
  const newest = messages[messages.length - 1].content;
  s.newestIsYes = isYes(newest);
  const extra = {};
  if (s.tokenAtStart && s.newestIsYes) {
    const r = s.t_place_order({ token: s.tokenAtStart }, { serverConfirmed: true });
    if (r.placed || r.already_placed) extra.placedNow = r.id; else extra.placeError = r.note;
    flush();
  }

  let lastText = "";
  const sendText = (t) => { if (!t) return; lastText += t; write({ type: "text", text: t }); };
  const between = () => { if (lastText && /[.!?…)]\s*$/.test(lastText.trim().slice(-2)) ) { write({ type: "text", text: "\n\n" }); lastText = ""; } };

  try {
    if (prov === "anthropic") await runAnthropic();
    else await runNvidia();
  } catch (e) {
    console.log(JSON.stringify({ evt: "brasilia_error", msg: String(e && e.message).slice(0, 200) }));
    write({ type: "error", kind: "upstream" });
  }
  flush();
  write({ type: "state", state: s.st });
  res.end();

  async function runAnthropic() {
    const Anthropic = require("@anthropic-ai/sdk");
    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
    const model = channel === "voice" ? process.env.BRASILIA_VOICE_MODEL || "claude-haiku-5-5" : process.env.BRASILIA_MODEL || "claude-sonnet-5-5";
    const tools = TOOL_DEFS.map((t) => ({ name: t.name, description: t.description, input_schema: t.input_schema }));
    const msgs = messages.map((m) => ({ role: m.role, content: m.content }));
    for (let round = 0; round < MAX_ROUNDS; round++) {
      if (round) between();
      const stream = client.messages.stream({
        model, max_tokens: channel === "voice" ? 300 : 700, tools,
        system: [{ type: "text", text: STATIC, cache_control: { type: "ephemeral" } }, { type: "text", text: `Canal: ${channel}\n` + liveContext(s.st, extra) }],
        messages: msgs,
      });
      stream.on("text", (t) => sendText(t));
      const final = await stream.finalMessage();
      msgs.push({ role: "assistant", content: final.content });
      const uses = final.content.filter((b) => b.type === "tool_use");
      if (final.stop_reason !== "tool_use" || !uses.length) break;
      const results = uses.map((u) => ({ type: "tool_result", tool_use_id: u.id, content: JSON.stringify(s.run(u.name, u.input)) }));
      flush();
      msgs.push({ role: "user", content: results });
      if (s.st.stage === "awaiting_confirmation" && uses.some((u) => u.name === "prepare_order")) extra.readbackShown = true;
    }
  }

  async function runNvidia() {
    const OpenAI = require("openai");
    const client = new OpenAI({ apiKey: process.env.NVIDIA_API_KEY, baseURL: "https://integrate.api.nvidia.com/v1" });
    const model = process.env.BRASILIA_NVIDIA_MODEL || "nvidia/llama-3.3-nemotron-super-49b-v1";
    const tools = TOOL_DEFS.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.input_schema } }));
    const msgs = [{ role: "system", content: STATIC + "\n\nCanal: " + channel + "\n" + liveContext(s.st, extra) }, ...messages];
    for (let round = 0; round < MAX_ROUNDS; round++) {
      if (round) between();
      const stream = await client.chat.completions.create({ model, messages: msgs, tools, stream: true, temperature: 0.3, max_tokens: 700 });
      const calls = []; let text = "";
      for await (const chunk of stream) {
        const d = chunk.choices && chunk.choices[0] && chunk.choices[0].delta; if (!d) continue;
        if (d.content) { text += d.content; sendText(d.content); }
        for (const tc of d.tool_calls || []) {
          const c = (calls[tc.index] = calls[tc.index] || { id: "", name: "", args: "" });
          if (tc.id) c.id = tc.id; if (tc.function?.name) c.name += tc.function.name; if (tc.function?.arguments) c.args += tc.function.arguments;
        }
      }
      const real = calls.filter(Boolean);
      msgs.push({ role: "assistant", content: text || null, tool_calls: real.length ? real.map((c) => ({ id: c.id, type: "function", function: { name: c.name, arguments: c.args || "{}" } })) : undefined });
      if (!real.length) break;
      for (const c of real) {
        let input = {}; try { input = JSON.parse(c.args || "{}"); } catch (e) {}
        msgs.push({ role: "tool", tool_call_id: c.id, content: JSON.stringify(s.run(c.name, input)) });
      }
      flush();
    }
  }
};
