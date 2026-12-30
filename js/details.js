// Small details that make the place look lived in: streets with traffic, houses, railway, tyre tracks, windows.
// Looks only. Nothing here can be hit: things that stand up are outside the fence, everything inside it is flat.
const makeDetails = K => {
  const { box, line, at, extrude, lifted, up, poly, shade, shadow } = K, TAU = Math.PI * 2, DOWN = Math.PI / 2;
  const PAINT = ['#c9473a', '#3d74b8', '#e8e5dc', '#e3a72f', '#3f8f86', '#59606e', '#26303f', '#a9b4bd'];
  const ROOF = ['#a5553f', '#8b4a3b', '#5d6673', '#7a6a58', '#b0704a'], WALL = ['#e6d9bf', '#d9c4a4', '#c9d2d6', '#e8e2d4', '#c98f74'];
  const mod = (a, n) => (a % n + n) % n;
  const random = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const pick = (r, a) => a[Math.floor(r() * a.length)];
  const seen = (x, y, r = 0) => { const v = K.view; return x + r > v.x0 && x - r < v.x1 && y + r > v.y0 && y - r < v.y1; };
  const rectPts = (x, y, w, h) => [[x + w, y + h], [x, y + h], [x, y], [x + w, y]];
  const block = (x, y, w, h, h0, h1, c, top = shade(c, .12)) => { extrude(rectPts(x, y, w, h), h0, h1, c); lifted(h1, () => box(x, y, w, h, top, .1)); };
  const dot = (x, y, r, c) => { K.ctx.fillStyle = c; K.ctx.beginPath(); K.ctx.arc(x, y, r, 0, TAU); K.ctx.fill(); };

  // ---- the plan of each level: worked out once, always the same
  const plans = {};
  function plan(L) {
    if (plans[L.name]) return plans[L.name];
    const r = random([...L.name].reduce((n, c) => n * 31 + c.charCodeAt(0) | 0, 7)), { W, H } = L, town = L.ground === 'town', port = !!L.ship, land = L.quay || W;
    const p = { stains: [], cracks: [], drains: [], tufts: [], houses: [], trees: [], lamps: [], kerbCars: [], stacks: [], export: [], streets: [], lanes: [], doors: [], town, port };
    const on = (x, y) => !town || (L.roads || []).concat(L.yards || []).some(q => x > q[0] + 1 && y > q[1] + 1 && x < q[0] + q[2] - 1 && y < q[1] + q[3] - 1);
    for (let i = 0; i < land * H / 130; i++) {
      const x = 2 + r() * (land - 4), y = 2 + r() * (H - 4), k = r(); if (!on(x, y)) continue;
      if (k < .5) p.stains.push([x, y, .3 + r() * .7, r() * 3, .08 + r() * .12]);
      else if (k < .85) { const pts = [[x, y]]; let a = r() * TAU; for (let j = 0; j < 4; j++) { a += (r() - .5) * 1.5; const e = pts.at(-1); pts.push([e[0] + Math.cos(a) * 1.1, e[1] + Math.sin(a) * 1.1]); } p.cracks.push(pts); }
      else p.drains.push([x, y, r() < .5]);
    }
    for (const b of [...L.paint, ...(L.loads ? [] : [L.bay])]) if (Math.abs(b.a - DOWN) < .01) p.doors.push([b.x, b.y - b.len / 2]);

    if (port) {
      for (let x = 2; x < land - 16; x += 13.5) for (let row = 0; row < 3; row++) if (r() < .85) p.stacks.push([x, -5 - row * 3.2, 12, 2.5, pick(r, PAINT.slice(0, 6)), r() < .5 ? 2.6 : 5.2]);
      for (let x = 4; x < land - 5; x += 3) for (let row = 0; row < 3; row++) if (r() < .88) p.export.push([x, H + 6 + row * 5.6, DOWN, pick(r, PAINT)]);
      return plans[L.name] = p;
    }
    for (let i = 0; i < 260; i++) { const x = -45 + r() * (W + 90), y = -45 + r() * (H + 90); if (x < 0 || y < 0 || x > W || y > H) p.tufts.push([x, y, pick(r, ['#6b8a41', '#8fae5c', '#8fae5c', '#f1e9b0', '#e9b7a8'])]); }
    const house = (x, y, w, h) => p.houses.push([x, y, w, h, pick(r, WALL), pick(r, ROOF), r() < .5]);
    const wood = (x, y) => p.trees.push([x, y, 1.6 + r() * 1.3]);
    if (town) { // the town goes on behind the fence
      for (let x = -14; x < W + 6; x += 15 + r() * 5) { house(x, -17, 10 + r() * 2, 8.5); house(x, H + 8, 10 + r() * 2, 8.5); wood(x + 13.5, -9 - r() * 6); wood(x + 13.5, H + 9 + r() * 6); }
      for (let y = 2; y < H - 8; y += 15 + r() * 5) { house(-17, y, 9, 10); house(W + 8, y, 9, 10); wood(-9 - r() * 6, y + 12.5); wood(W + 9 + r() * 6, y + 12.5); }
      return plans[L.name] = p;
    }
    // Yards: a street to the north and south with traffic, a quiet one to the east with cars at the kerb.
    const N = -17, S = H + 7, E = W + 7; Object.assign(p, { N, S, E, gate: Math.max(9, Math.min(W - 9, L.start[0])) });
    p.streets = [[-300, N, W + 600, 10], [-300, S, W + 600, 10], [E, N + 10, 10, S - N - 10]];
    for (const y of [N, S]) for (const [dy, v] of [[7.5, 9], [2.5, -8]])
      p.lanes.push({ y: y + dy, v, cars: Array.from({ length: 5 }, (_, i) => ({ s: i * 54 + r() * 14, kind: pick(r, ['car', 'car', 'taxi', 'van', 'box', 'short']), colour: pick(r, PAINT.slice(0, 6)) })) });
    for (let y = 6; y < H - 6; y += 6.5) { if (r() < .7) p.kerbCars.push([E + 1.3, y, DOWN, pick(r, PAINT), pick(r, ['car', 'car', 'van', 'taxi'])]); if (r() < .6) p.kerbCars.push([E + 8.7, y, -DOWN, pick(r, PAINT), pick(r, ['car', 'car', 'van'])]); }
    for (let x = -46; x < W + 40; x += 15 + r() * 5) { house(x, S + 16, 10 + r() * 2, 8.5); house(x, N - 14.5, 10 + r() * 2, 8.5); wood(x + 13.5, S + 15 + r() * 6); }
    for (let y = 0; y < H - 8; y += 16 + r() * 5) { house(E + 16, y, 9, 10); wood(E + 17 + r() * 6, y + 13); wood(-7 - r() * 12, y + 5); wood(-8 - r() * 14, y + 13); }
    for (let x = -34; x < W + 30; x += 22) if (Math.abs(x - p.gate) > 6 && Math.abs(x - E - 5) > 7) p.lamps.push([x, S - 1, 1], [x + 11, N + 11, -1]);
    return plans[L.name] = p;
  }

  // ---- flat things, drawn as part of the ground
  function outside(L) {
    const p = plan(L), { W, H } = L, ctx = K.ctx;
    for (const [x, y, c] of p.tufts) if (seen(x, y, 1)) { box(x, y, .22, .22, c, .1); box(x + .4, y + .25, .18, .18, c, .1); box(x - .2, y + .4, .18, .18, c, .1); }
    if (p.port) {
      const v = K.view, y0 = Math.floor(v.y0 / 1.1) * 1.1;
      if (v.x0 < -5) {
        box(-19, v.y0, 13, v.y1 - v.y0, '#7b7670');
        for (const x of [-9, -15.5]) { for (let y = y0; y < v.y1; y += 1.1) box(x - 1.35, y, 2.7, .42, '#57483c'); for (const s of [-.75, .75]) { line(.2, '#3d3f46', [x + s, v.y0], [x + s, v.y1]); line(.07, '#c3c7cc', [x + s, v.y0], [x + s, v.y1]); } }
      }
      box(0, -300, L.quay, 300, '#686b74'); box(0, H, L.quay, 300, '#686b74');
      for (const [x, y] of p.export) if (seen(x, y, 4)) line(.1, 'rgba(243,240,230,.5)', [x - 1.4, y - 2.6], [x - 1.4, y + 2.6]);
      return;
    }
    if (p.town) { box(-6, -6, W + 12, H + 12, '#a9a294'); return; }
    for (const [x, y, w, h] of p.streets) box(x - 2, y - 2, w + 4, h + 4, '#b8b1a2');
    for (const [x, y, w, h] of p.streets) box(x - .25, y - .25, w + .5, h + .5, '#8f897c');
    for (const [x, y, w, h] of p.streets) box(x, y, w, h, '#4d515d');
    const { N, S, E, gate } = p;
    box(E, N + 9, 10, 2, '#4d515d'); box(E, S - 1, 10, 2, '#4d515d');
    ctx.setLineDash([3, 3]);
    for (const y of [N + 5, S + 5]) line(.16, '#f3f0e6', [-60, y], [W + 72, y]);
    line(.16, '#f3f0e6', [E + 5, N + 18], [E + 5, S - 8]); ctx.setLineDash([]);
    for (const y of [N + .4, N + 9.6, S + .4, S + 9.6]) line(.1, 'rgba(243,240,230,.45)', [-60, y], [y === S + .4 || y === N + 9.6 ? E : W + 72, y]);
    zebra(E, N + 11.5, 10, 3); zebra(E, S - 4.5, 10, 3); zebra(gate + 9, S, 3, 10); 
    line(.4, '#f3f0e6', [E + 5.2, N + 15.6], [E + 9.7, N + 15.6]); line(.4, '#f3f0e6', [E + .3, S - 5.6], [E + 4.8, S - 5.6]);
    for (let x = -40; x < W + 60; x += 19) if (seen(x, S, 20)) { manhole(x + 5, S + 2.5); grate(x, S + .5); grate(x + 9, S + 9.500); }
    box(gate - 5, H - .1, 10, 7.2, '#5b5f6b'); line(.3, '#f3f0e6', [gate - 4.6, S - .5], [gate, S - .5]); // way in
    for (const s of [-5, 5]) line(.25, '#8f897c', [gate + s, H], [gate + s, S]);
  }
  function zebra(x, y, w, h) { // stripes run along the shorter side
    box(x, y, w, h, '#4d515d');
    if (w > h) for (let i = .6; i < w - .5; i += 1.2) box(x + i, y, .6, h, '#e4e1d6'); else for (let i = .6; i < h - .5; i += 1.2) box(x, y + i, w, .6, '#e4e1d6');
  }
  const manhole = (x, y) => { dot(x, y, .42, '#3b3e47'); dot(x, y, .32, '#696d77'); line(.06, '#3b3e47', [x - .25, y], [x + .25, y]); line(.06, '#3b3e47', [x, y - .25], [x, y + .25]); };
  const grate = (x, y) => { box(x - .5, y - .25, 1, .5, '#30323a', .06); for (let i = -.35; i < .4; i += .23) line(.07, '#7d818b', [x + i, y - .18], [x + i, y + .18]); };

  function pavement(L) { // before the roads go on top
    const ctx = K.ctx, v = K.view, port = !!L.ship, s = L.ground === 'town' ? 2 : port ? 8 : 10, W = L.quay || L.W, H = L.H;
    const x0 = Math.max(s, Math.ceil(v.x0 / s) * s), y0 = Math.max(s, Math.ceil(v.y0 / s) * s);
    ctx.lineWidth = .06; ctx.strokeStyle = s === 2 ? 'rgba(70,60,40,.16)' : 'rgba(20,20,30,.22)'; ctx.beginPath();
    for (let x = x0; x < Math.min(W, v.x1); x += s) { ctx.moveTo(x, Math.max(0, v.y0)); ctx.lineTo(x, Math.min(H, v.y1)); }
    for (let y = y0; y < Math.min(H, v.y1); y += s) { ctx.moveTo(Math.max(0, v.x0), y); ctx.lineTo(Math.min(W, v.x1), y); }
    ctx.stroke();
  }

  function surface(L) { // wear and markings on roads and yards
    const p = plan(L), ctx = K.ctx, R = L.roads || [];
    R.forEach((a, i) => R.slice(i + 1).forEach(b => { // crossings and stop lines where two roads meet
      const x = Math.max(a[0], b[0]), y = Math.max(a[1], b[1]), X = Math.min(a[0] + a[2], b[0] + b[2]), Y = Math.min(a[1] + a[3], b[1] + b[3]);
      if (X <= x || Y <= y || !seen((x + X) / 2, (y + Y) / 2, 16)) return;
      const h = a[2] > a[3] ? a : b, v = h === a ? b : a, w = X - x, t = Y - y;
      if (h[0] < x - 8) { zebra(x - 4, y, 3, t); line(.4, '#f3f0e6', [x - 5, y + t / 2 + .2], [x - 5, Y - .3]); }
      if (h[0] + h[2] > X + 8) { zebra(X + 1, y, 3, t); line(.4, '#f3f0e6', [X + 5, y + .3], [X + 5, y + t / 2 - .2]); }
      if (v[1] < y - 8) { zebra(x, y - 4, w, 3); line(.4, '#f3f0e6', [x + .3, y - 5], [x + w / 2 - .2, y - 5]); }
      if (v[1] + v[3] > Y + 8) { zebra(x, Y + 1, w, 3); line(.4, '#f3f0e6', [x + w / 2 + .2, Y + 5], [X - .3, Y + 5]); }
    }));
    for (const [x, y, q, a, k] of p.stains) if (seen(x, y, 2)) { ctx.fillStyle = `rgba(18,18,26,${k})`; ctx.beginPath(); ctx.ellipse(x, y, q, q * .7, a, 0, TAU); ctx.ellipse(x + q * .8, y + q * .5, q * .35, q * .3, a, 0, TAU); ctx.fill(); }
    for (const c of p.cracks) if (seen(...c[0], 5)) line(.07, 'rgba(20,20,28,.4)', ...c);
    for (const [x, y, m] of p.drains) if (seen(x, y, 1)) m ? manhole(x, y) : grate(x, y);
    L.paint.forEach((b, i) => { // tyre tracks out of every space, and its number
      if (!seen(b.x, b.y, 18)) return;
      const far = b.len / 2 + 9, ex = b.x + Math.cos(b.a) * far, ey = b.y + Math.sin(b.a) * far, room = ex > 0 && ey > 0 && ex < (L.quay || L.W) && ey < L.H;
      at(b.x, b.y, room ? b.a : b.a + Math.PI, () => { // out of the other end if a fence is in the way
        const side = i % 2 ? 1 : -1; ctx.lineWidth = .32; ctx.strokeStyle = 'rgba(16,16,24,.13)'; ctx.beginPath();
        for (const s of [-1, 1]) { ctx.moveTo(-b.len * .3, s); ctx.lineTo(b.len / 2 + 1, s); ctx.quadraticCurveTo(b.len / 2 + 6 - side * s, s, b.len / 2 + 9 - side * s, side * 5 + s * .4); }
        ctx.stroke();
      });
      const c = Math.cos(b.a), s = Math.sin(b.a), d = b.len / 2 - 1; // number at the open end, always upright
      ctx.font = '800 1.3px Overpass, "Arial Narrow", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = 'rgba(243,240,230,.6)'; ctx.fillText(i + 1, b.x + c * d, b.y + s * d);
    });
    for (const [k, x, y, a] of L.parked || []) if (k === 'car' && !L.ship && seen(x, y, 4)) at(x, y, a, () => { for (const s of [-1.35, 1.35]) line(.1, 'rgba(243,240,230,.6)', [-2.6, s], [2.6, s]); });
    for (const [x, y] of L.trees || []) if (seen(x, y, 3)) { dot(x, y, 1.15, '#8f897c'); dot(x, y, .95, '#6a5a41'); }
  }

  function trail(tracks) { // where your own wheels have been, fading with age
    const ctx = K.ctx, n = tracks.length;
    for (let k = 0; k < 3; k++) {
      ctx.lineWidth = .3; ctx.strokeStyle = `rgba(16,16,24,${.05 + k * .05})`; ctx.beginPath();
      for (const q of tracks.slice(n * k / 3 | 0, n * (k + 1) / 3 | 0)) { ctx.moveTo(q[0], q[1]); ctx.lineTo(q[2], q[3]); }
      ctx.stroke();
    }
  }

  // ---- the ro-ro ship
  const YEL = '#f2c230';
  function wear(L, x0, x1) { // scratches, rust and tyre marks on the deck: made once for each ship
    const p = plan(L); if (p.wear) return p.wear;
    const r = random(x1 * 13 + L.name.length), D = x1 - x0, w = p.wear = { rust: [], patches: [], scratches: [], tyres: [], oil: [] }, many = n => Array.from({ length: Math.round(n * D / 48) });
    many(16).forEach(() => w.rust.push([x0 + r() * D, 18.4 + r() * 27, .25 + r() * .9, r() * 3, .16 + r() * .22]));
    many(6).forEach(() => w.patches.push([x0 + 2 + r() * (D - 7), 19 + r() * 23, 1.5 + r() * 3, 1 + r() * 1.6]));
    many(70).forEach(() => { const x = x0 + r() * D, y = 18.5 + r() * 27, a = (r() - .5) * (r() < .2 ? 2.4 : .3), l = .5 + r() * 3.2; w.scratches.push([x, y, x + Math.cos(a) * l, Math.max(18.2, Math.min(45.8, y + Math.sin(a) * l)), r() < .6]); });
    for (let lane = 1; lane < 8; lane++) for (const s of [-1, 1]) if (r() < .85) w.tyres.push([lane * 4 + 16 + s, 32 + s + (lane - 4) * .5, D * (.35 + r() * .6)]);
    many(12).forEach(() => w.oil.push([x0 + 5 + r() * (D - 6), 20 + Math.floor(r() * 7) * 4 + (r() - .5), .2 + r() * .5, .1 + r() * .14]));
    return w;
  }
  function shipDeck(L, x0, x1, q) {
    const w = wear(L, x0, x1), ctx = K.ctx, v = K.view, X0 = Math.max(x0, v.x0), X1 = Math.min(x1, v.x1); if (X1 < X0) return;
    ctx.lineWidth = .05; ctx.strokeStyle = 'rgba(30,38,46,.35)'; ctx.beginPath(); // welded plates
    for (let x = x0 + 8; x < x1; x += 8) if (x > X0 && x < X1) { ctx.moveTo(x, 18); ctx.lineTo(x, 46); } ctx.stroke();
    for (const [x, y, a, b] of w.patches) if (seen(x, y, 6)) { box(x, y, a, b, 'rgba(96,110,120,.55)'); ctx.lineWidth = .06; ctx.strokeStyle = 'rgba(40,48,56,.5)'; ctx.strokeRect(x, y, a, b); }
    for (const [x, y, k, a, o] of w.rust) if (seen(x, y, 2)) { ctx.fillStyle = `rgba(150,78,36,${o})`; ctx.beginPath(); ctx.ellipse(x, y, k, k * .5, a, 0, TAU); ctx.ellipse(x + k * .7, y + k * .3, k * .4, k * .3, a, 0, TAU); ctx.fill(); }
    for (const [x, y, k, o] of w.oil) if (seen(x, y, 2)) { ctx.fillStyle = `rgba(16,18,26,${o})`; ctx.beginPath(); ctx.ellipse(x, y, k, k * .75, 0, 0, TAU); ctx.fill(); }
    ctx.lineWidth = .36; ctx.strokeStyle = 'rgba(18,20,28,.17)'; ctx.beginPath(); // tyre marks from the ramp into the lanes
    for (const [y, from, l] of w.tyres) { ctx.moveTo(x0, from); ctx.bezierCurveTo(x0 + 10, from, x0 + 10, y, x0 + 21, y); ctx.lineTo(x0 + Math.max(24, l), y); } ctx.stroke();
    // yellow lines: lane borders, a frame round the deck, and short marks where each trailer place ends
    for (let y = 22; y < 46; y += 4) line(.17, YEL, [x0 + 4, y], [x1 - .3, y]);
    line(.17, YEL, [x0 + .4, 18.35], [x1 - .3, 18.35], [x1 - .3, 45.65], [x0 + .4, 45.65]);
    for (let x = x1 - .3 - 13; x > x0 + 8; x -= 13) if (x > X0 && x < X1) for (let y = 20; y < 46; y += 4) { line(.12, YEL, [x, y - 1.6], [x, y - .9]); line(.12, YEL, [x, y + .9], [x, y + 1.6]); }
    for (let y = 20; y < 46; y += 4) if (seen(x0 + 5, y, 3)) line(.16, 'rgba(255,255,255,.75)', [x0 + 5.6, y - .6], [x0 + 6.500, y], [x0 + 5.6, y + .6]); // this way
    for (const [y, h] of [[18, 8], [38, 8]]) for (let k = 0; k < h; k += 1.3) line(.3, YEL, [x0 + .15, y + k + 1], [x0 + 1.3, y + k]); // keep clear beside the ramp
    for (let y = 26; y < 38; y += 1) box(x0, y, .5, .5, Math.floor(y) % 2 ? YEL : '#26262c');
    for (const [a, b, c, d, light] of w.scratches) if (seen(a, b, 4)) line(light ? .05 : .08, light ? 'rgba(226,232,238,.42)' : 'rgba(36,42,50,.38)', [a, b], [c, d]);
    for (let y = 18.9; y < 46; y += y < 19 ? 3.7 : y > 42 ? 2.5 : 4) for (let x = x0 + 5; x < x1 - .6; x += 2.6) if (x > X0 && x < X1) lashpoint(x, y > 45 ? 45.1 : y + .55 * (y > 19 && y < 45 ? -1 : 0));
    for (let x = x0 + 11; x < x1; x += 19) for (const y of [32, 24, 40]) if (seen(x, y, 1)) grate(x, y); // scuppers
  }
  const lashpoint = (x, y) => { dot(x, y, .23, '#2c343c'); line(.08, '#a9b3bc', [x - .2, y], [x + .2, y]); line(.08, '#a9b3bc', [x, y - .2], [x, y + .2]); }; // a pot in the deck with a cross bar
  function lashings(L, parked) { // chains on the trailers aboard. The crew takes them off when a tug comes for one
    const x0 = L.quay + 16, x1 = x0 + (L.deck || 48);
    for (const { box: b, kind } of parked) {
      if (kind === 'car' || b.x < x0 || b.x > x1) continue;
      for (const u of [-.8, -.45, .5, .85]) for (const s of [-1, 1]) {
        const x = b.x + u * b.hx, y = b.y + s * 1.1, X = x + (u > 0 ? .8 : -.8), Y = Math.max(18.5, Math.min(45.5, b.y + s * 1.75));
        line(.12, '#23262d', [x, y], [X, Y]); line(.05, '#c9ced4', [x, y], [X, Y]); box((x + X) / 2 - .14, (y + Y) / 2 - .08, .28, .16, '#e8622c', .04); dot(X, Y, .13, '#c9ced4');
      }
    }
  }
  function ramp(q) { // worn steel with a hinge at each end
    for (const y of [28.6, 31, 33, 35.4]) line(.5, 'rgba(18,20,28,.16)', [q - 1, y], [q + 17, y]);
    for (const x of [q - .7, q + 15.7]) { box(x, 26.4, .9, 11.2, '#454e56'); for (let y = 27; y < 37.4; y += 1.5) box(x + .1, y, .7, .8, '#8a949c', .1); }
    for (let i = 0; i < 26; i++) { const x = q + (i * 7.3) % 15, y = 27 + (i * 3.7) % 10; line(.05, i % 3 ? 'rgba(226,232,238,.4)' : 'rgba(150,78,36,.5)', [x, y], [x + 1 + i % 4 * .5, y + (i % 5 - 2) * .1]); }
    for (let x = q + 2; x < q + 15; x += 3.2) for (const y of [27, 37]) dot(x, y, .16, '#ffb347'); // edge lights
  }
  function hull(p) { // white line and rust round the outside, tyres along the quay side
    const ctx = K.ctx; ctx.lineWidth = .35; ctx.strokeStyle = '#e6e4dc'; poly(p); ctx.stroke();
    for (const y of [14.5, 17.5, 20.5, 23.5, 40.5, 43.5, 46.5, 49.5]) { dot(p[0][0] - .3, y, .6, '#1d1f27'); dot(p[0][0] - .3, y, .27, '#4a5563'); }
  }
  function shipSides(X) { // on top of the side decks, at their height
    const x0 = X(72), x1 = X(120), from = X(114), v = K.view;
    for (const m of [y => y, y => 64 - y]) {
      for (const y of [13.35, 17.65]) { line(.1, '#9aa1a8', [X(70.5), m(y)], [x1 - .8, m(y)]); for (let x = x0; x < x1; x += 2) if (x > v.x0 - 4 && x < v.x1 + 4) dot(x, m(y), .12, '#7d828a'); } // railings
      line(.14, YEL, [x0, m(17.1)], [x1 - .8, m(17.1)]);
      for (let x = x0 + 2.5; x < x1; x += 7) if (seen(x, m(17.4), 4)) { deckLamp(x, m(15.5)); }
      for (let x = from + 3, i = 0; x < x1 - 9; x += 10.5, i++) if (seen(x, m(15.5), 10)) { // the long ship: rafts, fans and hatches down the side
        if (i % 3 === 0) for (const k of [0, 2.4, 4.8]) { box(x + k - .12, m(15.4) - .72, 2.24, 1.44, '#8f979f', .7); box(x + k, m(15.4) - .6, 2, 1.2, '#fbfaf6', .6); line(.1, '#e8622c', [x + k + .6, m(15.4) - .6], [x + k + .6, m(15.4) + .6]); line(.1, '#e8622c', [x + k + 1.4, m(15.4) - .6], [x + k + 1.4, m(15.4) + .6]); }
        else if (i % 3 === 1) for (const k of [0, 3]) { box(x + k, m(15.4) - 1, 2, 2, '#c3c9ce', .2); dot(x + k + 1, m(15.4), .75, '#4a525b'); line(.12, '#c3c9ce', [x + k + .3, m(15.4)], [x + k + 1.7, m(15.4)]); line(.12, '#c3c9ce', [x + k + 1, m(15.4) - .7], [x + k + 1, m(15.4) + .7]); }
        else { box(x, m(15.4) - .9, 3.4, 1.8, '#b9c1c7', .15); box(x + .3, m(15.4) - .6, 2.8, 1.2, '#98a2aa', .1); K.ctx.lineWidth = .3; K.ctx.strokeStyle = '#e8622c'; K.ctx.beginPath(); K.ctx.arc(x + 5, m(15.4), .5, 0, TAU); K.ctx.stroke(); }
      }
    }
  }
  function sponson(x, y) { // the raised corner where the hull closes in on the outer lanes
    line(.14, YEL, [x + .3, y + .3], [x + 12.4, y + .3], [x + 12.4, y + 3.7], [x + .3, y + 3.7], [x + .3, y + .3]);
    box(x + 1.4, y + 1.1, 2.6, 1.8, '#b9c1c7', .15); box(x + 1.7, y + 1.4, 2, 1.2, '#98a2aa', .1); // hatch
    box(x + 5.2, y + 1, 2, 2, '#c3c9ce', .2); dot(x + 6.2, y + 2, .75, '#4a525b'); line(.12, '#c3c9ce', [x + 5.5, y + 2], [x + 6.9, y + 2]); line(.12, '#c3c9ce', [x + 6.2, y + 1.3], [x + 6.2, y + 2.7]);
    for (let i = 0; i < 7; i++) line(.1, '#8f979f', [x + 8.7 + i * .45, y + 1.1], [x + 8.7 + i * .45, y + 2.9]); // steps
  }

  // The front deck, drawn at its own height. Everything is kept inside the curve of the bow.
  function foredeck(X, bow) {
    if (X(120) > K.view.x1 + 2) return; // out of sight
    const ctx = K.ctx, x = X(133); ctx.save(); poly(bow); ctx.clip();
    ctx.lineWidth = .05; ctx.strokeStyle = 'rgba(70,20,14,.35)'; ctx.beginPath(); for (let u = x - 12; u < x + 20; u += 2.4) { ctx.moveTo(u, 12); ctx.lineTo(u, 52); } for (let v = 16; v < 50; v += 4) { ctx.moveTo(x - 12, v); ctx.lineTo(x + 20, v); } ctx.stroke(); // plates
    for (let i = 0; i < 34; i++) { const u = x + (i * 5.3) % 17, v = 17 + (i * 8.9) % 30; line(.05, i % 3 ? 'rgba(255,235,225,.3)' : 'rgba(50,16,12,.35)', [u, v], [u + .5 + i % 4 * .5, v + (i % 7 - 3) * .18]); if (i % 5 === 0) { ctx.fillStyle = 'rgba(90,40,20,.3)'; ctx.beginPath(); ctx.ellipse(u, v + 1, .7, .4, i, 0, TAU); ctx.fill(); } }
    ctx.fillStyle = 'rgba(24,22,48,.3)'; ctx.fillRect(X(122), 17.5, 13.6, 33); // shadow of the bridge
    line(.16, YEL, [x + .8, 30.7], [x + 11.5, 30.7]); line(.16, YEL, [x + .8, 33.3], [x + 11.5, 33.3]); // walkway to the tip
    ctx.lineJoin = 'round'; ctx.lineWidth = 2.3; ctx.strokeStyle = 'rgba(24,22,48,.28)'; poly(bow); ctx.stroke(); // bulwark: shadow, white wall, rail
    ctx.lineWidth = 1.3; ctx.strokeStyle = '#d9d6cc'; ctx.stroke(); ctx.lineWidth = .8; ctx.strokeStyle = '#f7f5ee'; ctx.stroke(); ctx.restore();
    ctx.lineJoin = 'miter';
    for (const s of [-1, 1]) {
      const y = v => 32 + s * v;
      for (let u = 0; u < 7.6; u += .42) { const k = u / 7.6; box(x + 6.6 + u, y(4.6 - k * 1.7) - .13, .34, .26, u / .42 % 2 < 1 ? '#23262d' : '#59616b', .1); } // anchor chain
      dot(x + 14.4, y(2.85), .5, '#23262d'); dot(x + 14.4, y(2.85), .28, '#0f1116'); // hawse pipe
      for (const [u, v] of [[2.5, 14.3], [6.5, 11.9], [10.5, 8.6]]) for (const d of [-.55, .55]) { dot(x + u + d + .15, y(v) + .15, .42, 'rgba(24,22,48,.35)'); dot(x + u + d, y(v), .42, '#2b2f38'); dot(x + u + d, y(v), .24, '#6b737e'); } // bollards
      for (let r = .3; r < 1.2; r += .22) { ctx.lineWidth = .14; ctx.strokeStyle = '#d9c9a0'; ctx.beginPath(); ctx.arc(x + 4.3, y(11.4), r, 0, TAU); ctx.stroke(); } // coiled rope
      line(.16, '#d9c9a0', [x + 5.4, y(8.8)], [x + 6, y(11.6)], [x + 7, y(12.1)]);
      dot(x + 10.4, y(5.7), .55, '#d8d5cb'); dot(x + 10.4, y(5.7), .3, '#8f979f'); // vent
    }
    box(x + 7.4, 31.1, 1.8, 1.8, '#d8d5cb', .15); box(x + 7.7, 31.4, 1.2, 1.2, '#b0b6bb', .1);
  }
  function bridge(L, X) {
    if (X(120) > K.view.x1 + 2) return; // out of sight
    const x = X(122), c = K.cam, ctx = K.ctx, accent = L.narrowBow ? '#2a9d8f' : '#e8622c', rect = (x0, y0, x1, y1) => [[x1, y1], [x0, y1], [x0, y0], [x1, y0]];
    const far = list => list.sort((p, q) => Math.hypot(q[0] - c.x, q[1] - c.y) - Math.hypot(p[0] - c.x, p[1] - c.y)).forEach(p => p[2]());
    // on the front deck: a breakwater, two anchor winches, two rope winches and the mast
    const F = x + 11, parts = [];
    for (const s of [-1, 1]) {
      const y = v => 32 + s * v;
      const winch = (u, v, w, h, drum) => parts.push([F + u, y(v), () => { block(F + u - w / 2, y(v) - h / 2, w, h, 4, 4.5, '#59616b'); block(F + u - w / 2 + .3, y(v) - h / 2 + .25, w - .6, h - .5, 4.5, 5.4, drum); lifted(5.4, () => { for (let k = -h / 2 + .45; k < h / 2 - .3; k += .25) line(.06, shade(drum, -.35), [F + u - w / 2 + .35, y(v) + k], [F + u + w / 2 - .35, y(v) + k]); }); block(F + u - w / 2 - .2, y(v) - h / 2 - .3, w * .5, .6, 4.5, 5.2, '#3f8f86'); }]);
      winch(5.4, 4.6, 2.2, 2.4, '#7d858f'); winch(4.6, 8.4, 1.8, 2.6, '#d9c9a0');
      const a = [F + 1.5, y(12.5)], b = [F + 3.4, 32], w = [a, b, [b[0] + .3, b[1]], [a[0] + .3, a[1]]]; if (s > 0) w.reverse();
      parts.push([F + 2, y(6), () => { extrude(w, 4, 5.1, '#e6e4dc'); lifted(5.1, () => { ctx.fillStyle = '#f7f5ee'; poly(w); ctx.fill(); }); }]);
    }
    parts.push([F + 12, 32, () => { const p = [F + 12, 32]; block(F + 11.5, 31.5, 1, 1, 4, 4.6, '#d8d5cb'); line(.36, '#d9d6cc', up(p, 4.6), up(p, 11)); line(.16, '#d9d6cc', up([p[0], 30.8], 9), up([p[0], 33.2], 9)); dot(...up(p, 11), .28, '#fff3c4'); }]);
    far(parts);
    // the living quarters: two floors with cabin windows, and a roof deck
    const A = rect(x, 16.4, x + 11, 47.6); extrude(A, 4, 9, '#ece9e0', .06);
    K.walls(A, (pane, len, i) => {
      pane(0, len, 4, 4.35, '#1f3f6e'); pane(0, len, 6.45, 6.6, '#c3c7cc'); pane(0, len, 8.7, 9, '#fff');
      for (const h of [4.9, 7.1]) for (let u = 1.2; u < len - .8; u += 1.9) { if (i === 1 && h < 5 && Math.abs(u - len / 2) < 2) continue; pane(u - .55, u + .55, h - .1, h + 1.1, '#fff'); pane(u - .42, u + .42, h, h + 1, (u * 7 + h | 0) % 4 ? '#2f4463' : '#ffdf8a'); }
      if (i === 1) { pane(len / 2 - 1.1, len / 2 + 1.1, 4.3, 6.2, '#7d858f'); pane(len / 2 - .9, len / 2 + .9, 4.3, 6, '#b9c1c7'); pane(len / 2 - .05, len / 2 + .05, 4.3, 6, '#4a525b'); }
    });
    lifted(9, () => {
      box(x, 16.4, 11, 31.2, '#6f9c8c', .3); ctx.lineWidth = .05; ctx.strokeStyle = 'rgba(20,50,44,.3)'; ctx.beginPath(); for (let v = 18.4; v < 47; v += 2) { ctx.moveTo(x, v); ctx.lineTo(x + 11, v); } ctx.stroke();
      ctx.lineWidth = .28; ctx.strokeStyle = '#f7f5ee'; ctx.strokeRect(x + .14, 16.54, 10.72, 30.92); for (let v = 16.5; v < 47.6; v += 1.5) for (const u of [x + .14, x + 10.86]) dot(u, v, .13, '#8f979f'); // railing
      ctx.fillStyle = 'rgba(24,22,48,.25)'; ctx.fillRect(x + 4.6, 23, 6.3, 20.6); ctx.fillRect(x + 1.6, 19.6, 4.2, 3.4); ctx.fillRect(x + 1.6, 43.2, 4.2, 3.4);
      for (const y of [25.2, 27.2, 36.2, 38.2]) { box(x + 1, y - .1, 1.9, 1.3, '#8f979f', .6); box(x + 1.1, y, 1.7, 1.1, '#fbfaf6', .5); line(.1, '#e8622c', [x + 1.65, y], [x + 1.65, y + 1.1]); line(.1, '#e8622c', [x + 2.25, y], [x + 2.25, y + 1.1]); } // rafts
      for (let i = 0; i < 6; i++) line(.12, '#d8d5cb', [x + 1.2 + i * .3, 31], [x + 1.2 + i * .3, 33]); // stairs
    });
    const top = [];
    for (const y of [18.4, 42]) top.push([x + 2.8, y + 1.8, () => { // funnels in the colour of the shipping line
      const f = rect(x + 1, y, x + 4.8, y + 3.4); extrude(f, 9, 13, accent); K.walls(f, (pane, len) => { pane(0, len, 10.6, 11.5, '#fff'); pane(0, len, 12.3, 13, '#26262c'); });
      lifted(13, () => { box(x + 1, y, 3.8, 3.4, '#33343c', .3); for (const [u, v] of [[2.1, 1.1], [2.1, 2.3], [3.6, 1.7]]) { dot(x + u, y + v, .48, '#7d858f'); dot(x + u, y + v, .3, '#0f1116'); } });
      for (let k = 0; k < 4; k++) { const q = mod(K.clock * .35 + k / 4 + y * .1, 1); lifted(13 + q * 3, () => dot(x + 3 + q * 4, y + 1.7 - q * 2.2, .5 + q * 1.3, `rgba(225,228,232,${.26 * (1 - q)})`)); } // thin smoke
    }]);
    top.push([x + 8, 32, () => { // the wheelhouse between its two wings
      const wing = rect(x + 6.2, 14.6, x + 8.6, 49.4); extrude(wing, 9, 10.3, '#ece9e0', .06); lifted(10.3, () => { box(x + 6.2, 14.6, 2.4, 34.8, '#f7f5ee', .3); for (const v of [15, 47.8]) { box(x + 6.5, v, 1.8, 1.2, '#31405a', .15); } line(.12, YEL, [x + 7.4, 16.8], [x + 7.4, 22]); line(.12, YEL, [x + 7.4, 42], [x + 7.4, 47.2]); });
      const h = rect(x + 4.4, 22, x + 10.2, 42); extrude(h, 9, 12, '#ece9e0', .06);
      K.walls(h, (pane, len) => { pane(0, len, 10, 11.4, '#22324a'); for (let u = 0; u <= len; u += 1.43) pane(u - .06, u + .06, 10, 11.4, '#ece9e0'); });
      lifted(12, () => {
        box(x + 4.4, 22, 5.8, 20, '#f7f5ee', .3); ctx.lineWidth = .16; ctx.strokeStyle = '#c9c6bc'; ctx.strokeRect(x + 4.8, 22.4, 5, 19.2); box(x + 4.4, 22, .5, 20, accent, .1);
        for (const [u, v, k] of [[6.2, 24.6, 1], [8.4, 26.4, .6], [6.2, 39.4, 1]]) { dot(x + u + .3, v + .3, k, 'rgba(24,22,48,.25)'); dot(x + u, v, k, '#dfe3e6'); dot(x + u - k * .25, v - k * .25, k * .6, '#fff'); } // satellite domes
        box(x + 7.4, 36, 1.8, 1.6, '#c3c9ce', .15); dot(x + 8.3, 36.8, .5, '#5b616b'); for (const v of [28.6, 35]) line(.08, '#7d858f', [x + 5.4, v], [x + 9.2, v]);
      });
      const m = [x + 7.2, 32]; line(.5, '#d9d6cc', up(m, 12), up(m, 16)); // radar mast
      for (const [z, len, speed] of [[14.4, 1.3, 1.6], [16, 1.9, 1]]) lifted(z, () => at(...m, K.clock * speed, () => { box(-len, -.2, 2 * len, .4, '#fff', .1); box(-len, -.2, 2 * len, .13, '#e8622c', .05); }));
      lifted(16.2, () => dot(...m, .22, '#ff5a45'));
    }]);
    far(top);
  }
  function deckLamp(x, y) { // a lamp and rust running from it
    const inner = y < 32 ? 1 : -1; line(.16, 'rgba(160,90,44,.22)', [x + .5, y + inner * 1.2], [x + .6, y + inner * 2.4]); line(.1, 'rgba(160,90,44,.3)', [x + .9, y + inner * 1.7], [x + .9, y + inner * 2.4]); box(x - .3, y + inner * 1.95 - .15, .6, .3, '#fff3c4', .1);
  }

  // ---- vehicles and other low things behind the fence
  function life(L, time, sun) {
    const p = plan(L), W = L.W, H = L.H, cast = (pts, h) => { if (sun) shadow(pts, h); };
    if (p.port) {
      for (const c of p.stacks) if (seen(c[0] + 6, c[1], 12)) cast(rectPts(...c), c[5]);
      K.byDistance(p.stacks.filter(c => seen(c[0] + 6, c[1], 12)).map(c => [K.obb(c[0] + 6, c[1] + 1.25, 6, 1.25), () => K.container(c)]));
      for (const [x, y, a, c] of p.export) if (seen(x, y, 4)) { cast(K.boxPts(x, y, a, -2.2, 2.2, 1.85), 1.4); K.car({ x, y, a }, c); }
      if (K.view.x0 < -5) { for (let i = 0; i < 5; i++) wagon(-15.5, -20 + i * 15, i * 3 + 1, cast); for (let i = 0; i < 12; i++) wagon(-9, mod(time * 6 - i * 15, 330) - 130, i, cast, !i); }
      return;
    }
    for (const [x, y, a, c, kind] of p.kerbCars) if (seen(x, y, 5)) { cast(K.boxPts(x, y, a, -2.2, 2.2, 1.85), 1.4); K.car({ x, y, a }, c, false, kind); }
    for (const l of p.lanes) for (const c of l.cars) {
      const x = W / 2 + mod(c.s + l.v * time, 270) - 135, a = l.v > 0 ? 0 : Math.PI, big = K.RIGS[c.kind]; if (!seen(x, l.y, 16)) continue;
      if (!big) { cast(K.boxPts(x, l.y, a, -2.2, 2.2, 1.85), 1.4); K.car({ x, y: l.y, a }, c.colour, false, c.kind); continue; }
      const nose = big.base + big.front, back = big.trailer ? -big.trailer.D - big.trailer.rear : -big.rear;
      cast(K.boxPts(x, l.y, a, back, nose, big.w), 3.6); K.rig(big, { x, y: l.y, a, ta: a }, c.colour, big.trailer ? K.loads()[Math.floor(c.s) % K.loads().length] : c.colour === '#e8e5dc' ? '#3d74b8' : '#eceae4', { mixed: true });
    }
    if (p.gate) { const g = p.gate; block(g + 5.6, H + 1.500, 2.6, 2.6, 0, 2.8, '#d9d4c8'); }
  }
  function wagon(x, y, i, cast, loco) {
    if (!seen(x, y, 10)) return;
    cast(rectPts(x - 1.4, y - 6.8, 2.8, 13.6), loco ? 4 : 3.8); box(x - .15, y - 7.6, .3, 15.2, '#26262c');
    if (loco) { block(x - 1.4, y - 6.8, 2.8, 13.6, .6, 2.8, '#d8402f'); extrude(rectPts(x - 1.35, y + 2.6, 2.7, 3), 2.8, 4.2, '#31405a'); lifted(4.2, () => box(x - 1.35, y + 2.6, 2.7, 3, '#f0b429', .2)); lifted(2.8, () => { for (let k = 0; k < 3; k++) box(x - .7, y - 5.6 + k * 2.4, 1.4, 1.5, '#33343c', .2); box(x - 1.2, y + 6.5, .4, .3, '#fff3c4'); box(x + .8, y + 6.5, .4, .3, '#fff3c4'); }); return; }
    block(x - 1.4, y - 6.8, 2.8, 13.6, .5, 1, '#4a4d57');
    if (i % 5 !== 4) { const c = PAINT[(i * 5 + 1) % 6]; block(x - 1.25, y - 6, 2.5, 12, 1, 3.6, c); lifted(3.6, () => { for (let k = -5.2; k < 6; k += .9) line(.08, shade(c, -.14), [x - 1.1, y + k], [x + 1.1, y + k]); }); }
  }
  function gate(L) { // the barrier takes the place of a piece of fence
    const p = plan(L); if (!p.gate) return; const x = p.gate - 4.6, y = L.H - .35;
    extrude(rectPts(x - .4, y, 9.8, .4), 0, 1.500, '#e4e1d6'); lifted(1.5, () => { box(x - .4, y, 9.8, .4, '#f3f0e6'); for (let i = 0; i < 9; i += 2) box(x + i, y, 1, .4, '#d8402f'); });
  }

  // ---- tall things: joined with the buildings and trees, which are sorted by distance
  function tall(L) {
    const p = plan(L), out = [];
    for (const h of p.houses) if (seen(h[0] + h[2] / 2, h[1] + h[3] / 2, 14)) out.push([h[0] + h[2] / 2, h[1] + h[3] / 2, () => house(h)]);
    for (const t of p.trees) if (seen(t[0], t[1], 8)) out.push([t[0], t[1], () => K.tree(t)]);
    for (const [x, y, s] of p.lamps) if (seen(x, y, 6)) out.push([x, y, () => { const a = up([x, y], 6), b = up([x, y + s * 2], 6.3); line(.2, '#3a3d46', [x, y], a, b); dot(...b, .36, '#fff3c4'); }]);
    return out;
  }
  function shadows(L) {
    const p = plan(L), ctx = K.ctx;
    for (const h of p.houses) if (seen(h[0] + h[2] / 2, h[1] + h[3] / 2, 14)) shadow(rectPts(...h), 5);
    for (const [x, y, q] of p.trees) if (seen(x, y, 6)) { ctx.fillStyle = 'rgba(24,22,48,.28)'; ctx.beginPath(); ctx.ellipse(x + 1.9, y + 1.5, q * 1.05, q * .95, .6, 0, TAU); ctx.fill(); }
  }
  function house([x, y, w, h, wall, roof, chimney]) {
    extrude(rectPts(x, y, w, h), 0, 4, wall); windows([x, y, w, h, 4], [], 2.6);
    const e = .4, c = [[x - e, y - e], [x + w + e, y - e], [x + w + e, y + h + e], [x - e, y + h + e]].map(q => up(q, 4)), a = up([x - e, y + h / 2], 7), b = up([x + w + e, y + h / 2], 7);
    const face = (k, ...q) => { K.ctx.fillStyle = shade(roof, k); poly(q); K.ctx.fill(); };
    const slopes = [() => face(.14, c[0], c[1], b, a), () => face(-.16, c[3], c[2], b, a)]; if (K.cam.y < y + h / 2) slopes.reverse();
    slopes.forEach(f => f()); face(-.05, c[0], c[3], a); face(-.05, c[1], c[2], b); line(.16, shade(roof, -.3), a, b);
    if (chimney) block(x + w * .7, y + h * .25, 1, 1, 5, 8, '#8a5a48', '#33343c');
  }

  // Windows, entrances and dock doors on the walls that face the camera.
  function windows([x, y, w, h, top, colour = '#e6d9bf', sign], doors, step = 3.4) {
    const c = K.cam, ctx = K.ctx, pane = (at, u0, u1, h0, h1, f) => { ctx.fillStyle = f; poly([up(at(u0), h0), up(at(u1), h0), up(at(u1), h1), up(at(u0), h1)]); ctx.fill(); };
    const big = top > 5, wall = (at, len, dock, front) => {
      if (big) { pane(at, 0, len, 0, .5, shade(colour, -.55)); pane(at, 0, len, top - .5, top, shade(colour, .45)); } // foot and edge of the wall
      for (const u of dock) {
        pane(at, u - 1.9, u + 1.9, 0, 4.4, '#2b2d35'); pane(at, u - 1.5, u + 1.5, .9, 4, '#e2e5e8');
        for (let k = 1.5; k < 4; k += .6) pane(at, u - 1.5, u + 1.5, k, k + .1, '#8f959e');
        for (const s of [-1.75, 1.75]) pane(at, u + s - .12, u + s + .12, 0, 2, '#ffcf33');
      }
      const n = Math.floor(len / step), door = front && big && !dock.length ? len / 2 : -99;
      for (let k = dock.length ? 5.2 : 1.2; k + 1.6 < top; k += 2.6) for (let i = 0; i < n; i++) {
        const u = (i + .5) * len / n; if (k < 3 && Math.abs(u - door) < 3.6) continue;
        pane(at, u - 1.05, u + 1.05, k - .15, k + 1.65, '#f4f2ea'); // white frame
        const lit = (i * 7 + k * 3 + len | 0) % 5 === 0; pane(at, u - .85, u - .06, k, k + 1.5, lit ? '#ffdf8a' : '#2f4463'); pane(at, u + .06, u + .85, k, k + 1.5, lit ? '#ffdf8a' : '#48638c');
      }
      if (door > 0) { // glass entrance
        pane(at, door - 2.4, door + 2.4, 0, 3.4, '#f4f2ea'); for (const s of [-2.2, -1.05, .1, 1.25]) pane(at, door + s, door + s + .95, .1, 2.7, '#7fb2cf');
        pane(at, door - 2.6, door + 2.6, 2.9, 3.5, sign ? '#22335a' : '#8f3b2b');
      }
    };
    if (c.y > y + h) wall(u => [x + u, y + h], w, doors.filter(d => d[0] > x + 1.5 && d[0] < x + w - 1.5 && Math.abs(d[1] - y - h) < 3).map(d => d[0] - x), true);
    if (c.y < y) wall(u => [x + u, y], w, [], y > 50);
    if (c.x > x + w) wall(u => [x + w, y + u], h, []);
    if (c.x < x) wall(u => [x, y + u], h, []);
  }
  const facade = (b, L) => windows(b, plan(L).doors);
  function roof([x, y, w, h, , colour, sign]) { // drawn at roof height
    if (h >= 12) for (let i = 0; i < Math.floor((w - 4) / 4); i++) { const u = x + 2.4 + i * 4; if (sign) box(u, y + 5, 2.8, 1.6, '#a9c4d4', .1), line(.08, '#e8eef2', [u + 1.4, y + 5], [u + 1.4, y + 6.6]); else for (const v of [5, 7.6]) { box(u, y + v, 3.4, 2, '#26406b'); line(.06, '#7f9cc9', [u, y + v + 1], [u + 3.4, y + v + 1]); line(.06, '#7f9cc9', [u + 1.7, y + v], [u + 1.7, y + v + 2]); } }
    box(x + w - 2.4, y + h - 2, 1.1, 1.1, shade(colour, -.25), .1); dot(x + 1.500, y + h - 1.500, .35, '#8d939c'); dot(x + 1.5, y + h - 1.5, .2, '#33343c');
  }

  return { foredeck, bridge, sponson, shipDeck, lashings, ramp, hull, shipSides, outside, pavement, surface, trail, life, gate, tall, shadows, facade, roof };
};
