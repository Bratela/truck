// The helper: a second port tug that works lanes 5 to 7 on its own. No drawing, no DOM: also runs in Node.
// It always faces the quay wall (left), so every trip is a curve y(x). Bobtail, the curve is followed by the tug's
// rear axle. Towing, it is followed by the trailer's axle, and the tug's position and angle are worked out from it.
// That is exact in both directions, so the trailer never slides, forwards or in reverse.
const makeHelper = (S, { standing, remove }, L, world, done = 0) => {
  const { loads } = L.bot, first = loads.findIndex(d => d.phase === 'Load'), D = S.RIGS.tug.trailer.D;
  const TRACK = 35.5, FAR = 60; // its side of the ramp; how far away you must be before the quay changes
  const add = (p, extra) => { Object.assign(p, extra); world.parked.push(p); world.solids.push(p.box); };
  const wait = k => add(standing(S, 'tug', ...loads[k].from, loads[k].colour), { bot: k });
  const waiting = k => world.parked.find(p => p.bot === k), left = k => world.parked.find(p => p.botDone === k);
  const kingpin = k => [loads[k].bay.x - 5, loads[k].bay.y];

  loads.forEach((d, k) => {
    if (k < done) { if (d.phase === 'Load') add(standing(S, 'tug', ...kingpin(k), Math.PI, d.colour), { botDone: k }); }
    else if (k < Math.max(done, first) + 2) wait(k);
  });

  // y at x along nodes [[x, y], ...]: level at every node, smooth in between
  const at = (nodes, x) => {
    if (x <= nodes[0][0]) return nodes[0][1];
    for (let i = 1; i < nodes.length; i++) if (x < nodes[i][0]) {
      const [a, p] = nodes[i - 1], [b, q] = nodes[i], u = (x - a) / (b - a); return p + (q - p) * u * u * u * (10 - 15 * u + 6 * u * u);
    }
    return nodes.at(-1)[1];
  };
  const place = (seg, x) => {
    const e = .05, y = at(seg.nodes, x), up = at(seg.nodes, x + e), dn = at(seg.nodes, x - e), s = (up - dn) / 2 / e, bend = (up + dn - 2 * y) / e / e / (1 + s * s) ** 1.5;
    const ta = Math.PI + Math.atan(s);
    if (!seg.tow) return { x, y, a: ta, ta, bend: Math.abs(bend) };
    return { x: x + D * Math.cos(ta), y: y + D * Math.sin(ta), a: ta - Math.atan(D * bend), ta, bend: Math.abs(bend) };
  };
  const boxes = (p, tow) => S.bodies({ rig: 'tug', ...p, loose: null }).slice(0, tow ? 2 : 1);

  const bot = { n: done, total: loads.length, x: 60, y: TRACK, a: Math.PI, ta: Math.PI, steer: 0, v: 0, tow: null, back: 0, dir: 0, braking: false };
  let steps = [], seg = null, pos = 0, pause = 0, parked = false;

  function plan(k) {
    const go = (nodes, to, o) => steps.push({ nodes, to, ...o }), rest = t => steps.push({ rest: t });
    const { x, y } = bot;
    if (k >= loads.length) { go([[99, TRACK], [121, y]], 12); return; }
    const [px, py] = loads[k].from, [bx, by] = kingpin(k);
    if (loads[k].phase === 'Discharge') {
      const turn = (by + TRACK) / 2;
      go([...(x < 30 ? [[x, y], [19, TRACK]] : []), [99, TRACK], [121, py]], px); rest(1); steps.push({ couple: k }); rest(1);
      go([[45, by], [72, TRACK], [107, TRACK], [131, py]], bx + D, { tow: true, gate: () => !left(k - 2) }); rest(1); steps.push({ drop: k }); rest(1);
      go([[7, turn], [19, by]], 7);
    } else {
      if (x < 30) go([[x, y], [36, py]], px, { gate: () => waiting(k) });
      else { const ty = py > 45 ? 43 : 40; go([[20, ty], [42, TRACK], [99, TRACK], [121, y]], 20); go([[20, ty], [36, py]], px, { gate: () => waiting(k) }); }
      rest(1); steps.push({ couple: k }); rest(1);
      go([[px + D, py], [74, TRACK], [107, TRACK], [131, by]], bx + D, { tow: true }); rest(1); steps.push({ drop: k }); rest(1);
    }
  }

  // Trailers are fetched from and brought to the quay by road trucks, but only while you are too far away to see it.
  function quay(px, py) {
    const far = ([x, y]) => Math.hypot(x - px, y - py) > FAR, taken = bot.tow ? bot.n : bot.n - 1;
    for (const p of world.parked.filter(p => loads[p.botDone]?.phase === 'Discharge' && (p.botDone <= taken - 2 || taken >= first))) if (far([p.box.x, p.box.y])) remove(world, p);
    for (let k = Math.max(first, taken + 1); k <= taken + 2 && k < loads.length; k++) if (!waiting(k) && far(loads[k].from) && bot.x > 90) wait(k); // the helper has left the quay too
  }

  // others = your truck's boxes. The helper never drives into them.
  bot.step = (dt, others, px, py) => {
    quay(px, py); bot.braking = false;
    if (pause > 0) { pause -= dt; return; }
    if (!seg) {
      if (!steps.length) { if (parked) return; parked = bot.n >= loads.length; plan(bot.n); }
      const s = steps[0]; if (s.gate && !s.gate()) return;
      steps.shift(); if (s.rest) { pause = s.rest; return; }
      if (s.couple !== undefined) { const p = waiting(s.couple); remove(world, p); bot.tow = p.colour; return; }
      if (s.drop !== undefined) { add(standing(S, 'tug', bot.x, bot.y, bot.ta, bot.tow), { botDone: s.drop }); bot.tow = null; bot.ta = bot.a; bot.n++; return; }
      seg = s; pos = seg.from = seg.tow ? bot.x + D : bot.x; bot.v = 0;
    }
    const dir = Math.sign(seg.to - pos) || 1, hits = (x, grow) => boxes(place(seg, x), seg.tow).some(b => { const q = S.obb(b.x, b.y, b.hx + grow, b.hy + grow, b.a); return others.some(o => S.hit(o, q)); });
    let way = dir, room = Math.abs(seg.to - pos);
    if (bot.back > 0) { bot.back -= dt; way = -dir; room = Math.abs(pos - seg.from); }
    let free = 99; for (let d = 1; d <= 2.5 + bot.v * 1.6; d += 1) if (hits(pos + way * Math.min(d, room), .35)) { free = d - 1; break; }
    const now = place(seg, pos), top = way !== dir ? 2.5 : Math.min(seg.tow ? 6.5 : 9, 1.1 / Math.sqrt(now.bend + .015));
    const want = Math.min(top, Math.sqrt(3 * room) + .15, Math.sqrt(5 * Math.max(0, free - 1)));
    bot.braking = want < bot.v - .3; bot.v += S.clamp(want - bot.v, -7 * dt, 1.8 * dt);
    const next = pos + way * Math.min(room, bot.v * dt * Math.abs(Math.cos(now.ta)));
    if (hits(next, 0)) bot.v = 0;
    else {
      const p = place(seg, next), ds = Math.hypot(p.x - bot.x, p.y - bot.y) * -way; // forwards is towards smaller x
      if (Math.abs(ds) > .001) bot.steer = S.clamp(Math.atan(S.RIGS.tug.base * S.wrap(p.a - bot.a) / ds), -.7, .7);
      pos = next; bot.x = p.x; bot.y = p.y; bot.a = p.a; bot.ta = p.ta; bot.dir = way; bot.boxes = boxes(p, seg.tow);
    }
    if (way === dir && Math.abs(seg.to - pos) < 1e-6) { seg = null; bot.v = 0; bot.dir = 0; }
  };
  bot.boxes = boxes(bot, false);
  return bot;
};
if (typeof module !== 'undefined') module.exports = makeHelper;
