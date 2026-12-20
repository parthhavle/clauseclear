import { FALLBACK, LIVE_MODEL, LIVE_SYS, normalizeLang, PRIMARY, retrySecs, SCHEMA, SYS } from '../src/services/auditSpec';

interface AssetsBinding {
  fetch(request: Request): Promise<Response>;
}

export interface Env {
  GEMINI_API_KEY?: string;
  ASSETS: AssetsBinding;
}

type InlinePart = { inlineData: { mimeType: string; data: string } };
type TextPart = { text: string };
type ContentPart = InlinePart | TextPart;

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
const MAX_BODY_BYTES = 15 * 1024 * 1024;
const MAX_PARTS = 24;
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

function validateParts(input: unknown): ContentPart[] | null {
  if (!Array.isArray(input) || input.length === 0 || input.length > MAX_PARTS) return null;
  const out: ContentPart[] = [];
  for (const item of input) {
    if (!item || typeof item !== 'object') return null;
    const p = item as Record<string, unknown>;
    if (typeof p.text === 'string') {
      if (p.text.length > 200) return null;
      out.push({ text: p.text });
      continue;
    }
    const inline = p.inlineData as Record<string, unknown> | undefined;
    if (
      inline &&
      typeof inline.mimeType === 'string' &&
      ALLOWED_MIMES.has(inline.mimeType) &&
      typeof inline.data === 'string' &&
      inline.data.length > 0
    ) {
      out.push({ inlineData: { mimeType: inline.mimeType, data: inline.data } });
      continue;
    }
    return null;
  }
  return out;
}

async function callGenerateContent(apiKey: string, model: string, parts: ContentPart[], lang: string) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYS(lang) }] },
      contents: [{ role: 'user', parts }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseJsonSchema: SCHEMA,
        thinkingConfig: { thinkingLevel: 'MEDIUM' },
      },
    }),
  });
  return res;
}

async function handleAudit(request: Request, env: Env): Promise<Response> {
  if (!env.GEMINI_API_KEY) {
    return json({ error: 'MISSING_KEY', message: 'Server GEMINI_API_KEY is not configured.' }, 503);
  }
  const declaredLen = Number(request.headers.get('content-length') ?? 0);
  if (declaredLen > MAX_BODY_BYTES) {
    return json({ error: 'PAYLOAD_TOO_LARGE', message: 'Uploaded pages exceed the 15 MB limit.' }, 413);
  }
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) {
    return json({ error: 'PAYLOAD_TOO_LARGE', message: 'Uploaded pages exceed the 15 MB limit.' }, 413);
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return json({ error: 'BAD_REQUEST', message: 'Invalid JSON body.' }, 400);
  }

  const parts = validateParts(body.parts);
  if (!parts) {
    return json({ error: 'BAD_REQUEST', message: 'Invalid document parts.' }, 400);
  }
  const lang = normalizeLang(body.lang);

  let lastMsg = '';
  for (const [i, model] of [PRIMARY, PRIMARY, FALLBACK].entries()) {
    if (i === 1) await sleep(2500);
    const res = await callGenerateContent(env.GEMINI_API_KEY, model, parts, lang);
    if (res.status === 429) {
      lastMsg = await res.text();
      continue;
    }
    if (!res.ok) {
      const errText = await res.text();
      let message = `Upstream error (${res.status})`;
      try {
        const parsed = JSON.parse(errText) as { error?: { message?: string } };
        if (parsed.error?.message) message = parsed.error.message;
      } catch { /* keep generic message */ }
      return json({ error: 'UPSTREAM_ERROR', message }, res.status >= 400 && res.status < 600 ? res.status : 502);
    }
    const payload = await res.json() as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = payload.candidates?.[0]?.content?.parts?.[0]?.text ?? '{}';
    try {
      return json(JSON.parse(text), 200);
    } catch {
      return json({ error: 'BAD_MODEL_OUTPUT', message: 'Model did not return valid JSON.' }, 502);
    }
  }

  return json({ error: 'RATE_LIMITED', retryAfter: retrySecs(lastMsg) }, 429);
}

async function handleLiveToken(request: Request, env: Env): Promise<Response> {
  if (!env.GEMINI_API_KEY) {
    return json({ error: 'MISSING_KEY', message: 'Server GEMINI_API_KEY is not configured.' }, 503);
  }
  let langName = 'English';
  try {
    const body = await request.json() as Record<string, unknown>;
    langName = normalizeLang(body.langName);
  } catch { /* default to English */ }

  const now = Date.now();
  const res = await fetch('https://generativelanguage.googleapis.com/v1alpha/auth_tokens', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': env.GEMINI_API_KEY,
    },
    body: JSON.stringify({
      uses: 1,
      expireTime: new Date(now + 15 * 60 * 1000).toISOString(),
      newSessionExpireTime: new Date(now + 2 * 60 * 1000).toISOString(),
      bidiGenerateContentSetup: {
        model: LIVE_MODEL,
        generationConfig: { responseModalities: ['AUDIO'] },
        systemInstruction: { parts: [{ text: LIVE_SYS(langName) }] },
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    let message = `Could not create live session token (${res.status})`;
    try {
      const parsed = JSON.parse(errText) as { error?: { message?: string } };
      if (parsed.error?.message) message = parsed.error.message;
    } catch { /* keep generic message */ }
    return json({ error: 'TOKEN_ERROR', message }, res.status === 429 ? 429 : 502);
  }

  const data = await res.json() as { name?: string };
  if (!data.name) {
    return json({ error: 'TOKEN_ERROR', message: 'Gemini did not return a token.' }, 502);
  }
  return json({ token: data.name }, 200);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);

    if (pathname === '/api/config') {
      if (request.method !== 'GET') return json({ error: 'METHOD_NOT_ALLOWED' }, 405);
      return json({ hasServerKey: Boolean(env.GEMINI_API_KEY) });
    }
    if (pathname === '/api/audit') {
      if (request.method !== 'POST') return json({ error: 'METHOD_NOT_ALLOWED' }, 405);
      return handleAudit(request, env);
    }
    if (pathname === '/api/live-token') {
      if (request.method !== 'POST') return json({ error: 'METHOD_NOT_ALLOWED' }, 405);
      return handleLiveToken(request, env);
    }
    if (pathname.startsWith('/api/')) {
      return json({ error: 'NOT_FOUND' }, 404);
    }

    return env.ASSETS.fetch(request);
  },
};
