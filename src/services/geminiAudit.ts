import { GoogleGenAI, type GenerateContentConfig } from '@google/genai';
import type { AuditResult } from '../types';
import { sha256, toInlinePart } from '../utils/imageCompress';
import { FALLBACK, PRIMARY, retrySecs, SCHEMA, SYS } from './auditSpec';

export { PRIMARY, FALLBACK };
export const getKey = () => sessionStorage.getItem('clauseclear_key') || import.meta.env.VITE_GEMINI_API_KEY || '';

export class RateLimitError extends Error { constructor(public retryAfter: number) { super('Rate limited'); } }
export class MissingKeyError extends Error { constructor() { super('No API key set'); } }

const is429 = (e: unknown) => /429|RESOURCE_EXHAUSTED/i.test(String((e as Error)?.message)) || (e as { status?: number })?.status === 429;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

async function runDirect(model: string, parts: unknown[], lang: string, level: 'MEDIUM' | 'MINIMAL'): Promise<AuditResult> {
  const ai = new GoogleGenAI({ apiKey: getKey() });
  // Gemini 4: thinking_level only. No thinking_budget, temperature, top_p/top_k, cached_content or search grounding.
  const config = {
    systemInstruction: SYS(lang), responseMimeType: 'application/json', responseJsonSchema: SCHEMA,
    thinkingConfig: { thinkingLevel: level },
  } as unknown as GenerateContentConfig;
  const r = await ai.models.generateContent({ model, contents: [{ role: 'user', parts }] as never, config });
  return JSON.parse(r.text ?? '{}') as AuditResult;
}

async function runViaProxy(parts: unknown[], lang: string): Promise<AuditResult> {
  const res = await fetch('/api/audit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ parts, lang }),
  });
  const data = await res.json().catch(() => ({})) as Record<string, unknown>;
  if (res.status === 429) throw new RateLimitError(Number(data.retryAfter ?? 30));
  if (res.status === 503 && data.error === 'MISSING_KEY') throw new MissingKeyError();
  if (!res.ok) throw new Error(String(data.message ?? `Server error (${res.status})`));
  return data as unknown as AuditResult;
}

/** One batched request for all pages + ID. Uses the Worker proxy by default, or a direct key if supplied. Cached by content hash + language. */
export async function auditDocument(pages: Blob[], ids: Blob[], lang: string): Promise<AuditResult> {
  const pp = await Promise.all(pages.map(toInlinePart));
  const ip = await Promise.all(ids.map(toInlinePart));
  const key = 'cc:' + await sha256([...pp, ...ip].map(p => p.inlineData.data).concat(lang));
  const hit = localStorage.getItem(key);
  if (hit) return JSON.parse(hit);
  const parts = [{ text: 'DOCUMENT PAGES:' }, ...pp, ...(ip.length ? [{ text: 'REFERENCE ID:' }, ...ip] : [])];

  if (!getKey()) {
    const res = await runViaProxy(parts, lang);
    try { localStorage.setItem(key, JSON.stringify(res)); } catch { /* quota */ }
    return res;
  }

  let last: unknown;
  for (const [i, model] of [PRIMARY, PRIMARY, FALLBACK].entries()) {
    try {
      if (i === 1) await sleep(2500); // single backoff retry before falling back
      const res = await runDirect(model, parts, lang, 'MEDIUM');
      try { localStorage.setItem(key, JSON.stringify(res)); } catch { /* quota */ }
      return res;
    } catch (e) { if (!is429(e)) throw e; last = e; }
  }
  throw new RateLimitError(retrySecs(String((last as Error)?.message)));
}
