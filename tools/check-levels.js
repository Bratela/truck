// Proves each level can be finished: searches for a real drive from the start into the bay using the
// game's own physics, avoiding every solid object and cone. Usage: node tools/check-levels.js [level number [trailer number]]
const S = require('../js/sim.js'), { Levels, buildLevel, nextLoad, collect } = require('../js/levels.js');

class Heap { // smallest key first
  a = [];
  push(k, v) { const a = this.a; let i = a.push([k, v]) - 1; while (i) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() { const a = this.a, top = a[0], e = a.pop(); if (a.length) { a[0] = e; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= a.length) break; if (c + 1 < a.length && a[c + 1][0] < a[c][0]) c++; if (a[i][0] <= a[c][0]) break; [a[c], a[i]] = [a[i], a[c]]; i = c; } } return top[1]; }
}

// Jobs with a loose trailer are searched in two legs: tractor to trailer, then trailer to bay.
function solve(L, k = 0) {
  const world = buildLevel(L, S), sum = { metres: 0, shunts: 0 };
  let t = S.spawn(L);
  // Trailer k of a multi-trailer job: put the earlier ones in their bays, and start where the last drop left the tractor.
  for (let i = 0; i < k; i++) {
    collect(L, world, i);
    const { bay } = L.loads[i], q = S.RIGS[L.rig].trailer, off = (q.D + q.rear - q.front) / 2;
    t = { ...S.makeTruck(L.rig, bay.x + Math.cos(bay.a) * off, bay.y + Math.sin(bay.a) * off, bay.a) };
    S.uncouple(t); while (!S.clearOf(t)) S.roll(t, .1);
    L = nextLoad(S, L, world, t, i + 1);
  }
  collect(L, world, k);
  const add = r => { sum.metres += r.metres; sum.shunts += r.shunts; };
  if (t.loose) {
    const leg = search(L, world, t, S.canCouple, t.loose); if (leg.error) return { error: 'reaching the trailer: ' + leg.error };
    t = { ...leg.t }; S.couple(t); add(leg);
  }
  const r = search(L, world, t, q => S.parkState(q, L.bay).ok); if (r.error) return { error: 'reaching the bay: ' + r.error };
  add(r);
  if (L.drop) { const q = { ...r.t, steer: 0 }; S.uncouple(q); while (!S.clearOf(q)) { S.roll(q, .1); if (!r.free(q)) return { error: 'cannot pull clear after the drop' }; } }
  return sum;
}

function search(L, { solids, cones }, start, done, pin, limit = 1.2e6) {
  const obs = [...solids, ...cones.map(c => c.box)];
  // Obstacles near each 4 m cell. 9.5 covers the longest body's half diagonal (6.3) plus half a cell diagonal (2.9).
  const CELL = 4, cols = Math.ceil(L.W / CELL), near = Array.from({ length: cols * Math.ceil(L.H / CELL) }, (_, i) =>
    obs.filter(o => S.hit(o, S.obb((i % cols + .5) * CELL, (Math.floor(i / cols) + .5) * CELL, 9.5, 9.5))));
  const free = t => !S.hitsOwnTrailer(t) && (t.loose ? S.bodies(t).slice(0, 1) : S.bodies(t)).every(b => S.inWorld(b, L.W, L.H) && !near[Math.floor(b.y / CELL) * cols + Math.floor(b.x / CELL)].some(o => S.hit(b, o)));
  const hasTrailer = !!S.RIGS[L.rig].trailer, bay = L.bay;
  // Walking distance to a point in front of the bay, for a small disc.
  const dist = new Float64Array(L.W * L.H).fill(Infinity), h = new Heap();
  const open = (x, y) => { const b = S.obb(x + .5, y + .5, 1.2, 1.2); return !solids.some(o => S.hit(b, o)); };
  const g0 = [Math.floor((pin || bay).x), Math.floor((pin || bay).y)]; dist[g0[1] * L.W + g0[0]] = 0; h.push(0, g0);
  while (h.a.length) {
    const [x, y] = h.pop(), d = dist[y * L.W + x];
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) {
      const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= L.W || Y >= L.H) continue;
      const nd = d + Math.hypot(i, j); if (nd < dist[Y * L.W + X] && open(X, Y)) { dist[Y * L.W + X] = nd; h.push(nd, [X, Y]); }
    }
  }
  const est = t => {
    const b = pin ? t : S.bodies(t).at(-1), x = Math.floor(b.x), y = Math.floor(b.y), p = S.parkState(t, bay);
    const d = dist[S.clamp(y, 0, L.H - 1) * L.W + S.clamp(x, 0, L.W - 1)];
    // Facing the right way matters near the bay, and all the way for a ship's lanes: there is no room to turn inside.
    const w = !pin && L.quay && bay.x > L.quay ? 1.5 : 1 / (1 + Math.max(0, d - 12) / 8);
    if (pin) return d + w * 8 * Math.abs(S.wrap(t.a - pin.ta));
    return d + w * (8 * Math.abs(p.ang) + 3 * Math.min(6, Math.abs(p.v)) + 3 * Math.abs(S.wrap(t.a - t.ta)));
  };
  const q = v => Math.round(S.wrap(v) / (Math.PI / 24));
  const key = t => `${Math.round(t.x * 1.6)},${Math.round(t.y * 1.6)},${q(t.a)},${hasTrailer ? q(t.ta) : 0}`;
  if (!free(start)) return { error: 'start position overlaps something' };
  const heap = new Heap(), seen = new Set();
  heap.push(0, { t: start, g: 0, dir: 0, len: 0, turns: 0 });
  for (let n = 0; n < limit && heap.a.length; n++) {
    const cur = heap.pop(), k = key(cur.t); if (seen.has(k)) continue; seen.add(k);
    for (const dir of [1, -1]) for (const s of [-1, -.5, 0, .5, 1]) {
      const t = { ...cur.t, steer: s * S.MAX_STEER * .92 }; let ok = true;
      for (let i = 0; i < 5 && ok; i++) {
        S.roll(t, dir * .24);
        if (Math.abs(S.wrap(t.a - t.ta)) > S.JACKKNIFE || !free(t)) ok = false;
        else if (done(t)) return { t, free, metres: cur.len + 1.2, shunts: cur.turns, nodes: n };
      }
      if (!ok || seen.has(key(t))) continue;
      const turn = cur.dir && cur.dir !== dir ? 1 : 0, g = cur.g + 1.2 + turn * 4 + (dir < 0 ? .3 : 0);
      heap.push(g + 3 * est(t), { t, g, dir, len: cur.len + 1.2, turns: cur.turns + turn });
    }
  }
  return { error: heap.a.length ? 'search limit reached' : 'no route exists' };
}

const report = (i, k) => {
  const L = Levels[i], r = solve(L, k); if (r.error) process.exitCode = 1;
  const name = L.name + (L.loads ? `, trailer ${k + 1}` : '');
  console.log(`${String(i + 1).padStart(2)} ${name.padEnd(25)} ${r.error ? 'FAIL ' + r.error : `ok  ${r.metres.toFixed(0)} m, ${r.shunts} direction changes, par ${L.par}s`}`);
};
const [level, trailer] = process.argv.slice(2);
if (trailer) report(level - 1, trailer - 1);
else { // one process per level (or per trailer), a few at a time, biggest maps first
  const { spawn } = require('child_process');
  const todo = Levels.flatMap((L, i) => level && +level !== i + 1 ? [] : (L.loads || [0]).map((_, k) => [i + 1, k + 1, L.W * L.H])).sort((a, b) => b[2] - a[2]);
  const next = () => {
    if (!todo.length) return;
    const [i, k] = todo.shift();
    spawn(process.execPath, [__filename, i, k], { stdio: 'inherit' }).on('exit', c => { if (c !== 0) process.exitCode = 1; next(); });
  };
  for (let i = Math.max(1, Math.min(4, require('os').cpus().length - 1)); i--;) next();
}
