/* ─────────────────────────────────────────────────────────────────────────────
   Loading screen: a code-driven motion study of the lion, about 6 seconds long
   (a 9-second timeline played at SPEED × 1.5).
   The lion artwork (assets/lion-ldn.png) is turned into a voxel mask, extruded
   into a thin plate, and turned one full revolution while it passes through five
   machine-vision treatments: scan-line → object detection → LiDAR point cloud →
   blueprint → skeleton tracking. Then the turn eases to a stop facing front, a
   last scan wipes the hologram into the lion from the club emblem
   (assets/chelsea-lion.svg, cut from assets/chelsea-emblem.svg),
   and the loader is pushed up off the screen as the hero pushes in beneath it.
   One 2D canvas, no 3D library.
   ──────────────────────────────────────────────────────────────────────────── */
(() => {
  const el = document.getElementById('loader');
  if (!el) return;

  const PHASES = 5;
  const PH = 1.2;               // seconds per treatment
  const SCAN_END = PHASES * PH; // 6.0 s: treatments done, the crest turns solid
  const SETTLE = 1.2;           // the turn eases to a stop, facing front, by 7.2 s
  const PUSH = 8.0;             // the loader starts pushing up and off the screen
  const TOTAL = 8.9;            // the hero has pushed fully into place
  const XF = 0.4;               // cross-fade length between treatments
  const SPEED = 1.5;            // the whole study plays this much faster than the timings above (8.9 s → about 5.9 s)
  const D = 0.16;               // plate depth, relative to lion height
  const ZF = -D / 2, ZB = D / 2;  // front face is toward the camera

  // One full turn at a constant 50°/s, then a linear slow-down that lands exactly on
  // the front view: 30° + 6 s × 50°/s = 330°, plus 50°/s × 1.2 s ÷ 2 = 30° → 360°.
  // The two edge-on moments fall on cuts (1.2 s and 4.8 s), inside the cross-fades.
  const DEG = Math.PI / 180, YAW0 = 30 * DEG, SPIN = 50 * DEG;

  const BLUE = '3,70,148';
  const GOLD = '219,161,17', CREAM = '255,222,140', WHITE = '255,255,255', PERI = '106,122,181', BG = '#02060f';

  // Joint positions, measured in the 554 × 554 source image.
  const KP = {
    ring:[185,104], staffEnd:[189,330], head:[292,92], snout:[333,108], neck:[282,148], mane:[378,158],
    paw:[205,166], chest:[268,190], lowPaw:[176,244], hip:[292,272], lKnee:[250,304], lFoot:[222,357],
    rKnee:[328,310], rFoot:[318,357], tail:[345,280], tailTip:[386,214]
  };
  const BONES = [['head','snout'],['head','neck'],['neck','mane'],['neck','chest'],['neck','paw'],['paw','ring'],
    ['chest','lowPaw'],['chest','hip'],['hip','lKnee'],['lKnee','lFoot'],['hip','rKnee'],['rKnee','rFoot'],['hip','tail'],['tail','tailTip']];
  const TAGGED = ['head','ring','tailTip','rFoot'];

  // This script runs before the page's CDN scripts, so it can't rely on GSAP or Lenis
  // at start-up. The page reads the `is-loading` class to pause smooth scroll, and the
  // hero's entrance is pure CSS (`ld-hold` → `hero-in`).
  const root = document.documentElement;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ── page hand-off ─────────────────────────────────────────── */
  let revealed = false, finished = false;
  function revealHero(){
    if (revealed) return; revealed = true;
    root.classList.remove('ld-hold'); root.classList.add('hero-in');
  }
  function finish(){
    if (finished) return; finished = true;
    revealHero();
    el.remove();
    if ($main) $main.style.transform = '';
    root.classList.remove('is-loading');
    if (typeof lenis !== 'undefined' && lenis) lenis.start();
    if (window.ScrollTrigger) ScrollTrigger.refresh();
  }

  if (reduceMotion){ el.remove(); return; }

  // lock the page underneath and hold the hero for its entrance
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  scrollTo(0, 0);
  root.classList.add('is-loading', 'ld-hold');

  /* ── canvas ────────────────────────────────────────────────── */
  const cv = el.querySelector('canvas'), ctx = cv.getContext('2d');
  const $bar = el.querySelector('.ld-bar i'), $main = document.querySelector('main');

  let W = 0, H = 0, DPR = 1;
  function size(){
    DPR = Math.min(2, devicePixelRatio || 1);
    W = innerWidth || 1280; H = innerHeight || 800;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
  }
  size(); addEventListener('resize', size);

  /* ── build the model from the artwork ──────────────────────── */
  let M = null;
  function build(img){
    const w = img.naturalWidth, h = img.naturalHeight, k = w / 554;
    const oc = document.createElement('canvas'); oc.width = w; oc.height = h;
    const o = oc.getContext('2d', { willReadFrequently: true });
    o.drawImage(img, 0, 0);
    const d = o.getImageData(0, 0, w, h).data;           // throws on file:// (tainted), caught below
    const ink = (x, y) => { const i = (y * w + x) * 4; return d[i + 2] - (d[i] + d[i + 1]) / 2 > 70; };

    // crop: drop the wordmark under the lion (last ink band, then the gap above it)
    const rows = new Int32Array(h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (ink(x, y)) rows[y]++;
    let top = 0; while (top < h && !rows[top]) top++;
    let y = h - 1; while (y > 0 && !rows[y]) y--;
    const lastInk = y;
    while (y > 0 && rows[y]) y--; while (y > 0 && !rows[y]) y--;
    let bottom = (y - top > h * .25) ? y : lastInk;
    let left = w, right = 0;
    for (let yy = top; yy <= bottom; yy++) for (let x = 0; x < w; x++) if (ink(x, yy)){ if (x < left) left = x; if (x > right) right = x; }

    const GH = 180, s = GH / (bottom - top + 1), GW = Math.ceil((right - left + 1) * s);
    const grid = new Uint8Array(GW * GH);
    for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++){
      const sx = Math.min(w - 1, Math.floor(left + (gx + .5) / s)), sy = Math.min(h - 1, Math.floor(top + (gy + .5) / s));
      grid[gy * GW + gx] = ink(sx, sy) ? 1 : 0;
    }
    const at = (gx, gy) => gx >= 0 && gy >= 0 && gx < GW && gy < GH && grid[gy * GW + gx] === 1;
    const nx = gx => (gx - GW / 2) / GH, ny = gy => (gy - GH / 2) / GH;

    const fill = [], edge = [], runs = [];
    for (let gy = 0; gy < GH; gy++){
      let run = -1;
      for (let gx = 0; gx <= GW; gx++){
        const on = at(gx, gy);
        if (on){
          fill.push(nx(gx), ny(gy), (gx + gy) & 1, (gx % 3 === 0 && gy % 3 === 0) ? 1 : 0);
          if (!at(gx - 1, gy) || !at(gx + 1, gy) || !at(gx, gy - 1) || !at(gx, gy + 1)) edge.push(nx(gx), ny(gy), (gx + gy) % 6);
          if (run < 0) run = gx;
        } else if (run >= 0){ if (gy % 2 === 0) runs.push(nx(run), nx(gx - 1), ny(gy)); run = -1; }
      }
    }
    // LiDAR cloud: both faces + extruded walls, each with a random reveal key
    const cloud = [];
    for (let i = 0; i < fill.length; i += 4){
      const gx = Math.round(fill[i] * GH + GW / 2), gy = Math.round(fill[i + 1] * GH + GH / 2);
      if (gx % 2 === 0 && gy % 2 === 0){ cloud.push(fill[i], fill[i + 1], ZF, Math.random()); cloud.push(fill[i], fill[i + 1], ZB, Math.random()); }
    }
    for (let i = 0; i < edge.length; i += 6) for (const z of [ZF * .5, 0, ZB * .5]) cloud.push(edge[i], edge[i + 1], z, Math.random());

    const kp = {};
    for (const key in KP){ const [x, yy] = KP[key]; kp[key] = [((x * k - left) * s - GW / 2) / GH, ((yy * k - top) * s - GH / 2) / GH]; }
    const ekey = new Float32Array(edge.length / 3).map(() => Math.random());

    // The finished crest: the artwork's own silhouette, upsampled to ~1200 px tall and
    // re-thresholded with a narrow soft edge, so it stays sharp when it fills the
    // screen at 2× pixel density. Tinted white.
    const cw = right - left + 1, ch = bottom - top + 1, up = Math.max(1, Math.min(4, 1200 / ch));
    const UW = Math.round(cw * up), UH = Math.round(ch * up);
    const big = document.createElement('canvas'); big.width = UW; big.height = UH;
    const bg = big.getContext('2d', { willReadFrequently: true });
    bg.imageSmoothingEnabled = true; bg.imageSmoothingQuality = 'high';
    bg.drawImage(img, left, top, cw, ch, 0, 0, UW, UH);
    const src = bg.getImageData(0, 0, UW, UH).data;
    const tint = rgb => {
      const c = document.createElement('canvas'); c.width = UW; c.height = UH;
      const g = c.getContext('2d'), out = g.createImageData(UW, UH), [R, G, B] = rgb.split(',').map(Number);
      for (let i = 0; i < src.length; i += 4){
        const v = (src[i + 2] - (src[i] + src[i + 1]) / 2 - 38) / 36, a = v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v);
        out.data[i] = R; out.data[i + 1] = G; out.data[i + 2] = B; out.data[i + 3] = Math.round(a * 255);
      }
      g.putImageData(out, 0, 0); return c;
    };
    const art = { front: tint(WHITE), w: UW, h: UH, x0: -GW / 2 / GH, x1: (cw * s - GW / 2) / GH };
    M = { fill: new Float32Array(fill), edge: new Float32Array(edge), ekey, runs: new Float32Array(runs),
          cloud: new Float32Array(cloud), kp, hw: GW / 2 / GH, aspect: GW / GH, cell: 1 / GH, art };
  }

  /* ── camera ────────────────────────────────────────────────── */
  const cam = { ca: 1, sa: 0, cp: 1, sp: 0, S: 300, cx: 0, cy: 0, persp: 2.8, yaw: 0, pitch: 0 };
  let PX = 0, PY = 0, PZ = 0, PF = 1;
  function P(x, y, z){
    const x1 = x * cam.ca + z * cam.sa, z1 = -x * cam.sa + z * cam.ca;
    const y1 = y * cam.cp - z1 * cam.sp, z2 = y * cam.sp + z1 * cam.cp;
    const f = cam.persp / (cam.persp + z2);
    PX = cam.cx + x1 * cam.S * f; PY = cam.cy + y1 * cam.S * f; PZ = z2; PF = f;
  }
  // Constant-speed turn, then a linear slow-down to the front view. The shallow tilt
  // relaxes to level so the finished crest faces the viewer square-on.
  const base = { S: 300, cx: 0, cy: 0 };
  function setCamera(t){
    const tau = Math.min(Math.max(t - SCAN_END, 0), SETTLE);
    cam.yaw = YAW0 + SPIN * (Math.min(t, SCAN_END) + tau - tau * tau / (2 * SETTLE));
    cam.pitch = (-.09 + .03 * Math.sin(t * Math.PI * 2 / SCAN_END)) * (1 - smooth((t - 5.4) / 1.8));
    cam.ca = Math.cos(cam.yaw); cam.sa = Math.sin(cam.yaw); cam.cp = Math.cos(cam.pitch); cam.sp = Math.sin(cam.pitch);
    base.S = cam.S = Math.min(W, H) * (W < 700 ? .5 : .56);
    base.cx = cam.cx = W * .5; base.cy = cam.cy = H * .47;
  }

  /* ── helpers ───────────────────────────────────────────────── */
  const rgba = (c, a) => `rgba(${c},${a})`;
  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const ease = v => v < .5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2;
  const smooth = v => { v = clamp01(v); return v * v * (3 - 2 * v); };
  const font = (px, weight = 500) => `${weight} ${px}px "Clash Grotesk", Inter, system-ui, sans-serif`;
  function label(text, x, y, a = .9, px = 11, color = WHITE){
    ctx.font = font(px); ctx.fillStyle = rgba(color, a);
    const w = ctx.measureText(text).width;
    ctx.fillText(text, Math.max(8, Math.min(x, W - w - 8)), y);   // keep readouts on-screen
  }
  function brackets(x, y, w, h, len, color, a = 1, lw = 1.2){
    ctx.strokeStyle = rgba(color, a); ctx.lineWidth = lw; ctx.beginPath();
    ctx.moveTo(x, y + len); ctx.lineTo(x, y); ctx.lineTo(x + len, y);
    ctx.moveTo(x + w - len, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + len);
    ctx.moveTo(x + w, y + h - len); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w - len, y + h);
    ctx.moveTo(x + len, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + h - len);
    ctx.stroke();
  }
  function projectedBounds(step = 4){
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const e = M.edge;
    for (let i = 0; i < e.length; i += 3 * step) for (const z of [ZF, ZB]){
      P(e[i], e[i + 1], z); if (PX < x0) x0 = PX; if (PX > x1) x1 = PX; if (PY < y0) y0 = PY; if (PY > y1) y1 = PY;
    }
    return { x0, y0, x1, y1 };
  }
  const kpAt = (key, z = 0) => { P(M.kp[key][0], M.kp[key][1], z); return [PX, PY]; };

  // seeded noise so detection boxes shimmer but stay put
  let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  /* ── 01 · scan-line ─────────────────────────────────────────── */
  function scanline(t, p){
    const r = M.runs, lw = Math.max(1, cam.S / 240), sweep = -.62 + 1.24 * ease(p);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = lw;
    // back face, a faint periwinkle trace that shows the plate's depth as it turns
    ctx.strokeStyle = rgba(PERI, .16); ctx.beginPath();
    for (let i = 0; i < r.length; i += 3){ P(r[i], r[i + 2], ZB); ctx.moveTo(PX, PY); P(r[i + 1], r[i + 2], ZB); ctx.lineTo(PX, PY); }
    ctx.stroke();
    // scanned rows glow gold; rows ahead of the beam stay faint
    const scanned = new Path2D(), pending = new Path2D();
    for (let i = 0; i < r.length; i += 3){
      const path = r[i + 2] < sweep ? scanned : pending;
      P(r[i], r[i + 2], ZF); path.moveTo(PX, PY); P(r[i + 1], r[i + 2], ZF); path.lineTo(PX, PY);
    }
    ctx.strokeStyle = rgba(GOLD, .12); ctx.stroke(pending);
    ctx.strokeStyle = rgba(GOLD, .2); ctx.lineWidth = lw * 3.2; ctx.stroke(scanned);
    ctx.strokeStyle = rgba(GOLD, .85); ctx.lineWidth = lw; ctx.stroke(scanned);
    // the rows under the beam burn cream
    ctx.beginPath();
    for (let i = 0; i < r.length; i += 3){
      if (Math.abs(r[i + 2] - sweep) > .045) continue;
      P(r[i], r[i + 2], ZF); ctx.moveTo(PX, PY); P(r[i + 1], r[i + 2], ZF); ctx.lineTo(PX, PY);
    }
    ctx.strokeStyle = rgba(CREAM, 1); ctx.lineWidth = lw * 1.6; ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    // the beam across the screen
    P(0, sweep, ZF);
    ctx.fillStyle = rgba(CREAM, .5); ctx.fillRect(0, PY, W, 1);
    ctx.fillStyle = rgba(CREAM, .06); ctx.fillRect(0, PY - 18, W, 36);
    label(`SCAN  ${String(Math.round(p * 100)).padStart(3, '0')}`, W - 120, PY - 8, .85, 11, CREAM);
    label(`ROW ${String(Math.round(clamp01(sweep + .5) * 180)).padStart(3, '0')}/180`, 24, PY - 8, .6);
  }

  /* ── 02 · object detection ──────────────────────────────────── */
  const SATS = [
    { u: .16, v: .3, w: 58, h: 130 }, { u: .7, v: .17, w: 66, h: 150 }, { u: .8, v: .25, w: 52, h: 124 },
    { u: .66, v: .52, w: 48, h: 48 }, { u: .25, v: .6, w: 40, h: 116 }, { u: .84, v: .64, w: 14, h: 70 },
    { u: .72, v: .74, w: 12, h: 80 }, { u: .34, v: .82, w: 36, h: 86 }
  ];
  function detection(t, p){
    const f = M.fill, k = cam.S / 340, sz = Math.max(1.4, 2.3 * k);
    const a = new Path2D(), b = new Path2D();
    for (let i = 0; i < f.length; i += 4){ if (!f[i + 3]) continue; P(f[i], f[i + 1], ZF); (f[i + 2] ? a : b).rect(PX, PY, sz * PF, sz * PF); }
    ctx.fillStyle = rgba(GOLD, .95); ctx.fill(a);
    ctx.fillStyle = rgba(CREAM, .4); ctx.fill(b);
    const e = M.edge; ctx.fillStyle = rgba(PERI, .5); ctx.beginPath();
    for (let i = 0; i < e.length; i += 6){ P(e[i], e[i + 1], ZB); ctx.rect(PX, PY, 1, 1); }
    ctx.fill();

    const bb = projectedBounds(), pad = 14, bx = bb.x0 - pad, by = bb.y0 - pad, bw = bb.x1 - bb.x0 + pad * 2, bh = bb.y1 - bb.y0 + pad * 2;
    ctx.strokeStyle = rgba(WHITE, .18); ctx.lineWidth = 1; ctx.strokeRect(bx, by, bw, bh);
    brackets(bx, by, bw, bh, 16, WHITE, .95, 1.5);
    label(`obj: 00   chelsea lion   conf: ${(.96 + .015 * Math.sin(t * 3)).toFixed(2)}`, bx, by - 9, .95, 11);

    // satellite boxes, linked back to the lion; each eases in after the last
    P(0, 0, 0); const ox = PX, oy = PY;
    const tick = Math.floor(t * 8);   // the noise inside the boxes refreshes 8× a second
    SATS.forEach((s, i) => {
      const al = smooth((p - i * .06) / .15); if (!al) return;
      const sc = Math.max(.6, k), w = s.w * sc, h = s.h * sc;
      const x = s.u * W + Math.sin(t * .9 + i) * 6 - w / 2;
      const y = Math.min(H - 170 - h, Math.max(118, s.v * H + Math.cos(t * .8 + i) * 5 - h / 2));   // clear of the HUD
      const cx = x + w / 2, cy = y + h / 2;
      ctx.strokeStyle = rgba(WHITE, .3 * al); ctx.lineWidth = .8; ctx.beginPath(); ctx.moveTo(ox, oy);
      ctx.quadraticCurveTo((ox + cx) / 2 + (i % 2 ? 140 : -140), (oy + cy) / 2 + (i % 3 ? -90 : 90), cx, cy); ctx.stroke();
      ctx.strokeStyle = rgba(PERI, .9 * al); ctx.lineWidth = 1; ctx.strokeRect(x, y, w, h);
      seed = 7 + i * 131 + tick * 977;
      const n = Math.floor(w * h / 70);
      for (let j = 0; j < n; j++){ ctx.fillStyle = rnd() > .7 ? rgba(GOLD, (.3 + rnd() * .6) * al) : rgba(WHITE, (.15 + rnd() * .4) * al); ctx.fillRect(x + 3 + rnd() * (w - 6), y + 3 + rnd() * (h - 6), 1.6, 1.6); }
      ctx.fillStyle = rgba(PERI, al); ctx.beginPath(); ctx.arc(cx, y + Math.min(h, 24) * .6, 3, 0, 7); ctx.fill();
      label(`x: ${Math.round(cx)}  y: ${Math.round(cy)}  z: ${Math.round(700 + 420 * Math.sin(i * 1.7 + t * 1.2))}`, x, y - 6, .85 * al, 10);
    });
  }

  /* ── 03 · LiDAR point cloud ─────────────────────────────────── */
  const SPECKS = Array.from({ length: 150 }, () => [Math.random(), Math.random(), Math.random() * 6.28]);
  function lidar(t, p){
    const fy = .56;
    ctx.strokeStyle = rgba(PERI, .16); ctx.lineWidth = 1; ctx.beginPath();
    for (let i = -6; i <= 6; i++){
      P(i * .2, fy, -1.2); ctx.moveTo(PX, PY); P(i * .2, fy, 1.2); ctx.lineTo(PX, PY);
      P(-1.2, fy, i * .2); ctx.moveTo(PX, PY); P(1.2, fy, i * .2); ctx.lineTo(PX, PY);
    }
    ctx.stroke();
    for (const [u, v, ph] of SPECKS){ ctx.fillStyle = rgba(PERI, .2 + .3 * Math.sin(t * 2.5 + ph) ** 2); ctx.fillRect(u * W, v * H, 1.5, 1.5); }

    const c = M.cloud, reveal = .15 + .85 * smooth(p * 1.6), ring = -.6 + 1.2 * ease(p), k = cam.S / 340;
    const near = new Path2D(), mid = new Path2D(), far = new Path2D(), hot = new Path2D();
    let shown = 0;
    for (let i = 0; i < c.length; i += 4){
      if (c[i + 3] > reveal) continue;
      P(c[i], c[i + 1], c[i + 2]); shown++;
      const s = Math.max(1, 1.7 * PF * k);
      const path = Math.abs(c[i + 1] - ring) < .012 ? hot : PZ < -.04 ? near : PZ < .04 ? mid : far;
      path.rect(PX, PY, s, s);
    }
    ctx.fillStyle = rgba(PERI, .55); ctx.fill(far);
    ctx.fillStyle = rgba(GOLD, .8); ctx.fill(mid);
    ctx.fillStyle = rgba(CREAM, .95); ctx.fill(near);
    ctx.fillStyle = rgba(WHITE, 1); ctx.fill(hot);
    const bb = projectedBounds(6);
    label(`LIDAR  ${shown.toLocaleString('en-GB')} pts`, bb.x0, bb.y1 + 26, .85, 11, CREAM);
    label(`range ${(11.8 + Math.sin(t * 1.5) * .4).toFixed(2)} m   ring ${String(Math.round((ring + .6) * 64)).padStart(2, '0')}/64`, bb.x0, bb.y1 + 42, .55, 10);
  }

  /* ── 04 · blueprint ─────────────────────────────────────────── */
  function blueprint(t, p){
    ctx.lineWidth = 1;
    ctx.strokeStyle = rgba(PERI, .06); ctx.beginPath();
    for (let x = 0; x < W; x += 16){ ctx.moveTo(x + .5, 0); ctx.lineTo(x + .5, H); }
    for (let y = 0; y < H; y += 16){ ctx.moveTo(0, y + .5); ctx.lineTo(W, y + .5); }
    ctx.stroke();
    ctx.strokeStyle = rgba(PERI, .13); ctx.beginPath();
    for (let x = 0; x < W; x += 80){ ctx.moveTo(x + .5, 0); ctx.lineTo(x + .5, H); }
    for (let y = 0; y < H; y += 80){ ctx.moveTo(0, y + .5); ctx.lineTo(W, y + .5); }
    ctx.stroke();
    const m = 14; ctx.strokeStyle = rgba(PERI, .7); ctx.strokeRect(m + .5, m + .5, W - m * 2, H - m * 2);
    ctx.font = font(9); ctx.fillStyle = rgba(WHITE, .45);
    for (let i = 1; i <= 6; i++){ const x = m + (W - m * 2) * (i - .5) / 6; ctx.fillText(String(i), x, m - 3); ctx.fillText(String(i), x, H - 3); }
    'ABCD'.split('').forEach((c, i) => { const y = m + (H - m * 2) * (i + .5) / 4; ctx.fillText(c, 3, y); ctx.fillText(c, W - 10, y); });
    for (const [x, y] of [[W - m - 34, m + 34], [m + 34, H - m - 34], [W - m - 34, H - m - 34]]){
      ctx.strokeStyle = rgba(PERI, .8); ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.moveTo(x - 12, y); ctx.lineTo(x + 12, y); ctx.moveTo(x, y - 12); ctx.lineTo(x, y + 12); ctx.stroke();
    }

    // model bounding box, dotted
    const hw = M.hw, C = [];
    for (const x of [-hw, hw]) for (const y of [-.5, .5]) for (const z of [ZF, ZB]){ P(x, y, z); C.push([PX, PY]); }
    ctx.setLineDash([2, 4]); ctx.strokeStyle = rgba(PERI, .55); ctx.beginPath();
    [[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]].forEach(([a, b]) => { ctx.moveTo(C[a][0], C[a][1]); ctx.lineTo(C[b][0], C[b][1]); });
    ctx.stroke(); ctx.setLineDash([]);

    // hidden (far) outline dotted, visible outline drawn in
    const e = M.edge, draw = .1 + .9 * smooth(p * 1.6);
    ctx.fillStyle = rgba(PERI, .6); ctx.beginPath();
    for (let i = 0; i < e.length; i += 3){ if (e[i + 2] > 2) continue; P(e[i], e[i + 1], ZF); ctx.rect(PX, PY, 1, 1); }
    ctx.fill();
    const front = new Path2D();
    for (let i = 0, j = 0; i < e.length; i += 3, j++){ if (M.ekey[j] > draw) continue; P(e[i], e[i + 1], ZB); front.rect(PX - .3, PY - .3, 1.7, 1.7); }
    ctx.fillStyle = rgba(GOLD, 1); ctx.fill(front);

    // dimensions
    const X = (25 * M.aspect).toFixed(2), Z = (25 * D).toFixed(2);
    P(0, .5, ZB); label(`X ${X}`, PX - 20, PY + 30, .95, 12);
    P(hw, -.1, ZB); label('Y 25.00', PX < cam.cx ? PX - 74 : PX + 22, PY, .95, 12);
    P(hw, .5, ZF); label(`Z ${Z}`, PX + 16, PY + 22, .95, 12);

    // numbered callouts, easing in
    [['ring', -56, 34, '1'], ['tailTip', 54, 42, '2']].forEach(([key, dx, dy, n], i) => {
      const al = smooth((p - .25 - i * .12) / .2); if (!al) return;
      P(M.kp[key][0], M.kp[key][1], ZB); const x = PX, y = PY;
      ctx.fillStyle = rgba(WHITE, al); ctx.beginPath(); ctx.arc(x, y, 2.5, 0, 7); ctx.fill();
      ctx.strokeStyle = rgba(WHITE, .8 * al); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dx * .78, y + dy * .78); ctx.stroke();
      ctx.beginPath(); ctx.arc(x + dx, y + dy, 11, 0, 7); ctx.stroke();
      label(n, x + dx - 3, y + dy + 4, al, 11);
    });

    if (W >= 760 && H >= 640){
      // mini orthographic views
      const ox = 48, oy = 124, s = 92;
      label('FRONT', ox + 30, oy + s + 26, .8, 9); label('RIGHT', ox + s * M.aspect + 26, oy - 8, .8, 9); label('TOP', ox + 30, oy - 8, .8, 9);
      ctx.fillStyle = rgba(PERI, .5);
      for (let i = 0; i < e.length; i += 9) ctx.fillRect(ox + (e[i] + hw) * s, oy + (e[i + 1] + .5) * s, 1, 1);
      ctx.strokeStyle = rgba(PERI, .5); ctx.strokeRect(ox + s * M.aspect + 18, oy, D * s, s);
      // title block
      const bw = 300, bh = 96, tx = W - bw - 40, ty = H - bh - Math.min(220, H * .26);
      ctx.strokeStyle = rgba(PERI, .8); ctx.lineWidth = 1; ctx.strokeRect(tx + .5, ty + .5, bw, bh);
      ctx.beginPath(); ctx.moveTo(tx, ty + 40.5); ctx.lineTo(tx + bw, ty + 40.5); ctx.moveTo(tx + 160.5, ty + 40); ctx.lineTo(tx + 160.5, ty + bh); ctx.stroke();
      label('CFC · LION', tx + 14, ty + 26, 1, 14, WHITE);
      label(`SCALE 1:1   DEPTH ${Z}`, tx + 14, ty + 62, .8, 9); label('UNITS CREST   2026-27', tx + 14, ty + 82, .8, 9);
      label('REAR ELEVATION', tx + 174, ty + 62, .8, 9); label('SHEET 01   REV A', tx + 174, ty + 82, .8, 9);
    }
  }

  /* ── 05 · skeleton tracking ─────────────────────────────────── */
  const TAGS = ['ring', 'head', 'paw', 'lowPaw', 'tailTip', 'lFoot', 'rFoot'];
  function skeleton(t, p){
    const f = M.fill, e = M.edge;
    ctx.fillStyle = rgba(PERI, .32); ctx.beginPath();
    for (let i = 0; i < f.length; i += 4){ if (!f[i + 3]) continue; P(f[i], f[i + 1], ZF); ctx.rect(PX, PY, 1.5, 1.5); }
    ctx.fill();
    ctx.fillStyle = rgba(GOLD, .45); ctx.beginPath();
    for (let i = 0; i < e.length; i += 6){ P(e[i], e[i + 1], ZF); ctx.rect(PX, PY, 1.2, 1.2); }
    ctx.fill();
    const S = {};
    for (const key in M.kp) S[key] = kpAt(key, 0);

    // long tracking rays off-canvas, like the reference capture
    const ext = (a, b) => { const dx = a[0] - b[0], dy = a[1] - b[1], L = Math.hypot(dx, dy) || 1; return [a[0] + dx / L * 2000, a[1] + dy / L * 2000]; };
    const ray = smooth(p / .3);
    ctx.strokeStyle = rgba(WHITE, .45 * ray); ctx.lineWidth = .8; ctx.beginPath();
    let r = ext(S.ring, S.staffEnd); ctx.moveTo(S.ring[0], S.ring[1]); ctx.lineTo(r[0], r[1]);
    r = ext(S.lFoot, S.rFoot); ctx.moveTo(S.lFoot[0], S.lFoot[1]); ctx.lineTo(r[0], r[1] + 260);
    ctx.stroke();
    ctx.setLineDash([3, 4]); ctx.strokeStyle = rgba(GOLD, .7); ctx.beginPath(); ctx.moveTo(S.ring[0], S.ring[1]); ctx.lineTo(S.staffEnd[0], S.staffEnd[1]); ctx.stroke(); ctx.setLineDash([]);

    // each bone grows out of its parent joint
    const grow = smooth(p * 1.5) * BONES.length;
    ctx.strokeStyle = rgba(WHITE, .9); ctx.lineWidth = 1.3; ctx.beginPath();
    BONES.forEach(([a, b], i) => {
      const g = clamp01(grow - i); if (!g) return;
      ctx.moveTo(S[a][0], S[a][1]); ctx.lineTo(S[a][0] + (S[b][0] - S[a][0]) * g, S[a][1] + (S[b][1] - S[a][1]) * g);
    });
    ctx.stroke();
    ctx.fillStyle = rgba(WHITE, 1);
    for (const key in S){ ctx.beginPath(); ctx.arc(S[key][0], S[key][1], 2.6, 0, 7); ctx.fill(); }
    TAGS.forEach((key, i) => {
      const al = smooth((p - .1 - i * .06) / .15); if (!al) return;
      const [x, y] = S[key], s = 26, col = i % 2 ? PERI : GOLD;
      ctx.fillStyle = rgba(col, .16 * al); ctx.fillRect(x - s / 2, y - s / 2, s, s);
      brackets(x - s / 2, y - s / 2, s, s, 7, col, al, 1.4);
      label(`x: ${Math.round(x)}  y: ${Math.round(y)}`, x + 16, y - 16, .95 * al, 11);
    });
    label(`TRACK  ${Object.keys(S).length} joints   ${BONES.length} bones   lock ${(97 + Math.sin(t * 2)).toFixed(1)}%`, 24, H - 60, .7, 10);
  }

  /* ── 06 · scan complete: hologram → the emblem's lion ──────── */
  // The lion SVG is rasterised once at exactly the pixel size it will be shown
  // (re-done if the window is resized), so it is as sharp as the screen allows.
  // It sits on the plate's front face, LH model units tall, centred like the hologram.
  const LH = 1.04, LA = 800 / 1034;   // height, and width ÷ height of chelsea-lion.svg
  const LION = new Image(); let lionOK = false, lionC = null;
  LION.onload = () => { lionOK = true; }; LION.src = 'assets/chelsea-lion.svg';
  function lionCanvas(){
    const ph = Math.max(64, Math.round(LH * cam.S * DPR)), pw = Math.round(ph * LA);
    if (!lionC || lionC.height !== ph){
      lionC = document.createElement('canvas'); lionC.width = pw; lionC.height = ph;
      const g = lionC.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(LION, 0, 0, pw, ph);
    }
    return lionC;
  }
  function svgLion(wy){               // rows above model-y `wy` are revealed
    const c = lionCanvas(), w = c.width, h = c.height, hx = LH * LA / 2, hy = LH / 2;
    const rows = Math.max(0, Math.min(h, Math.round((wy + hy) / LH * h))); if (!rows) return;
    P(-hx, -hy, ZF); const ax = PX, ay = PY;
    P(hx, -hy, ZF); const bx = PX, by = PY;
    P(-hx, hy, ZF); const cx = PX, cy = PY;
    ctx.setTransform(DPR * (bx - ax) / w, DPR * (by - ay) / w, DPR * (cx - ax) / h, DPR * (cy - ay) / h, DPR * ax, DPR * ay);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(c, 0, 0, w, rows, 0, 0, w, rows);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  // Fallback if the SVG can't load: the lion artwork, rebuilt at high resolution in
  // white and mapped onto the plate's front face.
  function face(img, z, wy){
    const A = M.art, rows = Math.max(0, Math.min(A.h, Math.round((wy + .5) * A.h))); if (!rows) return;
    P(A.x0, -.5, z); const ax = PX, ay = PY;
    P(A.x1, -.5, z); const bx = PX, by = PY;
    P(A.x0, .5, z); const cx = PX, cy = PY;
    ctx.setTransform(DPR * (bx - ax) / A.w, DPR * (by - ay) / A.w, DPR * (cx - ax) / A.h, DPR * (cy - ay) / A.h, DPR * ax, DPR * ay);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, A.w, rows, 0, 0, A.w, rows);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  function crest(wy = 1){            // rows above model-y `wy` are solid
    face(M.art.front, ZF, wy);
  }
  function glow(a){
    if (a <= 0) return;
    P(0, 0, 0);
    const R = cam.S * .95, g = ctx.createRadialGradient(PX, PY, 0, PX, PY, R);
    g.addColorStop(0, rgba(PERI, .32 * a)); g.addColorStop(1, rgba(PERI, 0));
    ctx.fillStyle = g; ctx.fillRect(PX - R, PY - R, R * 2, R * 2);
  }
  function complete(t){
    // one last scan wipes top to bottom: hologram below the line, the emblem's lion above
    const w = ease(clamp01((t - SCAN_END) / 1)), wy = -LH / 2 - .02 + (LH + .04) * w;
    glow(smooth((t - SCAN_END - .2) / .8));
    if (w < 1){
      const f = M.fill, k = cam.S / 340, sz = Math.max(1.4, 2.3 * k), a = new Path2D();
      for (let i = 0; i < f.length; i += 4){ if (!f[i + 3] || f[i + 1] < wy) continue; P(f[i], f[i + 1], ZF); a.rect(PX, PY, sz * PF, sz * PF); }
      ctx.fillStyle = rgba(GOLD, .9); ctx.fill(a);
    }
    if (lionOK) svgLion(wy); else crest(wy);
    if (w > 0 && w < 1){
      P(0, wy, ZF);
      ctx.fillStyle = rgba(CREAM, .75 * (1 - w * w)); ctx.fillRect(0, PY, W, 1);
      ctx.fillStyle = rgba(CREAM, .06 * (1 - w)); ctx.fillRect(0, PY - 18, W, 36);
    }
  }
  const DRAW = [scanline, detection, lidar, blueprint, skeleton, complete];
  const LAST = DRAW.length - 1;

  /* ── loop ──────────────────────────────────────────────────── */
  let t0 = null;
  // Dev aid: index.html?loader=1.35 freezes the study at 1.35 s for inspection.
  const FREEZE = parseFloat(new URLSearchParams(location.search).get('loader'));
  function drawPhase(i, t, alpha){
    if (alpha <= .002) return;
    ctx.globalAlpha = alpha;
    DRAW[i](t, clamp01((t - i * PH) / PH));
    ctx.globalAlpha = 1;
  }
  function frame(now){
    if (finished) return;
    if (t0 === null) t0 = now;
    const t = isNaN(FREEZE) ? (now - t0) / 1000 * SPEED : Math.min(FREEZE, TOTAL - .01);
    if (t >= TOTAL){ finish(); return; }

    setCamera(t);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.globalAlpha = 1; ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);

    // the current treatment, cross-faded with its neighbour around each boundary
    const ph = Math.min(LAST, Math.floor(t / PH));
    const fadeIn = smooth(t / .4);   // first frame eases up from black
    let mix = 1, other = -1;
    const next = (ph + 1) * PH, prev = ph * PH;
    if (ph < LAST && t > next - XF / 2){ other = ph + 1; mix = 1 - smooth((t - (next - XF / 2)) / XF); }
    else if (ph > 0 && t < prev + XF / 2){ other = ph - 1; mix = smooth((t - (prev - XF / 2)) / XF); }
    drawPhase(ph, t, mix * fadeIn);
    if (other >= 0) drawPhase(other, t, (1 - mix) * fadeIn);

    $bar.style.transform = `scaleX(${Math.min(1, t / PUSH)})`;

    // exit: a push. The loader slides up and off while the hero slides up into place
    // right behind it, edge to edge, like one slide pushing out the next.
    if (t >= PUSH - .05) revealHero();
    if (t >= PUSH){
      const e = ease(clamp01((t - PUSH) / (TOTAL - PUSH)));
      el.style.transform = `translate3d(0, ${(-e * 100).toFixed(3)}%, 0)`;
      if ($main) $main.style.transform = `translate3d(0, ${((1 - e) * H).toFixed(2)}px, 0)`;
    } else if ($main && t >= PUSH - .3) $main.style.transform = `translate3d(0, ${H}px, 0)`;
    requestAnimationFrame(frame);
  }

  // Skip goes straight to the push.
  function skip(){
    if (t0 === null){ finish(); return; }
    const t = (performance.now() - t0) / 1000 * SPEED;
    if (t < PUSH) t0 = performance.now() - PUSH * 1000 / SPEED;
  }
  el.querySelector('.ld-skip').addEventListener('click', skip);
  addEventListener('keydown', e => { if (e.key === 'Escape' && !finished) skip(); });

  const img = new Image();
  img.onload = () => {
    try { build(img); } catch (err){ finish(); return; }   // e.g. opened from file:// with no server
    requestAnimationFrame(frame);
  };
  img.onerror = finish;
  img.src = 'assets/lion-ldn.png';
  setTimeout(() => { if (t0 === null) finish(); }, 4000);   // never trap the page behind the loader
})();
