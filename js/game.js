{
  const $ = id => document.getElementById(id), S = Sim, cv = $('view');
  const PALETTE = ['#c9473a', '#3d74b8', '#e8e5dc', '#e3a72f', '#3f8f86', '#59606e'];
  const SAVE = 'back-it-in.v1';
  let save = { best: {}, mute: false, guide: true, zoom: 1, run: {} }; // run = unfinished multi-trailer jobs
  try { Object.assign(save, JSON.parse(localStorage.getItem(SAVE)) || {}); } catch {}
  const store = () => { try { localStorage.setItem(SAVE, JSON.stringify(save)); } catch {} };

  let g = null, mode = 'menu', cam = { x: 0, y: 0, z: 10 }, shake = 0;
  const keys = new Set(), touch = { steer: 0, gas: 0, brake: 0 };

  // ---- traffic: each car follows a closed loop with rounded corners
  function makeLoop(pts, r = 5) {
    const out = [], n = pts.length;
    pts.forEach((p, i) => {
      const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], ua = Math.hypot(a[0] - p[0], a[1] - p[1]), ub = Math.hypot(b[0] - p[0], b[1] - p[1]);
      const p0 = [p[0] + (a[0] - p[0]) / ua * r, p[1] + (a[1] - p[1]) / ua * r], p1 = [p[0] + (b[0] - p[0]) / ub * r, p[1] + (b[1] - p[1]) / ub * r];
      for (let k = 0; k <= 8; k++) { const t = k / 8, u = 1 - t; out.push([0, 1].map(j => u * u * p0[j] + 2 * u * t * p[j] + t * t * p1[j])); }
    });
    const seg = []; let len = 0;
    out.forEach((p, i) => { const q = out[(i + 1) % out.length], d = Math.hypot(q[0] - p[0], q[1] - p[1]); seg.push({ p, q, d, s: len }); len += d; });
    const at = s => { s = (s % len + len) % len; const e = seg.findLast(x => x.s <= s), k = e.d ? (s - e.s) / e.d : 0; return [e.p[0] + (e.q[0] - e.p[0]) * k, e.p[1] + (e.q[1] - e.p[1]) * k]; };
    return { len, at };
  }
  const carBox = (path, s, grow = 0) => { const f = path.at(s + 1.3), b = path.at(s - 1.3), a = Math.atan2(f[1] - b[1], f[0] - b[0]); return S.obb((f[0] + b[0]) / 2, (f[1] + b[1]) / 2, 2.2 + grow, .95 + grow, a); };

  function makeCars(L, truck) {
    const cars = [], tb = S.bodies(truck);
    for (const { loop, n } of L.traffic || []) {
      const path = makeLoop(loop);
      for (let i = 0; i < n; i++) {
        let s = path.len * (i + .3) / n, k = 0;
        while (k++ < 60 && (tb.some(b => S.hit(b, carBox(path, s, 4))) || cars.some(c => S.hit(c.box, carBox(path, s, 1.5))))) s += 4;
        cars.push({ path, s, v: 6, max: 7 + (i * 1.7) % 2.4, back: 0, colour: PALETTE[cars.length % PALETTE.length], box: carBox(path, s) });
      }
    }
    return cars;
  }
  function moveCars(dt) {
    const tb = S.bodies(g.t);
    for (const c of g.cars) {
      const others = g.cars.filter(o => o !== c);
      const blocked = (s, grow) => { const b = carBox(c.path, s, grow); return tb.some(o => S.hit(o, b)) ? 2 : others.some(o => S.hit(o.box, b)) ? 1 : 0; };
      if (c.back > 0) { // sounded at: give the truck room
        c.back -= dt; const s = c.s - 2.2 * dt;
        if (!blocked(s, .2)) { c.s = s; c.box = carBox(c.path, s); } c.v = 0; continue;
      }
      let free = 99;
      for (let d = 1.5; d <= 3 + c.v * 1.5; d += 1.5) if (blocked(c.s + d, .25)) { free = d - 1.5; break; }
      const want = free > 90 ? c.max : Math.max(0, Math.sqrt(2 * 4.5 * Math.max(0, free - 1)));
      c.v += S.clamp(want - c.v, -9 * dt, 2.5 * dt);
      const s = c.s + c.v * dt, b = carBox(c.path, s);
      if (tb.some(o => S.hit(o, b))) c.v = 0; else { c.s = s; c.box = b; }
    }
  }
  const moving = () => [...g.cars.map(c => c.box), ...(g.bot?.boxes || [])];
  function moveBot(dt) {
    const n = g.bot.n; g.bot.step(dt, S.bodies(g.t), g.t.x, g.t.y);
    if (g.bot.n !== n) { mate(); if (save.run[g.i]?.bot !== undefined) { save.run[g.i].bot = g.bot.n; store(); } }
  }
  const mate = () => { $('mate').textContent = g.bot ? `Helper: ${g.bot.n} of ${g.bot.total}` : ''; };
  function horn() {
    Sound.horn(); if (!g) return;
    if (g.bot && Math.hypot(g.bot.x - g.t.x, g.bot.y - g.t.y) < 30) g.bot.back = 2.5;
    for (const c of g.cars) if (c.v < 1 && Math.hypot(c.box.x - g.t.x, c.box.y - g.t.y) < 22 && S.bodies(g.t).some(b => S.hit(b, carBox(c.path, c.s + 2.5, 1.2)))) c.back = 2.5;
  }

  // Where to go next: the loose trailer until it is hooked up, otherwise the bay.
  const target = () => g.t.loose && !g.st?.ok ? g.t.loose : g.L.bay;
  const hitchable = () => !!S.RIGS[g.L.rig].trailer;
  function hitch() {
    if (mode !== 'play' || !hitchable()) return;
    const t = g.t, say = s => { g.note = s; g.noteT = 2.5; };
    if (!t.loose) {
      if (Math.abs(t.v) > .5) return say('Stop before you uncouple');
      t.v = 0; S.uncouple(t); g.hold = 0; Sound.clunk(); return say('Trailer uncoupled');
    }
    if (!S.canCouple(t)) return say(Math.abs(t.v) > .5 ? 'Stop before you couple' : 'Too far off. Back under the trailer to the marker');
    const old = { ta: t.ta, loose: t.loose }; t.v = 0; S.couple(t);
    const b = S.bodies(t)[1];
    if (!S.inWorld(b, g.L.W, g.L.H) || g.world.solids.some(o => S.hit(b, o)) || moving().some(o => S.hit(b, o))) { Object.assign(t, old); return say('No room to couple at this angle'); }
    collect(g.L, g.world, g.load); Sound.clunk(); say('Trailer coupled');
  }

  // Port jobs: one trailer is in place, bring on the next.
  const title = () => { $('job').textContent = `${g.i + 1}. ${g.L.loads?.[0].phase ? '' : g.L.name}${g.L.loads ? (g.L.loads[0].phase ? '' : ', ') + phaseCount() : ''}`; };
  const phaseCount = () => { // "2 of 3", or "Discharge 2 of 4" when a job has phases
    const { loads } = g.L, ph = loads[g.load].phase, same = loads.filter(d => d.phase === ph);
    return `${ph ? ph + ' ' : ''}${same.indexOf(loads[g.load]) + 1} of ${same.length}`;
  };
  function loaded(quiet) {
    g.drops.push({ ...g.t.loose }); g.load++; g.L = nextLoad(S, g.L, g.world, g.t, g.load); g.colour = g.L.loads[g.load].colour;
    g.st = S.parkState(g.t, g.L.bay); g.hold = 0; title();
    if (!quiet) {
      g.dmg = Math.max(0, g.dmg - 25); // a quick repair with every delivery
      const { x, y, a } = g.t; save.run[g.i] = { of: g.L.loads.length, drops: g.drops, t: { x, y, a, ta: a }, time: g.time, dmg: g.dmg, hits: g.hits, cones: g.cones, bot: g.bot?.n }; store();
      Sound.win(); const was = g.L.loads[g.load - 1].phase, now = g.L.loads[g.load].phase; g.note = was !== now ? 'Discharge complete. Now load the ship' : was === 'Discharge' ? 'On the quay. Back to the ship for the next one' : 'Trailer loaded. Drive back for the next one'; g.noteT = 4; }
  }

  const replay = drops => { for (const p of drops) { collect(g.L, g.world, g.load); g.t.loose = { ...p }; loaded(true); } };
  const saved = i => {
    const L = Levels[i], n = L.loads?.length; let r = save.run[i]; if (!r || !n) return null;
    if (L.bot && r.bot === undefined) { // from before the helper tug: share out what was done, and set off from the start
      const mine = L.order.slice(0, r.drops.length).filter(lane => lane < 5).length, [x, y, a] = L.start;
      r = { ...r, bot: r.drops.length - mine, t: { x, y, a, ta: a }, drops: L.loads.slice(0, mine).map(d => ({ x: d.bay.x - 5, y: d.bay.y, ta: d.bay.a })) };
    }
    return r.drops.length < n ? { ...r, of: n } : null;
  };

  // ---- one run of a level
  function begin(i, clean, state) { // carries on from the last delivered trailer unless clean
    const L = Levels[i], t = S.spawn(L);
    g = { i, L, t, world: buildLevel(L, S), cars: makeCars(L, t), time: 0, dmg: 0, hits: 0, cones: 0, hold: 0, st: null, marks: [], tracks: [], life: 0, puffs: [], load: 0, drops: [], colour: L.loads?.[0].colour || (S.RIGS[L.rig].trailer ? Render.loads[Math.random() * Render.loads.length | 0] : undefined), cool: 0, moved: false };
    cam.x = L.bay.x; cam.y = L.bay.y; // glide from the bay to the truck
    mode = 'play'; keys.clear(); show(null); $('hud').hidden = false; $('pads').hidden = false; $('hitch').hidden = !hitchable();
    const r = state || (!clean && saved(i));
    if (r) { replay(r.drops); Object.assign(t, r.t); g.time = r.time; g.dmg = r.dmg; g.hits = r.hits; g.cones = r.cones; g.note = `Carrying on. ${r.drops.length} of ${r.of} trailers done`; g.noteT = 4; }
    g.bot = L.bot ? makeHelper(S, { standing, remove }, g.L, g.world, r?.bot || 0) : null; mate();
    title(); if (L.ship) Sound.ship(); $('brief').textContent = L.brief; $('brief').hidden = false; hud(true);
  }

  function input() {
    const k = (...a) => a.some(x => keys.has(x));
    const steer = (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0) || touch.steer;
    const throttle = (k('KeyW', 'ArrowUp') || touch.gas ? 1 : 0) - (k('KeyS', 'ArrowDown') || touch.brake ? 1 : 0);
    return { steer, throttle, hand: k('Space') };
  }

  function bump(hard) {
    const t = g.t, v = Math.abs(t.v);
    if (v > .25 && g.cool <= 0) { g.hits++; g.dmg = Math.min(100, g.dmg + 3 + v * 6); g.cool = .5; shake = Math.min(1, .2 + v * .12); Sound.crash(v * .06); }
    t.v = v > .6 ? -t.v * .22 : 0;
    if (g.dmg >= 100) finish(false);
  }

  function step(dt) {
    const t = g.t, inp = input(); g.inp = inp; g.cool -= dt;
    // Port tug: the driver's seat turns round for reverse, so left and right swap with the direction of travel.
    // It only turns once the tug has stopped and sets off the other way, not while it is braking.
    if (S.RIGS[t.rig].tug) {
      const back = inp.throttle < 0 && t.v < .1 ? true : inp.throttle > 0 && t.v > -.1 ? false : !!g.seatBack;
      if (back && !g.seatTold) { g.seatTold = true; g.note = 'Seat turned round. Steering is reversed'; g.noteT = 3; }
      g.seatBack = back; if (back) inp.steer = -inp.steer;
    }
    if (inp.throttle) { g.moved = true; }
    if (g.moved) g.time += dt;
    const was = t.v; S.control(t, inp, dt);
    if (inp.hand && was && !t.v) Sound.air();
    const old = { x: t.x, y: t.y, a: t.a, ta: t.ta }, bend = Math.abs(S.wrap(t.a - t.ta));
    S.roll(t, t.v * dt);
    const now = Math.abs(S.wrap(t.a - t.ta)); t.jack = now > S.JACKKNIFE && now > bend;
    const B = t.loose ? [S.bodies(t)[0]] : S.bodies(t); // a loose trailer stands still
    if (t.jack) { Object.assign(t, old); t.v = 0; g.jackT = 1.5; }
    else if (S.hitsOwnTrailer(t) || B.some(b => !S.inWorld(b, g.L.W, g.L.H) || g.world.solids.some(o => S.hit(b, o)) || moving().some(o => S.hit(b, o)))) { Object.assign(t, old); bump(); }
    g.jackT = Math.max(0, (g.jackT || 0) - dt); g.noteT = Math.max(0, (g.noteT || 0) - dt);
    for (const c of g.world.cones) {
      if (c.hit) { c.x += c.vx * dt; c.y += c.vy * dt; c.a += (Math.abs(c.vx) + Math.abs(c.vy)) * dt; c.vx *= 1 - 3 * dt; c.vy *= 1 - 3 * dt; }
      else if (B.some(b => S.hit(b, c.box))) { c.hit = 1; g.cones++; const a = Math.atan2(c.y - t.y, c.x - t.x), v = Math.abs(t.v) + 1.5; c.vx = Math.cos(a) * v; c.vy = Math.sin(a) * v; Sound.cone(); }
    }
    g.st = S.parkState(t, g.L.bay);
    g.hold = g.st.ok && (!g.L.drop || S.clearOf(t)) && Math.abs(t.v) < .12 && !inp.throttle ? g.hold + dt / 1.2 : 0;
    if (g.L.loads?.[g.load + 1] && g.st.ok && S.clearOf(t)) return loaded();
    if (g.hold >= 1) finish(true);
  }

  function effects(dt) {
    const t = g.t, tail = q => S.bodies(q).at(q.loose ? 0 : -1);
    if (t.braking && Math.abs(t.v) > 5) for (const s of [-1, 1]) {
      const x = t.x - Math.sin(t.a) * s * 1.05, y = t.y + Math.cos(t.a) * s * 1.05, d = t.v * dt;
      g.marks.push([x, y, x - Math.cos(t.a) * d, y - Math.sin(t.a) * d, .3]);
    }
    // Tyre tracks: a short piece for every half metre driven, behind the tractor and the trailer.
    const wheels = [[t.x, t.y, t.a]]; if (S.RIGS[t.rig].trailer && !t.loose) { const D = S.RIGS[t.rig].trailer.D; wheels.push([t.x - Math.cos(t.ta) * D, t.y - Math.sin(t.ta) * D, t.ta]); }
    const old = g.wheels, gone = old ? Math.hypot(t.x - old[0][0], t.y - old[0][1]) : 9;
    if (gone > .5) {
      if (gone < 3) wheels.forEach((w, i) => { const o = old[i]; if (o) for (const s of [-1.05, 1.05]) g.tracks.push([o[0] - Math.sin(o[2]) * s, o[1] + Math.cos(o[2]) * s, w[0] - Math.sin(w[2]) * s, w[1] + Math.cos(w[2]) * s]); });
      g.wheels = wheels; if (g.tracks.length > 900) g.tracks.splice(0, 60);
    }
    if (!calm) g.life += dt; // the traffic outside
    if (g.marks.length > 500) g.marks.splice(0, 50);
    if (!calm && g.inp?.throttle && Math.random() < dt * 9) g.puffs.push({ x: t.x + Math.cos(t.a) * 2 - Math.sin(t.a) * 1.2, y: t.y + Math.sin(t.a) * 2 + Math.cos(t.a) * 1.2, k: 1 });
    for (const p of g.puffs) { p.k -= dt * 1.1; p.x += dt * .8; p.y -= dt * .5; } g.puffs = g.puffs.filter(p => p.k > 0);
    // Guide lines: where the back of the load goes if you reverse with this much steering.
    g.guide = null; g.revGear = g.inp?.throttle < 0;
    if (save.guide && (t.v < -.05 || (g.revGear && t.v < .1) || (g.st?.near && Math.abs(t.v) < .1))) {
      const q = { ...t }, tracks = [[], []];
      for (let i = 0; i < 26; i++) {
        const e = tail(q); [-1, 1].forEach((s, j) => tracks[j].push([e.x - e.c * e.hx - e.s * s * e.hy, e.y - e.s * e.hx + e.c * s * e.hy]));
        S.roll(q, -.5); if (Math.abs(S.wrap(q.a - q.ta)) > S.JACKKNIFE) break;
      }
      g.guide = tracks;
    }
  }

  // ---- result and records
  const mmss = s => s >= 3600 ? `${Math.floor(s / 3600)}:${mmss(s % 3600).padStart(5, '0')}` : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const star = on => `<svg class="${on ? 'on' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l3 6.6 7.2.8-5.4 4.8 1.6 7L12 17.600l-6.400 3.600 1.600-7L1.800 9.400 9 8.600z"/></svg>`;
  function finish(won) {
    if (mode !== 'play') return; mode = 'done'; g.t.v = 0; keys.clear();
    const clean = !g.hits && !g.cones, quick = g.time <= g.L.par, stars = won ? 1 + clean + quick : 0;
    if (won) {
      delete save.run[g.i]; Sound.win(); if (g.L.ship) Sound.ship(); const b = save.best[g.i];
      save.best[g.i] = { stars: Math.max(stars, b?.stars || 0), time: b && !(g.L.bot && b.of !== g.L.loads.length) ? Math.min(g.time, b.time) : g.time, of: g.L.loads?.length }; store();
    }
    $('verdict').textContent = won ? 'Parked' : 'Truck wrecked';
    $('stars').innerHTML = won ? [1, 2, 3].map(n => star(n <= stars)).join('') : '';
    $('stars').setAttribute('aria-label', `${stars} of 3 stars`);
    const touched = [g.hits && `${g.hits} knock${g.hits > 1 ? 's' : ''}`, g.cones && `${g.cones} cone${g.cones > 1 ? 's' : ''}`].filter(Boolean).join(' and ');
    $('detail').innerHTML = won
      ? [['In the bay', 1, mmss(g.time)], ['No contact', clean, touched || 'Clean'], [`Under ${mmss(g.L.par)}`, quick, quick ? 'On time' : `${Math.ceil(g.time - g.L.par)} s over`]].map(r => `<li>${star(r[1])}<span>${r[0]}</span><b>${r[2]}</b></li>`).join('') + (g.bot ? `<li><span>Helper tug</span><b>${g.bot.n} of ${g.bot.total}</b></li>` : '')
      : '<li><span>Too many knocks. Take the turns slower and leave the trailer room.</span></li>';
    const last = g.i === Levels.length - 1; $('next').hidden = !won || last;
    setTimeout(() => { if (mode === 'done') { show('result'); (won && !last ? $('next') : $('again')).focus(); } }, won ? 500 : 900);
  }

  // ---- screens
  function show(id) { for (const s of ['menu', 'pause', 'result']) $(s).hidden = s !== id; }
  function menu() {
    mode = 'menu'; g = null; show('menu'); $('hud').hidden = $('pads').hidden = true; cards();
  }
  function pause(on) {
    if (on && mode === 'play') {
      const n = saved(g.i)?.drops.length || 0; $('retry').textContent = n ? 'Redo this trailer' : 'Restart job'; $('over').hidden = $('kept').hidden = !n;
      $('over').textContent = 'Start job over'; $('kept').textContent = `${n} of ${g.L.loads?.length} trailers saved. You can close the game and carry on later.`;
      mode = 'pause'; keys.clear(); show('pause'); $('resume').focus(); }
    else if (!on && mode === 'pause') { mode = 'play'; show(null); }
  }
  function cards() {
    $('jobs').innerHTML = Levels.map((L, i) => {
      const b = save.best[i], r = saved(i);
      return `<li><button id="job-${i + 1}" data-i="${i}"><canvas width="300" height="170" aria-hidden="true"></canvas><strong>${i + 1}. ${L.name}</strong><span>${S.RIGS[L.rig].name}</span>${r ? `<span class="kept">Carry on: ${r.drops.length} of ${r.of} done</span>` : ''}<span class="row"><span class="stars" role="img" aria-label="${b?.stars || 0} of 3 stars">${[1, 2, 3].map(n => star(n <= (b?.stars || 0))).join('')}</span>${b ? `<b>${mmss(b.time)}</b>` : ''}</span></button></li>`;
    }).join('');
    $('jobs').querySelectorAll('button').forEach(b => { b.onclick = () => { Sound.start(); begin(+b.dataset.i); }; plan(b.querySelector('canvas'), Levels[b.dataset.i]); });
  }
  function plan(c, L) { // small map on each card
    const x = c.getContext('2d'), k = Math.min(c.width / L.W, c.height / L.H);
    x.fillStyle = L.night ? '#23264a' : '#7d9b4e'; x.fillRect(0, 0, c.width, c.height); x.translate((c.width - L.W * k) / 2, (c.height - L.H * k) / 2); x.scale(k, k);
    x.fillStyle = L.night ? '#343862' : L.roads ? '#b8b1a2' : '#5b5f6b'; x.fillRect(0, 0, L.W, L.H);
    if (L.ship) { x.fillStyle = '#23748f'; const q = L.quay, d = L.deck || 48; x.fillRect(q, -99, 400, 300); x.fillStyle = '#f4f2ea'; x.beginPath(); for (const p of [[14, 13], [d + 24, 13], [d + 47, 32], [d + 24, 51], [14, 51]]) x.lineTo(q + p[0], p[1]); x.fill(); x.fillStyle = '#77838d'; x.fillRect(q + 16, 18, d, 28); x.fillRect(q - 1, 26, 18, 12); }
    x.fillStyle = L.night ? '#565b8a' : '#4d515d'; for (const r of [...(L.roads || []), ...(L.yards || [])]) x.fillRect(...r);
    for (const b of L.containers || []) { x.fillStyle = b[4]; x.fillRect(b[0], b[1], b[2], b[3]); }
    for (const b of L.buildings || []) { x.fillStyle = b[5]; x.fillRect(b[0], b[1], b[2], b[3]); }
    const put = (o, f) => { x.fillStyle = f; x.beginPath(); S.corners(o).forEach(p => x.lineTo(...p)); x.fill(); };
    for (const { bay: b } of [...(L.loads || [L]), ...(L.bot?.loads || [])]) put(S.obb(b.x, b.y, b.len / 2, b.wid / 2, b.a), '#ffcf33');
    const w = buildLevel(L, S); if (L.bot) makeHelper(S, { standing, remove }, L, w); w.parked.forEach(p => put(p.box, p.colour)); w.cones.forEach(q => put(S.obb(q.x, q.y, .5, .5), '#ff6a2b'));
    x.fillStyle = '#4d7436'; for (const [a, b, r] of L.trees || []) { x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); }
    S.bodies(S.spawn(L)).forEach((b, i) => put(b, i ? '#fff' : '#ff4a36'));
  }

  let last = '';
  function hud(force) {
    const t = g.t, kmh = Math.round(Math.abs(t.v) * 3.6), st = g.st, gear = t.v < -.05 || (g.inp?.throttle < 0 && t.v < .1) ? 'R' : t.v > .05 || g.inp?.throttle > 0 ? 'D' : 'N';
    const key = matchMedia('(pointer: coarse)').matches ? 'Tap Trailer' : 'Press T';
    let tip = '';
    if (g.jackT > 0) tip = 'Jackknifed. Pull forward to straighten.';
    else if (g.noteT > 0) tip = g.note;
    else if (st?.ok && g.L.drop && !t.loose) tip = Math.abs(t.v) > .12 ? 'In the bay. Stop here.' : `In the bay. ${key} to uncouple`;
    else if (st?.ok && g.L.drop && !S.clearOf(t)) tip = 'Pull forward, clear of the trailer';
    else if (t.loose && !st?.ok) {
      const d = Math.hypot(t.x - t.loose.x, t.y - t.loose.y);
      if (S.canCouple(t)) tip = `Lined up. ${key} to couple`; else if (d < 14) tip = 'Reverse under the trailer to the round marker';
    }
    else if (st?.ok) tip = g.inp?.throttle || Math.abs(t.v) > .12 ? (g.L.drop ? 'Clear of the trailer. Stop here.' : 'In the bay. Stop here.') : 'Hold it there';
    else if (st?.near && Math.abs(t.v) < 1.5) {
      const deg = Math.round(Math.abs(st.ang) * 57.3), L = g.L.bay;
      tip = deg > 40 ? (L.any ? '' : 'Reverse in, doors first') : deg > 6 ? `Straighten up, ${deg}° off` : Math.abs(st.v) > .4 ? 'Straight, but too far to one side' : st.u > 0 ? 'Nearly. A little further back' : 'Nearly. A little further forward';
      if (L.any && deg <= 6 && Math.abs(st.v) <= .4) tip = 'Nearly. Get the whole truck inside the lines';
    }
    const s = [kmh, gear, mmss(g.time), Math.round(g.dmg), tip].join('|'); if (s === last && !force) return; last = s;
    $('kmh').textContent = kmh; $('gear').textContent = gear; $('clock').textContent = mmss(g.time); $('par').textContent = `par ${mmss(g.L.par)}`; $('clock').classList.toggle('late', g.time > g.L.par);
    $('health').style.width = `${100 - g.dmg}%`; $('cond').textContent = `${Math.round(100 - g.dmg)}%`; $('tip').textContent = tip; $('tip').hidden = !tip; if (g.time > 6) $('brief').hidden = true;
  }
  const touchy = matchMedia('(pointer: coarse)'); // there the zoom buttons stand at the right edge
  function pointer(scale) { // arrow at the screen edge when the bay is out of view
    const el = $('arrow'), W = innerWidth, H = innerHeight, b = target(), x = (b.x - cam.x) * scale, y = (b.y - cam.y) * scale;
    const mx = W / 2 - (touchy.matches ? 80 : 46), my = H / 2 - 120, k = Math.max(Math.abs(x) / mx, Math.abs(y) / my); el.hidden = k < 1; if (k < 1) return;
    el.style.transform = `translate(${W / 2 + x / k}px,${H / 2 + y / k}px)`; el.firstElementChild.style.transform = `rotate(${Math.atan2(y, x)}rad)`;
    el.lastElementChild.textContent = `${Math.round(Math.hypot(b.x - g.t.x, b.y - g.t.y))} m`;
  }

  // ---- loop
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const demo = { L: Levels[6], world: buildLevel(Levels[6], S), t: S.makeTruck('long', 45, 32.500, 1.05), hold: 0, time: 0 }; demo.t.ta = 1.42; demo.t.steer = -.3;
  let prev = 0, acc = 0;
  function tick(now) {
    requestAnimationFrame(tick);
    const dt = Math.min(.05, (now - prev) / 1000 || 0); prev = now;
    const dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(innerWidth * dpr), H = Math.round(innerHeight * dpr);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    if (mode === 'menu') {
      if (!calm) demo.life = demo.time += dt; const z = H * .5 / 31; Sound.engine(0, 0, false);
      Render.frame(cv, demo, { x: 41 + (calm ? 0 : Math.sin(demo.time * .15) * 1.500), y: 23.5, z, fy: .25 }); return;
    }
    if (mode === 'play') {
      acc += dt; while (acc > 1 / 120 && mode === 'play') { acc -= 1 / 120; step(1 / 120); }
      moveCars(dt); if (g.bot && mode === 'play') moveBot(dt);
      effects(dt); hud();
    }
    const t = g.t, b = S.bodies(t).at(t.loose ? 0 : -1), long = S.RIGS[t.rig].trailer;
    const view = ((long ? 64 : 52) + Math.max(0, t.v) * 1.2) * (innerWidth < 600 ? .78 : 1), z = Math.max(W / view * .8, Math.min(W, H * 1.35) / view) * save.zoom;
    const bay = target(), pull = .4 * S.clamp((40 - Math.hypot(bay.x - b.x, bay.y - b.y)) / 20, 0, 1); // lean towards the bay when close
    const mx = (t.x + b.x) / 2 + Math.cos(t.a) * t.v * .7, my = (t.y + b.y) / 2 + Math.sin(t.a) * t.v * .7;
    const tx = mx + (bay.x - mx) * pull, ty = my + (bay.y - my) * pull, f = 1 - Math.exp(-dt * 3.2);
    cam.x += (tx - cam.x) * f; cam.y += (ty - cam.y) * f; cam.z += (z - cam.z) * (cam.z < 1 ? 1 : f);
    shake = Math.max(0, shake - dt * 2.5); const q = calm ? 0 : shake * .5;
    Render.frame(cv, g, { x: cam.x + (Math.random() - .5) * q, y: cam.y + (Math.random() - .5) * q, z: cam.z }); pointer(cam.z / dpr);
    Sound.engine(t.v, Math.abs(g.inp?.throttle || 0), mode === 'play', t.v < -.05);
  }

  // ---- controls
  const setMute = v => { save.mute = v; Sound.set(!v); store(); $('mute').textContent = v ? 'Sound off' : 'Sound on'; $('mute').setAttribute('aria-pressed', !v); };
  const setGuide = v => { save.guide = v; store(); $('guide').textContent = v ? 'Reversing lines on' : 'Reversing lines off'; $('guide').setAttribute('aria-pressed', v); };
  const zoomEnds = () => { $('zoomin').disabled = save.zoom >= 1.8; $('zoomout').disabled = save.zoom <= .55; };
  const zoom = k => { save.zoom = S.clamp(save.zoom * k, .55, 1.8); zoomEnds(); store(); };
  addEventListener('keydown', e => {
    Sound.start(); if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'KeyM' && !e.repeat) return setMute(!save.mute);
    if (mode === 'menu') return;
    if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) return pause(mode === 'play');
    if (e.code === 'KeyR' && !e.repeat) return begin(g.i);
    if (mode !== 'play') return;
    if (/^(Arrow|Space)/.test(e.code)) e.preventDefault();
    if (e.code === 'KeyH' && !e.repeat) horn(); if (e.code === 'KeyT' && !e.repeat) hitch(); if (e.code === 'KeyG' && !e.repeat) setGuide(!save.guide);
    if (e.key === '+' || e.key === '=') zoom(1.12); if (e.key === '-') zoom(1 / 1.12);
    keys.add(e.code);
  });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', () => { keys.clear(); touch.gas = touch.brake = 0; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
  cv.addEventListener('wheel', e => { e.preventDefault(); if (mode === 'play') zoom(e.deltaY < 0 ? 1.08 : 1 / 1.08); }, { passive: false });

  const hold = (el, k) => {
    el.addEventListener('pointerdown', e => { e.preventDefault(); Sound.start(); el.setPointerCapture(e.pointerId); touch[k] = 1; el.classList.add('down'); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, () => { touch[k] = 0; el.classList.remove('down'); });
  };
  hold($('gas'), 'gas'); hold($('brake'), 'brake');
  { // drag round the wheel to steer; it centres itself when released
    const w = $('wheel'); let from = null, turn = 0;
    const ang = e => { const r = w.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2); };
    const set = v => { turn = S.clamp(v, -2.2, 2.2); touch.steer = turn / 2.2; w.firstElementChild.style.transform = `rotate(${turn}rad)`; };
    w.addEventListener('pointerdown', e => { e.preventDefault(); Sound.start(); w.setPointerCapture(e.pointerId); from = ang(e); });
    w.addEventListener('pointermove', e => { if (from === null) return; const a = ang(e); set(turn + S.wrap(a - from)); from = a; });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) w.addEventListener(n, () => { from = null; set(0); });
  }
  $('zoomin').onclick = () => zoom(1.2); $('zoomout').onclick = () => zoom(1 / 1.2); zoomEnds();
  $('honk').onclick = horn; $('hitch').onclick = hitch; $('stop').onclick = () => pause(true); $('resume').onclick = () => pause(false);
  $('retry').onclick = $('again').onclick = () => begin(g.i); $('next').onclick = () => begin(g.i + 1);
  $('over').onclick = () => { // asks once more before throwing saved trailers away
    if ($('over').textContent !== 'Tap again to lose saved progress') { $('over').textContent = 'Tap again to lose saved progress'; return; }
    delete save.run[g.i]; store(); begin(g.i, true);
  };
  $('quit').onclick = $('list').onclick = menu; $('mute').onclick = () => { Sound.start(); setMute(!save.mute); }; $('guide').onclick = () => setGuide(!save.guide);

  // ---- start (keeps the current drive if the hosted page reloads itself)
  Render.init(cv); setMute(save.mute); setGuide(save.guide);
  const hot = window.claude?.hot;
  const boot = d => {
    menu();
    if (Levels[d?.i]) {
      begin(d.i, true, d.drops && Levels[d.i].loads ? { of: 0, ...d, t: Levels[d.i].start && {} } : null);
      if (!d.t.loose && g.L.loads) collect(g.L, g.world, g.load);
      Object.assign(g.t, d.t, { v: 0 }); Object.assign(g, { time: d.time, dmg: d.dmg, hits: d.hits, cones: d.cones, moved: true, noteT: 0 }); g.cars = makeCars(g.L, g.t); pause(true);
    }
    requestAnimationFrame(tick);
  };
  hot?.snapshot?.(() => g && mode !== 'done' ? { i: g.i, t: g.t, drops: g.drops, time: g.time, dmg: g.dmg, hits: g.hits, cones: g.cones, bot: g.bot?.n } : {});
  hot?.ready ? hot.ready(boot) : boot(hot?.data ?? {});
  window.game = { get state() { return { mode, g }; }, begin, step, moveCars, moveBot, hitch, keys }; // for tests and the console
}
