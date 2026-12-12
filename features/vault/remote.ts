import { maxSize } from './snapshot';
export type Access = { mode: 'drive' | 'dav'; token: string; path: string; signal?: AbortSignal };
export type Revision = { version: string; url: string; label: string };
const drive = 'https://www.googleapis.com/drive/v3/files';
export function davURL(path: string) {
  const url = new URL(path, location.origin);
  if (
    url.origin !== location.origin ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !url.pathname.endsWith('.bloom')
  )
    throw Error('endpoint');
  return url.href;
}
async function request(url: string, a: Access, init: RequestInit = {}) {
  if (!a.token.trim()) throw Error('token');
  const res = await fetch(url, {
    ...init,
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    headers: { Authorization: 'Bearer ' + a.token.trim(), ...init.headers },
    signal: a.signal
      ? AbortSignal.any([a.signal, AbortSignal.timeout(120000)])
      : AbortSignal.timeout(120000),
  });
  if (res.status === 412) throw Error('conflict');
  if (!res.ok && !(res.status === 404 && init.method === 'HEAD')) throw Error('HTTP ' + res.status);
  return res;
}
export async function latest(a: Access): Promise<Revision | null> {
  if (a.mode === 'drive') {
    const query = new URLSearchParams({
      spaces: 'appDataFolder',
      q: "name='BloomRender.bloom' and trashed=false",
      fields: 'files(id,modifiedTime,size)',
      orderBy: 'modifiedTime desc',
      pageSize: '1',
    });
    const data = await (await request(drive + '?' + query, a)).json();
    const row = data.files?.[0];
    if (!row) return null;
    return {
      version: row.id + '@' + row.modifiedTime,
      url: drive + '/' + encodeURIComponent(row.id) + '?alt=media',
      label: row.modifiedTime + ' · ' + row.size + ' B',
    };
  }
  const url = davURL(a.path);
  const res = await request(url, a, { method: 'HEAD' });
  if (res.status === 404) return null;
  const version = res.headers.get('ETag');
  if (!version || version.startsWith('W/')) throw Error('etag');
  return { version, url, label: res.headers.get('Last-Modified') || version };
}
export async function upload(a: Access, file: Blob, known: Revision | null) {
  const now = await latest(a);
  if (now?.version !== known?.version) throw Error('conflict');
  if (a.mode === 'dav') {
    const result = await request(davURL(a.path), a, {
      method: 'PUT',
      headers: known ? { 'If-Match': known.version } : { 'If-None-Match': '*' },
      body: file,
    });
    const tag = result.headers.get('ETag');
    const saved = await latest(a);
    if (!saved || (tag && saved.version !== tag)) throw Error('conflict');
    return saved;
  } else {
    // Append a separate revision. A concurrent client can never overwrite our bytes.
    const boundary = 'bloom-' + crypto.randomUUID();
    const body = new Blob([
      '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n',
      JSON.stringify({ name: 'BloomRender.bloom', parents: ['appDataFolder'] }),
      '\r\n--' + boundary + '\r\nContent-Type: application/octet-stream\r\n\r\n',
      file,
      '\r\n--' + boundary + '--\r\n',
    ]);
    const res = await request(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart',
      a,
      {
        method: 'POST',
        headers: { 'Content-Type': 'multipart/related; boundary=' + boundary },
        body,
      },
    );
    const row = await res.json();
    const saved = await latest(a);
    if (!saved?.version.startsWith(row.id + '@')) throw Error('conflict');
    return saved;
  }
}
export async function download(a: Access, known: Revision) {
  const current = await latest(a);
  if (!current || current.version !== known.version) throw Error('conflict');
  const response = await request(current.url, a, {
    headers: a.mode === 'dav' ? { 'If-Match': current.version } : {},
  });
  if (Number(response.headers.get('content-length')) > maxSize) throw Error('size');
  const stream = response.body!.getReader();
  const chunks: BlobPart[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await stream.read();
    if (done) break;
    size += value.length;
    if (size > maxSize) {
      await stream.cancel();
      throw Error('size');
    }
    chunks.push(new Uint8Array(value));
  }
  return new Blob(chunks);
}
