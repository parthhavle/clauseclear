import { useEffect, useRef, useState } from 'react';
import { LANGS, type AuditResult } from './types';
import { auditDocument, getKey, MissingKeyError, RateLimitError } from './services/geminiAudit';
import { DEMO_SNAPSHOT, renderDemoFiles } from './data/mockTrapDemo';
import Dashboard from './components/Dashboard';
import LiveMode from './components/LiveMode';

function Drop({ label, multiple, onFiles }: { label: string; multiple?: boolean; onFiles: (f: File[]) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className="border-[3px] border-dashed border-[#111] p-4 text-center bg-white" onDragOver={e => e.preventDefault()}
      onDrop={e => { e.preventDefault(); onFiles([...e.dataTransfer.files]); }}>
      <p className="font-semibold">{label}</p>
      <div className="flex gap-2 justify-center mt-2 flex-wrap">
        <button className="btn" onClick={() => { if (ref.current) { ref.current.capture = 'environment'; ref.current.accept = 'image/*'; ref.current.click(); } }}>Take photo</button>
        <button className="btn" onClick={() => { if (ref.current) { ref.current.removeAttribute('capture'); ref.current.accept = 'image/*,application/pdf'; ref.current.click(); } }}>Upload or drop</button>
      </div>
      <input ref={ref} type="file" hidden multiple={multiple} onChange={e => { onFiles([...(e.target.files ?? [])]); e.target.value = ''; }} />
    </div>
  );
}

const Tray = ({ files, onRemove }: { files: Blob[]; onRemove: (i: number) => void }) => (
  <div className="flex gap-2 flex-wrap mt-2">
    {files.map((f, i) => (
      <div key={i} className="relative border-2 border-[#111] w-20 h-24 bg-white overflow-hidden">
        {f.type === 'application/pdf' ? <span className="mono text-xs p-1">PDF</span> : <img src={URL.createObjectURL(f)} className="w-full h-full object-cover" alt={`Page ${i + 1}`} />}
        <span className="mono text-xs absolute bottom-0 left-0 bg-[#111] text-white px-1">{i + 1}</span>
        <button className="absolute top-0 right-0 bg-[#FF3B30] text-white w-6 h-6 font-bold" onClick={() => onRemove(i)} aria-label="Remove page">×</button>
      </div>
    ))}
  </div>
);

export default function App() {
  const [mode, setMode] = useState<'scan' | 'live'>('scan');
  const [lang, setLang] = useState(LANGS[0]);
  const [pages, setPages] = useState<Blob[]>([]);
  const [ids, setIds] = useState<Blob[]>([]);
  const [result, setResult] = useState<AuditResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [wait, setWait] = useState(0);
  const [offline, setOffline] = useState(false);
  const [keyOpen, setKeyOpen] = useState(false);
  const [keyDraft, setKeyDraft] = useState(sessionStorage.getItem('clauseclear_key') ?? '');

  useEffect(() => { if (wait <= 0) return; const t = setTimeout(() => setWait(w => w - 1), 1000); return () => clearTimeout(t); }, [wait]);

  async function analyze(p: Blob[], i: Blob[]) {
    setBusy(true); setErr(''); setResult(null);
    try { setResult(await auditDocument(p, i, lang.name)); }
    catch (e) {
      if (e instanceof RateLimitError) { setWait(e.retryAfter); setErr('Free-tier limit reached. You can retry when the timer ends. No pages were lost.'); }
      else if (e instanceof MissingKeyError) { setKeyOpen(true); setErr('Add a Gemini API key to run a live audit.'); }
      else setErr('The audit failed. Check your connection and key, or switch on the offline demo. ' + (e as Error).message);
    } finally { setBusy(false); }
  }

  async function loadDemo() {
    setErr('');
    if (offline) { setResult(DEMO_SNAPSHOT); return; }
    const d = await renderDemoFiles(); setPages(d.pages); setIds([d.id]); analyze(d.pages, [d.id]);
  }
  const addImgs = (set: typeof setPages, one?: boolean) => (f: File[]) => set(prev => one ? f.slice(0, 1) : [...prev, ...f]);

  return (
    <div className="max-w-3xl mx-auto p-3 sm:p-6 space-y-5">
      <header className="flex flex-wrap items-center gap-2 justify-between">
        <h1 className="disp text-3xl font-bold">ClauseClear</h1>
        <div className="flex flex-wrap gap-2">
          <button className="btn" style={{ background: '#FFB800' }} onClick={loadDemo}>Load trap demo (rental agreement + mismatched ID)</button>
          <label className="btn flex items-center gap-1"><input type="checkbox" checked={offline} onChange={e => setOffline(e.target.checked)} /> Offline demo</label>
          <button className="btn" onClick={() => setKeyOpen(true)}>API key</button>
        </div>
      </header>
      <p className="mono text-xs"><span className="tag" style={{ background: '#A3E635' }}>Plain-language guide, not formal legal advice.</span></p>

      <nav className="grid grid-cols-2 gap-3">
        {([['scan', 'Scan and audit'], ['live', 'Live voice and camera']] as const).map(([k, l]) => (
          <button key={k} className="btn text-lg py-3" aria-pressed={mode === k} style={mode === k ? { background: '#2563EB', color: '#fff' } : undefined} onClick={() => setMode(k)}>{l}</button>
        ))}
      </nav>

      <label className="block font-semibold">Explain in
        <select className="ml-2 border-2 border-[#111] p-1 bg-white" value={lang.name} onChange={e => setLang(LANGS.find(l => l.name === e.target.value)!)}>
          {LANGS.map(l => <option key={l.name}>{l.name}</option>)}
        </select>
      </label>

      {mode === 'live' ? <LiveMode langName={lang.name} needKey={() => setKeyOpen(true)} /> : (
        <>
          <div className="grid sm:grid-cols-2 gap-4">
            <div><Drop label="1. The document (add every page)" multiple onFiles={addImgs(setPages)} /><Tray files={pages} onRemove={i => setPages(p => p.filter((_, j) => j !== i))} /></div>
            <div><Drop label="2. Your ID (optional)" onFiles={addImgs(setIds, true)} /><Tray files={ids} onRemove={() => setIds([])} /></div>
          </div>
          <button className="btn w-full text-lg py-3" style={{ background: '#A3E635' }} disabled={busy || wait > 0 || !pages.length} onClick={() => analyze(pages, ids)}>
            {busy ? 'Reading every page…' : wait > 0 ? `Retry in ${wait}s` : `Check ${pages.length || ''} page${pages.length === 1 ? '' : 's'}`}
          </button>
          {err && <div role="alert" className="nb p-3" style={{ background: '#FFE1DE' }}>{err}{wait > 0 && <b className="mono"> {wait}s</b>}</div>}
          {result && <Dashboard r={result} bcp={lang.bcp} />}
        </>
      )}

      {keyOpen && (
        <div className="fixed inset-0 bg-black/50 grid place-items-center p-4 z-10" role="dialog" aria-modal="true">
          <div className="nb p-4 w-full max-w-md space-y-3">
            <h2 className="font-bold text-xl">Gemini API key</h2>
            <p className="text-sm">Optional override stored in this tab only (sessionStorage). When hosted, the server key is used automatically.{getKey() ? ' A custom key is active.' : ''}</p>
            <input className="w-full border-2 border-[#111] p-2 mono" type="password" value={keyDraft} onChange={e => setKeyDraft(e.target.value)} placeholder="AIza…" />
            <div className="flex gap-2 justify-end">
              <button className="btn" onClick={() => setKeyOpen(false)}>Cancel</button>
              <button className="btn" style={{ background: '#2563EB', color: '#fff' }} onClick={() => { keyDraft ? sessionStorage.setItem('clauseclear_key', keyDraft) : sessionStorage.removeItem('clauseclear_key'); setKeyOpen(false); }}>Save key</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
