/* The flow field. Thousands of particles follow slowly shifting simplex noise and leave fading trails,
   in Chelsea blue and gold, or a trophy's own colour. The cursor pushes them aside.
   Each strand stays one colour, never a blend, which would turn olive. Between sections, strands switch
   over one by one (window.siteScene, from assets/scene.js).
   See-through, over the shared canvas; assets/dots.js draws the lion and crests on top. */
(() => {
  const cv = document.getElementById('flow');
  if (!cv) return;
  const root = document.documentElement;
  const ctx = cv.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const calmSecs = [...document.querySelectorAll('[data-calm]')];

  /* ── Simplex noise (3D), after Stefan Gustavson ─────────────── */
  const grad = [[1,1,0],[-1,1,0],[1,-1,0],[-1,-1,0],[1,0,1],[-1,0,1],[1,0,-1],[-1,0,-1],[0,1,1],[0,-1,1],[0,1,-1],[0,-1,-1]];
  const perm = new Uint8Array(512), pm12 = new Uint8Array(512);
  {
    const p = new Uint8Array(256); let seed = 42;
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--){ seed = (seed * 16807) % 2147483647; const j = seed % (i + 1), t = p[i]; p[i] = p[j]; p[j] = t; }
    for (let i = 0; i < 512; i++){ perm[i] = p[i & 255]; pm12[i] = perm[i] % 12; }
  }
  const F3 = 1 / 3, G3 = 1 / 6;
  function noise3(x, y, z){
    const s = (x + y + z) * F3, i = Math.floor(x + s), j = Math.floor(y + s), k = Math.floor(z + s), t = (i + j + k) * G3;
    const x0 = x - i + t, y0 = y - j + t, z0 = z - k + t;
    let i1, j1, k1, i2, j2, k2;
    if (x0 >= y0){
      if (y0 >= z0){ i1=1;j1=0;k1=0;i2=1;j2=1;k2=0; } else if (x0 >= z0){ i1=1;j1=0;k1=0;i2=1;j2=0;k2=1; } else { i1=0;j1=0;k1=1;i2=1;j2=0;k2=1; }
    } else {
      if (y0 < z0){ i1=0;j1=0;k1=1;i2=0;j2=1;k2=1; } else if (x0 < z0){ i1=0;j1=1;k1=0;i2=0;j2=1;k2=1; } else { i1=0;j1=1;k1=0;i2=1;j2=1;k2=0; }
    }
    const ii = i & 255, jj = j & 255, kk = k & 255;
    const corner = (dx, dy, dz, g) => {
      let q = .6 - dx * dx - dy * dy - dz * dz;
      if (q < 0) return 0;
      q *= q; const v = grad[g];
      return q * q * (v[0] * dx + v[1] * dy + v[2] * dz);
    };
    return 32 * (
      corner(x0, y0, z0, pm12[ii + perm[jj + perm[kk]]]) +
      corner(x0 - i1 + G3, y0 - j1 + G3, z0 - k1 + G3, pm12[ii + i1 + perm[jj + j1 + perm[kk + k1]]]) +
      corner(x0 - i2 + 2 * G3, y0 - j2 + 2 * G3, z0 - k2 + 2 * G3, pm12[ii + i2 + perm[jj + j2 + perm[kk + k2]]]) +
      corner(x0 - 1 + 3 * G3, y0 - 1 + 3 * G3, z0 - 1 + 3 * G3, pm12[ii + 1 + perm[jj + 1 + perm[kk + 1]]])
    );
  }

  /* ── palette: strokes are grouped by colour and weight, so one frame is a handful of draws ── */
  const BLUES = ['#0B50C0', '#1E66D8', '#2F7FE8', '#6FA6F0'];
  const GOLDS = ['#DBA111', '#F6D069', '#B98A10'];
  const WEIGHTS = [[.8, .3], [1.2, .46], [1.8, .62]];      // [line width, opacity]
  const WHITES = ['#FFFFFF', '#DCE7FA', '#AFC8F2'];
  const COLOURS = BLUES.concat(GOLDS, WHITES), NC = COLOURS.length, NW = WEIGHTS.length;
  const SETS = [null, [7, 8, 9], [4, 5, 6], [0, 1, 2]];     // 1 white, 2 gold, 3 blue
  const NOISE_SCALE = .0025, SPEED = 1.2, FIELD_DRIFT = .0008, MOUSE_RADIUS = 150, MOUSE_FORCE = 2.5;

  let W = 0, H = 0, dpr = 1, n = 0, time = 0, X, Y, SP, WT, BL, GL, HS, PK, SH;
  const paths = Array.from({ length: NC * NW }, () => []);

  function build(){
    W = cv.clientWidth; H = cv.clientHeight;
    const mobile = W < 900;
    dpr = Math.min(mobile ? 1 : 1.5, devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = 'round';
    n = Math.max(500, Math.min(2600, Math.round(W * H / 1440 / 900 * 2200)));
    X = new Float32Array(n); Y = new Float32Array(n); SP = new Float32Array(n); HS = new Float32Array(n);
    WT = new Uint8Array(n); BL = new Uint8Array(n); GL = new Uint8Array(n); PK = new Float32Array(n); SH = new Uint8Array(n);
    for (let i = 0; i < n; i++){
      X[i] = Math.random() * W; Y[i] = Math.random() * H;
      SP[i] = .4 + Math.random();
      HS[i] = Math.random(); PK[i] = Math.random(); SH[i] = Math.floor(Math.random() * 3);
      WT[i] = Math.floor(Math.random() * NW);
      BL[i] = Math.floor(Math.random() * BLUES.length);
      GL[i] = BLUES.length + Math.floor(Math.random() * GOLDS.length);
    }
  }

  let mx = -1e4, my = -1e4, frameNo = 0;
  function step(){
    // fade what's there, which is what draws the trails. A firm fade every few frames leaves no residue
    if (++frameNo % 4 === 0){
      ctx.globalCompositeOperation = 'destination-out';
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(0,0,0,.14)';
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';
    }
    time += FIELD_DRIFT;
    for (const p of paths) p.length = 0;
    const sc = window.siteScene || { a: 0, b: 0, k: 0 };

    for (let i = 0; i < n; i++){
      const x = X[i], y = Y[i], nx = x * NOISE_SCALE, ny = y * NOISE_SCALE;
      const a = noise3(nx, ny, time) * 6.2832;
      let vx = Math.cos(a) * SP[i] * SPEED, vy = Math.sin(a) * SP[i] * SPEED;
      const dx = x - mx, dy = y - my, d2 = dx * dx + dy * dy;
      if (d2 < MOUSE_RADIUS * MOUSE_RADIUS && d2 > 0){
        const d = Math.sqrt(d2), f = (1 - d / MOUSE_RADIUS) * MOUSE_FORCE;
        vx += dx / d * f; vy += dy / d * f;
      }
      const ex = x + vx, ey = y + vy;
      // gold veins run through a mostly blue field, with a soft speckled edge
      const c = noise3(nx * 1.5 + 100, ny * 1.5 + 100, time * .5) + (HS[i] - .5) * .22;
      const set = SETS[PK[i] < sc.k ? sc.b : sc.a];
      paths[(set ? set[SH[i]] : c > .2 ? GL[i] : BL[i]) * NW + WT[i]].push(x, y, ex, ey);
      if (ex < -20 || ex > W + 20 || ey < -20 || ey > H + 20){ X[i] = Math.random() * W; Y[i] = Math.random() * H; }
      else { X[i] = ex; Y[i] = ey; }
    }
    for (let c = 0; c < NC; c++) for (let w = 0; w < NW; w++){
      const p = paths[c * NW + w]; if (!p.length) continue;
      ctx.strokeStyle = COLOURS[c]; ctx.lineWidth = WEIGHTS[w][0]; ctx.globalAlpha = WEIGHTS[w][1];
      ctx.beginPath();
      for (let i = 0; i < p.length; i += 4){ ctx.moveTo(p[i], p[i + 1]); ctx.lineTo(p[i + 2], p[i + 3]); }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // the crests need a calm backdrop, so the field dims while they hold
  function dim(){
    const vh = innerHeight; let calm = 0;
    for (const s of calmSecs){
      const r = s.getBoundingClientRect();
      if (r.top > vh || r.bottom < 0) continue;
      const k = Math.min(Math.max(0, 1 - r.top / (vh * .7)), Math.min(1, Math.max(0, r.bottom / vh - 1) / .3));
      calm = Math.max(calm, k * parseFloat(s.dataset.calm));
    }
    const o = calm > .001 ? (.8 - calm).toFixed(3) : '';
    if (cv.style.opacity !== o) cv.style.opacity = o;
  }

  let started = false, last = 0, warm = 0;
  function frame(now){
    requestAnimationFrame(frame);
    if (!n || document.hidden) return;
    if (window.siteMotion && siteMotion.paused && warm > 90){ dim(); return; }   // the pause button in the header (after the lines have drawn in)
    if (!started){ if (root.classList.contains('ld-hold')) return; started = true; }
    if (now - last < 14) return;                       // same pace on a 120 Hz screen
    last = now;
    step(); warm++;
    dim();
  }
  // reduced motion: let the field run unseen for a moment, then keep that one still image
  function still(){ for (let i = 0; i < 260; i++) step(); }

  addEventListener('pointermove', e => { if (e.pointerType !== 'touch'){ mx = e.clientX; my = e.clientY; } }, { passive: true });
  document.addEventListener('pointerleave', () => { mx = my = -1e4; });
  let rw = innerWidth, rt = 0;
  addEventListener('resize', () => {
    if (innerWidth === rw && innerWidth < 900) return;   // phone address bar showing or hiding
    rw = innerWidth; clearTimeout(rt); rt = setTimeout(() => { build(); if (reduce) still(); }, 120);
  });

  build();
  if (reduce) still(); else requestAnimationFrame(frame);
})();
