import { RequestError } from './github.js';
import { createReadCache } from './read-cache.js';

const avatars = createReadCache({ maxEntries: 128 });
const types = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif']);

export async function readAvatar(value) {
  let url;
  try { url = new URL(value); } catch { throw new RequestError(400, 'Invalid avatar URL.'); }
  if (url.origin !== 'https://avatars.githubusercontent.com' || url.username || url.password ||
      !/^\/u\/\d{1,20}$/.test(url.pathname)) {
    throw new RequestError(400, 'Invalid avatar URL.');
  }
  const version = url.searchParams.get('u');
  url.search = new URLSearchParams({ s: '48', v: '4' });
  if (version && /^[a-f0-9]{1,64}$/i.test(version)) url.searchParams.set('u', version);
  url.hash = '';
  const key = url.href;
  return avatars.snapshot(key) ?? avatars.read(key, async () => {
    const response = await fetch(key, { redirect: 'error', signal: AbortSignal.timeout(5000) });
    const type = response.headers.get('content-type')?.split(';')[0];
    if (!response.ok || !types.has(type) || !response.body) {
      await response.body?.cancel();
      throw new RequestError(502, 'GitHub avatar is unavailable.');
    }
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > 64_000) throw new RequestError(502, 'GitHub avatar is too large.');
      chunks.push(chunk);
    }
    return { src: `data:${type};base64,${Buffer.concat(chunks).toString('base64')}` };
  });
}
