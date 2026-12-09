/* The honours. Each trophy gets one long, pinned chapter that plays as you scroll:
   the shared canvas turns that trophy's colour (assets/scene.js) and the dot field steps back → its name slides in
   from both sides of the screen and meets in the middle, then parts again → photographs slide past → a massive headline over a growing
   strip → the strip opens into full-screen footage with the numbers on top → the footage melts away as the
   colour moves on. Everything is set in Gloock, the CFC LDN face.
   After the last trophy, that final photograph crumples into a paper ball and opens out as the squad photo.

   TO ADD FOOTAGE: put the clip in assets/honours/ and set `film` below, e.g. film: 'assets/honours/2021.mp4'.
   Until then the full-screen moment uses `full`, the photograph. To change a photo, change its file name. */
(() => {
  /* one casual line per photo, shown on the photo and used as its alt text. Edit freely */
  const CAPS = {
    '17-1': 'Michy Batshuayi celebrates the goal that won them the league at West Brom.',
    '17-2': 'Players go wild under the floodlights once the title is sealed.',
    '17-3': 'Michy Batshuayi slides in to poke the winner past the West Brom keeper.',
    '17-full': 'The whole squad celebrates with the trophy at Stamford Bridge as the champagne flies.',
    '21-1': 'César Azpilicueta with the UCL trophy in Porto.',
    '21-2': 'The players run across the confetti with the trophy held high.',
    '21-3': 'Chelsea manager Thomas Tuchel kisses the trophy out on the pitch in Porto.',
    '21-full': 'The squad lifts the Champions League trophy as fireworks go off behind them.',
    '25-1': 'Cole Palmer stands with his back to the camera.',
    '25-2': 'The players crowd around the trophy with their winners’ medals on.',
    '25-3': 'Cole Palmer lets fly past PSG’s Marquinhos in the final.',
    '25-4': 'Teammates mob Cole Palmer after a goal in front of the Chelsea fans.',
    '25-full': 'The view from above as the squad lifts the trophy on the giant gold stage.',
  };
  const CHAPTERS = [
    {
      ink: '#FFFFFF', accent: '#F6D069', text: '#FFFFFF',
      script: ['Premier', 'League'], year: '2016/17',
      head: ['Champions', 'of England'],
      body: '',
      photos: ['17-1', '17-2', '17-3'],
      full: '17-full', focus: '50% 40%', film: null,
      place: 'Stamford Bridge', date: '21.05.17', when: '21 May 2017',
      // [number, label, where]: s1 sits bottom left, s2 bottom centre, s3 bottom right
      stats: [['93', 'Points', 's1'], ['30–3–5', 'Won, drawn, lost', 's3']],
    },
    {
      ink: '#F4F3EF', accent: '#DBA111', text: '#FFFFFF',
      script: ['Champions', 'League'], year: '2021',
      head: ['Champions', 'of Europe'],
      body: 'Kai Havertz rounded the keeper for the only goal of the final against Manchester City, in Porto.',
      photos: ['21-1', '21-2', '21-3'],
      full: '21-full', focus: '50% 42%', film: null,
      place: 'Porto', date: '29.05.21', when: '29 May 2021',
      stats: [],
      // every side they beat on the way to the trophy, in the order they beat them
      beaten: [['Group', 'Krasnodar'], ['Group', 'Rennes'], ['Group', 'Sevilla'], ['Round of 16', 'Atlético Madrid'],
               ['Quarter-final', 'Porto'], ['Semi-final', 'Real Madrid'], ['Final', 'Manchester City']],
    },
    {
      ink: '#0A0A0A', accent: '#034694', text: '#0A0A0A',
      script: ['Club World', 'Cup'], year: '2025',
      head: ['Champions', 'of the world'],
      body: 'Cole Palmer scored twice and João Pedro added a third, all before half-time, against Paris Saint-Germain.',
      photos: ['25-1', '25-2', '25-3', '25-4'],
      full: '25-full', focus: '50% 46%', film: null,
      place: 'New Jersey', date: '13.07.25', when: '13 July 2025',
      stats: [['3–0', 'Final against Paris Saint-Germain'], ['2', 'Goals for Palmer'], ['81,118', 'In the stadium']],
    },
  ];

  const sec = document.getElementById('honours');
  if (!sec) return;
  const host = sec.querySelector('.hn-chapters'), cv = sec.querySelector('.hn-canvas'), pin = sec.querySelector('.hn-pin');
  const finale = sec.querySelector('.hn-finale'), photoFig = sec.querySelector('.hn-photo'), photoImg = photoFig.querySelector('img'), fHead = sec.querySelector('.hn-fhead'), cap = sec.querySelector('.hn-cap');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp01 = x => x < 0 ? 0 : x > 1 ? 1 : x;
  const smooth = x => (x = clamp01(x), x * x * (3 - 2 * x));
  const win = (p, a, b) => smooth((p - a) / (b - a));
  const lerp = (a, b, k) => a + (b - a) * k;
  const DIR = 'assets/honours/';
  const N = CHAPTERS.length;
  const PAPER_SPAN = 280 / 300;   // the crumple's share of scroll, against one chapter (see .honours in index.html)

  /* ── build the chapters ─────────────────────────────────────── */
  const img = (name, alt, cls = '', style = '') => `<img class="${cls}" src="${DIR}${name}.jpg" srcset="${DIR}${name}-sm.jpg 760w, ${DIR}${name}.jpg 1800w" sizes="(max-width:899px) 82vw, 46vw" alt="${alt}" decoding="async" loading="lazy" style="${style}">`;
  host.innerHTML = CHAPTERS.map((c, i) => `
    <article class="hc" data-i="${i}" style="--ink:${c.ink};--accent:${c.accent};--text:${c.text}" aria-label="${c.script.join(' ')}, ${c.year}">
      <div class="hc-script" aria-hidden="true"><span>${c.script[0]}</span><span>${c.script[1]}</span></div>
      <p class="hc-year" aria-hidden="true">${c.year}</p>
      <div class="hc-row">${c.photos.map((p, k) => `<figure class="hc-card ${k % 2 ? 'low' : 'high'}">${img(p, CAPS[p] || `Chelsea, ${c.script.join(' ')} ${c.year}`)}${CAPS[p] ? `<figcaption class="hc-cap">${CAPS[p]}</figcaption>` : ''}</figure>`).join('')}</div>
      <figure class="hc-full">
        ${c.film
          ? `<video class="hc-media" muted loop playsinline preload="metadata" poster="${DIR}${c.full}.jpg" src="${c.film}"></video>`
          : `<img class="hc-media" src="${DIR}${c.full}.jpg" alt="${CAPS[c.full] || `Chelsea celebrating ${c.script.join(' ')} ${c.year}`}" decoding="async" loading="lazy" style="object-position:${c.focus}">`}
      </figure>
      <h3 class="hc-head"><span class="top">${c.head[0]}</span> <span class="bot">${c.head[1]}</span></h3>
      <p class="hc-body">${c.body}</p>
      <div class="hc-over">
        <p class="hc-place">${c.place}</p><p class="hc-date">${c.date}</p>${CAPS[c.full] ? `<p class="hc-fcap">${CAPS[c.full]}</p>` : ''}
        ${c.stats.map((s, k) => `<div class="hc-stat ${s[2] || 's' + (k + 1)}"><b>${s[0]}</b><span class="hc-lab">${s[1]}</span></div>`).join('')}
        ${c.beaten ? `<div class="hc-beat"><p class="label">On the way, they beat</p><ol>${c.beaten.map(b => `<li><span class="label">${b[0]}</span><b>${b[1]}</b></li>`).join('')}</ol></div>` : ''}
      </div>
    </article>`).join('');
  /* the same story as plain text, for screen readers: the animated chapters only exist on screen one at a time */
  const sum = document.getElementById('hn-sum');
  if (sum) sum.insertAdjacentHTML('beforeend', CHAPTERS.map(c => `
    <h3>${c.script.join(' ')}, ${c.year}</h3>
    <p>${c.head.join(' ')}.${c.body ? ' ' + c.body : ''}</p><p>Trophy lifted: ${c.place}, ${c.when}.</p>
    ${c.stats.length ? `<ul>${c.stats.map(s => `<li>${s[1]}: ${s[0]}</li>`).join('')}</ul>` : ''}
    ${c.beaten ? `<p>On the way, they beat:</p><ol>${c.beaten.map(b => `<li>${b[1]} (${b[0].toLowerCase()})</li>`).join('')}</ol>` : ''}`).join(''));

  const CH = [...host.children].map(el => ({
    el, script: el.querySelector('.hc-script'), lines: [...el.querySelectorAll('.hc-script span')], year: el.querySelector('.hc-year'),
    row: el.querySelector('.hc-row'), cards: [...el.querySelectorAll('.hc-card')], full: el.querySelector('.hc-full'), media: el.querySelector('.hc-media'),
    top: el.querySelector('.top'), bot: el.querySelector('.bot'), body: el.querySelector('.hc-body'),
    over: el.querySelector('.hc-over'), stats: [...el.querySelectorAll('.hc-stat, .hc-beat > .label, .hc-beat li')], place: el.querySelector('.hc-place'), date: el.querySelector('.hc-date'), fcap: el.querySelector('.hc-fcap'),
    on: false,
  }));

  /* ── while a trophy's name is up, the site's dot field and flow lines step back, so the name stands alone
        on the colour. They come back as the photographs arrive. ── */
  const root = document.documentElement;
  let field = 1, navOff = false;
  function setNavOff(v){ if (v !== navOff){ navOff = v; root.classList.toggle('nav-off', v); } }

  /* the crests come up right under the squad photo: on a phone the photo is far shorter than the screen,
     so without this there'd be a tall empty band between the two */
  const tail = document.querySelector('.c-sec');
  function fitTail(){
    if (!tail) return;
    const pr = pin.getBoundingClientRect(), fr = (cap || photoFig).getBoundingClientRect();   // the caption is the last thing in the finale
    if (!fr.height) return;
    tail.style.marginTop = -Math.max(0, Math.round(pr.bottom - fr.bottom - 8)) + 'px';
  }
  function setField(v){
    v = Math.round(v * 1000) / 1000;
    if (v === field) return;
    field = v;
    root.classList.toggle('field-quiet', v < 1);
    root.style.setProperty('--field', v);
  }

  /* ── the paper: the last photograph, as one sheet. It crumples into a ball, the ball turns, and it opens out
        as the squad photo, landing exactly where the real <img> sits. Falls back to a plain fade with no WebGL. ── */
  const PAPER_VERT = `
    uniform float uC, uR; uniform vec2 uSize;
    varying vec3 vP; varying vec2 vUv; varying float vH;
    float rnd(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    // a sheet of flat triangles, each tilted its own way: every crease between them is a straight line, as on real paper
    float facets(vec2 p){
      vec2 i = floor(p), f = fract(p);
      float a = rnd(i) - .5, b = rnd(i + vec2(1., 0.)) - .5, c = rnd(i + vec2(0., 1.)) - .5, d = rnd(i + vec2(1., 1.)) - .5;
      if (rnd(i + 7.3) < .5){
        if (f.x > f.y) return a + (b - a) * f.x + (d - b) * f.y;
        return a + (d - c) * f.x + (c - a) * f.y;
      }
      if (f.x + f.y < 1.) return a + (b - a) * f.x + (c - a) * f.y;
      return d + (c - d) * (1. - f.x) + (b - d) * (1. - f.y);
    }
    mat2 turn(float a){ float s = sin(a), c = cos(a); return mat2(c, -s, s, c); }
    float folds(vec2 q){
      return facets(turn(.47) * q * 2.6 + 3.1) * 1.05
           + facets(turn(-.71) * q * 5.3 + 9.4) * .5
           + facets(turn(1.13) * q * 10.7 + 17.) * .22;
    }
    void main(){
      vec2 q = (uv - .5) * 2.;
      float s = max(abs(q.x), abs(q.y));
      // the outside of the sheet goes first
      float v = clamp(uC * 1.55 - .55 * (1. - s), 0., 1.); v = v * v * (3. - 2. * v);
      float h = folds(q * vec2(uSize.x / uSize.y, 1.));
      float th = atan(q.y, q.x), ph = length(q) / 1.414 * 3.08;
      vec3 dir = vec3(sin(ph) * cos(th), sin(ph) * sin(th), cos(ph));
            vec3 ball = dir * uR * (1. + .42 * h);
      vec3 sheet = vec3(q * uSize * .5, h * min(uSize.x, uSize.y) * .2 * smoothstep(0., .45, v));
      vec3 p = mix(sheet, ball, smoothstep(.08, 1., v));
      vUv = uv; vH = h;
      vec4 w = modelMatrix * vec4(p, 1.);
      vP = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  const PAPER_FRAG = `
    uniform sampler2D uA, uB; uniform vec4 uAt, uBt; uniform float uC, uMix;
    varying vec3 vP; varying vec2 vUv; varying float vH;
    void main(){
      vec3 n = normalize(cross(dFdx(vP), dFdy(vP)));
      vec3 L = normalize(vec3(-.5, .72, .72));
      float k = clamp(uC * 2.4, 0., 1.);
      float dif = max(dot(n, L), 0.);
      float spec = pow(max(dot(reflect(-L, n), vec3(0., 0., 1.)), 0.), 22.) * .26;
      float dent = .72 + .5 * smoothstep(-.6, .35, vH);
      vec3 col;
      if (gl_FrontFacing) col = mix(texture2D(uA, uAt.xy + vUv * uAt.zw).rgb, texture2D(uB, uBt.xy + vUv * uBt.zw).rgb, uMix);
      else col = vec3(.93, .92, .88);                       // the white back of the print
      float shade = mix(1., (.42 + 1.04 * dif) * dent, k);
      gl_FragColor = vec4(col * shade + spec * k, 1.);
    }`;
  let paper = null;
  async function buildPaper(){
    const { Scene, PerspectiveCamera, PlaneGeometry, ShaderMaterial, Mesh, TextureLoader, DoubleSide, Vector2, Vector4, LinearFilter, LinearMipmapLinearFilter } = T;
    const small = innerWidth < 900, load = url => new TextureLoader().loadAsync(url);
    const [ta, tb] = await Promise.all([load(`${DIR}${CHAPTERS[N - 1].full}${small ? '-sm' : ''}.jpg`), load(`assets/scenes/squad${small ? '-sm' : ''}.jpg?v=2`)]);
    for (const x of [ta, tb]){ x.minFilter = LinearMipmapLinearFilter; x.magFilter = LinearFilter; x.anisotropy = renderer.capabilities.getMaxAnisotropy(); }
    const mat = new ShaderMaterial({
      vertexShader: PAPER_VERT, fragmentShader: PAPER_FRAG, side: DoubleSide,
      uniforms: { uA: { value: ta }, uB: { value: tb }, uAt: { value: new Vector4() }, uBt: { value: new Vector4(0, 0, 1, 1) }, uC: { value: 0 }, uMix: { value: 0 }, uR: { value: 100 }, uSize: { value: new Vector2(1, 1) } },
    });
    const mesh = new Mesh(new PlaneGeometry(1, 1, small ? 170 : 300, small ? 110 : 180), mat);
    mesh.frustumCulled = false;
    const sc = new Scene(); sc.add(mesh);
    paper = { scene: sc, camera: new PerspectiveCamera(30, 1, 1, 20000), mesh, mat, ta, photo: { x: 0, y: 0, w: 1, h: 1 } };
    placePaper();
  }
  function placePaper(){
    if (!paper) return;
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    const cam = paper.camera, u = paper.mat.uniforms, im = paper.ta.image, focusY = parseFloat(CHAPTERS[N - 1].focus.split(' ')[1]) / 100;
    cam.aspect = w / h; cam.position.z = h / 2 / Math.tan(cam.fov * Math.PI / 360); cam.far = cam.position.z * 4; cam.updateProjectionMatrix();
    u.uR.value = Math.min(w, h) * .2;
    // the same crop the page uses for that photo (object-fit: cover), so the swap to paper can't be seen
    const ia = im.width / im.height, va = w / h, sw = va < ia ? va / ia : 1, sh = va < ia ? 1 : ia / va;
    u.uAt.value.set((1 - sw) / 2, (1 - sh) * (1 - focusY), sw, sh);
    const pr = pin.getBoundingClientRect(), fr = photoFig.getBoundingClientRect();
    paper.photo = { x: fr.left - pr.left + fr.width / 2, y: fr.top - pr.top + fr.height / 2, w: fr.width, h: fr.height };
  }
  function drawPaper(c, w, h){
    const q = win(c, .05, .42), out = win(c, .52, .9), first = c < .47, u = paper.mat.uniforms, ph = paper.photo;
    u.uC.value = first ? q : 1 - out;
    u.uMix.value = win(c, .45, .49);
    u.uSize.value.set(first ? w : ph.w, first ? h : ph.h);
    const cx = first ? w / 2 : lerp(w / 2, ph.x, out), cy = first ? h / 2 : lerp(h / 2, ph.y, out);
    paper.mesh.position.set(cx - w / 2, h / 2 - cy, 0);
    let s = clamp01((c - .05) / .85); s = s * s * s * (s * (s * 6 - 15) + 10);
    paper.mesh.rotation.set(Math.sin(s * 12.566) * .34, Math.sin(s * 6.283) * .85, s * 6.283);
    renderer.render(paper.scene, paper.camera);
  }

  let T = null, renderer = null, drawn = false;
  function placeStage(){
    if (!renderer) return;
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(w < 900 ? 1.5 : 1.75, devicePixelRatio || 1));
    renderer.setSize(w, h, false);
  }
  async function start3D(){
    try {
      T = await import('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js');
      renderer = new T.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, powerPreference: 'high-performance' });
      renderer.setClearColor(0x000000, 0);
      placeStage();
      await buildPaper();
    } catch (err){
      cv.style.display = 'none';
      renderer = null; paper = null;
    }
  }

  /* ── every frame, the chapters follow the scroll ────────────── */
  function layoutCards(){
    const vw = innerWidth, vh = innerHeight, mobile = vw < 900;
    // as big as the screen allows: the two rows of photos (one high, one low) may overlap a little, never a lot
    const cw = mobile ? Math.min(vw * .8, vh * .44 * 1.5) : Math.min(vw * .44, vh * .58 * 1.5, 860);
    for (const c of CH) c.cards.forEach(el => { el.style.width = cw + 'px'; });
    return cw;
  }
  let cardW = layoutCards(), finOn = false;
  function frame(now){
    requestAnimationFrame(frame);
    const r = sec.getBoundingClientRect(), vh = innerHeight, vw = innerWidth;
    if (r.top > vh || r.bottom < 0 || document.hidden){ setField(1); setNavOff(false); return; }
    const t = reduce ? 0 : now / 1000;
    const J = window.honoursPos ? window.honoursPos(r, vh) : clamp01(-r.top / Math.max(1, r.height - vh)) * (N + PAPER_SPAN), G = Math.min(J, N), P = clamp01((J - N) / PAPER_SPAN);
    const live = paper && !reduce;                        // the paper can run; otherwise this is a plain fade
    const handed = P >= .05, overOut = win(P, 0, .05);
    let quiet = 0, under = false;

    for (let i = 0; i < N; i++){
      const c = CH[i], p = G - i;
      const active = p >= -.08 && p <= 1.02 && !(i === N - 1 && (live ? handed : P >= .42));
      if (active !== c.on){
        c.on = active; c.el.style.visibility = active ? 'visible' : 'hidden';
        // these set their own visibility, so they would otherwise stay up when the chapter goes
        if (!active) c.over.style.visibility = c.full.style.visibility = c.row.style.visibility = c.script.style.visibility = 'hidden';
        if (c.media.tagName === 'VIDEO'){ if (active){ const q = c.media.play(); if (q) q.catch(() => {}); } else c.media.pause(); }
      }
      if (!active) continue;

      const appear = i === 0 ? 1 : win(p, -.04, .04);
      if (i === N - 1) c.el.style.opacity = live ? '' : (1 - win(P, .05, .4)).toFixed(3);

      // the name: the first word slides in from the left, the second from the right, and they meet in the middle.
      // They drift a touch while they hold, then part back the way they came
      const sIn = win(p, -.02, .16), sOut = win(p, .33, .42), half = vw / 2 + 40;
      c.lines.forEach((el, k) => {
        const side = k ? 1 : -1, reach = half + el.offsetWidth / 2;
        const x = side * reach * ((1 - sIn) + sOut) - side * vw * .025 * clamp01((p - .12) / .25);
        el.style.transform = `translate3d(${x.toFixed(1)}px,0,0)`;
      });
      c.script.style.transform = 'translate3d(0,-50%,0)';
      c.script.style.visibility = sIn > 0 && sOut < 1 ? 'visible' : 'hidden';

      // the field clears just before the name arrives and returns once it has gone
      const comeIn = i === 0 ? clamp01(1 - r.top / (vh * .6)) : win(p, -.1, -.01);
      quiet = Math.max(quiet, smooth(comeIn) * (1 - win(p, .42, .52)));

      // photographs slide across
      // (all at one speed: the photos are big enough now that the high and low rows share a band, so they must keep their spacing)
      const trav = clamp01((p - .36) / (.76 - .36)), gap = cardW * (vw < 900 ? .92 : 1.1), n = c.cards.length;
      const dist = vw + cardW + (n - 1) * gap;
      c.row.style.visibility = trav > 0 && trav < 1 ? 'visible' : 'hidden';
      if (trav > 0 && trav < 1) c.cards.forEach((el, k) => {
        const x = vw + k * gap - trav * dist;
        el.style.transform = `translate3d(${x.toFixed(1)}px,0,0)`;
      });

      // the headline lands while a strip of the final image grows behind it
      const hIn = win(p, .6, .69), hOut = win(p, .76, .82);
      c.top.style.transform = `translate3d(${((hIn - 1) * 60 - hOut * 30).toFixed(2)}vw,0,0)`;
      c.bot.style.transform = `translate3d(${((1 - hIn) * 60 + hOut * 30).toFixed(2)}vw,0,0)`;
      c.top.style.opacity = c.bot.style.opacity = (hIn * (1 - hOut)).toFixed(3);
      c.body.style.opacity = (win(p, .64, .7) * (1 - hOut)).toFixed(3);

      // ...then opens to the full screen
      const gA = win(p, .6, .69), gB = win(p, .75, .86);
      const iy = lerp(lerp(50, 37, gA), 0, gB), ix = lerp(lerp(50, 25, gA), 0, gB);
      c.full.style.visibility = gA > 0 ? 'visible' : 'hidden';
      c.full.style.clipPath = gB >= 1 ? 'none' : `inset(${iy.toFixed(2)}% ${ix.toFixed(2)}%)`;
      c.media.style.transform = `scale(${lerp(1.22, 1, gB).toFixed(3)})`;

      // the place, the date and the numbers, over the footage
      const oIn = win(p, .85, .9);
      // each photo melts away as the colour moves on; the last one clears its numbers for the crumple
      const melt = i === N - 1 ? 0 : win(p, .93, .99), keep = i === N - 1 ? 1 - overOut : 1 - melt;
      c.full.style.opacity = melt ? (1 - melt).toFixed(3) : '';
      if (gA > 0 && iy < 8 && melt < .7 && !(i === N - 1 && handed)) under = true;   // the photo now reaches the header
      c.over.style.visibility = oIn > 0 && keep > 0 ? 'visible' : 'hidden';
      c.over.style.opacity = keep.toFixed(3);
      c.full.style.setProperty('--shade', (oIn * keep).toFixed(3));
      c.place.style.transform = `translate3d(0,${((1 - oIn) * 40).toFixed(1)}px,0)`;
      c.date.style.transform = c.place.style.transform;
      c.place.style.opacity = c.date.style.opacity = oIn.toFixed(3);
      if (c.fcap){ c.fcap.style.transform = c.place.style.transform; c.fcap.style.opacity = win(p, .86, .91).toFixed(3); }
      const stag = .036 / Math.max(3, c.stats.length);
      c.stats.forEach((s, k) => {
        const e = win(p, .86 + k * stag, .91 + k * stag);
        s.style.opacity = e.toFixed(3);
        s.style.transform = `translate3d(0,${((1 - e) * 46).toFixed(1)}px,0)`;
      });
      c.year.style.opacity = (appear * (1 - hOut) * (vw < 900 ? 1 - hIn : 1)).toFixed(3);   // no room beside the headline on phones

    }
    setField(reduce ? 1 : 1 - quiet);

    // the finish: paper, title, squad photo
    const showFin = P > .45;
    if (showFin !== finOn){ finOn = showFin; finale.style.visibility = showFin ? 'visible' : 'hidden'; }
    if (showFin){
      const tIn = win(P, .82, .93);
      fHead.style.opacity = tIn.toFixed(3);
      fHead.style.transform = `translate3d(0,${((1 - tIn) * 26).toFixed(1)}px,0)`;
      const photoReady = photoImg.complete && photoImg.naturalWidth > 0;
      photoFig.style.opacity = live ? (P >= .905 && photoReady ? 1 : 0) : win(P, .5, .8).toFixed(3);
      if (cap) cap.style.opacity = photoFig.style.opacity;
      if (+photoFig.style.opacity > .5){ const fr = photoFig.getBoundingClientRect(); if (fr.top < 66 && fr.bottom > 0) under = true; }
      if (tIn > .3){ const hr = fHead.getBoundingClientRect(); if (hr.top < 66 && hr.bottom > 0) under = true; }   // and the title, near the end on phones
    }
    setNavOff(under);
    if (renderer){
      const landed = P >= .905 && photoImg.complete && photoImg.naturalWidth > 0;
      if (live && handed && !landed){ drawPaper(P, cv.clientWidth, cv.clientHeight); drawn = true; }
      else if (drawn){ renderer.clear(); drawn = false; }
    }
  }

  addEventListener('resize', () => { cardW = layoutCards(); placeStage(); placePaper(); fitTail(); });
  addEventListener('load', () => { placePaper(); fitTail(); });
  fitTail();
  if (document.fonts) document.fonts.ready.then(fitTail);
  requestAnimationFrame(frame);
  // only the paper needs WebGL, so only load it when the paper can run
  if (!reduce) new IntersectionObserver((es, io) => { if (es[0].isIntersecting){ io.disconnect(); start3D(); } }, { rootMargin: '150% 0px' }).observe(sec);
})();
