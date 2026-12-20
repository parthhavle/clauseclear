import { useEffect, useRef, useState } from 'react';
import { LiveSession } from '../services/geminiLive';
import { MissingKeyError } from '../services/geminiAudit';

export default function LiveMode({ langName, needKey }: { langName: string; needKey: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const session = useRef<LiveSession | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const [on, setOn] = useState(false);
  const [paused, setPaused] = useState(false);
  const [state, setState] = useState('Tap start, point at a paragraph, and ask your question out loud.');

  // Free-tier guard: max 1 frame every 2 seconds, and none while paused.
  useEffect(() => {
    if (!on || paused) return;
    const c = document.createElement('canvas');
    const id = setInterval(() => {
      const v = video.current; if (!v || !v.videoWidth) return;
      const s = Math.min(1, 1024 / v.videoWidth); c.width = v.videoWidth * s; c.height = v.videoHeight * s;
      c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height);
      session.current?.sendFrame(c.toDataURL('image/jpeg', 0.8).split(',')[1]);
    }, 2000);
    return () => clearInterval(id);
  }, [on, paused]);

  const stop = () => { session.current?.stop(); stream.current?.getTracks().forEach(t => t.stop()); setOn(false); };
  useEffect(() => stop, []);

  async function start() {
    try {
      session.current = new LiveSession(langName, setState);
      await session.current.start();
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      video.current!.srcObject = stream.current;
      setOn(true);
    } catch (e) {
      session.current?.stop();
      stream.current?.getTracks().forEach(t => t.stop());
      if (e instanceof MissingKeyError) { needKey(); setState('Add a Gemini API key to start a live session.'); }
      else setState('Could not start live session or open camera/microphone. Allow access and try again.');
    }
  }

  return (
    <section className="nb p-4 space-y-3">
      <h2 className="disp text-2xl font-bold">Live walkthrough in {langName}</h2>
      <video ref={video} autoPlay playsInline muted className="w-full border-[3px] border-[#111] bg-black aspect-video object-cover" />
      <p className="mono text-sm">{state}</p>
      <div className="flex gap-2 flex-wrap">
        {!on ? <button className="btn" style={{ background: '#2563EB', color: '#fff' }} onClick={start}>Start live session</button>
          : <>
            <button className="btn" onClick={() => setPaused(p => !p)}>{paused ? 'Resume live feed' : 'Pause live feed'}</button>
            <button className="btn" style={{ background: '#FF3B30', color: '#fff' }} onClick={stop}>End session</button>
          </>}
      </div>
      <p className="text-sm">The camera sends one picture every 2 seconds. Pause it when you are not pointing at anything to save free quota.</p>
    </section>
  );
}
