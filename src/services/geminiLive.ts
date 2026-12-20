import { getKey, MissingKeyError } from './geminiAudit';
import { LIVE_MODEL, LIVE_SYS } from './auditSpec';

const DIRECT_URL = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';
const TOKEN_URL = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained';
const b64 = (u8: Uint8Array) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };

async function resolveWsUrl(langName: string): Promise<string> {
  const localKey = getKey();
  if (localKey) return `${DIRECT_URL}?key=${encodeURIComponent(localKey)}`;

  const res = await fetch('/api/live-token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ langName }),
  });
  const data = await res.json().catch(() => ({})) as { token?: string; error?: string; message?: string };
  if (res.status === 503 && data.error === 'MISSING_KEY') throw new MissingKeyError();
  if (!res.ok || !data.token) throw new Error(data.message ?? 'Could not start live session.');
  return `${TOKEN_URL}?access_token=${encodeURIComponent(data.token)}`;
}

/** gemini-live-1 over BidiGenerateContent (direct key) or BidiGenerateContentConstrained (ephemeral token via Worker). Mic: PCM16 @16k up, audio PCM @24k down. */
export class LiveSession {
  private ws?: WebSocket; private inCtx?: AudioContext; private outCtx?: AudioContext;
  private proc?: ScriptProcessorNode; private mic?: MediaStream; private next = 0; private playing = new Set<AudioBufferSourceNode>();
  constructor(private langName: string, private onState: (s: string) => void) {}

  async start() {
    const wsUrl = await resolveWsUrl(this.langName);
    this.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true } });
    this.outCtx = new AudioContext({ sampleRate: 24000 });
    this.ws = new WebSocket(wsUrl);
    this.ws.onopen = () => this.ws!.send(JSON.stringify({ setup: {
      model: LIVE_MODEL,
      generationConfig: { responseModalities: ['AUDIO'] },
      systemInstruction: { parts: [{ text: LIVE_SYS(this.langName) }] },
    } }));
    this.ws.onmessage = async e => {
      const m = JSON.parse(typeof e.data === 'string' ? e.data : await (e.data as Blob).text());
      if (m.setupComplete) { this.onState('Listening. Point the camera and speak.'); this.startMic(); }
      const sc = m.serverContent;
      if (sc?.interrupted) this.stopPlayback();
      for (const p of sc?.modelTurn?.parts ?? []) if (p.inlineData?.data) this.play(p.inlineData.data);
    };
    this.ws.onerror = () => this.onState('Connection error. Check your key and quota.');
    this.ws.onclose = () => this.onState('Session ended.');
  }
  private startMic() {
    this.inCtx = new AudioContext({ sampleRate: 16000 });
    const src = this.inCtx.createMediaStreamSource(this.mic!);
    this.proc = this.inCtx.createScriptProcessor(4096, 1, 1);
    this.proc.onaudioprocess = e => {
      if (this.ws?.readyState !== 1) return;
      const f = e.inputBuffer.getChannelData(0), o = new Int16Array(f.length);
      for (let i = 0; i < f.length; i++) o[i] = Math.max(-1, Math.min(1, f[i])) * 0x7fff;
      this.ws.send(JSON.stringify({ realtimeInput: { audio: { data: b64(new Uint8Array(o.buffer)), mimeType: 'audio/pcm;rate=16000' } } }));
    };
    src.connect(this.proc); this.proc.connect(this.inCtx.destination);
  }
  sendFrame(jpegB64: string) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ realtimeInput: { video: { data: jpegB64, mimeType: 'image/jpeg' } } })); }
  private play(data: string) {
    const bin = atob(data), i16 = new Int16Array(bin.length / 2);
    for (let i = 0; i < i16.length; i++) i16[i] = (bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8)) << 16 >> 16;
    const buf = this.outCtx!.createBuffer(1, i16.length, 24000);
    buf.getChannelData(0).set(Float32Array.from(i16, v => v / 0x8000));
    const s = this.outCtx!.createBufferSource(); s.buffer = buf; s.connect(this.outCtx!.destination);
    this.next = Math.max(this.next, this.outCtx!.currentTime); s.start(this.next); this.next += buf.duration;
    this.playing.add(s); s.onended = () => this.playing.delete(s);
  }
  private stopPlayback() { this.playing.forEach(s => { try { s.stop(); } catch { /* done */ } }); this.playing.clear(); this.next = 0; }
  stop() { this.stopPlayback(); this.proc?.disconnect(); this.mic?.getTracks().forEach(t => t.stop()); this.ws?.close(); this.inCtx?.close(); this.outCtx?.close(); }
}
