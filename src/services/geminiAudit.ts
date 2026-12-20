import { GoogleGenAI, type GenerateContentConfig } from '@google/genai';
import type { AuditResult } from '../types';
import { sha256, toInlinePart } from '../utils/imageCompress';

export const PRIMARY = 'gemini-helium';
export const FALLBACK = 'gemini-3.5-flash-lite';
export const getKey = () => sessionStorage.getItem('clauseclear_key') || import.meta.env.VITE_GEMINI_API_KEY || '';

export class RateLimitError extends Error { constructor(public retryAfter: number) { super('Rate limited'); } }
export class MissingKeyError extends Error { constructor() { super('No API key set'); } }

const str = { type: 'string' };
const obj = (p: Record<string, unknown>) => ({ type: 'object', properties: p, required: Object.keys(p) });
const arr = (items: unknown) => ({ type: 'array', items });
const SCHEMA = obj({
  documentType: str,
  safetyScore: { type: 'number' },
  plainSummary: str,
  redFlags: arr(obj({ severity: { type: 'string', enum: ['CRITICAL', 'WARNING', 'INFO'] }, pageRef: str, exactQuote: str, plainExplanation: str, financialImpact: str, counterProposalScript: str })),
  idMismatches: arr(obj({ field: str, idValue: str, documentValue: str, fixInstruction: str })),
  fillGuide: arr(obj({ boxOrSection: str, action: { type: 'string', enum: ['WRITE', 'CHECK', 'LEAVE_BLANK', 'SIGN'] }, exactTextToWrite: str, reason: str })),
});

const SYS = (lang: string) => `You are ClauseClear, a plain-language guide to contracts and forms. Write every user-facing string in ${lang}, except exactQuote and exactTextToWrite, which stay in the document's own language. No legalese, no filler. Images are document pages in order, followed by an optional reference ID. Quote clauses verbatim and cite the page. Report ID mismatches only when you can see both values, comparing character by character, and flag an expired ID. counterProposalScript is a polite, firm message the person can send. fillGuide lists every box to complete, in order. safetyScore is 0-100, lower is riskier. plainSummary is exactly 3 sentences. This is a plain-language guide, not formal legal advice.`;

const is429 = (e: unknown) => /429|RESOURCE_EXHAUSTED/i.test(String((e as Error)?.message)) || (e as { status?: number })?.status === 429;
const retrySecs = (e: unknown) => {
  const m = /retry in ([\d.]+)s|"retryDelay":\s*"(\d+)/i.exec(String((e as Error)?.message));
  return Math.ceil(Number(m?.[1] ?? m?.[2] ?? 30));
};
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

async function run(model: string, parts: unknown[], lang: string, level: 'MEDIUM' | 'MINIMAL'): Promise<AuditResult> {
  const ai = new GoogleGenAI({ apiKey: getKey() });
  // Gemini 4: thinking_level only. No thinking_budget, temperature, top_p/top_k, cached_content or search grounding.
  const config = {
    systemInstruction: SYS(lang), responseMimeType: 'application/json', responseJsonSchema: SCHEMA,
    thinkingConfig: { thinkingLevel: level },
  } as unknown as GenerateContentConfig;
  const r = await ai.models.generateContent({ model, contents: [{ role: 'user', parts }] as never, config });
  return JSON.parse(r.text ?? '{}') as AuditResult;
}

/** One batched request for all pages + ID. Cached by content hash + language. */
export async function auditDocument(pages: Blob[], ids: Blob[], lang: string): Promise<AuditResult> {
  if (!getKey()) throw new MissingKeyError();
  const pp = await Promise.all(pages.map(toInlinePart));
  const ip = await Promise.all(ids.map(toInlinePart));
  const key = 'cc:' + await sha256([...pp, ...ip].map(p => p.inlineData.data).concat(lang));
  const hit = localStorage.getItem(key);
  if (hit) return JSON.parse(hit);
  const parts = [{ text: 'DOCUMENT PAGES:' }, ...pp, ...(ip.length ? [{ text: 'REFERENCE ID:' }, ...ip] : [])];
  let last: unknown;
  for (const [i, model] of [PRIMARY, PRIMARY, FALLBACK].entries()) {
    try {
      if (i === 1) await sleep(2500); // single backoff retry before falling back
      const res = await run(model, parts, lang, 'MEDIUM');
      try { localStorage.setItem(key, JSON.stringify(res)); } catch { /* quota */ }
      return res;
    } catch (e) { if (!is429(e)) throw e; last = e; }
  }
  throw new RateLimitError(retrySecs(last));
}
