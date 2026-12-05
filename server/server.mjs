// HAQSETU backend: serves the app AND is the only place the Anthropic key lives.
//   ANTHROPIC_API_KEY=sk-ant-...  node server/server.mjs      -> http://localhost:8787
// The browser never sees the key. The endpoint is deliberately narrow (it only does the
// fixed "extract crop-loss report" task) so it cannot be used as an open Claude proxy.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT || 8787);
const MODEL = process.env.HAQSETU_MODEL || 'claude-sonnet-5-5';
const API_BASE = process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com';
const MAX_TEXT = 800;
const RATE_PER_MIN = 20;

const PERILS = ['rain_after_harvest', 'hail', 'water_logging', 'landslide_cloudburst', 'natural_fire', 'wild_animal', 'drought', 'not_sure'];
const DATE_REFS = ['today', 'yesterday', 'two_days_ago', 'earlier_or_unclear'];
const CONFIDENCE = ['high', 'medium', 'low'];

const TOOL = {
    name: 'extract_crop_loss_report',
    description:
        "Extract the peril (cause of crop damage), a rough date reference, and your confidence from a farmer's free-text description. Never invent information not implied by the text; if genuinely unclear use peril \"not_sure\" and confidence \"low\".",
    input_schema: {
        type: 'object',
        properties: {
            peril: { type: 'string', enum: PERILS },
            dateReference: { type: 'string', enum: DATE_REFS },
            confidence: { type: 'string', enum: CONFIDENCE },
            modelSummary: { type: 'string', description: 'One sentence restating what you understood, in the farmer\'s language.' },
        },
        required: ['peril', 'dateReference', 'confidence', 'modelSummary'],
    },
};
const SYSTEM =
    'You help a rural crop-insurance helpline understand what a farmer said happened to their crop. ' +
    'The farmer may write in Hindi, Odia, or English, often mixed, and may be terse. Extract only what the text supports. ' +
    'Never guess a peril the text does not support: use "not_sure" and low confidence instead. You decide nothing about coverage.';

const hits = new Map();
function limited(ip) {
    const now = Date.now();
    const arr = (hits.get(ip) || []).filter((t) => now - t < 60_000);
    arr.push(now);
    hits.set(ip, arr);
    return arr.length > RATE_PER_MIN;
}

function send(res, code, body, type = 'application/json') {
    res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
    res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

async function readJson(req) {
    let size = 0;
    const chunks = [];
    for await (const c of req) {
        size += c.length;
        if (size > 8_000) throw new Error('Request too large');
        chunks.push(c);
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

async function extract(req, res) {
    if (limited(req.socket.remoteAddress || 'x')) return send(res, 429, { error: 'Too many requests, wait a minute.' });
    const key = process.env.ANTHROPIC_API_KEY;
    if (!key) return send(res, 503, { error: 'AI backend has no ANTHROPIC_API_KEY configured.' });
    let text;
    try {
        text = String((await readJson(req)).text ?? '').trim();
    } catch (e) {
        return send(res, 400, { error: e.message || 'Bad request' });
    }
    if (!text) return send(res, 400, { error: 'No text to extract from.' });
    if (text.length > MAX_TEXT) return send(res, 400, { error: `Text too long (max ${MAX_TEXT} characters).` });

    let upstream;
    try {
        upstream = await fetch(`${API_BASE}/v1/messages`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
            body: JSON.stringify({
                model: MODEL,
                max_tokens: 400,
                system: SYSTEM,
                tools: [TOOL],
                tool_choice: { type: 'tool', name: TOOL.name },
                messages: [{ role: 'user', content: text }],
            }),
            signal: AbortSignal.timeout(20_000),
        });
    } catch (e) {
        return send(res, 502, { error: 'Could not reach the model: ' + (e.name === 'TimeoutError' ? 'timed out' : e.message) });
    }
    if (!upstream.ok) return send(res, 502, { error: `Model call failed (HTTP ${upstream.status}).` });
    const data = await upstream.json();
    const block = (data.content || []).find((b) => b.type === 'tool_use');
    const out = block && block.input;
    // Validate: a malformed model answer is an ERROR, never silently turned into "not_sure".
    if (!out || !PERILS.includes(out.peril) || !DATE_REFS.includes(out.dateReference) || !CONFIDENCE.includes(out.confidence)) {
        return send(res, 502, { error: 'Model returned an unusable extraction. Try rephrasing.' });
    }
    return send(res, 200, {
        peril: out.peril,
        dateReference: out.dateReference,
        confidence: out.confidence,
        modelSummary: String(out.modelSummary || '').slice(0, 300),
    });
}

// Rainfall: proxies Open-Meteo (free public API, no key). Only fixed query shape, coordinates validated.
async function weather(req, res) {
    const u = new URL(req.url, 'http://x');
    const lat = Number(u.searchParams.get('lat')), lon = Number(u.searchParams.get('lon'));
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < 5 || lat > 40 || lon < 65 || lon > 100) return send(res, 400, { error: 'lat/lon must be inside India' });
    try {
        const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=precipitation_sum&past_days=6&forecast_days=1&timezone=Asia%2FKolkata`, { signal: AbortSignal.timeout(8000) });
        if (!r.ok) return send(res, 502, { error: `Open-Meteo HTTP ${r.status}` });
        return send(res, 200, await r.json());
    } catch (e) {
        return send(res, 502, { error: 'Could not reach Open-Meteo: ' + e.message });
    }
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
function serveStatic(req, res) {
    const dist = path.join(ROOT, 'dist', 'index.html');
    const file = fs.existsSync(dist) ? dist : path.join(ROOT, 'index.html');
    const url = new URL(req.url, 'http://x').pathname;
    if (url !== '/' && url !== '/index.html') return send(res, 404, 'Not found', 'text/plain');
    // Mark pages served by this server, so the app calls /api/* only here and never on a static host.
    const html = fs.readFileSync(file, 'utf8').replace('<head>', '<head>\n<meta name="haqsetu-server" content="1" />');
    send(res, 200, html, TYPES['.html']);
}

export const server = http.createServer((req, res) => {
    const p = new URL(req.url, 'http://x').pathname;
    if (req.method === 'GET' && p === '/api/weather') return void weather(req, res).catch((e) => send(res, 500, { error: e.message }));
    if (req.method === 'POST' && p === '/api/extract') return void extract(req, res).catch((e) => send(res, 500, { error: e.message }));
    if (req.method === 'GET' && p === '/api/health') return send(res, 200, { ok: true, aiConfigured: !!process.env.ANTHROPIC_API_KEY });
    if (req.method === 'GET') return serveStatic(req, res);
    send(res, 405, { error: 'Method not allowed' });
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    server.listen(PORT, () => console.log(`HAQSETU on http://localhost:${PORT}  (AI ${process.env.ANTHROPIC_API_KEY ? 'configured' : 'NOT configured: set ANTHROPIC_API_KEY'})`));
}
