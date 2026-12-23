// mp4.js — 영상을 한 장씩 그려서 담는다. 화면을 녹화하는 것이 아니라서, 기기가 느려도 늘 제 길이로, 초당 30장이 고르게 나온다.
// 그림은 H.264, 소리는 AAC로 기기가 직접 눌러 담고(WebCodecs), 파일의 틀(MP4 상자)은 여기서 짠다. 밖으로 나가는 것은 없다.
// 못 하는 기기에서는 canFilm이 null을 준다. 그러면 부르는 쪽이 예전처럼 화면을 녹화한다
const te = new TextEncoder(), ZERO = n => new Uint8Array(n);
const cat = (...a) => { let n = 0; for (const b of a) n += b.length; const o = new Uint8Array(n); n = 0; for (const b of a) { o.set(b, n); n += b.length; } return o; };
const u8 = (...v) => Uint8Array.from(v), u16 = (...v) => Uint8Array.from(v.flatMap(n => [n >>> 8 & 255, n & 255])), u32 = (...v) => { const o = new Uint8Array(4 * v.length), d = new DataView(o.buffer); v.forEach((n, i) => d.setUint32(4 * i, n >>> 0)); return o; };
const box = (type, ...body) => { const b = cat(...body); return cat(u32(b.length + 8), te.encode(type), b); }, full = (type, ver, flags, ...body) => box(type, u8(ver, flags >> 16 & 255, flags >> 8 & 255, flags & 255), ...body);
const bytes = d => (d instanceof ArrayBuffer ? new Uint8Array(d) : new Uint8Array(d.buffer, d.byteOffset, d.byteLength)), MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);
// 같은 값이 이어지면 묶는다: [[개수, 값], …]
const runs = v => { const o = []; for (const n of v) { const e = o[o.length - 1]; if (e && e[1] === n) e[0]++; else o.push([1, n]); } return o; }, table = (type, rows, ver = 0) => full(type, ver, 0, u32(rows.length), ...rows.map(r => u32(...r)));

const VC = ['avc1.640028', 'avc1.4d0028', 'avc1.42e028'], RATE = 48000, STEP = 0.5;
// 이 기기가 이 크기를 담을 수 있나. 담을 수 있으면 쓸 값을 돌려준다
export async function canFilm(W, H, fps = 30, rate = 1e7) {
  if (typeof VideoEncoder !== 'function' || typeof AudioEncoder !== 'function' || typeof VideoFrame !== 'function' || typeof AudioData !== 'function') return null;
  try {
    const audio = { codec: 'mp4a.40.2', sampleRate: RATE, numberOfChannels: 2, bitrate: 160000 }; if (!(await AudioEncoder.isConfigSupported(audio)).supported) return null;
    for (const codec of VC) { const video = { codec, width: W, height: H, bitrate: rate, framerate: fps, avc: { format: 'avc' } }; if ((await VideoEncoder.isConfigSupported(video)).supported) return { video, audio, fps }; }
  } catch (e) { /* 모르는 설정이면 못 하는 것으로 본다 */ }
  return null;
}

const PRI = { bt709: 1, bt470bg: 5, smpte170m: 6, bt2020: 9, smpte432: 12 }, TRC = { bt709: 1, smpte170m: 6, linear: 8, 'iec61966-2-1': 13, pq: 16, hlg: 18 }, MTX = { rgb: 0, bt709: 1, bt470bg: 5, smpte170m: 6, 'bt2020-ncl': 9 };
// 트랙 하나. s = { type, scale, size: [표본 크기], stts, ctts, sync, entry, edit, dur(표본 단위), at: [[덩이 자리, 표본 수]] }
function trak(id, s, W, H, movie) {
  const v = s.type === 'vide', sec = s.dur / s.scale, dur = Math.round(sec * movie), stsc = []; s.at.forEach(([, n], i) => { const e = stsc[stsc.length - 1]; if (!e || e[1] !== n) stsc.push([i + 1, n, 1]); });
  return box('trak',
    full('tkhd', 0, 3, u32(0, 0, id, 0, dur, 0, 0), u16(0, v ? 0 : 1, v ? 0 : 0x100, 0), MATRIX, u32(v ? W * 65536 : 0, v ? H * 65536 : 0)),
    ...(s.edit ? [box('edts', full('elst', 0, 0, u32(1, dur, s.edit), u16(1, 0)))] : []),
    box('mdia', full('mdhd', 0, 0, u32(0, 0, s.scale, s.dur + (s.edit || 0)), u16(0x55c4, 0)), full('hdlr', 0, 0, u32(0), te.encode(s.type), ZERO(12), te.encode(v ? 'Video\0' : 'Sound\0')),
      box('minf', v ? full('vmhd', 0, 1, ZERO(8)) : full('smhd', 0, 0, ZERO(4)), box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))),
        box('stbl', full('stsd', 0, 0, u32(1), s.entry), table('stts', s.stts), ...(s.sync ? [full('stss', 0, 0, u32(s.sync.length, ...s.sync))] : []), ...(s.ctts ? [table('ctts', s.ctts)] : []),
          table('stsc', stsc), full('stsz', 0, 0, u32(0, s.size.length), u32(...s.size)), full('stco', 0, 0, u32(s.at.length, ...s.at.map(o => o[0])))))));
}
const avc1 = (W, H, conf, col) => box('avc1', ZERO(6), u16(1), ZERO(16), u16(W, H), u32(0x480000, 0x480000, 0), u16(1), ZERO(32), u16(0x18, 0xffff), box('avcC', conf), ...(col ? [box('colr', te.encode('nclx'), u16(PRI[col.primaries] || 1, TRC[col.transfer] || 1, MTX[col.matrix] ?? 1), u8(col.fullRange ? 128 : 0))] : []));
const mp4a = (ch, rate, conf, bps) => { const n = conf.length, es = cat(u8(3, 23 + n, 0, 2, 0), u8(4, 15 + n, 0x40, 0x15, 0, 0, 0), u32(bps, bps), u8(5, n), conf, u8(6, 1, 2)); return box('mp4a', ZERO(6), u16(1), ZERO(8), u16(ch, 16, 0, 0), u32(rate * 65536), full('esds', 0, 0, es)); };

// 담은 조각을 파일 하나로. V · A = { chunks: [{ d, key, pts }], … } · V가 비면 소리만 · skip = 소리 앞에서 건너뛸 표본 수
function mux(W, H, fps, V, A, skip) {
  const unit = 1000, scale = fps * unit, n = V.chunks.length, off = V.chunks.map((c, i) => Math.round(c.pts * scale / 1e6) - i * unit), low = -Math.min(0, ...off), re = off.some(o => o !== 0);
  const vs = n && { type: 'vide', scale, size: V.chunks.map(c => c.d.length), stts: [[n, unit]], ctts: re ? runs(off.map(o => o + low)) : null, sync: V.chunks.flatMap((c, i) => (c.key ? [i + 1] : [])), entry: avc1(W, H, V.conf, V.col), edit: low, dur: n * unit, at: [] };
  const as = { type: 'soun', scale: RATE, size: A.chunks.map(c => c.d.length), stts: [[A.chunks.length, 1024]], entry: mp4a(2, RATE, A.conf, 160000), edit: skip, dur: Math.min(A.chunks.length * 1024 - skip, n ? Math.round(n / fps * RATE) : 1e9), at: [] };
  // 그림과 소리를 반 초씩 번갈아 놓는다. 앞에서부터 읽으며 바로 틀 수 있다
  const parts = [], order = []; for (let i = 0, j = 0; i < n || j < A.chunks.length;) { const t = (order.length / 2 + 1) * STEP, i0 = i, j0 = j; while (i < n && i / fps < t) parts.push(V.chunks[i++].d); while (j < A.chunks.length && (i >= n || (j * 1024 - skip) / RATE < t)) parts.push(A.chunks[j++].d); order.push([i0, i], [j0, j]); }
  const ftyp = box('ftyp', te.encode('isom'), u32(512), te.encode('isomiso2avc1mp41')), movie = 1000;
  const moov = base => { let at = base; if (n) vs.at = []; as.at = []; order.forEach(([a, b], i) => { const s = i % 2 ? as : vs; if (b > a) s.at.push([at, b - a]); for (let k = a; k < b; k++) at += s.size[k]; }); return box('moov', full('mvhd', 0, 0, u32(0, 0, movie, Math.round(as.dur / RATE * movie), 0x10000), u16(0x100), ZERO(10), MATRIX, ZERO(24), u32(3)), ...(n ? [trak(1, vs, W, H, movie)] : []), trak(2, as, W, H, movie)); };
  const head = ftyp.length + moov(0).length + 8, body = parts.reduce((s, d) => s + d.length, 0);
  return new Blob([ftyp, moov(head), u32(body + 8), te.encode('mdat'), ...parts], { type: 'video/mp4' });
}

// 소리를 누르면 앞에 빈 소리가 붙는다(기기마다 다르다. 1024~2112). 소리만 담아 다시 풀어 보고, 가장 센 곳이 얼마나 밀렸는지 잰다. 못 재면 0
async function lead(A, sound) {
  try {
    const d = (await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await mux(0, 0, 30, { chunks: [] }, A, 0).arrayBuffer())).getChannelData(0), a = sound.getChannelData(0), len = 4800, far = 5000; let p = 0; for (let i = 0; i < Math.min(a.length, 4 * RATE); i++) if (Math.abs(a[i]) > Math.abs(a[p])) p = i;
    const s = Math.max(0, p - 1200), score = o => { let v = 0, w = 1e-9; for (let i = 0; i < len; i += 2) { const e = d[s + i + o] || 0; v += a[s + i] * e; w += e * e; } return v / Math.sqrt(w); }; let best = 0, top = score(0); for (let o = 1; o < far; o++) { const v = score(o); if (v > top) { top = v; best = o; } }
    let own = 1e-9; for (let i = 0; i < len; i += 2) own += a[s + i] ** 2; return top / Math.sqrt(own) > 0.8 ? best : 0;
  } catch (e) { return 0; }
}
// 화면이 뒤에 있어도 느려지지 않는 쉼
const rest = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
// 한 장씩: draw(t)가 cv에 t초의 그림을 그린다(기다려도 된다). sound = AudioBuffer(48kHz). alive()가 거짓이면 null
export async function makeFilm(cv, cfg, { dur, draw, sound, alive = () => true, tick = () => {} }) {
  const { fps } = cfg, n = Math.round(dur * fps), W = cfg.video.width, H = cfg.video.height, V = { chunks: [], conf: null, col: null }, A = { chunks: [], conf: null }; let bad = null; const fail = e => { bad = bad || e; };
  const keep = T => (c, m) => { const d = new Uint8Array(c.byteLength); c.copyTo(d); T.chunks.push({ d, key: c.type === 'key', pts: c.timestamp }); const o = m && m.decoderConfig; if (o && o.description && !T.conf) { T.conf = bytes(o.description).slice(); T.col = o.colorSpace || null; } };
  const ve = new VideoEncoder({ output: keep(V), error: fail }), ae = new AudioEncoder({ output: keep(A), error: fail });
  try {
    ae.configure(cfg.audio); const L = sound.getChannelData(0), R = sound.getChannelData(sound.numberOfChannels > 1 ? 1 : 0), all = Math.round(dur * RATE);
    for (let i = 0; i < all; i += 9600) { const m = Math.min(9600, all - i), d = new Float32Array(2 * m); d.set(L.subarray(i, i + m)); d.set(R.subarray(i, i + m), m); const a = new AudioData({ format: 'f32-planar', sampleRate: RATE, numberOfFrames: m, numberOfChannels: 2, timestamp: Math.round(i / RATE * 1e6), data: d }); ae.encode(a); a.close(); }
    await ae.flush(); if (bad) throw bad; A.conf = A.conf || u8(0x11, 0x90); const skip = await lead(A, sound);
    ve.configure(cfg.video);
    for (let i = 0; i < n; i++) {
      if (!alive()) return null; if (bad) throw bad; await draw(i / fps); if (!alive()) return null;
      const f = new VideoFrame(cv, { timestamp: Math.round(i / fps * 1e6), duration: Math.round(1e6 / fps) }); ve.encode(f, { keyFrame: i % (2 * fps) === 0 }); f.close(); tick((i + 1) / fps);
      do { await rest(); if (bad) throw bad; } while (ve.encodeQueueSize > 3 && alive());
    }
    await ve.flush(); if (bad) throw bad; if (V.chunks.length !== n || !V.conf || !A.chunks.length) throw new Error('film');
    return mux(W, H, fps, V, A, skip);
  } finally { for (const e of [ve, ae]) try { if (e.state !== 'closed') e.close(); } catch (x) { /* 이미 닫힘 */ } }
}
