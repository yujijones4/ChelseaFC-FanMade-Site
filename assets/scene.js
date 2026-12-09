/* The whole site is one canvas. Sections have no backgrounds of their own: this one fixed layer changes
   colour as you scroll, and the flow field and dots (assets/flow.js, assets/dots.js) change colour with it.
   Positions are measured on the trophy section: below 0 it is still on its way in (−1 is one screen away),
   0, 1 and 2 are the start of each trophy, and 3 is the start of the paper crumple. */
(() => {
  const root = document.documentElement, sec = document.getElementById('honours');
  if (!sec) return;
  const PAPER_SPAN = 280 / 300, N = 3;   // matches .honours in index.html

  /* Scroll → position. Each chapter runs 0 → 1, but its scroll isn't even: the photographs (0.36 → 0.76) get
     --ph svh of scroll so they glide past slowly, and the rest keeps 300svh per unit. Shared with assets/honours.js. */
  const PRE = 108, POST = 72, PAPER = 280;   // svh before the photos, after them, and for the crumple
  let PH = 300;
  const readPH = () => { const v = parseFloat(getComputedStyle(sec).getPropertyValue('--ph')); PH = v > 0 ? v : 120; };
  readPH(); addEventListener('resize', readPH);
  window.honoursPos = (r, vh) => {
    const CH = PRE + PH + POST, s = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - vh))) * (N * CH + PAPER);
    if (s >= N * CH) return N + (s - N * CH) / 300;
    const i = Math.min(N - 1, Math.floor(s / CH)), u = s - i * CH;
    return i + (u < PRE ? u / 300 : u < PRE + PH ? .36 + (u - PRE) / PH * .4 : .76 + (u - PRE - PH) / 300);
  };
  const MIDNIGHT = ['#07122B', '#0B1A3C'], ROYAL = ['#034694', '#0A5BBF'], NAVY = ['#091230', '#17265E'], IVORY = ['#EFE9DC', '#FBF7EE'];
  // [position, wall colour, glow in the middle]. Navy passes through soft blues on the way to ivory, never grey
  const COLOURS = [
    [-1.15, ...MIDNIGHT], [-.05, ...ROYAL],
    [.9, ...ROYAL], [1.1, ...NAVY],
    [1.9, ...NAVY], [1.97, '#2A4A8E', '#3D62AE'], [2.04, '#A9BBD6', '#C4D2E6'], [2.1, ...IVORY],
    [2.86, ...IVORY], [2.98, ...MIDNIGHT],   // the last photo fills the screen for this one, so it can't be seen
  ];
  // which colours the field draws in: 0 the site's blue and gold, 1 white, 2 gold, 3 blue
  const FIELD = [[-.6, 0], [0, 1], [.9, 1], [1.1, 2], [1.9, 2], [2.1, 3], [2.86, 3], [2.98, 0]];

  const hex = h => [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16));
  const STOPS = COLOURS.map(([t, a, b]) => [t, hex(a), hex(b)]);
  const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
  const css = c => `rgb(${c[0]},${c[1]},${c[2]})`;
  const smooth = x => x * x * (3 - 2 * x);
  const scene = window.siteScene = { a: 0, b: 0, k: 0 };

  function colourAt(t){
    if (t <= STOPS[0][0]) return [STOPS[0][1], STOPS[0][2]];
    for (let i = 1; i < STOPS.length; i++) if (t < STOPS[i][0]){
      const A = STOPS[i - 1], B = STOPS[i], k = smooth((t - A[0]) / (B[0] - A[0]));
      return [mix(A[1], B[1], k), mix(A[2], B[2], k)];
    }
    const Z = STOPS[STOPS.length - 1];
    return [Z[1], Z[2]];
  }
  function fieldAt(t){
    if (t <= FIELD[0][0]){ scene.a = scene.b = FIELD[0][1]; scene.k = 0; return; }
    for (let i = 1; i < FIELD.length; i++) if (t < FIELD[i][0]){
      const A = FIELD[i - 1], B = FIELD[i];
      scene.a = A[1]; scene.b = B[1]; scene.k = (t - A[0]) / (B[0] - A[0]);
      return;
    }
    scene.a = scene.b = FIELD[FIELD.length - 1][1]; scene.k = 0;
  }

  let wall = '', glow = '', ink = false;
  function update(){
    const r = sec.getBoundingClientRect(), vh = innerHeight;
    const t = r.top > 0 ? -r.top / vh : window.honoursPos(r, vh);
    const [w, g] = colourAt(t), W = css(w), G = css(g);
    if (W !== wall){ wall = W; root.style.setProperty('--wall', W); }
    if (G !== glow){ glow = G; root.style.setProperty('--glow', G); }
    fieldAt(t);
    // the white nav would vanish on a pale wall, so it goes dark until the last photo opens
    const pale = (.2126 * w[0] + .7152 * w[1] + .0722 * w[2]) / 255 > .5 && t < 2.84;
    if (pale !== ink){ ink = pale; document.body.classList.toggle('nav-ink', pale); }
  }
  function frame(){ requestAnimationFrame(frame); if (!document.hidden) update(); }
  update();
  requestAnimationFrame(frame);
  addEventListener('scroll', update, { passive: true });
})();
