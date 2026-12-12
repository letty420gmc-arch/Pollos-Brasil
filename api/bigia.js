/* BigIA · tool-calling ordering assistant. POST { messages, state, channel } → NDJSON event stream. */
"use strict";
const Tools = require("./_tools.js");
const { STATIC, live } = require("./_prompt.js");
const backend = require("./_backend.js");

const MAX_ROUNDS = 6;
let clock = () => new Date(); // replaceable in tests
const hits = new Map();
function rateLimited(ip) {
  const now = Date.now(), arr = (hits.get(ip) || []).filter((t) => now - t < 60000);
  arr.push(now); hits.set(ip, arr);
  if (hits.size > 5000) hits.clear();
  return arr.length > 15;
}

const YES = /^(s[ií]+|si+p*|sip|dale+|ok+|okey|okay|listo|confirm[oa]r?|confirmado|de una|claro|perfecto|va|vamos|hacelo|mand[aá]lo|enviar?lo|yes|sure|go ahead|correcto|eso|as[ií] est[aá] bien|todo bien|sí,? confirmar)\b/i;
const NOT = /\b(no|pero|cambi|quit|sac[aá]|agreg|sum[aá]|añad|esper|mejor|aunque|wait|but|change|remove|add)/i;
function isYes(t) { t = String(t || "").trim().toLowerCase().replace(/[!.¡¿?👍✅🙌]/g, "").trim(); return t.length > 0 && t.length <= 60 && YES.test(t) && !NOT.test(t); }

function cleanMessages(msgs) {
  const out = [];
  for (const m of (Array.isArray(msgs) ? msgs : []).slice(-16)) {
    if (!m || (m.role !== "user" && m.role !== "assistant") || typeof m.content !== "string" || !m.content.trim()) continue;
    const c = m.content.slice(0, 1200);
    if (out.length && out[out.length - 1].role === m.role) out[out.length - 1].content += "\n" + c; else out.push({ role: m.role, content: c });
  }
  while (out.length && out[0].role !== "user") out.shift();
  return out;
}

function provider() {
  const forced = (process.env.BIGIA_PROVIDER || "").toLowerCase();
  if (forced === "nvidia" && process.env.NVIDIA_API_KEY) return "nvidia";
  if (forced === "anthropic" && process.env.ANTHROPIC_API_KEY) return "anthropic";
  if (forced) return null;
  if (process.env.NVIDIA_API_KEY) return "nvidia";
  if (process.env.ANTHROPIC_API_KEY) return "anthropic";
  return null;
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "method_not_allowed" }); }
  const prov = provider();
  if (!prov) return res.status(503).json({ error: "not_configured" });
  const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "?").split(",")[0].trim();
  if (rateLimited(ip)) return res.status(429).json({ error: "rate_limited" });

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = {}; } }
  body = body || {};
  const messages = cleanMessages(body.messages);
  if (!messages.length) return res.status(400).json({ error: "no_messages" });
  const channel = body.channel === "voice" ? "voice" : "text";

  res.writeHead(200, { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" });
  let acc = "";
  const write = (ev) => { try { res.write(JSON.stringify(ev) + "\n"); } catch {} };
  const emit = (ev) => write(ev);
  const text = (t) => { if (!t) return; acc += t; write({ type: "text", text: t }); };
  const ctx = Tools.makeCtx({ state: body.state, backend, emit, now: clock });
  const tokenAtStart = ctx.state.stage === "awaiting_confirmation" ? ctx.state.token : null;
  const lastUser = messages[messages.length - 1].role === "user" ? messages[messages.length - 1].content : "";
  const yes = !!tokenAtStart && isYes(lastUser);
  let placedThisTurn = false;

  try {
    // Guard 1: the server places a confirmed order itself, before the model runs.
    if (yes) {
      ctx.allowPlace = true;
      const r = await Tools.run(ctx, "place_order", { token: tokenAtStart });
      placedThisTurn = !!r.ok;
      if (!r.ok) messages.push({ role: "assistant", content: "(sistema) No se pudo registrar: " + (r.explain || r.error) }, { role: "user", content: lastUser });
    }
    // Model may only call place_order when the newest message is a yes and the token is unchanged.
    ctx.allowPlace = yes && ctx.state.token === tokenAtStart;
    const round = { n: 0 };
    const sep = () => { if (acc && /[.!?…)]\s*$/.test(acc)) text("\n\n"); };
    if (prov === "anthropic") await runAnthropic(ctx, messages, channel, text, sep, round, () => placedThisTurn);
    else await runNvidia(ctx, messages, channel, text, sep, round, () => placedThisTurn);
    if (!acc.trim()) text(ctx.state.stage === "placed" ? "¡Listo! Tocá el botón verde para enviarlo por WhatsApp 🧡" : "¿Te ayudo con algo más?");
  } catch (e) {
    console.error(JSON.stringify({ evt: "bigia_error", provider: prov, msg: e.message, status: e.status }));
    write({ type: "error", kind: e.status === 429 ? "rate" : "upstream" });
  }
  write({ type: "state", state: ctx.state });
  res.end();
};

async function runAnthropic(ctx, messages, channel, text, sep, round, placed) {
  const Anthropic = require("@anthropic-ai/sdk");
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const model = channel === "voice" ? (process.env.BIGIA_VOICE_MODEL || "claude-haiku-5-5") : (process.env.BIGIA_MODEL || "claude-sonnet-5-5");
  const tools = Tools.anthropicTools();
  const msgs = messages.map((m) => ({ role: m.role, content: m.content }));
  for (; round.n < MAX_ROUNDS; round.n++) {
    if (round.n) sep();
    const stream = client.messages.stream({
      model, max_tokens: channel === "voice" ? 300 : 700, tools,
      system: [{ type: "text", text: STATIC, cache_control: { type: "ephemeral" } }, { type: "text", text: live(ctx.state, { channel, now: clock(), placedThisTurn: placed() }) }],
      messages: msgs,
    });
    stream.on("text", (t) => text(t));
    const final = await stream.finalMessage();
    const uses = final.content.filter((b) => b.type === "tool_use");
    if (final.stop_reason !== "tool_use" || !uses.length) return;
    msgs.push({ role: "assistant", content: final.content });
    const results = [];
    for (const u of uses) {
      const out = await Tools.run(ctx, u.name, u.input);
      results.push({ type: "tool_result", tool_use_id: u.id, content: JSON.stringify(out).slice(0, 8000) });
      if (u.name === "prepare_order" && out.ready) { msgs.push({ role: "user", content: results }); sep(); return finishAfterReadback(text); }
    }
    msgs.push({ role: "user", content: results });
  }
}

async function runNvidia(ctx, messages, channel, text, sep, round, placed) {
  const OpenAI = require("openai");
  const client = new OpenAI({ apiKey: process.env.NVIDIA_API_KEY, baseURL: "https://integrate.api.nvidia.com/v1" });
  const model = process.env.BIGIA_NVIDIA_MODEL || "nvidia/nemotron-3-ultra-550b-a55b";
  const tools = Tools.openaiTools();
  const msgs = messages.map((m) => ({ role: m.role, content: m.content }));
  for (; round.n < MAX_ROUNDS; round.n++) {
    if (round.n) sep();
    const stream = await client.chat.completions.create({
      model, stream: true, tools, temperature: 0.4, max_tokens: channel === "voice" ? 300 : 700,
      messages: [{ role: "system", content: STATIC + "\n\nCONTEXTO EN VIVO\n" + live(ctx.state, { channel, now: clock(), placedThisTurn: placed() }) }, ...msgs],
    });
    const calls = []; let content = "";
    for await (const chunk of stream) {
      const d = chunk.choices && chunk.choices[0] && chunk.choices[0].delta; if (!d) continue;
      if (d.content) { content += d.content; text(d.content); }
      for (const tc of d.tool_calls || []) {
        const c = (calls[tc.index] = calls[tc.index] || { id: "", name: "", args: "" });
        if (tc.id) c.id = tc.id;
        if (tc.function && tc.function.name) c.name += tc.function.name;
        if (tc.function && tc.function.arguments) c.args += tc.function.arguments;
      }
    }
    const real = calls.filter(Boolean).filter((c) => c.name);
    if (!real.length) return;
    real.forEach((c, i) => (c.id = c.id || "call_" + round.n + "_" + i));
    msgs.push({ role: "assistant", content: content || null, tool_calls: real.map((c) => ({ id: c.id, type: "function", function: { name: c.name, arguments: c.args || "{}" } })) });
    for (const c of real) {
      let args = {}; try { args = JSON.parse(c.args || "{}"); } catch {}
      const out = await Tools.run(ctx, c.name, args);
      msgs.push({ role: "tool", tool_call_id: c.id, content: JSON.stringify(out).slice(0, 8000) });
      if (c.name === "prepare_order" && out.ready) { sep(); return finishAfterReadback(text); }
    }
  }
}
// After a read-back the turn ends: the customer must answer before anything is placed.
function finishAfterReadback(text) { text("¿Confirmamos así? 🍔"); }

module.exports.isYes = isYes;
module.exports._setClock = (fn) => { clock = fn; };
module.exports.cleanMessages = cleanMessages;
