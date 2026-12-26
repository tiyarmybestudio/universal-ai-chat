import assert from "node:assert/strict";
import { test } from "node:test";
import { deflateRawSync } from "node:zlib";
import { unzip, xmlText } from "../lib/files";
import { keyWindow, LIMITS, takeMessage } from "../lib/limits";
import { candidates, PROVIDERS } from "../lib/providers";
import { allow } from "../lib/ratelimit";
import { POST as chatRoute } from "../app/api/chat/route";
import { classify } from "../lib/errors";
import { safeBaseUrl } from "../lib/safe-url";
import type { ValidateEvent } from "../lib/types";
import { validate } from "../lib/validate";

const KEY = "sk-ant-test-0000000000";
const signal = new AbortController().signal;
const mock = (fn: (url: string, init: RequestInit) => Response) => { globalThis.fetch = (async (u: any, i: any) => fn(String(u), i)) as typeof fetch; };

test("key goes to one provider unless user allows more", () => {
  assert.deepEqual(candidates("sk-ant-x", false), ["anthropic"]);
  assert.throws(() => candidates("sk-abc", false));
  assert.deepEqual(candidates("sk-abc", true), ["openai", "deepseek"]);
});

test("errors are distinguished and redacted", () => {
  assert.equal(classify(401, "", KEY).code, "invalid_key");
  assert.equal(classify(400, '{"error":{"message":"API key not valid"}}', KEY).code, "invalid_key");
  assert.equal(classify(429, '{"error":{"code":"insufficient_quota"}}', KEY).code, "quota");
  assert.equal(classify(429, "slow down", KEY).code, "rate_limit");
  assert.equal(classify(402, "", KEY).code, "billing");
  assert.ok(!classify(500, `boom ${KEY} sk-ab***cd`, KEY).message.includes("sk-"));
});

test("SSRF targets are rejected", async () => {
  for (const u of ["http://example.com", "https://127.0.0.1", "https://[::1]/v1", "https://[::ffff:10.0.0.1]", "https://169.254.169.254"])
    await assert.rejects(safeBaseUrl(u), Error, u);
});

test("validation runs every step against provider responses", async () => {
  mock((url, init) => {
    assert.equal((init.headers as any)["x-api-key"], KEY);
    return url.includes("/models")
      ? Response.json({ data: [{ id: "claude-x", display_name: "Claude X" }] })
      : Response.json({ content: [{ type: "text", text: "OK" }] });
  });
  const events: ValidateEvent[] = [];
  await validate({ key: KEY, provider: "auto" }, (e) => events.push(e), signal);
  assert.equal(events.filter((e) => "status" in e && e.status === "ok").length, 5);
  assert.ok(events.some((e) => "result" in e && e.result.model === "claude-x"));
});

test("bad key never shows a green provider, quota fails at test", async () => {
  const run = async () => { const ev: any[] = []; await validate({ key: KEY, provider: "auto" }, (e) => ev.push(e), signal); return ev; };
  mock(() => new Response("", { status: 401 }));
  let ev = await run();
  assert.ok(ev.some((e) => e.step === "provider" && e.status === "fail"));
  assert.ok(!ev.some((e) => e.status === "ok"));
  mock((url) => url.includes("/models") ? Response.json({ data: [{ id: "m" }] }) : new Response("insufficient_quota", { status: 429 }));
  ev = await run();
  assert.ok(ev.some((e) => e.step === "test" && e.status === "fail"));
  assert.ok(!ev.some((e) => e.result));
});

test("chat proxy uses each provider's format and normalizes the stream", async () => {
  const cases = [
    ["openai", "api.openai.com/v1/chat/completions", "messages", { choices: [{ delta: { content: "hai" } }] }],
    ["anthropic", "api.anthropic.com/v1/messages", "max_tokens", { type: "content_block_delta", delta: { type: "text_delta", text: "hai" } }],
    ["gemini", "models/m:streamGenerateContent?alt=sse", "contents", { candidates: [{ content: { parts: [{ text: "hai" }] } }] }],
  ] as const;
  for (const [provider, path, field, chunk] of cases) {
    mock((url, init) => {
      assert.ok(url.includes(path), url);
      assert.ok(!url.includes(KEY));
      assert.ok(field in JSON.parse(String(init.body)));
      return new Response(`data: ${JSON.stringify(chunk)}\r\n\r\n`, { headers: { "content-type": "text/event-stream" } });
    });
    const res = await chatRoute(new Request("http://x/api/chat", { method: "POST", headers: { "x-api-key": KEY },
      body: JSON.stringify({ provider, model: "m", messages: [{ role: "user", content: "halo" }] }) }));
    assert.equal(await res.text(), 'data: {"t":"hai"}\n\ndata: {"done":true}\n\n');
  }
});

test("usage window and message limit", () => {
  const h = 3_600_000;
  assert.ok(keyWindow(undefined, 0).allowed);
  assert.ok(!keyWindow(0, 6 * h).allowed);
  assert.ok(keyWindow(0, 25 * h).allowed);
  let times: number[] = [];
  for (let i = 0; i < LIMITS.messagesPerHour; i++) times = takeMessage(times, i).times;
  assert.ok(!takeMessage(times, 1000).ok);
  assert.ok(takeMessage(times, h + 100).ok);
  assert.ok(allow("x", 1, 0) && !allow("x", 1, 1) && allow("x", 1, 61_000));
});

test("attachments use each provider's format", () => {
  const o = { model: "m", stream: false, messages: [{ role: "user" as const, content: "lihat", attachments: [{ name: "a.jpg", mime: "image/jpeg", data: "QQ==" }] }] };
  const body = (id: string) => JSON.stringify(PROVIDERS.find((p) => p.id === id)!.body(o));
  assert.match(body("openai"), /"image_url"/);
  assert.match(body("anthropic"), /"media_type":"image\/jpeg"/);
  assert.match(body("gemini"), /"inlineData"/);
});

test("office text extraction reads a real zip", async () => {
  const xml = "<w:document><w:p><w:t>Halo &amp; dunia</w:t></w:p></w:document>";
  const data = deflateRawSync(xml), name = Buffer.from("word/document.xml");
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(name.length, 26);
  const central = Buffer.alloc(46); central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(8, 10); central.writeUInt32LE(data.length, 20); central.writeUInt16LE(name.length, 28);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 10); end.writeUInt32LE(30 + name.length + data.length, 16);
  const [[, out]] = await unzip(new Uint8Array(Buffer.concat([local, name, data, central, name, end])), /document/);
  assert.equal(xmlText(out).trim(), "Halo & dunia");
});
