// Draws the world on a 2D canvas. Tall things are extruded away from the camera centre, which gives depth.
const Render = (() => {
  const TAU = Math.PI * 2, LIFT = 0.011;
  const C = { grass: '#7d9b4e', asphalt: '#5b5f6b', road: '#4d515d', pave: '#b8b1a2', paint: '#f3f0e6', bay: '#ffcf33', ok: '#46d483', kerb: '#8f897c' };
  let ctx, cam = { x: 0, y: 0, z: 14 }, noise, dark;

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

  function extrude(pts, h0, h1, colour) {
    const lo = pts.map(p => up(p, h0)), hi = pts.map(p => up(p, h1));
    pts.forEach((_, i) => {
      const j = (i + 1) % pts.length, dx = pts[j][0] - pts[i][0], dy = pts[j][1] - pts[i][1];
      // Light comes from the top left: faces turned that way are brighter.
      ctx.fillStyle = shade(colour, -0.32 + 0.14 * (dy - dx) / Math.hypot(dx, dy));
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
  const HULL = [[70, 13], [128, 13], [141, 18], [149, 27], [151, 32], [149, 37], [141, 46], [128, 51], [70, 51]];
  let clock = 0;
  function sea(L) {
    fit(L); ctx.fillStyle = '#23748f'; ctx.fillRect(L.quay, -300, 600, L.H + 600);
    for (let i = 0; i < 90 + extra; i++) {
      const x = L.quay + 4 + (i * 37.7) % (120 + extra), y = -26 + (i * 23.3) % 116, d = Math.sin(clock * .8 + i) * .8;
      ctx.lineWidth = .16; ctx.strokeStyle = i % 3 ? 'rgba(255,255,255,.2)' : 'rgba(10,40,70,.3)'; ctx.beginPath(); ctx.moveTo(x + d, y); ctx.quadraticCurveTo(x + 1.2 + d, y - .7, x + 2.4 + d, y); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(8,28,54,.35)'; poly(P(HULL).map(p => [p[0] + 3, p[1] + 3])); ctx.fill();
    for (const [a, b] of [[[54.8, 8], [70, 14]], [[54.8, 56], [70, 50]]]) line(.2, '#d9c9a0', ...P([a, b])); // mooring lines
    ctx.fillStyle = '#1f3f6e'; poly(P(HULL)); ctx.fill();
  }
  function deck() {
    const x0 = X(72), x1 = X(120), q = X(56);
    box(x0, 18, x1 - x0, 28, '#77838d');
    for (let y = 22; y < 46; y += 4) line(.14, 'rgba(255,255,255,.7)', [x0 + 4, y], [x1, y]);
    for (let y = 20; y < 46; y += 4) for (let x = x0 + 6; x < x1; x += 6) box(x, y - .12, .24, .24, '#59646d', .12); // lashing points
    ctx.font = '800 2.4px Overpass, "Arial Narrow", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = 'rgba(255,255,255,.8)';
    for (let i = 1; i < 8; i++) ctx.fillText(i, x0 + 2.6, 16.2 + i * 4);
    box(q - 1, 26, 18, 12, '#5f6a73'); // ramp
    for (let x = q + 1; x < q + 16; x += 1.5) line(.12, 'rgba(255,255,255,.22)', [x, 26.6], [x + .8, 32], [x, 37.4]);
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
      const p = Sim.corners(Sim.rect(X(120) - 13.2, y, 13.2, 4)); extrude(p, 0, 3, '#e6e4dc'); lifted(3, () => { box(X(120) - 13.2, y, 13.2, 4, '#f4f2ea'); box(X(120) - 11, y + 1.2, 5, 1.6, '#d5d8dc', .3); });
    }
    const bow = P([[120, 13], ...HULL.slice(1, 8), [120, 51]]).reverse();
    extrude(bow, 0, 4, '#2a5591'); lifted(4, () => {
      ctx.fillStyle = '#a5483a'; poly(bow); ctx.fill(); ctx.lineWidth = .5; ctx.strokeStyle = '#f4f2ea'; ctx.stroke();
      for (const y of [27, 37]) { box(X(138), y - 1, 3, 2, '#d8d5cb', .3); box(X(139), y - 1.5, 1, 3, '#7d828a', .3); }
    });
    lifted(3, () => {
      for (const x of [98, 107]) for (const y of [15.5, 48.5]) { box(X(x), y - 1.2, 7, 2.4, '#e8622c', 1.2); box(X(x) + 1, y - .5, 5, 1, '#f4a27c', .5); } // lifeboats
      ctx.fillStyle = '#1f3f6e'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.font = '800 3px Overpass, "Arial Narrow", sans-serif';
      for (const y of [15.8, 48.8]) ctx.fillText(L.ship, X(73), y, 23);
    });
    const br = P([[133, 48], [122, 48], [122, 16], [133, 16]]);
    extrude(br, 4, 11, '#e6e4dc'); extrude(br, 9, 10.2, '#31405a');
    lifted(11, () => {
      box(X(122), 16, 11, 32, '#f4f2ea', .4); box(X(124), 20, 7, 5, '#d5d8dc', .4);
      box(X(124.5), 28, 6, 8, '#e8622c', 1); box(X(125.5), 29.5, 4, 5, '#33343c', .8); // funnel
      line(.3, '#7d828a', [X(127.5), 39], [X(127.5), 45]); line(.5, '#7d828a', [X(126), 42], [X(129), 42]); // radar
    });
  }
  function container([x, y, w, h, colour, tall]) {
    const p = Sim.corners(Sim.rect(x, y, w, h)); extrude(p, 0, tall, colour);
    lifted(tall, () => { box(x, y, w, h, shade(colour, .08)); for (let i = x + .8; i < x + w - .3; i += .8) line(.1, shade(colour, -.14), [i, y + .2], [i, y + h - .2]); ctx.lineWidth = .16; ctx.strokeStyle = shade(colour, .3); ctx.strokeRect(x + .08, y + .08, w - .16, h - .16); });
  }

  // ---- ground
  function ground(L) {
    ctx.fillStyle = L.night ? '#5d7a42' : C.grass; ctx.fillRect(-300, -300, L.W + 600, L.H + 600);
    if (L.ship) { ctx.fillStyle = '#8e8f8c'; ctx.fillRect(-300, -300, 300 + L.quay, L.H + 600); sea(L); }
    ctx.fillStyle = L.ground === 'town' ? C.pave : C.asphalt; ctx.fillRect(0, 0, L.quay || L.W, L.H); if (L.ship) deck();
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
    ctx.save(); ctx.scale(1 / 12, 1 / 12); ctx.fillStyle = ctx.createPattern(noise, 'repeat'); ctx.fillRect(0, 0, L.W * 12, L.H * 12); ctx.restore();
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
  const wheel = (x, y, a = 0) => at(x, y, a, () => box(-.5, -.17, 1, .34, '#17181d', .1));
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

  function cargo(x, y, a, x0, x1, w, colour) { // the tall box behind the cab
    const p = boxPts(x, y, a, x0, x1, w), len = x1 - x0;
    extrude(p, 1.1, 3.9, colour);
    lifted(3.9, () => at(x, y, a, () => {
      box(x0, -w / 2, len, w, shade(colour, .1), .08);
      box(x0, w / 2 - .22, len, .22, shade(colour, -.12));
      for (let i = x0 + 1.2; i < x1 - .5; i += 1.2) line(.05, shade(colour, -.1), [i, -w / 2 + .15], [i, w / 2 - .25]);
      box(x0 + len * .18, -.42, len * .64, .84, shade(colour, colour === '#eceae4' ? -.28 : .72), .12);
      ctx.lineWidth = .07; ctx.strokeStyle = shade(colour, .4); ctx.strokeRect(x0 + .05, -w / 2 + .05, len - .1, w - .1);
    }));
  }
  function cabin(x, y, a, x0, x1, w, colour) {
    const p = boxPts(x, y, a, x0, x1, w - .1), roof = boxPts(x, y, a, x0, x1 - .75, w - .1);
    extrude(p, .5, 1.7, colour);
    lifted(1.7, () => at(x, y, a, () => { box(x0, -w / 2 + .05, x1 - x0, w - .1, colour, .25); box(x1 - .2, -.7, .14, 1.4, '#23252d', .05); }));
    extrude(roof, 1.7, 2.9, '#3a4860');
    lifted(2.9, () => at(x, y, a, () => {
      box(x0, -w / 2 + .12, x1 - x0 - .95, w - .24, shade(colour, .12), .2);
      box(x0 + .25, -.6, (x1 - x0) * .4, 1.2, shade(colour, -.1), .12);
      for (const v of [-.8, -.27, .27, .8]) box(x1 - 1.25, v - .1, .14, .2, '#ffc861', .05);
    }));
    lifted(2.2, () => at(x, y, a, () => { for (const s of [-1, 1]) box(x1 - .95, s * (w / 2 + .16) - .13, .2, .26, '#22242c', .05); }));
  }

  function tugCabin(x, y, a, x0, x1, w, colour) { // low deck with a narrow cab on the left
    const low = boxPts(x, y, a, x0, x1, w - .1), side = (u, v) => [x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a)];
    extrude(low, .4, 1.2, colour);
    lifted(1.2, () => at(x, y, a, () => {
      box(x0, -w / 2 + .05, x1 - x0, w - .1, colour, .2); box(x0 + .3, .35, x1 - x0 - .6, .65, '#33343c', .1);
      for (let i = 0; i < 4; i++) box(x1 - .22, -1.05 + i * .6, .2, .3, '#26262c');
    }));
    const cab = [side(x1 - .25, .2), side(x0 + .1, .2), side(x0 + .1, -w / 2 + .1), side(x1 - .25, -w / 2 + .1)];
    extrude(cab, 1.2, 2.9, '#3a4860');
    lifted(2.9, () => at(x, y, a, () => { box(x0 + .15, -w / 2 + .15, x1 - x0 - .55, w / 2 - .05, shade(colour, .18), .15); box(x0 + .5, -.75, .34, .34, '#ff8a1f', .17); if (clock % 1 < .5) glow(x0 + .67, -.58, 1.2, 'rgba(255,150,40,.7)'); }));
  }

  // pose: {x, y, a, ta, steer}. o: brake, reverse, noCab (a trailer parked on its own)
  function rig(r, pose, colour, load, o = {}) {
    const { x, y, a } = pose, t = r.trailer, tp = pose.loose || pose, free = !!pose.loose, nose = r.base + r.front;
    if (!o.noCab && o.part !== 'cab') {
      at(x, y, a, () => {
        box(-r.rear, -.5, r.rear + nose - .3, 1, '#2a2c34');
        for (const s of [-1, 1]) { wheel(0, s * 1.05); wheel(r.base, s * 1.02, pose.steer || 0); if (t) wheel(-.02, s * .72); }
        if (t) { ctx.fillStyle = '#4a4d57'; ctx.beginPath(); ctx.arc(0, 0, .55, 0, TAU); ctx.fill(); lamps(-r.rear, r.w, free || o.bare ? o : {}); }
        for (const s of [-1, 1]) box(nose - .06, s * .85 - .22, .14, .44, '#fff3c4', .05);
      });
    }
    if (t && !o.bare) {
      at(tp.x, tp.y, tp.ta, () => { for (const d of t.D > 7 ? [-1.2, 0, 1.2] : [-.6, .6]) for (const s of [-1, 1]) wheel(-t.D + d, s * 1.08); lamps(-t.D - t.rear - .08, r.w, free ? {} : o); });
      cargo(tp.x, tp.y, tp.ta, -t.D - t.rear, t.front, r.w, load);
    } else if (!t) {
      at(x, y, a, () => lamps(-r.rear - .08, r.w, o));
      cargo(x, y, a, -r.rear, nose - 2.2, r.w, load);
    }
    if (o.part === 'frame') return;
    if (!o.noCab && r.tug) tugCabin(x, y, a, 2.3, nose, r.w, o.paint || '#f0b429');
    else if (!o.noCab) cabin(x, y, a, nose - (t ? 2.5 : 2), nose, r.w, colour);
  }

  function car(b, colour, brake) {
    const { x, y, a } = b, p = boxPts(x, y, a, -2.2, 2.2, 1.85), top = boxPts(x, y, a, -1.5, .7, 1.6);
    at(x, y, a, () => { for (const u of [-1.35, 1.35]) for (const s of [-1, 1]) wheel(u, s * .82); });
    extrude(p, .3, .9, colour);
    lifted(.9, () => at(x, y, a, () => { box(-2.2, -.92, 4.4, 1.85, colour, .45); for (const s of [-1, 1]) { box(2.02, s * .62 - .2, .16, .4, '#fff3c4', .05); box(-2.2, s * .62 - .2, .14, .4, brake ? '#ff3b30' : '#8d231d', .05); } }));
    extrude(top, .9, 1.45, '#31405a');
    lifted(1.45, () => at(x, y, a, () => box(-1.35, -.74, 1.8, 1.48, shade(colour, .16), .25)));
  }

  function parkedOne(p) {
    const { x, y, a, hx } = p.box;
    if (p.kind === 'car') return car(p.box, p.colour);
    const r = Sim.RIGS[p.kind], off = r.trailer ? hx - r.trailer.front : r.rear - hx; // box centre to the reference axle
    rig(r, { x: x + Math.cos(a) * off, y: y + Math.sin(a) * off, a, ta: a }, p.colour, p.colour, { noCab: !!r.trailer });
  }

  // ---- scenery
  function building([x, y, w, h, tall, colour, sign]) {
    const p = [[x + w, y + h], [x, y + h], [x, y], [x + w, y]];
    extrude(p, 0, tall, colour);
    lifted(tall, () => {
      box(x, y, w, h, shade(colour, -.12)); box(x + .5, y + .5, w - 1, h - 1, shade(colour, .16));
      const n = Math.floor(w / 9);
      for (let i = 0; i < n; i++) { const u = x + (i + .5) * w / n; box(u - 1.2 + .4, y + 1.8, 2.4, 1.8, 'rgba(20,20,40,.25)'); box(u - 1.2, y + 1.5, 2.4, 1.8, '#cfd3d8', .15); box(u - .8, y + 1.9, 1.6, 1, '#9aa1ab', .1); }
      if (sign) {
        const s = Math.min(2.6, h * .3); ctx.font = `800 ${s}px Overpass, "Arial Narrow", sans-serif`;
        const m = ctx.measureText(sign).width, f = Math.min(1, (w - 3) / m);
        ctx.save(); ctx.translate(x + w / 2, y + h - s * .95); ctx.scale(f, f); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = 'rgba(28,26,44,.78)'; ctx.fillText(sign, 0, 0); ctx.restore();
      }
    });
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
      box(-.32, -.32, .64, .64, '#c4401c', .08);
      if (c.hit) { ctx.fillStyle = '#ff6a2b'; poly([[0, -.27], [1, 0], [0, .27]]); ctx.fill(); line(.14, '#fff', [.42, -.15], [.42, .15]); }
    });
    if (!c.hit) for (const [h, r, k] of [[0, .27, '#ff6a2b'], [1, .2, '#fff'], [2, .13, '#ff6a2b'], [3, .07, '#ffa070']]) lifted(h, () => { ctx.fillStyle = k; ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, TAU); ctx.fill(); });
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

  // ---- the whole frame
  function frame(cv, g, view) {
    cam = view; clock = g.time;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = C.grass; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.setTransform(cam.z, 0, 0, cam.z, cv.width / 2 - cam.x * cam.z, cv.height * (cam.fy ?? .5) - cam.y * cam.z);
    const { L, world, t } = g, r = Sim.RIGS[L.rig], sun = !L.night;
    ground(L);
    if (g.marks) for (const m of g.marks) line(.3, `rgba(20,20,26,${m[4]})`, [m[0], m[1]], [m[2], m[3]]);
    bay(L.bay, g.st, g.hold, g.time);
    const seen = p => Math.abs(p.box.x - cam.x) < cv.width / cam.z / 2 + 15 && Math.abs(p.box.y - cam.y) < cv.height / cam.z + 15, parked = world.parked.filter(seen);
    const cars = g.cars || [], far = (a, b) => Math.hypot(b[0] - cam.x, b[1] - cam.y) - Math.hypot(a[0] - cam.x, a[1] - cam.y);
    if (L.ship) ship(L);
    if (sun) {
      for (const b of L.containers || []) shadow(Sim.corners(Sim.rect(...b)), b[5]);
      for (const b of L.buildings || []) shadow(Sim.corners(Sim.rect(...b)), b[4]);
      for (const p of parked) shadow(Sim.corners(p.box), p.kind === 'car' ? 1.4 : 3.9);
      for (const c of cars) shadow(Sim.corners(c.box), 1.4);
      for (const [x, y, q] of L.trees || []) { ctx.fillStyle = 'rgba(24,22,48,.28)'; ctx.beginPath(); ctx.ellipse(x + 1.9, y + 1.5, q * 1.05, q * .95, .6, 0, TAU); ctx.fill(); }
      for (const b of g.bot?.boxes || []) shadow(Sim.corners(b), 3.6);
      if (t) for (const b of Sim.bodies(t)) shadow(Sim.corners(b), 3.6);
    }
    for (const w of L.walls || []) { const p = Sim.corners(Sim.rect(...w)); extrude(p, 0, 1.1, '#d9d4c8'); lifted(1.1, () => box(...w, '#efebe0')); }
    (L.containers || []).forEach(container);
    world.cones.forEach(cone);
    // Without a trailer in tow the helper's frame goes under parked trailers: frame first, then trailers, then its cab.
    const helper = part => rig(Sim.RIGS.tug, g.bot, '', g.bot.tow, { part, bare: !g.bot.tow, paint: '#3f8fdc', brake: g.bot.braking, reverse: g.bot.dir > 0 && g.bot.v > .05 });
    if (g.bot && !g.bot.tow) helper('frame');
    parked.forEach(parkedOne);
    if (g.bot) helper(g.bot.tow ? 'all' : 'cab');
    cars.forEach(c => car(c.box, c.colour, c.v < c.max * .5));
    if (t) {
      if (g.guide) { ctx.setLineDash([.9, .7]); for (const s of g.guide) line(.2, 'rgba(255,255,255,.75)', ...s); ctx.setLineDash([]); }
      rig(r, t, '#d8402f', g.colour || '#eceae4', { brake: t.braking, reverse: t.v < -.05 || g.revGear });
      if (t.loose) lifted(3.9, () => { // kingpin marker: yellow, green when close enough to couple
        const p = t.loose; ctx.lineWidth = .2; ctx.strokeStyle = Sim.canCouple(t) ? C.ok : C.bay; ctx.beginPath(); ctx.arc(p.x, p.y, .85, 0, TAU); ctx.moveTo(p.x - .4, p.y); ctx.lineTo(p.x + .4, p.y); ctx.moveTo(p.x, p.y - .4); ctx.lineTo(p.x, p.y + .4); ctx.stroke();
      });
      for (const p of g.puffs || []) { ctx.fillStyle = `rgba(230,230,235,${p.k * .3})`; ctx.beginPath(); ctx.arc(p.x, p.y, .3 + (1 - p.k) * 1.3, 0, TAU); ctx.fill(); }
    }
    const fw = L.quay || L.W;
    for (const w of [[0, 0, fw, .3], [0, L.H - .3, fw, .3], [0, 0, .3, L.H], ...(L.quay ? [] : [[L.W - .3, 0, .3, L.H]])]) { extrude(Sim.corners(Sim.rect(...w)), 0, 1.4, '#a9adb3'); lifted(1.4, () => box(...w, '#d5d8dc')); }
    const tall = [...(L.buildings || []).map(b => [b[0] + b[2] / 2, b[1] + b[3] / 2, () => building(b)]), ...(L.trees || []).map(q => [q[0], q[1], () => tree(q)])];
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
  return { init, frame, car };
})();
