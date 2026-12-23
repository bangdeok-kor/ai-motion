// figure.js — 되살린 관절 자리에 사람 모양을 입힌다. WebGL 한 장으로 그리고 라이브러리는 쓰지 않는다(기기가 못 하면 null, 그때는 orbit.js가 캔버스로 그린다).
// 몸은 「점에서 가장 가까운 겉면까지의 거리」로 만든 덩어리들을 부드럽게 이은 것이다. 굵기는 정해 둔 값이라 그 사람의 체형을 잰 것이 아니다.
const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FS = `precision highp float;
uniform vec2 uC; uniform float uF, uH, uBody, uFloor, uY, uR; uniform vec3 uO, uP, uFace; uniform mat3 uM, uCh, uPe; uniform vec3 J[24], uW[7];
float cone(vec3 p, vec3 a, vec3 b, float r, float s){ vec3 q = p - a, d = b - a; float h = clamp(dot(q, d) / max(dot(d, d), 1e-5), 0., 1.); return length(q - d * h) - mix(r, s, h); }
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float box(vec3 p, vec3 c, mat3 B, vec3 s, float r){ vec3 q = abs((p - c) * B) - s; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.) - r; }
float body(vec3 p){
  vec3 b = (p - J[15]) * uCh;
  float d = box(p, J[15] - uCh * vec3(0., .012, 0.), uCh, vec3(.09, .05, .004), .096);
  d = smin(d, box(p, J[21], uCh, vec3(.036, .1, .0), .064), .14);
  d = smin(d, box(p, J[16], uPe, vec3(.058, .012, .01), .084), .16);
  d += smoothstep(.0, -.05, b.z) * (.012 * exp(-b.x * b.x * 2200.) * smoothstep(-.13, -.05, b.y) * smoothstep(.4, .26, b.y) - .007 * exp(-pow(abs(b.x) - .085, 2.) * 420. - pow(b.y + .015, 2.) * 160.));   // 등: 가운데 골과 어깨뼈 언저리
  d = smin(d, cone(p, J[17], J[18], .055, .046), .09);
  d = smin(d, smin(length((p - J[12] + vec3(0., .012, 0.)) * vec3(1.08, .86, .93)) - .092, length((p - J[12] - uFace * .03 - vec3(0., .056, 0.)) * vec3(1.1, .9, 1.)) - .05, .07), .015);   // 머리: 머리통 + 턱
  float l = smin(length(p - J[0]) - .066, cone(p, J[0], J[2], .056, .041), .05), r = smin(length(p - J[1]) - .066, cone(p, J[1], J[3], .056, .041), .05);
  l = smin(l, cone(p, J[2], J[4], .044, .027), .035); r = smin(r, cone(p, J[3], J[5], .044, .027), .035);
  l = smin(l, cone(p, J[4], J[22], .027, .037), .03); r = smin(r, cone(p, J[5], J[23], .027, .037), .03);
  d = smin(d, min(l, r), .06);
  l = cone(p, J[6], J[8], .088, .053); r = cone(p, J[7], J[9], .088, .053);
  l = smin(l, cone(p, J[8], J[10], .056, .035), .05); r = smin(r, cone(p, J[9], J[11], .056, .035), .05);
  l = smin(l, cone(p, J[10], J[19], .037, .03), .03); r = smin(r, cone(p, J[11], J[20], .037, .03), .03);
  return smin(d, min(l, r), .09);
}
float mace(vec3 p){ return min(cone(p, J[13], J[14], .013, .013), length(p - J[14]) - uR); }
vec3 grad(vec3 p){ vec2 e = vec2(.004, 0.); return normalize(vec3(body(p + e.xyy) - body(p - e.xyy), body(p + e.yxy) - body(p - e.yxy), body(p + e.yyx) - body(p - e.yyx))); }
// 입힌 색: 0 윗옷 · 1 바지 · 2 팔 · 3 종아리 · 4 머리카락 · 5 신발 · 6 살(얼굴 · 목 · 손). 올린 영상에서 떠 온 색이거나 정해 둔 색
float along(vec3 p, vec3 a, vec3 b){ vec3 d = b - a; return dot(p - a, d) / max(dot(d, d), 1e-5); }
vec3 wear(vec3 p, float e){
  vec3 c = uW[0], q = p - J[12]; float hl = along(p, J[6], J[8]), hr = along(p, J[7], J[9]), dl = length(p - mix(J[6], J[8], clamp(hl, 0., 1.))), dr = length(p - mix(J[7], J[9], clamp(hr, 0., 1.))), h = dl < dr ? hl : hr, y = ((p - J[16]) * uPe).y;
  c = mix(c, uW[1], smoothstep(-.1 - e, -.1 + e, y)); c = mix(c, uW[3], smoothstep(.74 - e * 2., .74 + e * 2., h) * step(-.1, y));
  float s = min(cone(p, J[10], J[19], .042, .034), cone(p, J[11], J[20], .042, .034)); c = mix(c, uW[5], (1. - smoothstep(.006, .006 + e, s)) * smoothstep(-.03 - e, -.03 + e, min(abs(p.x - J[10].x) < abs(p.x - J[11].x) ? p.y - J[10].y : p.y - J[11].y, 1.)));
  float u = min(cone(p, mix(J[0], J[2], .52), J[2], .05, .044), cone(p, mix(J[1], J[3], .52), J[3], .05, .044)), f = min(cone(p, J[2], J[4], .046, .03), cone(p, J[3], J[5], .046, .03)); c = mix(c, uW[2], 1. - smoothstep(.011, .014 + e, min(u, f)));
  c = mix(c, uW[6], 1. - smoothstep(.008, .012 + e, min(cone(p, J[4], J[22], .027, .037), cone(p, J[5], J[23], .027, .037)))); c = mix(c, uW[6], 1. - smoothstep(.0, .004 + e, cone(p, mix(J[17], J[18], .55), J[18], .054, .047)));
  float g = dot(q, uFace), b = .004 + .1 * smoothstep(-.044, -.092, q.y) - .085 * smoothstep(.0, .078, q.y) - .3 * smoothstep(.066, .1, q.y), a = 1. - smoothstep(b - e, b + e, g), m = min(length(q), length(q - uFace * .03 - vec3(0., .056, 0.)) + .06); if (m < .135) c = mix(mix(uW[6], uW[4], a), c, smoothstep(.12, .132, m));
  return mix(c, vec3(.76, .82, .9), .34);   // 옷 색은 남기되 한 덩어리의 조각상처럼 차분하게
}
vec4 over(vec4 a, vec4 b){ return a + b * (1. - a.a); }
void main(){
  vec2 s = vec2(gl_FragCoord.x, uH - gl_FragCoord.y) - uC; vec3 rd = normalize(uM * vec3(s / uF, 1.)); float px = 1. / uF;
  vec4 col = vec4(0.); float t = max(.05, length(uO - uP) - 2.1), far = length(uO - uP) + 2.1, near = 1e3, hit = 0., tm = t;
  if (uBody > .001) {
    for (int i = 0; i < 56; i++) { float d = body(uO + rd * t); near = min(near, d / t); if (d < .0012 * t) { hit = 1.; break; } t += d * .92; if (t > far) break; }
    float cov = hit > .5 ? 1. : clamp(1. - near / px, 0., 1.);
    if (cov > 0.) {
      vec3 p = uO + rd * min(t, far), n = grad(p), l = normalize(uM * vec3(-.45, -.8, -.55)), v = -rd; float k = clamp(dot(n, l), 0., 1.), w = .5 + .5 * dot(n, l), rim = pow(1. - clamp(dot(n, v), 0., 1.), 2.6), ao = clamp(.45 + body(p + n * .07) / .07 * .55, 0., 1.);
      vec3 c = wear(p, .0015 + px * t) * mix(vec3(.25, .28, .35), vec3(1.18, 1.16, 1.12), pow(w, 1.4)) * (.6 + .4 * ao) + vec3(.05) * pow(k, 12.) + vec3(.22, .55, .72) * rim * .5;
      col = vec4(c, 1.) * cov * uBody;
    }
    if (hit < .5) t = 1e3;
    // 방망이: 자루와 끝
    float hm = 0.; near = 1e3; for (int i = 0; i < 40; i++) { float d = mace(uO + rd * tm); near = min(near, d / tm); if (d < .001 * tm) { hm = 1.; break; } tm += d; if (tm > far + 1.) break; }
    float cm = hm > .5 ? 1. : clamp(1. - near / px, 0., 1.);
    if (cm > 0. && tm < t) { vec3 p = uO + rd * tm, n = normalize(p - J[14]), l = normalize(uM * vec3(-.45, -.8, -.55)); bool ball = length(p - J[14]) < uR * 1.05; float w = .5 + .5 * dot(n, l), rim = pow(1. - clamp(dot(n, -rd), 0., 1.), 2.2); vec3 c = ball ? mix(vec3(.05, .065, .09), vec3(.42, .5, .58), pow(w, 2.4)) + vec3(.39, .80, .96) * rim * .9 : vec3(.45, .78, .92); col = over(vec4(c, 1.) * cm * uBody, col); }
  }
  // 바닥: 0.5m마다 고리, 발밑 그늘
  if (uFloor > .001 && rd.y > .002) {
    float tf = (uY - uO.y) / rd.y; vec3 p = uO + rd * tf; float r = length(p.xz);
    if (tf > 0. && r < 2.6) {
      float w = tf * px, e = w / max(rd.y, .05), g = 0., q = abs(fract(r * 2. + .5) - .5) * .5; if (r > .2) g = max(g, 1. - smoothstep(e * .6, e * 1.6, q)); float a = atan(p.z, p.x), h = abs(fract(a * 1.909859 + .5) - .5) / 1.909859 * r; if (r > .5) g = max(g, .7 * (1. - smoothstep(w * .6, w * 1.6, h)));
      float sh = 1.; for (int i = 0; i < 9; i++) { float y = .03 + float(i) * float(i) * .021; sh = min(sh, clamp(body(p - vec3(0., y, 0.)) / (.05 + y * .35), 0., 1.)); } sh = min(sh, clamp((length(p.xz - J[14].xz) - uR * .3) / (uR * 1.1), 0., 1.) * .5 + .5);
      float fade = 1. - smoothstep(1.1, 2.4, r); vec4 f = vec4(vec3(.62, .74, .84) * g * .34 * fade, g * .34 * fade); f = over(f, vec4(0., 0., 0., (1. - sh) * .62 * fade)); f = over(f, vec4(.075, .098, .135, 1.) * .55 * fade); col = over(col, f * uFloor);
    }
  }
  gl_FragColor = col;
}`;
// 영상에서 옷 색을 떠 오지 못했을 때의 색
export const WEAR = [[0.46, 0.53, 0.62], [0.13, 0.17, 0.25], [0.83, 0.78, 0.74], [0.83, 0.78, 0.74], [0.09, 0.11, 0.15], [0.9, 0.93, 0.97], [0.83, 0.78, 0.74]];
let gl = null, cv = null, prog = null, loc = {}, dead = false, lost = 0;
function boot() {
  if (gl || dead) return; cv = document.createElement('canvas'); const o = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' };
  gl = cv.getContext('webgl', o); if (!gl || !(gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT) || {}).precision) { gl = null; dead = true; return; }
  const sh = (t, s) => { const q = gl.createShader(t); gl.shaderSource(q, s); gl.compileShader(q); if (!gl.getShaderParameter(q, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(q)); return q; };
  prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { gl = null; dead = true; return; }
  gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const p = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  for (const u of ['uC', 'uF', 'uH', 'uBody', 'uFloor', 'uY', 'uR', 'uO', 'uP', 'uM', 'uCh', 'uPe', 'uFace', 'J', 'uW']) loc[u] = gl.getUniformLocation(prog, u);
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); gl = null; dead = true; if (++lost <= 3) setTimeout(() => { dead = false; }, 1000); });   // 기기가 그림 자리를 거둬 가도 세 번까지는 다시 연다
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mix = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u), len = a => Math.hypot(...a) || 1, unit = a => { const l = len(a); return a.map(v => v / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const frame = (side, down) => { const y = unit(down), s = dot(side, y), x = unit(side.map((v, i) => v - s * y[i])); return [...x, ...y, ...cross(x, y)]; };

// 뼈대 → 덩어리 자리. p = { 관절번호: [x,y,z] }, head · grip · ball
export function pose(p, head, grip, ball, face = null) {
  const S = mix(p[11], p[12], 0.5), G = mix(p[23], p[24], 0.5), down = sub(G, S), ch = frame(sub(p[12], p[11]), down), pe = frame(sub(p[24], p[23]), down), foot = a => { const f = unit([a[0] * 0.25, 0, 1]); return [a[0] + f[0] * 0.17, a[1] + 0.045, a[2] + f[2] * 0.17]; };
  const sh = q => mix(p[q], S, 0.06), hp = q => { const v = mix(p[q], G, 0.14); return [v[0], v[1] + 0.03, v[2]]; };   // 관절 점은 살 두께만큼 안쪽으로 조금 모은다
  const hand = (w, e) => { const to = sub(grip, p[w]), l = len(to), u = l < 0.24 ? unit(to) : unit(sub(p[w], p[e])); return p[w].map((v, i) => v + u[i] * Math.min(0.085, l)); };   // 자루를 쥔 손은 자루 쪽으로, 놓은 손은 아래팔이 가던 쪽으로
  return { J: [sh(11), sh(12), p[13], p[14], p[15], p[16], hp(23), hp(24), p[25], p[26], p[27], p[28], head, grip, ball, mix(S, G, 0.3), mix(S, G, 0.97), mix(S, head, 0.02), mix(S, head, 0.62), foot(p[27]), foot(p[28]), mix(S, G, 0.64), hand(15, 13), hand(16, 14)], ch, pe, face: face || [ch[6], ch[7], ch[8]] };
}
// 몸에 가려졌나: 그 점에서 카메라 쪽으로 가는 길에 몸이 있나(길을 그릴 때 쓴다). 굵기는 그림의 몸과 같은 어림값
const CAP = [[0, 2, 0.05], [1, 3, 0.05], [2, 4, 0.037], [3, 5, 0.037], [6, 8, 0.072], [7, 9, 0.072], [8, 10, 0.047], [9, 11, 0.047], [17, 18, 0.05], [15, 16, 0.13], [0, 1, 0.075]];
export function hidden(B, a, eye) {
  const d = sub(eye, a), l = len(d), J = B.J; let t = 0.03;
  for (let i = 0; i < 14 && t < Math.min(l, 2.4); i++) { const p = a.map((v, q) => v + d[q] / l * t); let m = len(sub(p, J[12])) - 0.1; for (const [m0, m1, r] of CAP) { const q = sub(p, J[m0]), e = sub(J[m1], J[m0]), h = Math.min(1, Math.max(0, dot(q, e) / (dot(e, e) || 1))); m = Math.min(m, Math.hypot(q[0] - e[0] * h, q[1] - e[1] * h, q[2] - e[2] * h) - r); } if (m < 0.004) return true; t += Math.max(0.02, m); }
  return false;
}
// 그림 한 장. w × h px, view = { u0, v0, px } (그림 안 자리), cam = { yaw, pitch, zoom }. 돌려주는 캔버스는 다음 그림까지만 쓴다
export function figure(Q, B, w, h, view, cam, { body = 1, floor = 1, R = 0.1 } = {}) {
  boot(); if (!gl || gl.isContextLost()) return null;
  w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const { yaw = 0, pitch = 0, zoom = 1, dist = Q.D } = cam, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = -Math.sin(pitch);
  // orbit.js의 lens()와 같은 카메라: 몸이 도는 대신 카메라가 반대로 돈다
  const inv = v => { const y = v[1] * cp - v[2] * sp, z = v[1] * sp + v[2] * cp; return [v[0] * cy - z * sy, y, v[0] * sy + z * cy]; }, [px, py, pz] = Q.pivot, O = inv([-px, Q.eye - py, -dist - pz]), M = [inv([1, 0, 0]), inv([0, 1, 0]), inv([0, 0, 1])];
  gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.uniform2f(loc.uC, view.u0, view.v0); gl.uniform1f(loc.uF, view.px * zoom * dist); gl.uniform1f(loc.uH, h); gl.uniform1f(loc.uBody, body); gl.uniform1f(loc.uFloor, floor); gl.uniform1f(loc.uY, Q.floor + 0.03); gl.uniform1f(loc.uR, R); gl.uniform3f(loc.uO, O[0] + px, O[1] + py, O[2] + pz); gl.uniform3f(loc.uP, px, py, pz); gl.uniform3f(loc.uFace, ...B.face);
  gl.uniformMatrix3fv(loc.uM, false, new Float32Array(M.flat())); gl.uniformMatrix3fv(loc.uCh, false, new Float32Array(B.ch)); gl.uniformMatrix3fv(loc.uPe, false, new Float32Array(B.pe)); gl.uniform3fv(loc.J, new Float32Array(B.J.flat())); gl.uniform3fv(loc.uW, new Float32Array((Q.wear || WEAR).flat()));
  gl.drawArrays(gl.TRIANGLES, 0, 3); return cv;
}
export const canFigure = () => { boot(); return !!gl; };
