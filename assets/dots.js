/* One swarm of dots, fixed behind the whole site.
   · In the hero it is the lion, always moving: colour drifting through it, a pulse from the
     core, white signals running along the dots, strands growing out and retracting.
   · Scrolling zooms it apart. Some dots fly off, the rest stay as a living field for the whole page.
   · In the crests section the same dots gather into each historic crest, in that crest's colours.
   · Click anywhere and a wave of new Chelsea colours spreads out from that point. */
(() => {
  const cv = document.getElementById('dots');
  if (!cv) return;
  const root = document.documentElement, ctx = cv.getContext('2d');
  const hero = document.querySelector('.hero'), title = document.querySelector('.h-title');
  const crestSec = document.getElementById('crests'), yearEl = document.getElementById('c-year'), nowEl = document.getElementById('c-now'), curEl = document.getElementById('c-cur');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp01 = x => x < 0 ? 0 : x > 1 ? 1 : x;
  const smooth = x => (x = clamp01(x), x * x * (3 - 2 * x));
  const lerp = (a, b, k) => a + (b - a) * k;
  const rand = (a, b) => a + Math.random() * (b - a);

  /* ── colours: one list, one bucket of dots per colour ───────── */
  const colours = [], buckets = [];
  const colourId = hex => { let k = colours.indexOf(hex); if (k < 0){ k = colours.length; colours.push(hex); buckets.push([]); } return k; };
  const ROYAL = colourId('#0B50C0'), BRIGHT = colourId('#2F7FE8'), WHITE = colourId('#F5F5EF'), GOLD = colourId('#DBA111'),
        PALE = colourId('#F6D069'), ICE = colourId('#BCD5F7'), RED = colourId('#D8222F');
  // [core, body, limbs, tips, sparkle]. Each click brings the next one in
  const SCHEMES = [
    [ROYAL, BRIGHT, GOLD, PALE, WHITE],     // home: Chelsea blue with gold tips
    [GOLD, PALE, WHITE, ROYAL, WHITE],      // gold
    [WHITE, ICE, BRIGHT, ROYAL, GOLD],      // white and ice
    [ROYAL, WHITE, GOLD, RED, PALE],        // the crest's own blue, white, gold and red
  ];
  // the dots on each trophy's wall: 1 white, 2 gold, 3 blue (window.siteScene, from assets/scene.js)
  const SETS = [null, [WHITE, ICE, WHITE], [GOLD, PALE, GOLD], [ROYAL, BRIGHT, ROYAL]];
  const CRESTS = [
    { file: '1905', label: '1905' },
    { file: '1905-1952', label: '1905—52' },
    { file: '1952-1953', label: '1952—53' },
    { file: '1953-1964', label: '1953—64' },
    { file: '1967-1986', label: '1967—86' },
    { file: '1986-1995', label: '1986—95' },
    { file: '1995-1997', label: '1995—97' },
    { file: '2003-2005', label: '2003—05' },
    { file: '2005-2026', label: '2005—26' },
    { file: '2026', label: '2026' },
  ];

  let vw = 0, vh = 0, dpr = 1, c = 8, cx = 0, cy = 0, lionH = 0, top_ = 0, bottom = 0;
  let P = 0, Nl = 0, K = 0;                                   // all dots, lion dots, field dots
  let LX, LY, NX, NY, CORE, DIST, H1, H2, H3, DELAY, HEAT, GX, GY, FX, FY;
  let mapW = 0, mapH = 0, map = null, edgeCells = [], walkers = [], strands = [];
  let lionSrc = null, crests = [];                            // crests[k] = { src, n, x, y, r, col }
  let started = false, born = 0, assembled = false, last = 0;
  const CREST_PACE = .85;                                     // crests per second, at most
  let crestPos = 0, crestVel = 0, crestLive = false;
  let px = -1e4, py = -1e4, base = 0, nextScheme = 1, waves = [], shownYear = -1;

  const shuffled = n => { const a = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; };

  /* ── read the artwork ───────────────────────────────────────── */
  const loadImage = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  function pixels(img, h){
    const w = Math.max(1, Math.round(h * img.naturalWidth / img.naturalHeight));
    const k = document.createElement('canvas'); k.width = w; k.height = h;
    const g = k.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, w, h);
    return { w, h, d: g.getImageData(0, 0, w, h).data };             // throws on file://, caught by the caller
  }
  function readLion(img){
    const { w, h, d } = pixels(img, img.naturalHeight);
    const ink = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++){ const r = d[i * 4], b = d[i * 4 + 2]; ink[i] = (r < 150 && b > r + 40) ? 1 : 0; }
    // the last band of ink is the LDN wordmark, so crop it off (same as the loader)
    const rows = new Int32Array(h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) rows[y] += ink[y * w + x];
    let t = 0; while (t < h && !rows[t]) t++;
    let y = h - 1; while (y > 0 && !rows[y]) y--;
    const lastInk = y;
    while (y > 0 && rows[y]) y--; while (y > 0 && !rows[y]) y--;
    const b = (y - t > h * .25) ? y : lastInk;
    let l = w, r = 0;
    for (let yy = t; yy <= b; yy++) for (let x = 0; x < w; x++) if (ink[yy * w + x]){ if (x < l) l = x; if (x > r) r = x; }
    const bw = r - l + 1, bh = b - t + 1;
    return {
      aspect: bw / bh,
      cover(u0, v0, u1, v1){
        const x0 = Math.floor(l + u0 * bw), x1 = Math.min(r + 1, Math.ceil(l + u1 * bw)), y0 = Math.floor(t + v0 * bh), y1 = Math.min(b + 1, Math.ceil(t + v1 * bh));
        let on = 0, all = 0;
        for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++){ on += ink[yy * w + xx]; all++; }
        return all ? on / all : 0;
      }
    };
  }
  function rgbToHsl(r, g, b){
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    if (!d) return [0, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1));
    const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, s, l];
  }
  function hslToHex(h, s, l){
    const f = n => { const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
    return '#' + [f(0), f(8), f(4)].map(v => v.toString(16).padStart(2, '0')).join('');
  }
  // relative luminance of a #rrggbb colour (WCAG). The page (#07122B) is about .0065, so .12 gives 3:1
  function lum(hex){
    const c = [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); });
    return .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
  }
  // A crest's own colours. Black linework becomes gaps, and dark colours are lifted so they show on the dark page
  function readCrest(img, meta){
    const src = pixels(img, 520), { w, h, d } = src, hist = new Map();
    for (let i = 0; i < w * h; i++){
      if (d[i * 4 + 3] < 140) continue;
      const key = (d[i * 4] >> 4) << 8 | (d[i * 4 + 1] >> 4) << 4 | (d[i * 4 + 2] >> 4);
      const e = hist.get(key) || [0, 0, 0, 0];
      e[0] += d[i * 4]; e[1] += d[i * 4 + 1]; e[2] += d[i * 4 + 2]; e[3]++;
      hist.set(key, e);
    }
    const total = [...hist.values()].reduce((a, e) => a + e[3], 0);
    const top = [...hist.values()].sort((a, b) => b[3] - a[3]).slice(0, 9).filter(e => e[3] > total * .006);
    src.palette = top.map(e => {
      const r = e[0] / e[3], g = e[1] / e[3], b = e[2] / e[3], [hh, s, l] = rgbToHsl(r, g, b);
      if (s < .2 && l < .3) return { r, g, b, id: -1 };
      // raise the lightness, keeping the hue, until the colour has at least 3:1 contrast with the page
      let L = l;
      while (lum(hslToHex(hh, s, L)) < .12 && L < .9) L += .02;
      return { r, g, b, id: colourId(hslToHex(hh, s, L)) };
    });
    src.aspect = w / h;
    return { ...meta, src, n: 0 };
  }
  // sample one crest onto a grid of `rows` rows
  function gridCrest(src, rows){
    const { w, h, d, palette } = src, cols = Math.max(1, Math.round(rows * src.aspect));
    const out = [];
    for (let gy = 0; gy < rows; gy++) for (let gx = 0; gx < cols; gx++){
      const x0 = Math.floor(gx / cols * w), x1 = Math.max(x0 + 1, Math.floor((gx + 1) / cols * w));
      const y0 = Math.floor(gy / rows * h), y1 = Math.max(y0 + 1, Math.floor((gy + 1) / rows * h));
      let r = 0, g = 0, b = 0, a = 0, n = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++){
        const o = (y * w + x) * 4, al = d[o + 3] / 255;
        r += d[o] * al; g += d[o + 1] * al; b += d[o + 2] * al; a += al; n++;
      }
      const cover = a / n;
      if (cover < .36) continue;
      r /= a; g /= a; b /= a;
      let best = null, bd = 1e12;
      for (const p of palette){ const q = (p.r - r) ** 2 + (p.g - g) ** 2 + (p.b - b) ** 2; if (q < bd){ bd = q; best = p; } }
      if (!best || best.id < 0) continue;
      out.push(gx - cols / 2 + .5, gy - rows / 2 + .5, .5 + .5 * cover, best.id);
    }
    return out;
  }

  /* ── lay everything out for this screen ─────────────────────── */
  function build(){
    if (!lionSrc) return;
    vw = cv.clientWidth; vh = cv.clientHeight;
    const mobile = vw < 900;
    dpr = Math.min(mobile ? 1.75 : 2, devicePixelRatio || 1);
    cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr);

    // the lion
    top_ = mobile ? 58 : 62;
    bottom = title.offsetTop - (mobile ? 14 : 22);
    const boxH = bottom - top_, boxW = vw - (mobile ? 40 : 96);
    lionH = Math.min(boxH, boxW / lionSrc.aspect);
    const R = Math.max(46, Math.min(100, Math.round(lionH / (mobile ? 6.3 : 10.4))));
    c = lionH / R;
    const C = Math.round(R * lionSrc.aspect);
    mapW = Math.ceil(vw / c) + 1; mapH = Math.ceil(vh / c) + 1;
    const gx0 = Math.round((vw / c - C) / 2), gy0 = Math.round((top_ + (boxH - lionH) / 2) / c);
    cx = (gx0 + C / 2) * c; cy = (gy0 + R / 2) * c;
    const mask = new Uint8Array(C * R), depth = new Int16Array(C * R);
    for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) mask[y * C + x] = lionSrc.cover(x / C, y / R, (x + 1) / C, (y + 1) / R) > .4 ? 1 : 0;
    let ring = [];
    for (let y = 0; y < R; y++) for (let x = 0; x < C; x++){
      if (!mask[y * C + x]) continue;
      const out = (a, b) => a < 0 || b < 0 || a >= C || b >= R || !mask[b * C + a];
      if (out(x - 1, y) || out(x + 1, y) || out(x, y - 1) || out(x, y + 1)){ depth[y * C + x] = 1; ring.push(x, y); }
    }
    edgeCells = [];
    for (let i = 0; i < ring.length; i += 2) edgeCells.push(ring[i] + gx0, ring[i + 1] + gy0);
    let dd = 1;
    while (ring.length){
      const next = []; dd++;
      for (let i = 0; i < ring.length; i += 2) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){
        const x = ring[i] + a, y = ring[i + 1] + b;
        if (x >= 0 && y >= 0 && x < C && y < R && mask[y * C + x] && !depth[y * C + x]){ depth[y * C + x] = dd; next.push(x, y); }
      }
      ring = next;
    }
    const cells = [];
    for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) if (mask[y * C + x]) cells.push(x, y);
    Nl = cells.length / 2;

    // each crest, on its own finer grid, centred on screen
    const cellC = mobile ? 4.6 : 6.4;
    const crestH = Math.min(vh * (mobile ? .6 : .76), (vw - 32));
    const rows = Math.round(crestH / cellC);
    P = Nl;
    if (crestSec) for (const k of crests){
      const g = gridCrest(k.src, rows), n = g.length / 4, order = shuffled(n);
      k.n = n; k.x = new Float32Array(n); k.y = new Float32Array(n); k.r = new Float32Array(n); k.col = new Uint8Array(n);
      for (let i = 0; i < n; i++){
        const o = order[i] * 4;
        k.x[i] = vw / 2 + g[o] * cellC; k.y[i] = vh / 2 + g[o + 1] * cellC; k.r[i] = cellC * .47 * g[o + 2]; k.col[i] = g[o + 3];
      }
      if (n > P) P = n;
    }

    // every dot
    LX = new Float32Array(P); LY = new Float32Array(P); NX = new Float32Array(P); NY = new Float32Array(P);
    CORE = new Float32Array(P); DIST = new Float32Array(P); H1 = new Float32Array(P); H2 = new Float32Array(P); H3 = new Float32Array(P);
    DELAY = new Float32Array(P); HEAT = new Float32Array(P); GX = new Int16Array(P); GY = new Int16Array(P);
    FX = new Float32Array(P); FY = new Float32Array(P);
    map = new Int32Array(mapW * mapH).fill(-1);
    const order = shuffled(Nl);
    for (let i = 0; i < Nl; i++){
      const x = cells[order[i] * 2], y = cells[order[i] * 2 + 1], gx = x + gx0, gy = y + gy0;
      LX[i] = (gx + .5) * c; LY[i] = (gy + .5) * c; GX[i] = gx; GY[i] = gy;
      NX[i] = (LX[i] - cx) / lionH; NY[i] = (LY[i] - cy) / lionH;
      CORE[i] = clamp01((depth[y * C + x] - 1) / (R * .085));
      DIST[i] = Math.hypot(NX[i], NY[i]);
      DELAY[i] = DIST[i] * 1.5 + Math.random() * .3;
      if (gx >= 0 && gy >= 0 && gx < mapW && gy < mapH) map[gy * mapW + gx] = i;
    }
    // the field: a share of the lion's dots, zoomed apart and scattered over the whole screen
    K = Math.min(Nl, Math.round(vw * vh / (mobile ? 1700 : 2300)));
    for (let i = 0; i < P; i++){
      H1[i] = Math.random(); H2[i] = Math.random(); H3[i] = Math.random();
      if (i >= Nl){ NX[i] = rand(-.6, .6); NY[i] = rand(-.6, .6); DIST[i] = Math.hypot(NX[i], NY[i]); }
      FX[i] = rand(0, vw); FY[i] = rand(0, vh);
    }
    walkers = reduce ? [] : Array.from({ length: mobile ? 16 : 28 }, () => spawnWalker());
    strands = reduce ? [] : Array.from({ length: mobile ? 8 : 14 }, (_, k) => newStrand(k * .55));
    last = 0;
    if (crests.length) setYear(crests[Math.max(0, shownYear)].label);
    drawMiniCrests();
  }

  /* ── white signals running along the lion ───────────────────── */
  function spawnWalker(){ return { i: Math.floor(Math.random() * Nl), dx: Math.random() < .5 ? -1 : 1, dy: 0, next: 0, life: rand(30, 110), every: rand(.035, .07) }; }
  function stepWalker(w, t){
    let guard = 0;
    while (w.next <= t && guard++ < 6){
      w.next = (w.next || t) + w.every;
      if (--w.life <= 0) Object.assign(w, spawnWalker(), { next: t + w.every });
      const gx = GX[w.i], gy = GY[w.i];
      const at = (a, b) => { const x = gx + a, y = gy + b; return x >= 0 && y >= 0 && x < mapW && y < mapH ? map[y * mapW + x] : -1; };
      let n = Math.random() < .72 ? at(w.dx, w.dy) : -1;
      if (n < 0){
        const opts = [];
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]){
          if (a === -w.dx && b === -w.dy) continue;
          const k = at(a, b); if (k >= 0) opts.push(k, a, b);
        }
        if (!opts.length){ Object.assign(w, spawnWalker(), { next: t + w.every }); continue; }
        const pick = Math.floor(Math.random() * (opts.length / 3)) * 3;
        n = opts[pick]; w.dx = opts[pick + 1]; w.dy = opts[pick + 2];
      }
      w.i = n; HEAT[n] = 1;
    }
    if (w.next <= t) w.next = t + w.every;
  }

  /* ── strands: curl out of the outline, hold, retract, regrow ─── */
  function newStrand(delay){
    const s = { cells: [], band: [2, 2, 2, 1, 1, 3, 3, 4][Math.floor(Math.random() * 8)], t0: 0, grow: 1, hold: 1, delay };
    for (let tries = 0; tries < 10 && s.cells.length / 4 < 10; tries++){
      const k = Math.floor(Math.random() * (edgeCells.length / 2)) * 2;
      const gx = edgeCells[k], gy = edgeCells[k + 1];
      let ox = 0, oy = 0;
      for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]){
        const x = gx + p, y = gy + q;
        if (x < 0 || y < 0 || x >= mapW || y >= mapH || map[y * mapW + x] < 0){ ox += p; oy += q; }
      }
      let a = Math.atan2(oy, ox) + rand(-.5, .5), curl = rand(.03, .15) * (Math.random() < .5 ? -1 : 1), fx = gx, fy = gy;
      const len = Math.round(rand(12, 44) * Math.min(1, lionH / 640) + 4), out = [], seen = new Set();
      for (let i = 0; i < len * 2 && out.length / 4 < len; i++){
        a += curl; curl += rand(-.012, .012);
        fx += Math.cos(a); fy += Math.sin(a);
        const x = Math.round(fx), y = Math.round(fy), sx = (x + .5) * c, sy = (y + .5) * c;
        if (sx < 12 || sx > vw - 12 || sy < top_ || sy > bottom) break;
        const inside = x >= 0 && y >= 0 && x < mapW && y < mapH && map[y * mapW + x] >= 0;
        if (inside){ if (out.length) break; else continue; }   // leave the body, and never re-enter it
        const key = x + ',' + y; if (seen.has(key)) continue; seen.add(key);
        out.push(sx, sy, Math.random() < .2 ? .6 : 1, Math.random());
      }
      if (out.length > s.cells.length) s.cells = out;
    }
    s.grow = Math.max(.2, s.cells.length / 4 * .045);
    s.hold = rand(1.2, 4.2);
    return s;
  }

  // the big year always runs edge to edge, however long the label is
  const measure = document.createElement('canvas').getContext('2d');
  function setYear(label){
    if (nowEl) nowEl.textContent = label;
    if (!yearEl) return;
    yearEl.textContent = label;
    measure.font = '100px Gloock';
    const em = measure.measureText(label).width / 100 || 3;
    yearEl.style.fontSize = Math.min(vh * .72, (vw * .95) / em).toFixed(1) + 'px';
  }

  /* ── the click wave ─────────────────────────────────────────── */
  let wScheme = 0, wAmp = 0;
  function waveAt(x, y, t){
    wScheme = base; wAmp = 0;
    for (let w = waves.length - 1; w >= 0; w--){
      const W = waves[w], rad = (t - W.t0) * W.speed, dist = Math.hypot(x - W.x, y - W.y);
      const ring = Math.abs(dist - rad) / W.band;
      if (ring < 1){ const a = 1 - ring; if (a > wAmp) wAmp = a; }
      if (dist < rad){ wScheme = W.s; break; }   // the newest wave to reach this dot decides its colours
    }
  }
  function addWave(x, y, t){
    waves.push({ x, y, t0: t, s: nextScheme, speed: Math.max(vw, vh) * .85, band: Math.max(46, Math.min(vw, vh) * .09) });
    nextScheme = (nextScheme + 1) % SCHEMES.length;
    if (waves.length > 5){ base = waves.shift().s; }
  }

  /* ── one frame ──────────────────────────────────────────────── */
  const put = (x, y, r, k) => { if (r > .22) buckets[k].push(x, y, r); };
  function bandColour(S, v){ return v > .6 ? S[0] : v > .36 ? S[1] : v > .12 ? S[2] : S[3]; }

  function draw(t){
    const age = t - born, dt = last ? Math.min(.05, t - last) : .016; last = t;
    if (age > 3) assembled = true;
    // retire waves that have swept the whole screen
    while (waves.length && (t - waves[0].t0) * waves[0].speed > Math.hypot(vw, vh) + waves[0].band){ base = waves.shift().s; }
    for (const b of buckets) b.length = 0;

    const heroLen = Math.max(1, hero.offsetHeight - vh);
    const heroQ = clamp01(scrollY / heroLen), qe = smooth(heroQ);

    // the crests section takes over the swarm while it is on screen
    let fq = 0, a = 0, b = 0, m = 0;
    if (crests.length && crestSec){
      const r = crestSec.getBoundingClientRect();
      if (r.top < vh && r.bottom > 0){
        const seq = clamp01(-r.top / Math.max(1, r.height - vh));
        const target = Math.min(crests.length - 1, Math.max(0, seq / .86 * (crests.length - 1)));
        // the crests follow the scroll, but never faster than a steady pace: scroll hard and they keep their rhythm
        if (reduce || !crestLive){ crestPos = target; crestVel = 0; crestLive = true; }
        const want = Math.max(-CREST_PACE, Math.min(CREST_PACE, (target - crestPos) * 5));
        crestVel += (want - crestVel) * (1 - Math.exp(-dt * 7));
        crestPos = Math.min(crests.length - 1, Math.max(0, crestPos + crestVel * dt));
        const af = reduce ? target : crestPos;
        a = Math.floor(af); b = Math.min(crests.length - 1, a + 1); m = smooth((af - a - .45) / .55);
        if (reduce) m = m > .5 ? 1 : 0;
        fq = smooth(1 - r.top / (vh * .85)) * (1 - smooth((seq - .94) / .06));
        const show = m > .5 ? b : a;
        if (show !== shownYear){
          shownYear = show;
          setYear(crests[show].label);
          if (yearEl && !reduce) yearEl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450 });
          if (curEl) curEl.textContent = String(show + 1).padStart(2, '0');
        }
      } else crestLive = false;
    }
    cv.classList.toggle('over', fq > .02);

    const fieldR = Math.max(2.3, c * .31);
    if (fq > .001) drawCrests(t, fq, a, b, m, fieldR);
    else drawLionAndField(t, age, dt, qe, fieldR);

    if (fq <= .001 && qe < .2 && age > 1.2 && !reduce) drawStrands(t, 1 - qe / .2);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, vw, vh);
    ctx.globalAlpha = lerp(lerp(1, .78, qe), 1, fq);
    for (let k = 0; k < colours.length; k++){
      const bk = buckets[k]; if (!bk.length) continue;
      ctx.fillStyle = colours[k]; ctx.beginPath();
      for (let i = 0; i < bk.length; i += 3){ ctx.moveTo(bk[i] + bk[i + 2], bk[i + 1]); ctx.arc(bk[i], bk[i + 1], bk[i + 2], 0, 6.2832); }
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawLionAndField(t, age, dt, qe, fieldR){
    if (qe < .6 && age > 1.2) for (const w of walkers) stepWalker(w, t);
    const decay = Math.exp(-dt * 3.4), sc = window.siteScene;
    const count = qe >= 1 ? K : Nl;
    for (let i = 0; i < count; i++){
      HEAT[i] *= decay;
      const nx = NX[i], ny = NY[i], member = i < K;
      const field = .5 + (Math.sin(nx * 7 + t * .46) + Math.sin(ny * 6 - t * .37) + Math.sin((nx - ny) * 9 + t * .27)) / 6;
      const wave = Math.sin(DIST[i] * 15 - t * 1.9);
      const v = CORE[i] * .36 + field * .86 - .08 + wave * .05;

      let x, y, r = c * (.395 + wave * .05) * (H1[i] < .1 ? .58 : 1) * (1 + HEAT[i] * .22);
      if (member){
        const dx = Math.sin(t * .23 + H1[i] * 6.28) * 12, dy = Math.cos(t * .19 + H2[i] * 6.28) * 12;
        x = lerp(LX[i], FX[i] + dx, qe); y = lerp(LY[i], FY[i] + dy, qe);
        r = lerp(r, fieldR * (H1[i] < .2 ? .6 : 1) * (1 + wave * .22), qe);
      } else {
        // the rest zoom on past the edges of the screen, shrinking away
        const z = 1 + qe * qe * (1.6 + H2[i] * 2.8);
        x = cx + (LX[i] - cx) * z; y = cy + (LY[i] - cy) * z; r *= 1 - qe;
      }
      if (!assembled){
        const e = clamp01((age - DELAY[i]) / .9), q = 1 - Math.pow(1 - e, 3), ang = H2[i] * 6.283, far = (1 - q) * (60 + H1[i] * 240);
        x += Math.cos(ang) * far; y += Math.sin(ang) * far; r *= q;
      }
      waveAt(x, y, t);
      const S = SCHEMES[wScheme];
      let k = bandColour(S, v);
      if (H3[i] < .05 && Math.sin(t * (.7 + H1[i] * 1.6) + H2[i] * 40) > .55) k = S[4];
      if (sc){ const set = SETS[H3[i] < sc.k ? sc.b : sc.a]; if (set) k = set[Math.floor(H2[i] * 3)]; }
      if (HEAT[i] > .4) k = S[4];
      if (wAmp > 0){
        r *= 1 + wAmp * .75;
        if (wAmp > .45) k = S[4];
        const W = waves[waves.length - 1];
        if (W){ const d = Math.hypot(x - W.x, y - W.y) || 1; x += (x - W.x) / d * wAmp * 11; y += (y - W.y) / d * wAmp * 11; }
      }
      const pd = Math.hypot(x - px, y - py);
      if (pd < 90){ r *= 1 + (1 - pd / 90) * .4; if (pd < 30) k = S[4]; }
      put(x, y, r, k);
    }
  }

  function drawStrands(t, alpha){
    for (let m = 0; m < strands.length; m++){
      const st = strands[m];
      if (!st.t0) st.t0 = t + st.delay;
      const el = t - st.t0;
      if (el < 0) continue;
      const total = st.cells.length / 4;
      let n;
      if (el < st.grow) n = total * el / st.grow;
      else if (el < st.grow + st.hold) n = total;
      else if (el < st.grow * 2 + st.hold) n = total * (1 - (el - st.grow - st.hold) / st.grow);
      else { strands[m] = newStrand(rand(.1, 1.4)); continue; }
      const signal = (el * 18) % (total + 14);
      for (let j = 0; j < Math.floor(n * alpha); j++){
        const o = j * 4, x = st.cells[o], y = st.cells[o + 1];
        waveAt(x, y, t);
        const S = SCHEMES[wScheme];
        let k = S[st.band];
        if (st.cells[o + 3] < .1) k = S[2];
        if (j === Math.floor(n) - 1 || Math.abs(j - signal) < 1.5) k = S[4];
        put(x, y, c * .385 * st.cells[o + 2] * (1 + wAmp * .6), k);
      }
    }
  }

  function drawCrests(t, fq, a, b, m, fieldR){
    const A = crests[a], B = crests[b], S0 = SCHEMES[base];
    const dcx = vw / 2, dcy = vh / 2, norm = Math.min(vw, vh);
    for (let i = 0; i < P; i++){
      const member = i < K, inA = i < A.n, inB = i < B.n;
      const dx = Math.sin(t * .23 + H1[i] * 6.28) * 12, dy = Math.cos(t * .19 + H2[i] * 6.28) * 12;
      const hx = FX[i] + dx, hy = FY[i] + dy, hr = member ? fieldR : 0;
      // where this dot sits in each of the two crests (dots with no place wait out in the field)
      const ax = inA ? A.x[i] : hx, ay = inA ? A.y[i] : hy, ar = inA ? A.r[i] : hr;
      const bx = inB ? B.x[i] : hx, by = inB ? B.y[i] : hy, br = inB ? B.r[i] : hr;
      const me = reduce ? m : smooth(m * 1.5 - H2[i] * .5);
      // on the way between crests, dots swing out a little before landing
      const arc = Math.sin(me * Math.PI) * (40 + H1[i] * 90);
      const ang = H3[i] * 6.283;
      let x = lerp(ax, bx, me) + Math.cos(ang) * arc, y = lerp(ay, by, me) + Math.sin(ang) * arc, r = lerp(ar, br, me);
      let k = me < .5 ? (inA ? A.col[i] : (inB ? B.col[i] : S0[1])) : (inB ? B.col[i] : (inA ? A.col[i] : S0[1]));
      // gathering in from the field, and leaving again
      const fe = reduce ? fq : smooth(fq * 1.5 - H1[i] * .5);
      x = lerp(hx, x, fe); y = lerp(hy, y, fe); r = lerp(hr, r, fe);
      if (fe < .5) k = bandColour(S0, H2[i]);
      if (r <= .22) continue;
      // the crest keeps breathing while it holds
      const dist = Math.hypot(x - dcx, y - dcy) / norm;
      r *= 1 + Math.sin(dist * 22 - t * 1.7) * .06;
      if (H3[i] < .012 && Math.sin(t * (.8 + H1[i] * 1.4) + H2[i] * 40) > .75) k = WHITE;
      waveAt(x, y, t);
      if (wAmp > 0){ r *= 1 + wAmp * .7; if (wAmp > .5) k = WHITE; }
      const pd = Math.hypot(x - px, y - py);
      if (pd < 70) r *= 1 + (1 - pd / 70) * .35;
      put(x, y, r, k);
    }
  }

  /* The small row of crests near the foot of the page. Hover and the dots burst away from the
     pointer as the real crest opens out from the same spot; leave and the dots come back. */
  const easeIO = x => x * x * (3 - 2 * x);
  function paintMini(m){
    const { g, dots, size, ratio, ox, oy, prog } = m;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, size, size);
    if (prog >= .999) return;
    const reach = Math.hypot(size, size);
    for (const [id, list] of dots){
      g.fillStyle = colours[id]; g.beginPath();
      for (const q of list){
        const dx = q.x - ox, dy = q.y - oy, dist = Math.hypot(dx, dy) || 1;
        // the wave passes from the pointer outwards: each dot swells as it arrives, then is gone
        const k = clamp01(prog * 1.7 - dist / reach * .7);
        const r = q.r * (1 + Math.sin(k * Math.PI) * 1.1) * (1 - k * k);
        if (r < .08) continue;
        const x = q.x + dx / dist * k * size * .32, y = q.y + dy / dist * k * size * .32;
        g.moveTo(x + r, y); g.arc(x, y, r, 0, 6.2832);
      }
      g.fill();
    }
  }
  function runMini(m){
    if (m.raf) return;
    let prev = performance.now();
    const step = now => {
      const dt = Math.min(.05, (now - prev) / 1000); prev = now;
      const dir = m.target > m.linear ? 1 : -1;
      m.linear = clamp01(m.linear + dir * dt / (dir > 0 ? .36 : .28));
      if ((dir > 0 && m.linear >= m.target) || (dir < 0 && m.linear <= m.target)) m.linear = m.target;
      m.prog = easeIO(m.linear);
      m.el.style.setProperty('--p', m.prog.toFixed(4));
      m.el.style.zIndex = m.prog > .001 ? 5 : '';
      paintMini(m);
      m.raf = m.linear === m.target ? 0 : requestAnimationFrame(step);
    };
    m.raf = requestAnimationFrame(step);
  }
  function drawMiniCrests(){
    document.querySelectorAll('.cr[data-crest]').forEach(el => {
      const k = crests.find(q => q.file === el.dataset.crest), cvs = el.querySelector('canvas');
      if (!k || !cvs) return;
      const size = cvs.clientWidth, ratio = Math.min(2.5, devicePixelRatio || 1);
      if (!size) return;
      cvs.width = cvs.height = Math.round(size * ratio);
      const rows = Math.max(26, Math.round(size / 1.9)), cell = size / rows, grid = gridCrest(k.src, rows), dots = new Map();
      for (let i = 0; i < grid.length; i += 4){
        const id = grid[i + 3];
        if (!dots.has(id)) dots.set(id, []);
        dots.get(id).push({ x: size / 2 + grid[i] * cell, y: size / 2 + grid[i + 1] * cell, r: cell * .5 * grid[i + 2] });
      }
      const m = el._mini || (el._mini = { el, prog: 0, linear: 0, target: 0, raf: 0, ox: size / 2, oy: size / 2 });
      Object.assign(m, { g: cvs.getContext('2d'), dots, size, ratio });
      paintMini(m);
      if (el._wired) return;
      el._wired = true;
      const go = (target, e) => {
        if (e && e.clientX != null){
          const r = el.getBoundingClientRect(), s = r.width || 1;
          m.ox = clamp01((e.clientX - r.left) / s) * m.size; m.oy = clamp01((e.clientY - r.top) / s) * m.size;
          if (target && !m.linear){ el.style.setProperty('--ox', (m.ox / m.size * 100).toFixed(1) + '%'); el.style.setProperty('--oy', (m.oy / m.size * 100).toFixed(1) + '%'); }
        }
        m.target = target;
        if (reduce){ m.linear = m.prog = target; el.style.setProperty('--p', target); el.style.zIndex = target ? 5 : ''; paintMini(m); return; }
        runMini(m);
      };
      el.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') go(1, e); });
      el.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') go(0, e); });
      el.addEventListener('focus', () => { if (el.matches(':focus-visible')) go(1); });
      el.addEventListener('blur', () => go(0));
      // touch: tap to open, tap again (or on another crest) to close
      el.addEventListener('click', e => {
        if (!matchMedia('(hover: none)').matches) return;
        const open = m.target !== 1;
        document.querySelectorAll('.cr').forEach(o => { if (o !== el && o._mini && o._mini.target){ o._mini.target = 0; runMini(o._mini); } });
        go(open ? 1 : 0, e);
      });
    });
  }

  let frozenAt = null, lost = 0;
  function frame(now){
    requestAnimationFrame(frame);
    if (!P) return;
    if (!started){
      if (root.classList.contains('ld-hold')) return;
      started = true; born = now / 1000;
    }
    if (document.hidden){ last = 0; return; }
    // the pause button in the header stops the clock; the dots still follow the scroll
    const paused = window.siteMotion && siteMotion.paused && assembled;   // the lion always finishes forming first
    if (paused){ if (frozenAt == null) frozenAt = now; }
    else if (frozenAt != null){ lost += now - frozenAt; frozenAt = null; }
    draw(((paused ? frozenAt : now) - lost) / 1000);
  }
  // reduced motion: the finished forms, redrawn only when the page scrolls or someone clicks
  function still(){ if (!P) return; assembled = true; born = -10; last = 0; draw(4); }

  /* ── wiring ─────────────────────────────────────────────────── */
  addEventListener('click', e => {
    if (!P || e.target.closest('a,button,video,.r-pin,.cr')) return;
    if (reduce){ base = nextScheme; nextScheme = (nextScheme + 1) % SCHEMES.length; still(); return; }
    addWave(e.clientX, e.clientY, performance.now() / 1000);
  });
  if (matchMedia('(hover: hover)').matches){
    addEventListener('pointermove', e => { px = e.clientX; py = e.clientY; }, { passive: true });
    document.addEventListener('pointerleave', () => { px = py = -1e4; });
  }
  let rw = innerWidth, rt = 0;
  addEventListener('resize', () => {
    if (innerWidth === rw && innerWidth < 900) return;   // phone address bar showing or hiding
    rw = innerWidth; clearTimeout(rt); rt = setTimeout(() => { build(); if (reduce) still(); }, 120);
  });
  if (reduce) addEventListener('scroll', still, { passive: true });

  window.siteDots = { addWave };

  const fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  Promise.all([loadImage('assets/lion-ldn.png'), fonts]).then(async ([img]) => {
    try { lionSrc = readLion(img); }
    catch (err){ cv.style.display = 'none'; return; }     // e.g. opened from file://, no server
    const results = await Promise.allSettled(CRESTS.map(q => loadImage(`assets/crests/${q.file}.svg`).then(i => readCrest(i, q))));
    crests = results.filter(r => r.status === 'fulfilled').map(r => r.value);
    build();
    if (reduce) still(); else requestAnimationFrame(frame);
  }).catch(() => { cv.style.display = 'none'; });
})();
