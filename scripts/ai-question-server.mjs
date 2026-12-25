/**
 * Optional server-side LLM adapter for GATE DA AI Question Generation.
 * Keeps provider credentials strictly in server environment variables.
 *
 * Required env vars:
 *   LLM_API_URL   - Chat completions endpoint (OpenAI-compatible)
 *   LLM_API_KEY   - Provider API key (never exposed to browser)
 *   LLM_MODEL     - Model identifier (default: gpt-4o-mini)
 *   PORT          - Local port (default: 8787)
 */
import http from "node:http";

const PORT = Number(process.env.PORT || 8787);
const LLM_API_URL = process.env.LLM_API_URL || "";
const LLM_API_KEY = process.env.LLM_API_KEY || "";
const LLM_MODEL = process.env.LLM_MODEL || "gpt-4o-mini";

const MAX_BODY_BYTES = 65536;
const UPSTREAM_TIMEOUT_MS = 15000;
const RATE_WINDOW_MS = 60000;
const RATE_MAX_REQ = 20;
const rateBuckets = new Map();

function checkRateLimit(ip) {
  const now = Date.now();
  const bucket = rateBuckets.get(ip) ?? [];
  const recent = bucket.filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX_REQ) {
    rateBuckets.set(ip, recent);
    return false;
  }
  recent.push(now);
  rateBuckets.set(ip, recent);
  return true;
}

function validateRequestPayload(input) {
  if (!input || typeof input !== "object") return "Invalid JSON object.";
  if (typeof input.subject !== "string" || !input.subject.trim()) return "Missing subject.";
  if (typeof input.topic !== "string" || !input.topic.trim()) return "Missing topic.";
  if (!["MCQ", "MSQ", "NAT"].includes(input.type)) return "Invalid question type.";
  if (!["easy", "medium", "hard"].includes(input.difficulty)) return "Invalid difficulty.";
  if (![1, 3].includes(input.count)) return "Count must be 1 or 3.";
  if (!Array.isArray(input.reviewedNotes) || input.reviewedNotes.length === 0) {
    return "At least one reviewed note is required.";
  }
  return null;
}

const server = http.createServer(async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }
  if (req.method !== "POST" || req.url !== "/api/generate-question") {
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Not found" }));
    return;
  }

  const clientIp = req.socket?.remoteAddress || "local";
  if (!checkRateLimit(clientIp)) {
    res.writeHead(429, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Rate limit exceeded. Try again in a minute." }));
    return;
  }

  if (!LLM_API_URL || !LLM_API_KEY) {
    res.writeHead(503, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Server LLM endpoint is not configured." }));
    return;
  }

  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      res.writeHead(413, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Request body too large." }));
      return;
    }
    chunks.push(chunk);
  }

  let input;
  try {
    input = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    res.writeHead(400, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Malformed JSON body." }));
    return;
  }

  const validationErr = validateRequestPayload(input);
  if (validationErr) {
    res.writeHead(400, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: validationErr }));
    return;
  }

  const systemPrompt =
    "Generate original GATE DA practice questions strictly grounded in the provided reviewedNotes. Return JSON { questions: [...] }.";

  try {
    const upstream = await fetch(LLM_API_URL, {
      method: "POST",
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${LLM_API_KEY}`,
      },
      body: JSON.stringify({
        model: LLM_MODEL,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: JSON.stringify(input) },
        ],
      }),
    });

    if (!upstream.ok) {
      res.writeHead(502, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: `Upstream HTTP ${upstream.status}` }));
      return;
    }
    const data = await upstream.json();
    const content = data?.choices?.[0]?.message?.content;
    const parsed = typeof content === "string" ? JSON.parse(content) : null;
    if (!parsed || !Array.isArray(parsed.questions)) {
      res.writeHead(502, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Upstream returned invalid question payload." }));
      return;
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(parsed));
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === "TimeoutError";
    res.writeHead(isTimeout ? 504 : 502, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        error: isTimeout ? "Upstream LLM request timed out." : "Upstream LLM call failed.",
      }),
    );
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Optional AI Question Adapter listening on http://127.0.0.1:${PORT}/api/generate-question`);
});
