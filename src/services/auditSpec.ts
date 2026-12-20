export const PRIMARY = 'gemini-helium';
export const FALLBACK = 'gemini-3.5-flash-lite';
export const LIVE_MODEL = 'models/gemini-live-1';

export const ALLOWED_LANGS = ['English', 'Hindi', 'Marathi', 'Spanish', 'Tamil'] as const;
export const normalizeLang = (lang: unknown): string =>
  typeof lang === 'string' && (ALLOWED_LANGS as readonly string[]).includes(lang) ? lang : 'English';

const str = { type: 'string' };
const obj = (p: Record<string, unknown>) => ({ type: 'object', properties: p, required: Object.keys(p) });
const arr = (items: unknown) => ({ type: 'array', items });

export const SCHEMA = obj({
  documentType: str,
  safetyScore: { type: 'number' },
  plainSummary: str,
  redFlags: arr(obj({
    severity: { type: 'string', enum: ['CRITICAL', 'WARNING', 'INFO'] },
    pageRef: str,
    exactQuote: str,
    plainExplanation: str,
    financialImpact: str,
    counterProposalScript: str,
  })),
  idMismatches: arr(obj({
    field: str,
    idValue: str,
    documentValue: str,
    fixInstruction: str,
  })),
  fillGuide: arr(obj({
    boxOrSection: str,
    action: { type: 'string', enum: ['WRITE', 'CHECK', 'LEAVE_BLANK', 'SIGN'] },
    exactTextToWrite: str,
    reason: str,
  })),
});

export const SYS = (lang: string) =>
  `You are ClauseClear, a plain-language guide to contracts and forms. Write every user-facing string in ${lang}, except exactQuote and exactTextToWrite, which stay in the document's own language. No legalese, no filler. Images are document pages in order, followed by an optional reference ID. Quote clauses verbatim and cite the page. Report ID mismatches only when you can see both values, comparing character by character, and flag an expired ID. counterProposalScript is a polite, firm message the person can send. fillGuide lists every box to complete, in order. safetyScore is 0-100, lower is riskier. plainSummary is exactly 3 sentences. This is a plain-language guide, not formal legal advice.`;

export const LIVE_SYS = (langName: string) =>
  `You explain contracts and forms in plain ${langName}, out loud, in under 4 sentences. The camera shows the paragraph the person means. Say what it means, what it could cost them, and what to ask for. Not formal legal advice.`;

export const retrySecs = (msg: string) => {
  const m = /retry in ([\d.]+)s|"retryDelay":\s*"(\d+)/i.exec(msg);
  return Math.ceil(Number(m?.[1] ?? m?.[2] ?? 30));
};
