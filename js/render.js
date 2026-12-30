// Draws the world on a 2D canvas. Tall things are extruded away from the camera centre, which gives depth.
const Render = (() => {
  const TAU = Math.PI * 2, LIFT = 0.011;
  const C = { grass: '#7d9b4e', asphalt: '#5b5f6b', road: '#4d515d', pave: '#b8b1a2', paint: '#f3f0e6', bay: '#ffcf33', ok: '#46d483', kerb: '#8f897c' };
  let ctx, cam = { x: 0, y: 0, z: 14 }, view = { x0: 0, y0: 0, x1: 0, y1: 0 }, noise, dark, level;

  const shade = (hex, k) => { // k < 0 darker, k > 0 lighter
    const n = parseInt(hex.slice(1), 16), t = k < 0 ? 0 : 255, p = Math.abs(k);
    return `rgb(${[n >> 16, n >> 8 & 255, n & 255].map(v => Math.round(v + (t - v) * p)).join()})`;
  };
  const poly = pts => { ctx.beginPath(); pts.forEach(p => ctx.lineTo(p[0], p[1])); ctx.closePath(); };
  const up = (p, h) => [cam.x + (p[0] - cam.x) * (1 + h * LIFT), cam.y + (p[1] - cam.y) * (1 + h * LIFT)];
  const box = (x, y, w, h, c, r = 0) => { ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); };
  const at = (x, y, a, fn) => { ctx.save(); ctx.translate(x, y); ctx.rotate(a); fn(); ctx.restore(); };
  const lifted = (h, fn) => { const k = 1 + h * LIFT; ctx.save(); ctx.translate(cam.x, cam.y); ctx.scale(k, k); ctx.translate(-cam.x, -cam.y); fn(); ctx.restore(); };
  const line = (w, c, ...pts) => { ctx.lineWidth = w; ctx.strokeStyle = c; ctx.beginPath(); pts.forEach(p => ctx.lineTo(p[0], p[1])); ctx.stroke(); };

  function extrude(pts, h0, h1, colour, light = 0) { // colour as #rrggbb
    const lo = pts.map(p => up(p, h0)), hi = pts.map(p => up(p, h1));
    pts.forEach((_, i) => {
      const j = (i + 1) % pts.length, dx = pts[j][0] - pts[i][0], dy = pts[j][1] - pts[i][1];
      // Light comes from the top left: faces turned that way are brighter.
      ctx.fillStyle = shade(colour, light - 0.23 + 0.14 * (dx - dy) / Math.hypot(dx, dy));
      poly([lo[i], lo[j], hi[j], hi[i]]); ctx.fill();
    });
  }
  function hull(p) {
    p = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const half = q => { const o = []; for (const c of q) { while (o.length > 1 && (o.at(-1)[0] - o.at(-2)[0]) * (c[1] - o.at(-2)[1]) <= (o.at(-1)[1] - o.at(-2)[1]) * (c[0] - o.at(-2)[0])) o.pop(); o.push(c); } o.pop(); return o; };
    return [...half(p), ...half([...p].reverse())];
  }
  const shadow = (pts, h) => { ctx.fillStyle = 'rgba(24,22,48,.3)'; poly(hull([...pts, ...pts.map(p => [p[0] + h * .34, p[1] + h * .26])])); ctx.fill(); };

  function init(canvas) {
    ctx = canvas.getContext('2d');
    noise = document.createElement('canvas'); noise.width = noise.height = 192;
    const n = noise.getContext('2d');
    for (let i = 0; i < 2600; i++) { n.fillStyle = i % 2 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.06)'; n.fillRect(Math.random() * 192, Math.random() * 192, 2, 2); }
    dark = document.createElement('canvas');
  }

  // ---- port: sea, ramp and a ship with its upper decks cut away
  // Drawn in the coordinates of the 48 m ship at x = 70. X() moves it to the quay and stretches the deck.
  let shift = 0, extra = 0;
  const X = x => x + shift + (x >= 120 ? extra : 0), P = pts => pts.map(p => [X(p[0]), p[1]]);
  const fit = L => { shift = L.quay - 56; extra = (L.deck || 48) - 48; };
  // The bow is a smooth curve: BOW(k) with k from -1 (top edge) over 0 (the tip) to 1 (bottom edge).
  const BOW = k => [124 + 27.6 * Math.pow(1 - Math.pow(Math.abs(k), 2.3), .62), 32 + 19 * k], CURVE = Array.from({ length: 41 }, (_, i) => BOW(Math.sin((i / 20 - 1) * Math.PI / 2)));
  const HULL = [[70, 13], ...CURVE, [70, 51]];
  let clock = 0;
  function sea(L) {
    fit(L); ctx.fillStyle = '#23748f'; ctx.fillRect(L.quay, -300, 600, L.H + 600);
    for (let i = 0; i < 90 + extra; i++) {
      const x = L.quay + 4 + (i * 37.7) % (120 + extra), y = -26 + (i * 23.3) % 116, d = Math.sin(clock * .8 + i) * .8;
      ctx.lineWidth = .16; ctx.strokeStyle = i % 3 ? 'rgba(255,255,255,.2)' : 'rgba(10,40,70,.3)'; ctx.beginPath(); ctx.moveTo(x + d, y); ctx.quadraticCurveTo(x + 1.2 + d, y - .7, x + 2.4 + d, y); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(8,28,54,.35)'; poly(P(HULL).map(p => [p[0] + 3, p[1] + 3])); ctx.fill();
    for (const [a, b] of [[[54.8, 8], [70, 14]], [[54.8, 56], [70, 50]]]) line(.2, '#d9c9a0', ...P([a, b])); // mooring lines
    ctx.fillStyle = '#1f3f6e'; poly(P(HULL)); ctx.fill(); details.hull(P(HULL));
  }
  function deck() {
    const x0 = X(72), x1 = X(120), q = X(56);
    box(x0, 18, x1 - x0, 28, '#77838d');
    details.shipDeck(level, x0, x1, q);
    ctx.font = '800 2.4px Overpass, "Arial Narrow", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = 'rgba(255,255,255,.8)';
    for (let i = 1; i < 8; i++) ctx.fillText(i, x0 + 2.6, 16.2 + i * 4);
    box(q - 1, 26, 18, 12, '#5f6a73'); // ramp
    for (let x = q + 1; x < q + 16; x += 1.5) line(.12, 'rgba(255,255,255,.22)', [x, 26.6], [x + .8, 32], [x, 37.4]);
    details.ramp(q);
    for (const y of [26, 37.6]) box(q - 1, y, 18, .4, '#ffcf33');
    for (const [y, h] of [[0, 26], [38, 26]]) { box(q - .6, y, .6, h, '#ffcf33'); for (let k = y + .6; k < y + h - 1; k += 2) box(q - .6, k, .6, 1, '#26262c'); }
    for (const y of [8, 20, 44, 56]) box(q - 1.7, y - .45, .9, .9, '#26262c', .45); // bollards
  }
  function ship(L) { // the raised parts
    for (const m of [p => p, p => [p[0], 64 - p[1]]]) {
      const p = [[70, 13], [122, 13], [122, 18], [72, 18], [72, 26], [70, 26]].map(p => m([X(p[0]), p[1]])); if (m([0, 0])[1]) p.reverse();
      extrude(p, 0, 3, '#e6e4dc'); lifted(3, () => { ctx.fillStyle = '#f4f2ea'; poly(p); ctx.fill(); });
    }
    if (L.narrowBow) for (const y of [18, 42]) { // the hull closes in on lanes 1 and 7
      const p = Sim.corners(Sim.rect(X(120) - 13.2, y, 13.2, 4)); extrude(p, 0, 3, '#e6e4dc'); lifted(3, () => { box(X(120) - 13.2, y, 13.2, 4, '#f4f2ea'); details.sponson(X(120) - 13.2, y); });
    }
    const bow = P([[120, 13], ...CURVE, [120, 51]]).reverse();
    extrude(bow, 0, 4, '#2a5591'); lifted(4, () => { ctx.fillStyle = '#a5483a'; poly(bow); ctx.fill(); details.foredeck(X, bow); });
    lifted(3, () => {
      details.shipSides(X);
      for (const x of [98, 107]) for (const y of [15.5, 48.5]) { box(X(x), y - 1.2, 7, 2.4, '#e8622c', 1.2); box(X(x) + 1, y - .5, 5, 1, '#f4a27c', .5); } // lifeboats
      ctx.fillStyle = '#1f3f6e'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.font = '800 3px Overpass, "Arial Narrow", sans-serif';
      for (const y of [15.8, 48.8]) ctx.fillText(L.ship, X(73), y, 23);
    });
    details.bridge(L, X);
  }
  // Paint on the walls that face the camera. p has corners as in boxPts: wall 0 right side, 1 back, 2 left side, 3 front.
  // fn(pane, length, wall): pane(from, to, low, high, colour), with from and to measured along the wall.
  function walls(p, fn) {
    for (let i = 0; i < 4; i++) {
      const a = p[i], b = p[(i + 1) % 4], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
      if ((cam.x - a[0]) * dy - (cam.y - a[1]) * dx <= 0) continue; // faces away
      const on = u => [a[0] + dx * u / len, a[1] + dy * u / len];
      fn((u0, u1, h0, h1, c) => { ctx.fillStyle = c; poly([up(on(u0), h0), up(on(u1), h0), up(on(u1), h1), up(on(u0), h1)]); ctx.fill(); }, len, i);
    }
  }
  function doors(pane, len, h0, h1, colour) { // two doors with their locking bars
    pane(len / 2 - .05, len / 2 + .05, h0, h1, shade(colour, -.6));
    for (const u of [.25, .4, .6, .75]) pane(len * u - .04, len * u + .04, h0 + .1, h1 - .1, '#c9ced4');
  }
  function container([x, y, w, h, colour, tall]) {
    const p = Sim.corners(Sim.rect(x, y, w, h)); extrude(p, 0, tall, colour);
    walls(p, (pane, len, i) => {
      if (i === 1) doors(pane, len, 0, tall, colour); else for (let u = .4; u < len - .2; u += .5) pane(u, u + .16, .15, tall - .15, shade(colour, -.42));
      pane(0, len, 0, .2, shade(colour, -.5)); if (tall > 4) pane(0, len, tall / 2 - .12, tall / 2 + .12, '#1d1f27'); // two on top of each other
      for (const u of [0, len - .22]) pane(u, u + .22, 0, tall, shade(colour, -.5));
    });
    lifted(tall, () => {
      box(x, y, w, h, shade(colour, .08)); for (let i = x + .5; i < x + w - .3; i += .5) line(.06, shade(colour, -.12), [i, y + .2], [i, y + h - .2]);
      ctx.lineWidth = .16; ctx.strokeStyle = shade(colour, -.25); ctx.strokeRect(x + .08, y + .08, w - .16, h - .16);
      for (const u of [x, x + w - .4]) for (const v of [y, y + h - .4]) box(u, v, .4, .4, '#2b2d35', .06); // corner castings
    });
  }

  // ---- ground
  function ground(L) {
    ctx.fillStyle = L.night ? '#5d7a42' : C.grass; ctx.fillRect(-300, -300, L.W + 600, L.H + 600);
    if (L.ship) { ctx.fillStyle = '#8e8f8c'; ctx.fillRect(-300, -300, 300 + L.quay, L.H + 600); sea(L); }
    details.outside(L);
    ctx.fillStyle = L.ground === 'town' ? C.pave : C.asphalt; ctx.fillRect(0, 0, L.quay || L.W, L.H); details.pavement(L); if (L.ship) deck();
    const R = L.roads || [];
    for (const [x, y, w, h] of R) box(x - .3, y - .3, w + .6, h + .6, C.kerb);
    for (const [x, y, w, h] of [...R, ...(L.yards || [])]) box(x, y, w, h, C.road);
    ctx.setLineDash([3, 3]);
    for (const [x, y, w, h] of R) w > h ? line(.18, C.paint, [x + 12, y + h / 2], [x + w - 12, y + h / 2]) : line(.18, C.paint, [x + w / 2, y + 12], [x + w / 2, y + h - 12]);
    ctx.setLineDash([]);
    R.forEach((a, i) => R.slice(i + 1).forEach(b => {
      const x = Math.max(a[0], b[0]), y = Math.max(a[1], b[1]), X = Math.min(a[0] + a[2], b[0] + b[2]), Y = Math.min(a[1] + a[3], b[1] + b[3]);
      if (X > x && Y > y) box(x, y, X - x, Y - y, C.road);
    }));
    details.surface(L);
    ctx.save(); ctx.scale(1 / 12, 1 / 12); ctx.fillStyle = ctx.createPattern(noise, 'repeat'); L.ship ? ctx.fillRect(0, -720, L.W * 12 + 1200, L.H * 12 + 1440) : ctx.fillRect(0, 0, L.W * 12, L.H * 12); ctx.restore();
    for (const p of L.paint) at(p.x, p.y, p.a, () => { const l = p.len / 2, w = p.wid / 2; line(.14, 'rgba(243,240,230,.75)', [l, -w], [-l, -w], [-l, w], [l, w]); });
  }

  function bay(b, st, hold, time) {
    const c = st?.ok ? C.ok : C.bay, l = b.len / 2, w = b.wid / 2;
    at(b.x, b.y, b.a, () => {
      ctx.globalAlpha = .2 + .08 * Math.sin(time * 3); box(-l, -w, b.len, b.wid, c); ctx.globalAlpha = 1;
      if (hold > 0) { ctx.globalAlpha = .55; box(-l, -w, b.len * hold, b.wid, c); ctx.globalAlpha = 1; }
      ctx.lineJoin = 'miter'; line(.26, c, [l, -w], [-l, -w], [-l, w], [l, w]);
      ctx.setLineDash([.8, .6]); line(.16, c, [l, -w], [l, w]); ctx.setLineDash([]);
      for (const s of b.any ? [1] : [1, 0, -1]) line(.3, c, [s * 1.6 - .5, -.9], [s * 1.6 + .4, 0], [s * 1.6 - .5, .9]); // points to the front
    });
  }

  // ---- vehicles
  // Sloping sides between a lower and an upper outline (same corner order as boxPts), only those the camera can see.
  // fn(pane, i): pane(from, to, low, high, colour) in parts 0..1 of the side. i: 0 right (front to back), 1 back, 2 left (back to front), 3 front.
  function sides(lo, hi, h0, h1, colour, fn) {
    const L = lo.map(p => up(p, h0)), H = hi.map(p => up(p, h1)), mix = (p, q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, q = [L[i], L[j], H[j], H[i]]; let area = 0; q.forEach((p, k) => { const n = q[(k + 1) % 4]; area += p[0] * n[1] - n[0] * p[1]; }); if (area <= 0) continue;
      const dx = lo[j][0] - lo[i][0], dy = lo[j][1] - lo[i][1]; ctx.fillStyle = shade(colour, -.2 + .12 * (dx - dy) / Math.hypot(dx, dy)); poly(q); ctx.fill();
      const on = (f, g) => mix(mix(L[i], L[j], f), mix(H[i], H[j], f), g);
      const pane = (f0, f1, g0, g1, c) => { ctx.fillStyle = c; poly([on(f0, g0), on(f1, g0), on(f1, g1), on(f0, g1)]); ctx.fill(); }, len = Math.hypot(dx, dy);
      // A round wheel in its arch: f is its place along the side, r its radius in metres. It stands on the ground.
      const disc = (f, h, r, c, low = 0) => { ctx.fillStyle = c; poly(ROUND.map(([m, n]) => on(f + m * r / len, (Math.max(low, h + n * r) - h0) / (h1 - h0)))); ctx.fill(); };
      fn?.(pane, i, (f, r) => { disc(f, r, r * 1.24, '#15171c', h0); disc(f, r, r, '#2b2e36'); disc(f, r, r * .58, '#a3aab2'); disc(f, r, r * .22, '#5b616b'); });
    }
  }
  const ROUND = Array.from({ length: 16 }, (_, i) => [Math.cos(i / 16 * TAU), Math.sin(i / 16 * TAU)]);
  function tyre(x, y, a, u, v, turn = 0, r = .5, w = .34) { // a standing round wheel with its hub
    const X = x + u * Math.cos(a) - v * Math.sin(a), Y = y + u * Math.sin(a) + v * Math.cos(a), c = Math.cos(a + turn), q = Math.sin(a + turn);
    const ring = (side, k) => ROUND.map(([m, n]) => up([X + m * k * c - side * q, Y + m * k * q + side * c], r + n * k)); // a circle standing on the road
    ctx.fillStyle = '#23252c'; poly(hull([...ring(-w / 2, r * .86), ...ring(0, r), ...ring(w / 2, r * .86)])); ctx.fill();
    const to = (cam.y - Y) * c - (cam.x - X) * q; if (Math.abs(to) < w / 2) return; // straight above: only the tread shows
    for (const [k, col] of [[.8, '#30333b'], [.56, '#a3aab2'], [.2, '#5b616b']]) { ctx.fillStyle = col; poly(ring(Math.sign(to) * w / 2, r * k)); ctx.fill(); }
  }
  const glow = (x, y, r, c) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, c); g.addColorStop(1, c.replace(/[^,]+\)$/, '0)')); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r); };

  function lamps(x, w, o) { // tail lights at x
    for (const s of [-1, 1]) {
      const y = s * (w / 2 - .32);
      box(x, y - .2, .14, .4, o.brake ? '#ff3b30' : '#9d2620');
      if (o.brake) glow(x - .1, y, 1.3, 'rgba(255,50,40,.6)');
      if (o.reverse) { box(x, y - s * .5 - .12, .14, .24, '#fff'); glow(x - .2, y - s * .5, 1.5, 'rgba(255,255,240,.55)'); }
    }
  }
  const boxPts = (x, y, a, x0, x1, w) => [[x1, w / 2], [x0, w / 2], [x0, -w / 2], [x1, -w / 2]].map(([u, v]) => [x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a)]);

  // The colour of a trailer tells what it carries, so it stays the same wherever it is taken.
  // Tanks only show in the port, on the street and behind your own truck: `mixed`. The yards also use those colours for closed trailers.
  const GOODS = { '#d8402f': 'fuel', '#2d8f8b': 'milk', '#f0b429': 'cement', '#6b7486': 'pipes', '#b5654a': 'timber',
    '#8a6f4d': 'bags', '#7a4a35': 'scrap', '#4f6d8a': 'coils', '#a8553c': 'bricks', '#5f7d4f': 'crates', '#c2a14a': 'sand' }, TANKS = ['fuel', 'milk', 'cement'];
  function cargo(x, y, a, x0, x1, w, colour, mixed) { // the load behind the cab
    const p = boxPts(x, y, a, x0, x1, w), len = x1 - x0, kind = len > 7 && GOODS[colour], goods = kind && (mixed || level.ship || !TANKS.includes(kind)) ? kind : null;
    if (len > 7) { // running gear, so that you cannot look through under the floor
      const under = (u0, u1, v0, v1, h0, h1, c) => extrude([[u1, v1], [u0, v1], [u0, v0], [u1, v0]].map(([u, v]) => [x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a)]), h0, h1, c);
      const axle = x0 + (len > 11 ? 3 : 2.2);
      for (const u of len > 11 ? [-1.2, 0, 1.2] : [-.6, .6]) for (const s of [-1, 1]) tyre(x, y, a, axle + u, s * 1.07);
      under(x0 + .1, x1 - 2.6, -1, 1, .35, 1.1, '#3a3d47');
    }
    else { extrude(boxPts(x, y, a, x0 + .1, x1, 1.7), .45, 1, '#3a3d47'); }
    if (goods && !TANKS.includes(goods)) return flatbed(x, y, a, x0, x1, w, colour, goods);
    if (goods) return tank(x, y, a, x0, x1, colour, goods);
    extrude(p, 1, 3.9, colour);
    walls(p, (pane, n, i) => {
      if (i === 1) doors(pane, n, 1.1, 3.8, colour);
      else if (i !== 3) for (let u = 1.2; u < n - .5; u += 1.2) pane(u, u + .07, 1.3, 3.8, shade(colour, -.42));
      pane(0, n, 1, 1.35, '#4a4d57'); if (i !== 3) for (let u = .3; u < n - .4; u += 1.1) pane(u, u + .5, 1.1, 1.25, i === 1 ? '#ff5a45' : '#ffd23f'); // floor rail with reflectors
    });
    lifted(3.9, () => at(x, y, a, () => {
      box(x0, -w / 2, len, w, shade(colour, .1), .08);
      for (let i = x0 + 1.2; i < x1 - .5; i += 1.2) line(.05, shade(colour, -.12), [i, -w / 2 + .1], [i, w / 2 - .1]); // roof panels
      ctx.lineWidth = .14; ctx.strokeStyle = shade(colour, -.22); ctx.strokeRect(x0 + .07, -w / 2 + .07, len - .14, w - .14);
      if (len > 7) { box(x1 - .75, -.8, .6, 1.6, '#d5d8dc', .08); for (const v of [-.4, .4]) { box(x1 - .62, v - .24, .36, .48, '#4a4d57', .18); } } // cooling unit
      for (const s of [-1, 1]) for (let i = x0 + .3; i < x1; i += 2) box(i, s * (w / 2 - .07) - .05, .22, .1, '#ff9d2e'); // side markers
    }));
  }
  // Round tanks are built from flat slices, narrow at the bottom, wide in the middle and narrow at the top.
  function tank(x, y, a, x0, x1, colour, goods) {
    const R = 1.2, mid = 2.55, from = x0 + .25, to = x1 - .3, len = to - from, skin = { fuel: '#d8402f', milk: '#dfe5ea', cement: '#b9b6ab' }[goods];
    extrude(boxPts(x, y, a, x0, x1, 1.5), 1, 1.35, '#4a4d57');
    const parts = goods === 'cement' ? [[from, from + len / 3 + .2], [from + len / 3 - .1, from + len * 2 / 3 + .1], [from + len * 2 / 3 - .2, to]] : [[from, to]]; // cement: three hoppers in a row
    for (let i = 0; i <= 12; i++) {
      const t = -1 + i / 6, half = R * Math.sqrt(Math.max(.05, 1 - t * t)), end = R * .45 * (1 - Math.sqrt(Math.max(0, 1 - t * t)));
      lifted(mid + t * R, () => at(x, y, a, () => {
        for (const [u0, u1] of parts) { const cone = goods === 'cement' && t < 0 ? -t * 1.1 : end; box(u0 + cone, -half, u1 - u0 - 2 * cone, 2 * half, shade(skin, t < 0 ? -.36 + .16 * (t + 1) : -.2 + .36 * t), Math.min(half, .7)); }
        if (goods !== 'cement') for (const f of goods === 'milk' ? [.12, .88] : [.2, .4, .6, .8]) box(from + len * f - .1, -half, goods === 'milk' ? .4 : .12, 2 * half, shade(goods === 'milk' ? colour : '#f7f4ea', t < 0 ? -.3 : -.25 + .25 * t)); // bands
      }));
    }
    lifted(mid + R + .1, () => at(x, y, a, () => {
      box(from + .8, -.34, len - 1.6, .68, '#8f979f', .08); for (let u = from + 1; u < to - .9; u += .35) line(.05, '#5b616b', [u, -.3], [u, .3]); // walkway
      for (const f of [.2, .5, .8]) { ctx.fillStyle = '#4a4f59'; ctx.beginPath(); ctx.arc(from + len * f, 0, .4, 0, TAU); ctx.fill(); ctx.fillStyle = goods === 'cement' ? colour : '#c9ced4'; ctx.beginPath(); ctx.arc(from + len * f, 0, .27, 0, TAU); ctx.fill(); } // hatches
    }));
    lifted(2.4, () => at(x, y, a, () => { for (const v of [-.3, .3]) line(.07, '#c9ced4', [x0, v], [x0 + .35, v]); line(.09, '#c9ced4', [x0, -.35], [x0, .35]); })); // ladder
  }
  // Pieces of scrap: [along 0..1, across -1..1, angle, length, width, colour, layer]. Made once, so the heap does not flicker.
  const SCRAP = (() => { let n = 5; const r = () => (n = n * 16807 % 2147483647) / 2147483647, c = ['#8d949c', '#6d737c', '#a8adb3', '#8a5a3c', '#a06a42', '#6b4634', '#3f6f9c', '#b0463a', '#c9ced4'];
    return Array.from({ length: 84 }, (_, i) => [r(), r() * 2 - 1, r() * 3.14, .35 + r() * 1.1, .1 + r() * .45, c[r() * c.length | 0], i / 28 | 0]); })();
  function flatbed(x, y, a, x0, x1, w, colour, goods) { // an open trailer
    const part = (u0, u1, v0, v1, h0, h1, c, top) => {
      const q = [[u1, v1], [u0, v1], [u0, v0], [u1, v0]].map(([u, v]) => [x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a)]);
      extrude(q, h0, h1, c); lifted(h1, () => at(x, y, a, () => { box(u0, v0, u1 - u0, v1 - v0, shade(c, .12), .05); top?.(); }));
    };
    const top = (h, fn) => lifted(h, () => at(x, y, a, fn)), from = x0 + .35, room = x1 - .6 - from;
    if (goods === 'scrap' || goods === 'sand') { // high sides, filled to the brim
      part(x0, x1, -w / 2, w / 2, 1.1, 3, colour, () => box(x0 + .16, -w / 2 + .16, x1 - x0 - .32, w - .32, goods === 'sand' ? '#a98d55' : '#33333a'));
      if (goods === 'sand') for (let k = 0; k < 6; k++) top(3 + k * .14, () => { for (let i = 0; i < 3; i++) { ctx.fillStyle = shade('#c9ab6c', -.12 + k * .06); ctx.beginPath(); ctx.ellipse(x0 + (x1 - x0) * (i + .5) / 3, 0, (x1 - x0) / 6 * (1 - k * .15), 1.06 * (1 - k * .15), 0, 0, TAU); ctx.fill(); } });
      else for (let k = 0; k < 3; k++) top(3 + k * .25, () => { for (const [u, v, q, l, b, c, layer] of SCRAP) if (layer === k) at(x0 + .8 + u * (x1 - x0 - 1.6), v * (.72 - k * .16), q, () => { box(-l / 2 + .05, -b / 2 + .05, l, b, 'rgba(15,15,22,.45)'); box(-l / 2, -b / 2, l, b, c, .03); }); });
      return;
    }
    part(x0, x1, -w / 2, w / 2, 1.1, 1.5, '#3f434d', () => { for (let i = x0 + .4; i < x1; i += .5) line(.05, '#6c5a45', [i, -1.1], [i, 1.1]); });
    const all = [[x1 - .2, 0, () => part(x1 - .3, x1, -w / 2, w / 2, 1.5, 2.7, colour)]]; // headboard in the trailer's colour
    const row = (n, gap, fn) => { for (let i = 0; i < n; i++) { const u0 = from + i * room / n, u1 = u0 + room / n - gap; fn(u0, u1, i); } };
    const strap = (u0, u1, v0, v1, ...at) => { for (const f of at) line(.12, '#e8622c', [u0 + (u1 - u0) * f, v0], [u0 + (u1 - u0) * f, v1]); };
    if (goods === 'timber' || goods === 'pipes') row(goods === 'timber' ? 4 : 2, .25, (u0, u1, n) => all.push([(u0 + u1) / 2, 0, () => part(u0, u1, -1.1, 1.1, 1.5, 3.5, goods === 'timber' ? '#c79a5b' : '#8d98a5', () => {
      const wood = goods === 'timber', c = wood ? '#c79a5b' : '#8d98a5', m = wood ? 7 : 5, k = 2.2 / m;
      for (let i = 0; i < m; i++) { const v = -1.1 + i * k; box(u0, v, u1 - u0, k * .9, shade(c, (i * 3 + n * 2) % 3 * .1 - .02), wood ? .02 : k * .3); wood ? line(.04, '#7d5a30', [u0, v + k * .92], [u1, v + k * .92]) : line(.09, '#d9e0e6', [u0 + .1, v + k * .35], [u1 - .1, v + k * .35]); }
      strap(u0, u1, -1.1, 1.1, .25, .75);
    })]));
    if (goods === 'bags') row(Math.round(room / 1.25), .1, (u0, u1, n) => { for (const s of [-1, 1]) { // big white bags with lifting loops
      const v0 = s < 0 ? -1.13 : .05, v1 = v0 + 1.08, u = (u0 + u1) / 2, v = (v0 + v1) / 2, c = (n * 2 + s) % 5 ? '#e9e4d6' : '#d9c79c';
      all.push([u, v, () => { part(u0, u1, v0, v1, 1.5, 2.7, c); top(2.85, () => { box(u0 + .08, v0 + .08, u1 - u0 - .16, .92, shade(c, .35), .3); ctx.fillStyle = shade(c, -.25); ctx.beginPath(); ctx.arc(u, v, .2, 0, TAU); ctx.fill(); for (const p of [-.33, .33]) line(.08, '#3d74b8', [u - .33, v + p], [u + .33, v + p]); }); }]);
    } });
    if (goods === 'bricks') row(Math.round(room / 1.5), .2, (u0, u1, n) => all.push([(u0 + u1) / 2, 0, () => part(u0, u1, -1.08, 1.08, 1.5, n % 3 ? 3 : 2.5, '#b4563c', () => {
      for (let i = 1; i < 6; i++) line(.04, '#7c3a28', [u0, -1.08 + i * .36], [u1, -1.08 + i * .36]); for (let i = 0; i < 6; i++) for (const f of i % 2 ? [.3, .8] : [.05, .55]) line(.04, '#7c3a28', [u0 + (u1 - u0) * f, -1.08 + i * .36], [u0 + (u1 - u0) * f, -.72 + i * .36]);
      strap(u0, u1, -1.08, 1.08, .5);
    })]));
    if (goods === 'crates') row(Math.round(room / 1.9), .16, (u0, u1, n) => { for (const [v0, v1, h] of n % 3 === 1 ? [[-1.1, 1.1, 3.3]] : [[-1.1, -.05, 2.5 + n % 2 * .7], [.05, 1.1, 3 - n % 2 * .5]])
      all.push([(u0 + u1) / 2, (v0 + v1) / 2, () => part(u0, u1, v0, v1, 1.5, h, '#b98d52', () => { for (let v = v0 + .2; v < v1 - .1; v += .2) line(.03, '#80602f', [u0, v], [u1, v]); ctx.lineWidth = .13; ctx.strokeStyle = '#94703a'; ctx.strokeRect(u0 + .08, v0 + .08, u1 - u0 - .16, v1 - v0 - .16); line(.12, '#94703a', [u0 + .1, v0 + .1], [u1 - .1, v1 - .1]); })]); });
    if (goods === 'coils') row(Math.round(room / 2.4), .5, (u0, u1) => all.push([(u0 + u1) / 2, 0, () => { // rolls of sheet steel lying across the trailer
      const R = (u1 - u0) / 2, u = (u0 + u1) / 2;
      for (let k = 0; k <= 8; k++) { const t = -1 + k / 4, half = R * Math.sqrt(Math.max(.06, 1 - t * t)); top(1.5 + R + t * R, () => box(u - half, -.85, 2 * half, 1.7, shade('#9aa5b1', t < 0 ? -.4 + .15 * (t + 1) : -.25 + .45 * t), .05)); }
      top(1.5 + 2 * R, () => { for (let v = -.7; v < .8; v += .2) line(.03, '#6d7884', [u - R * .6, v], [u + R * .6, v]); for (const v of [-.45, .45]) line(.12, '#e8622c', [u - R * .7, v], [u + R * .7, v]); });
    }]));
    const away = ([u, v]) => Math.hypot(x + u * Math.cos(a) - v * Math.sin(a) - cam.x, y + u * Math.sin(a) + v * Math.cos(a) - cam.y);
    all.sort((p, q) => away(q) - away(p)).forEach(q => q[2]());
  }
  function cabin(x, y, a, x0, x1, w, colour, tall) { // tall: pulls a trailer
    const len = x1 - x0, W = w - .1, H = tall ? 3.45 : 2.95, at0 = u => (x1 - u) / len, axle = x1 - 1.3; // the front axle is 1.3 m behind the nose
    const low = boxPts(x, y, a, x0, x1, W), belt = boxPts(x, y, a, x0, x1 - .05, W - .04), roof = boxPts(x, y, a, x0 + .05, x1 - .42, W - .24);
    sides(low, low, .4, 1.55, colour, (pane, i, wheel) => {
      const f = u => i ? 1 - at0(u) : at0(u);
      if (i % 2 === 0) { wheel(f(axle), .5); pane(0, 1, .93, 1, shade(colour, -.35)); }
      if (i === 3) { pane(0, 1, 0, .28, '#33363f'); pane(.26, .74, .34, .9, '#23262d'); for (const g of [.45, .6, .75]) pane(.28, .72, g, g + .05, '#8f959e'); for (const u of [.05, .77]) pane(u, u + .18, .32, .58, '#fff3c4'); }
      if (i === 1) pane(0, 1, 0, 1, '#2c2f38');
    });
    sides(belt, roof, 1.55, H, colour, (pane, i) => {
      if (i === 3) { pane(.05, .95, .08, .66, '#26364d'); pane(.05, .5, .52, .66, '#3f587c'); pane(0, 1, .8, .86, shade(colour, -.3)); }
      if (i === 0) { pane(.1, .56, .1, .62, '#26364d'); pane(.6, .62, 0, .8, shade(colour, -.4)); }
      if (i === 2) { pane(.44, .9, .1, .62, '#26364d'); pane(.38, .4, 0, .8, shade(colour, -.4)); }
    });
    lifted(H, () => at(x, y, a, () => {
      box(x0 + .05, -W / 2 + .12, len - .47, W - .24, shade(colour, .12), .16); box(x0 + .35, -.5, .8, 1, shade(colour, -.12), .1); // roof hatch
      for (const v of [-.8, -.27, .27, .8]) box(x1 - .62, v - .1, .14, .2, '#ffc861', .05);
    }));
    if (tall) { const lo = boxPts(x, y, a, x0 + .05, x1 - 1.05, W - .5), hi = boxPts(x, y, a, x0 + .05, x0 + .45, W - .6); sides(lo, hi, H, H + .5, colour, (pane, i) => { if (i === 3) { pane(0, 1, 0, 1, shade(colour, .04)); pane(.47, .53, 0, 1, shade(colour, -.12)); } }); lifted(H + .5, () => { ctx.fillStyle = shade(colour, .2); poly(hi); ctx.fill(); }); // wind deflector
      for (const s of [-1, 1]) { const p = boxPts(x, y, a, x0 - .22, x0 - .04, .18).map(q => [q[0] - Math.sin(a) * s * .95, q[1] + Math.cos(a) * s * .95]); extrude(p, 1, 3.3, '#b9bec6'); lifted(3.3, () => { ctx.fillStyle = '#26262c'; poly(p); ctx.fill(); }); } } // exhausts
    lifted(2.3, () => at(x, y, a, () => { for (const s of [-1, 1]) { line(.06, '#22242c', [x1 - .5, s * (W / 2 - .05)], [x1 - .42, s * (W / 2 + .2)]); box(x1 - .5, s * (W / 2 + .2) - .13, .18, .26, '#22242c', .05); } })); // mirrors
  }

  function tugCabin(x, y, a, x0, x1, w, colour) { // low deck with a narrow cab on the left
    const low = boxPts(x, y, a, x0, x1, w - .1), side = (u, v) => [x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a)];
    sides(low, low, .4, 1.2, colour, (pane, i) => { pane(0, 1, 0, .3, '#33363f'); if (i === 3) for (const u of [.06, .78]) pane(u, u + .16, .4, .8, '#fff3c4'); });
    lifted(1.2, () => at(x, y, a, () => {
      box(x0, -w / 2 + .05, x1 - x0, w - .1, colour, .2); box(x0 + .3, .35, x1 - x0 - .6, .65, '#33343c', .1);
      for (let i = 0; i < 4; i++) box(x1 - .22, -1.05 + i * .6, .2, .3, '#26262c');
    }));
    const cab = [side(x1 - .25, .2), side(x0 + .1, .2), side(x0 + .1, -w / 2 + .1), side(x1 - .25, -w / 2 + .1)];
    sides(cab, cab, 1.2, 2.9, colour, (pane, i) => { pane(.06, .94, .3, .86, '#26364d'); pane(.06, .5, .72, .86, '#3f587c'); });
    lifted(2.9, () => at(x, y, a, () => { box(x0 + .15, -w / 2 + .15, x1 - x0 - .55, w / 2 - .05, shade(colour, .18), .15); box(x0 + .5, -.75, .34, .34, '#ff8a1f', .17); if (clock % 1 < .5) glow(x0 + .67, -.58, 1.2, 'rgba(255,150,40,.7)'); }));
  }

  // pose: {x, y, a, ta, steer}. o: brake, reverse, noCab (a trailer parked on its own)
  // o.mixed: the load may be a tank or an open trailer also outside the port
  function rig(r, pose, colour, load, o = {}) {
    const { x, y, a } = pose, t = r.trailer, tp = pose.loose || pose, free = !!pose.loose, nose = r.base + r.front;
    if (!o.noCab && o.part !== 'cab') {
      const part = (u0, u1, v0, v1, h0, h1, c) => extrude([[u1, v1], [u0, v1], [u0, v0], [u1, v0]].map(([u, v]) => [x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a)]), h0, h1, c);
      for (const s of [-1, 1]) { tyre(x, y, a, r.base, s * 1.05, pose.steer || 0); tyre(x, y, a, 0, s * 1.02, 0, .5, .46); }
      part(-r.rear, nose - .3, -.5, .5, .45, .95, '#2a2c34'); if (t) for (const s of [-1, 1]) part(1, 2.3, s * .85 - .3, s * .85 + .3, .35, .95, '#8d939c'); // frame, fuel tanks
      lifted(.95, () => at(x, y, a, () => {
        box(-r.rear, -.5, r.rear + nose - .3, 1, '#2f323b'); if (t) for (const s of [-1, 1]) { box(1, s * .85 - .3, 1.3, .6, '#a9afb7', .2); for (const u of [1.35, 1.9]) line(.06, '#6b717b', [u, s * .85 - .3], [u, s * .85 + .3]); }
      }));
      if (t) lifted(1.05, () => at(x, y, a, () => { ctx.fillStyle = '#4a4d57'; ctx.beginPath(); ctx.arc(0, 0, .55, 0, TAU); ctx.fill(); line(.16, '#2a2c34', [-.55, 0], [0, 0]); lamps(-r.rear, r.w - .3, free || o.bare ? o : {}); }));
    }
    const load3d = () => {
      if (t && !o.bare) {
        lifted(1, () => at(tp.x, tp.y, tp.ta, () => lamps(-t.D - t.rear - .08, r.w, free ? {} : o)));
        cargo(tp.x, tp.y, tp.ta, -t.D - t.rear, t.front, r.w, load, o.mixed);
      } else if (!t) {
        lifted(.95, () => at(x, y, a, () => lamps(-r.rear - .08, r.w, o)));
        cargo(x, y, a, -r.rear, nose - 2.2, r.w, load);
      }
    };
    const cab3d = () => {
      if (o.part === 'frame' || o.noCab) return;
      if (r.tug) tugCabin(x, y, a, 2.3, nose, r.w, o.paint || '#f0b429'); else cabin(x, y, a, nose - (t ? 2.5 : 2), nose, r.w, colour, !!t);
    };
    // Whichever is nearer to the camera goes on top: seen from behind, the load hides the cab.
    const near = (px, py, pa, u0, u1) => { const c = Math.cos(pa), q = Math.sin(pa), u = (cam.x - px) * c + (cam.y - py) * q, v = (cam.y - py) * c - (cam.x - px) * q; return Math.hypot(u - Sim.clamp(u, u0, u1), v - Sim.clamp(v, -r.w / 2, r.w / 2)); };
    const cabNear = near(x, y, a, nose - 2.2, nose), loadNear = t ? near(tp.x, tp.y, tp.ta, -t.D - t.rear, t.front) : near(x, y, a, -r.rear, nose - 2.2);
    if (cabNear > loadNear) { cab3d(); load3d(); } else { load3d(); cab3d(); }
  }

  function car(b, colour, brake, kind = 'car') { // kind: car, taxi or van. All the same size on the ground
    if (kind === 'taxi') colour = '#f2c230';
    const { x, y, a } = b, van = kind === 'van', part = (u0, u1, w) => boxPts(x, y, a, u0, u1, w), high = van ? 1.95 : 1.42;
    const low = part(-2.2, 2.2, 1.85), glass = van ? part(-2.17, 1.7, 1.78) : part(-1.85, 1.05, 1.68), roof = van ? part(-2.1, 1.1, 1.56) : part(-1.25, .35, 1.32);
    for (const u of [-1.35, 1.35]) for (const s of [-1, 1]) tyre(x, y, a, u, s * .8, 0, .33, .22);
    sides(low, low, .22, .85, colour, (pane, i, wheel) => {
      if (i % 2 === 0) { for (const f of [.193, .807]) wheel(f, .33); pane(.3, .7, 0, .14, '#2b2e36'); for (const f of i ? [.36, .56, .72] : [.28, .44, .64]) pane(f - .003, f + .003, .15, 1, shade(colour, -.45)); }
      else { pane(0, 1, 0, .26, '#33363f'); pane(.36, .64, .3, .52, i === 1 ? '#f4f2ea' : '#23262d'); for (const f of [.04, .8]) pane(f, f + .16, .5, .82, i === 3 ? '#fff3c4' : brake ? '#ff3b30' : '#a32a22'); }
    });
    lifted(.85, () => at(x, y, a, () => {
      box(-2.2, -.925, 4.4, 1.85, colour, .3); for (const s of [-1, 1]) { line(.04, shade(colour, -.25), [1.15, s * .6], [2.05, s * .52]); box(2.04, s * .66 - .18, .14, .36, '#fff3c4', .05); box(-2.19, s * .66 - .18, .12, .36, brake ? '#ff3b30' : '#8d231d', .05); }
      if (brake) for (const s of [-1, 1]) glow(-2.25, s * .66, .7, 'rgba(255,50,40,.55)');
    }));
    sides(glass, roof, .85, high, van ? colour : '#2b3b54', (pane, i) => { // windows between body-coloured posts
      if (van) { if (i === 3) pane(.06, .94, .12, .8, '#26364d'); if (i === 0) pane(.06, .27, .2, .78, '#26364d'); if (i === 2) pane(.73, .94, .2, .78, '#26364d'); if (i === 1) { pane(.08, .47, .4, .82, '#26364d'); pane(.53, .92, .4, .82, '#26364d'); pane(.495, .505, 0, 1, shade(colour, -.45)); } return; }
      for (const f of i % 2 ? [0, .95] : [0, .5, .95]) pane(f, f + .05, 0, 1, shade(colour, -.12)); if (i === 3) pane(.08, .5, .55, .9, '#4d6a92');
    });
    lifted(high, () => at(x, y, a, () => {
      if (van) { box(-2.1, -.78, 3.2, 1.56, shade(colour, .14), .12); for (const u of [-1.5, -.7, .1]) line(.05, shade(colour, -.12), [u, -.65], [u, .65]); return; }
      box(-1.25, -.66, 1.6, 1.32, shade(colour, .16), .14); if (kind === 'taxi') { box(-.65, -.42, .4, .84, '#26262c', .08); box(-.58, -.34, .26, .68, '#fff3c4', .05); }
    }));
    lifted(.98, () => at(x, y, a, () => { for (const s of [-1, 1]) box(.8, s * 1 - .1, .2, .2, shade(colour, -.25), .05); })); // mirrors
  }

  function parkedOne(p) {
    const { x, y, a, hx } = p.box;
    if (p.kind === 'car') return car(p.box, p.colour, false, p.colour === '#f0b429' ? 'taxi' : (x + y | 0) % 3 ? 'car' : 'van');
    const r = Sim.RIGS[p.kind], off = r.trailer ? hx - r.trailer.front : r.rear - hx; // box centre to the reference axle
    rig(r, { x: x + Math.cos(a) * off, y: y + Math.sin(a) * off, a, ta: a }, p.colour, p.colour, { noCab: !!r.trailer });
  }

  // ---- scenery
  function building([x, y, w, h, tall, colour, sign]) {
    const p = [[x + w, y + h], [x, y + h], [x, y], [x + w, y]];
    extrude(p, 0, tall, colour, .12); details.facade([x, y, w, h, tall, colour, sign], level);
    lifted(tall, () => {
      box(x, y, w, h, shade(colour, .14)); // a closed, flat roof: light edge, sheets with seams
      ctx.lineWidth = .04; ctx.strokeStyle = shade(colour, -.12); ctx.beginPath(); for (let u = x + 2; u < x + w - .5; u += 2) { ctx.moveTo(u, y + .3); ctx.lineTo(u, y + h - .3); } ctx.stroke();
      ctx.lineWidth = .3; ctx.strokeStyle = shade(colour, .5); ctx.strokeRect(x + .15, y + .15, w - .3, h - .3);
      details.roof([x, y, w, h, tall, colour, sign]);
      if (sign) { // letters on a board
        const s = Math.min(2.4, h * .28); ctx.font = `800 ${s}px Overpass, "Arial Narrow", sans-serif`;
        const m = ctx.measureText(sign).width, f = Math.min(1, (w - 5) / (m + 1.6)), bw = (m + 1.6) * f, bh = s * 1.3 * f, cy = y + h - s * .95;
        box(x + w / 2 - bw / 2 + .25, cy - bh / 2 + .25, bw, bh, 'rgba(24,22,48,.3)', .2); box(x + w / 2 - bw / 2, cy - bh / 2, bw, bh, '#22335a', .2);
        ctx.save(); ctx.translate(x + w / 2, cy + s * .06); ctx.scale(f, f); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff'; ctx.fillText(sign, 0, 0); ctx.restore();
      }
    });
    const n = Math.floor(w / 9), units = Array.from({ length: n }, (_, i) => x + (i + .5) * w / n).sort((a, b) => Math.abs(b - cam.x) - Math.abs(a - cam.x));
    for (const u of units) { // air conditioning, standing on the roof
      lifted(tall, () => box(u - .9, y + 1.5, 2.6, 2, 'rgba(24,22,48,.28)'));
      extrude([[u + 1.2, y + 3], [u - 1.2, y + 3], [u - 1.2, y + 1.2], [u + 1.2, y + 1.2]], tall, tall + 1.3, '#cfd3d8');
      lifted(tall + 1.3, () => { box(u - 1.2, y + 1.2, 2.4, 1.8, '#e2e5e8', .08); for (const v of [-.55, .55]) { ctx.fillStyle = '#5b616b'; ctx.beginPath(); ctx.arc(u + v, y + 2.1, .42, 0, TAU); ctx.fill(); line(.07, '#c3c7cc', [u + v - .4, y + 2.1], [u + v + .4, y + 2.1]); line(.07, '#c3c7cc', [u + v, y + 1.7], [u + v, y + 2.5]); } });
    }
  }
  function tree([x, y, r]) {
    line(.5, '#6a4a34', [x, y], up([x, y], 4));
    [['#4d7436', 0, 1], ['#628c40', -.16, .78], ['#7ba64e', -.32, .46]].forEach(([c, o, k], i) => lifted(4 + i * 1.2, () => {
      ctx.fillStyle = c; ctx.beginPath();
      for (let j = 0; j < 7; j++) { const q = j / 7 * TAU + x + i; ctx.moveTo(x, y); ctx.arc(x + o * r + Math.cos(q) * r * k * .6, y + o * r + Math.sin(q) * r * k * .6, r * k * .46, 0, TAU); }
      ctx.fill();
    }));
  }
  function cone(c) {
    at(c.x, c.y, c.a, () => {
      box(-.36, -.36, .72, .72, '#26272e', .1);
      if (c.hit) { ctx.fillStyle = '#ff6a2b'; poly([[0, -.27], [1, 0], [0, .27]]); ctx.fill(); line(.14, '#fff', [.42, -.15], [.42, .15]); }
    });
    // Standing: thin slices close together, so it stays one solid cone when it leans away from the camera.
    if (!c.hit) for (let i = 0; i <= 14; i++) {
      const f = i / 14, r = .3 - .24 * f, [x, y] = up([c.x, c.y], f * 1.6), white = f > .3 && f < .6;
      ctx.fillStyle = white ? '#e3e0da' : '#e2551c'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      ctx.fillStyle = white ? '#fff' : '#ff7a3a'; ctx.beginPath(); ctx.arc(x - r * .25, y - r * .25, r * .65, 0, TAU); ctx.fill(); // lit side
    }
  }

  function night(cv, lights, L) {
    const s = .5, d = dark.getContext('2d');
    if (dark.width !== Math.ceil(cv.width * s) || dark.height !== Math.ceil(cv.height * s)) { dark.width = Math.ceil(cv.width * s); dark.height = Math.ceil(cv.height * s); }
    d.setTransform(1, 0, 0, 1, 0, 0); d.globalCompositeOperation = 'source-over'; d.clearRect(0, 0, dark.width, dark.height);
    d.fillStyle = 'rgba(14,12,48,.8)'; d.fillRect(0, 0, dark.width, dark.height); d.globalCompositeOperation = 'destination-out';
    const m = ctx.getTransform(); d.setTransform(m.a * s, m.b * s, m.c * s, m.d * s, m.e * s, m.f * s);
    const spot = (x, y, r, k, a, spread) => {
      const g = d.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(0,0,0,${k})`); g.addColorStop(.5, `rgba(0,0,0,${k * .5})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = g; d.beginPath(); if (spread) { d.moveTo(x, y); d.arc(x, y, r, a - spread, a + spread); } else d.arc(x, y, r, 0, TAU); d.fill();
    };
    for (const [x, y] of L.lamps || []) spot(x, y, 12, .8);
    for (const l of lights) spot(...l);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(dark, 0, 0, cv.width, cv.height); ctx.restore();
    for (const [x, y] of L.lamps || []) glow(...up([x, y], 6), 2.2, 'rgba(255,214,130,.85)');
  }

  // items: [box or boxes, draw]. Sorted by the point of the box nearest to the camera.
  function byDistance(items) {
    const near = b => { const dx = cam.x - b.x, dy = cam.y - b.y; return Math.hypot(Math.max(0, Math.abs(dx * b.c + dy * b.s) - b.hx), Math.max(0, Math.abs(dy * b.c - dx * b.s) - b.hy)); };
    items.map(([b, draw]) => [Math.min(...[b].flat().map(near)), draw]).sort((p, q) => q[0] - p[0]).forEach(q => q[1]());
  }

  const details = makeDetails({ byDistance, loads: () => Render.loads, box, line, at, extrude, lifted, up, poly, shade, shadow, boxPts, walls, glow, get clock() { return clock; }, container, car, rig, tree, RIGS: Sim.RIGS, obb: Sim.obb, get ctx() { return ctx; }, get cam() { return cam; }, get view() { return view; } });

  // ---- the whole frame
  function frame(cv, g, camera) {
    cam = camera; clock = g.time; level = g.L;
    { const w = cv.width / cam.z / 2, h = cv.height / cam.z, f = cam.fy ?? .5; view = { x0: cam.x - w, x1: cam.x + w, y0: cam.y - h * f, y1: cam.y + h * (1 - f) }; }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = C.grass; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.setTransform(cam.z, 0, 0, cam.z, cv.width / 2 - cam.x * cam.z, cv.height * (cam.fy ?? .5) - cam.y * cam.z);
    const { L, world, t } = g, r = Sim.RIGS[L.rig], sun = !L.night;
    ground(L);
    if (g.tracks) details.trail(g.tracks);
    if (g.marks) for (const m of g.marks) line(.3, `rgba(20,20,26,${m[4]})`, [m[0], m[1]], [m[2], m[3]]);
    bay(L.bay, g.st, g.hold, g.time);
    const seen = p => Math.abs(p.box.x - cam.x) < cv.width / cam.z / 2 + 15 && Math.abs(p.box.y - cam.y) < cv.height / cam.z + 15, parked = world.parked.filter(seen);
    const cars = g.cars || [], far = (a, b) => Math.hypot(b[0] - cam.x, b[1] - cam.y) - Math.hypot(a[0] - cam.x, a[1] - cam.y);
    if (L.ship) ship(L);
    details.life(L, g.life || 0, sun);
    if (L.ship) details.lashings(L, parked);
    if (sun) {
      details.shadows(L);
      for (const b of L.containers || []) shadow(Sim.corners(Sim.rect(...b)), b[5]);
      for (const b of L.buildings || []) shadow(Sim.corners(Sim.rect(...b)), b[4]);
      for (const p of parked) shadow(Sim.corners(p.box), p.kind === 'car' ? 1.4 : 3.9);
      for (const c of cars) shadow(Sim.corners(c.box), 1.4);
      for (const c of world.cones) if (!c.hit) shadow(Sim.corners(Sim.obb(c.x, c.y, .2, .2)), .8);
      for (const [x, y, q] of L.trees || []) { ctx.fillStyle = 'rgba(24,22,48,.28)'; ctx.beginPath(); ctx.ellipse(x + 1.9, y + 1.5, q * 1.05, q * .95, .6, 0, TAU); ctx.fill(); }
      for (const b of g.bot?.boxes || []) shadow(Sim.corners(b), 3.6);
      if (t) for (const b of Sim.bodies(t)) shadow(Sim.corners(b), 3.6);
    }
    for (const w of L.walls || []) { const p = Sim.corners(Sim.rect(...w)); extrude(p, 0, 1.1, '#d9d4c8'); lifted(1.1, () => box(...w, '#efebe0')); }
    world.cones.forEach(cone);
    // Without a trailer in tow the helper's frame goes under parked trailers: frame first, then trailers, then its cab.
    const helper = part => rig(Sim.RIGS.tug, g.bot, '', g.bot.tow, { part, bare: !g.bot.tow, paint: '#3f8fdc', brake: g.bot.braking, reverse: g.bot.dir > 0 && g.bot.v > .05 });
    if (g.bot && !g.bot.tow) helper('frame');
    // Things lean away from the camera, so the far ones go first. Otherwise a wall covers the roof next to it.
    byDistance([
      ...(L.containers || []).map(c => [Sim.rect(...c.slice(0, 4)), () => container(c)]),
      ...parked.map(p => [p.box, () => parkedOne(p)]),
      ...cars.map((c, i) => [c.box, () => car(c.box, c.colour, c.v < c.max * .5, ['car', 'taxi', 'car', 'van'][i % 4])]),
      ...(g.bot ? [[g.bot.tow ? g.bot.boxes : g.bot.boxes[0], () => helper(g.bot.tow ? 'all' : 'cab')]] : []),
    ]);
    if (t) {
      if (g.guide) { ctx.setLineDash([.9, .7]); for (const s of g.guide) line(.2, 'rgba(255,255,255,.75)', ...s); ctx.setLineDash([]); }
      rig(r, t, '#d8402f', g.colour || '#eceae4', { mixed: true, brake: t.braking, reverse: t.v < -.05 || g.revGear });
      if (t.loose) lifted(3.9, () => { // kingpin marker: yellow, green when close enough to couple
        const p = t.loose; ctx.lineWidth = .2; ctx.strokeStyle = Sim.canCouple(t) ? C.ok : C.bay; ctx.beginPath(); ctx.arc(p.x, p.y, .85, 0, TAU); ctx.moveTo(p.x - .4, p.y); ctx.lineTo(p.x + .4, p.y); ctx.moveTo(p.x, p.y - .4); ctx.lineTo(p.x, p.y + .4); ctx.stroke();
      });
      for (const p of g.puffs || []) { ctx.fillStyle = `rgba(230,230,235,${p.k * .3})`; ctx.beginPath(); ctx.arc(p.x, p.y, .3 + (1 - p.k) * 1.3, 0, TAU); ctx.fill(); }
    }
    const fw = L.quay || L.W;
    for (const w of [[0, 0, fw, .3], [0, L.H - .3, fw, .3], [0, 0, .3, L.H], ...(L.quay ? [] : [[L.W - .3, 0, .3, L.H]])]) { extrude(Sim.corners(Sim.rect(...w)), 0, 1.4, '#a9adb3'); lifted(1.4, () => box(...w, '#d5d8dc')); }
    details.gate(L);
    const tall = [...details.tall(L), ...(L.buildings || []).map(b => [b[0] + b[2] / 2, b[1] + b[3] / 2, () => building(b)]), ...(L.trees || []).map(q => [q[0], q[1], () => tree(q)])];
    tall.sort(far).forEach(q => q[2]());
    if (L.night) {
      const lights = cars.map(c => [c.box.x + c.box.c * 2, c.box.y + c.box.s * 2, 13, .85, c.box.a, .4]);
      if (t) {
        const n = r.base + r.front - .3;
        lights.push([t.x + Math.cos(t.a) * n, t.y + Math.sin(t.a) * n, 24, 1, t.a, .5], [t.x, t.y, 8, .7]);
        if (t.loose) lights.push([t.loose.x, t.loose.y, 11, .75]);
        const b = Sim.bodies(t).at(t.loose ? 0 : -1); lights.push([b.x - b.c * b.hx, b.y - b.s * b.hx, 10, t.v < -.05 ? .95 : .55]);
      }
      lights.push([L.bay.x, L.bay.y, 11, .75]); night(cv, lights, L);
    }
  }
  return { init, frame, car, loads: [...Object.keys(GOODS), '#eceae4', '#2f6fc4'] }; // loads: every colour a trailer can have
})();
