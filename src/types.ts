export type Severity = 'CRITICAL' | 'WARNING' | 'INFO';
export interface RedFlag { severity: Severity; pageRef: string; exactQuote: string; plainExplanation: string; financialImpact: string; counterProposalScript: string }
export interface IdMismatch { field: string; idValue: string; documentValue: string; fixInstruction: string }
export interface FillStep { boxOrSection: string; action: 'WRITE' | 'CHECK' | 'LEAVE_BLANK' | 'SIGN'; exactTextToWrite: string; reason: string }
export interface AuditResult { documentType: string; safetyScore: number; plainSummary: string; redFlags: RedFlag[]; idMismatches: IdMismatch[]; fillGuide: FillStep[] }
export const LANGS = [
  { name: 'English', bcp: 'en-US' }, { name: 'Hindi', bcp: 'hi-IN' }, { name: 'Marathi', bcp: 'mr-IN' },
  { name: 'Spanish', bcp: 'es-ES' }, { name: 'Tamil', bcp: 'ta-IN' },
];
