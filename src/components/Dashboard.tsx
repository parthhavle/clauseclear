import { useState } from 'react';
import type { AuditResult, Severity } from '../types';

const COL: Record<Severity, string> = { CRITICAL: '#FF3B30', WARNING: '#FFB800', INFO: '#2563EB' };
export const speak = (t: string, bcp: string) => { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = bcp; speechSynthesis.speak(u); };

const Diff = ({ a, b }: { a: string; b: string }) => (
  <>{[...b].map((c, i) => <span key={i} style={c !== a[i] ? { background: '#FF3B30', color: '#fff' } : undefined}>{c}</span>)}</>
);

export default function Dashboard({ r, bcp }: { r: AuditResult; bcp: string }) {
  const [filter, setFilter] = useState<Severity | 'ALL'>('ALL');
  const [done, setDone] = useState<Set<number>>(new Set());
  const [copied, setCopied] = useState(-1);
  const count = (s: Severity) => r.redFlags.filter(x => x.severity === s).length;
  const crit = count('CRITICAL'), warn = count('WARNING'), mm = r.idMismatches.length;
  const verdict = crit ? `DO NOT SIGN YET — ${crit} CRITICAL TRAP${crit > 1 ? 'S' : ''}` : warn || mm ? 'FIX THESE BEFORE SIGNING' : 'LOOKS CLEAN — STILL READ IT';
  const bg = crit ? COL.CRITICAL : warn || mm ? COL.WARNING : '#A3E635';
  const shown = r.redFlags.filter(f => filter === 'ALL' || f.severity === filter);
  const toggle = (i: number) => setDone(d => { const n = new Set(d); n.has(i) ? n.delete(i) : n.add(i); return n; });
  const Listen = ({ text }: { text: string }) => <button className="btn text-sm" onClick={() => speak(text, bcp)} aria-label="Read aloud">Read aloud</button>;

  return (
    <section className="space-y-6">
      <div className="nb p-4" style={{ background: bg }}>
        <h2 className="disp text-2xl sm:text-4xl font-bold" style={{ transform: 'rotate(-1deg)' }}>{verdict}</h2>
        <p className="mono mt-1 text-sm">{r.documentType} · safety {Math.round(r.safetyScore)}/100</p>
      </div>
      <div className="nb p-4"><p>{r.plainSummary}</p><div className="mt-2"><Listen text={r.plainSummary} /></div></div>

      {mm > 0 && (
        <div className="nb p-4" style={{ background: '#FFF3C4' }}>
          <h3 className="font-bold text-xl">Your ID and the form disagree</h3>
          <div className="mt-3 space-y-3">
            {r.idMismatches.map((m, i) => (
              <div key={i} className="border-2 border-[#111] bg-white p-3">
                <p className="mono text-xs">{m.field}</p>
                <div className="grid sm:grid-cols-2 gap-2 mono mt-1">
                  <div><span className="tag">ID</span> {m.idValue}</div>
                  <div><span className="tag">Form</span> <Diff a={m.idValue} b={m.documentValue} /></div>
                </div>
                <p className="mt-2 text-sm">{m.fixInstruction}</p>
                <div className="mt-2"><Listen text={`${m.field}. ${m.fixInstruction}`} /></div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div>
        <div className="flex flex-wrap gap-2 mb-3" role="tablist" aria-label="Filter by severity">
          {(['ALL', 'CRITICAL', 'WARNING', 'INFO'] as const).map(s => (
            <button key={s} className="btn" aria-pressed={filter === s} style={filter === s ? { background: s === 'ALL' ? '#111' : COL[s], color: s === 'ALL' || s === 'CRITICAL' ? '#fff' : '#111' } : undefined} onClick={() => setFilter(s)}>
              {s === 'ALL' ? `All (${r.redFlags.length})` : `${s.toLowerCase()} (${count(s)})`}
            </button>
          ))}
        </div>
        <div className="space-y-4">
          {shown.map((f, i) => (
            <article key={i} className="nb p-4" style={{ borderLeftWidth: 14, borderLeftColor: COL[f.severity] }}>
              <div className="flex gap-2 items-center"><span className="tag" style={{ background: COL[f.severity], color: f.severity === 'WARNING' ? '#111' : '#fff' }}>{f.severity.toLowerCase()}</span><span className="mono text-xs">{f.pageRef}</span></div>
              <blockquote className="mono text-sm mt-2 bg-[#FAF8F2] border-2 border-dashed border-[#111] p-2">{f.exactQuote}</blockquote>
              <p className="mt-2">{f.plainExplanation}</p>
              <p className="mt-1 font-semibold">Cost: {f.financialImpact}</p>
              <div className="flex flex-wrap gap-2 mt-3">
                <button className="btn" style={{ background: '#A3E635' }} onClick={() => { navigator.clipboard.writeText(f.counterProposalScript); setCopied(i); }}>{copied === i ? 'Copied' : 'Copy pushback message'}</button>
                <Listen text={`${f.plainExplanation} ${f.financialImpact}`} />
              </div>
            </article>
          ))}
        </div>
      </div>

      <div className="nb p-4">
        <h3 className="font-bold text-xl">Fill it in, box by box <span className="mono text-sm">{done.size}/{r.fillGuide.length}</span></h3>
        <ul className="mt-3 space-y-2">
          {r.fillGuide.map((s, i) => (
            <li key={i}>
              <label className="flex gap-3 items-start border-2 border-[#111] p-2 cursor-pointer" style={{ background: done.has(i) ? '#ECFCCB' : '#fff' }}>
                <input type="checkbox" className="mt-1 w-5 h-5" checked={done.has(i)} onChange={() => toggle(i)} />
                <span>
                  <span className="mono text-xs tag mr-2">{s.action.replace('_', ' ').toLowerCase()}</span><b>{s.boxOrSection}</b>
                  {s.exactTextToWrite && <span className="mono block text-sm bg-[#FFF3C4] mt-1 px-1">{s.exactTextToWrite}</span>}
                  <span className="block text-sm mt-1">{s.reason}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
