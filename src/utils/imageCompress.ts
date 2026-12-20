/** Max 1280px on the long edge, JPEG 0.8. PDFs pass through untouched. */
export async function compressImage(file: Blob): Promise<string> {
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.8).split(',')[1];
}
const readB64 = (f: Blob) => new Promise<string>((res, rej) => {
  const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(f);
});
export async function toInlinePart(f: Blob) {
  if (f.type === 'application/pdf') return { inlineData: { mimeType: 'application/pdf', data: await readB64(f) } };
  return { inlineData: { mimeType: 'image/jpeg', data: await compressImage(f) } };
}
export async function sha256(parts: string[]): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(parts.join('|')));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}
