// Truck physics and collision. No drawing, no DOM: also runs in Node for tools/check-levels.js.
// Units are metres, seconds, radians. y grows downwards, heading 0 points right.
const Sim = (() => {
  // base = wheelbase, front/rear = overhang past the front/rear axle, D = kingpin to trailer axle
  const RIGS = {
    box:   { name: 'Box truck',          base: 4.6, front: 1.3, rear: 2.0, w: 2.5 },
    short: { name: 'Tractor, 9 m trailer',  base: 3.6, front: 1.3, rear: 0.8, w: 2.5, trailer: { D: 6.2, front: 1.0, rear: 2.2 } },
    long:  { name: 'Tractor, 12 m trailer', base: 3.6, front: 1.3, rear: 0.8, w: 2.5, trailer: { D: 8.2, front: 1.2, rear: 3.0 } },
    // Port tug (terminal tractor): short, turns tightly, and drives the same in both directions.
    tug:   { name: 'Port tug, 12 m trailer', base: 3.0, front: 1.1, rear: 0.8, w: 2.5, tug: true, trailer: { D: 8.2, front: 1.2, rear: 3.0 } },
  };
  const MAX_STEER = 0.64, STEER_RATE = 1.15, JACKKNIFE = 1.4;
  const FWD_MAX = 13, REV_MAX = 3.6, ACCEL = 2.6, BRAKE = 7, DRAG = 0.9;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

  const makeTruck = (rig, x, y, a) => ({ rig, x, y, a, ta: a, v: 0, steer: 0, jack: false, braking: false, loose: null });
  // loose = {x, y, ta}: where the trailer's kingpin stands while it is uncoupled, null while coupled.
  const spawn = L => { const t = makeTruck(L.rig, ...L.start); if (L.loose) t.loose = { x: L.loose[0], y: L.loose[1], ta: L.loose[2] }; return t; };

  // Move along the current steering by ds metres (negative = backwards).
  function roll(t, ds) {
    const r = RIGS[t.rig], tows = r.trailer && !t.loose;
    const am = t.a + ds * Math.tan(t.steer) / r.base / 2;
    const ta = tows ? t.ta + ds * Math.sin(t.a - t.ta) / r.trailer.D : 0;
    t.x += ds * Math.cos(am);
    t.y += ds * Math.sin(am);
    t.a += ds * Math.tan(t.steer) / r.base;
    t.ta = tows ? ta : t.a;
  }

  function control(t, inp, dt) {
    const max = MAX_STEER / (1 + Math.max(0, Math.abs(t.v) - 3) * 0.14);
    t.steer += clamp(inp.steer * max - t.steer, -STEER_RATE * dt, STEER_RATE * dt);
    const g = inp.throttle, s = Math.sign(t.v);
    t.braking = inp.hand || (g < 0 && t.v > 0.1) || (g > 0 && t.v < -0.1);
    if (t.braking) t.v -= s * Math.min(Math.abs(t.v), BRAKE * (inp.hand ? 1.3 : Math.abs(g)) * dt);
    else if (g > 0) t.v = Math.min(FWD_MAX, t.v + ACCEL * g * (1 - t.v / (FWD_MAX * 1.15)) * dt);
    else if (g < 0 && RIGS[t.rig].tug) t.v = Math.max(-FWD_MAX, t.v + ACCEL * g * (1 + t.v / (FWD_MAX * 1.15)) * dt);
    else if (g < 0) t.v = Math.max(-REV_MAX, t.v + ACCEL * 0.7 * g * dt);
    else t.v -= s * Math.min(Math.abs(t.v), DRAG * dt);
  }

  // Oriented boxes: centre, half length, half width, angle.
  const obb = (x, y, hx, hy, a = 0) => {
    const c = Math.cos(a), s = Math.sin(a);
    return { x, y, hx, hy, a, c, s, r: Math.hypot(hx, hy) };
  };
  const rect = (x, y, w, h) => obb(x + w / 2, y + h / 2, w / 2, h / 2);
  const corners = b => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([i, j]) =>
    [b.x + i * b.hx * b.c - j * b.hy * b.s, b.y + i * b.hx * b.s + j * b.hy * b.c]);

  function hit(p, q) {
    const dx = q.x - p.x, dy = q.y - p.y;
    if (dx * dx + dy * dy > (p.r + q.r) ** 2) return false;
    const c = Math.abs(p.c * q.c + p.s * q.s), s = Math.abs(p.c * q.s - p.s * q.c);
    return Math.abs(dx * p.c + dy * p.s) < p.hx + q.hx * c + q.hy * s
        && Math.abs(dy * p.c - dx * p.s) < p.hy + q.hx * s + q.hy * c
        && Math.abs(dx * q.c + dy * q.s) < q.hx + p.hx * c + p.hy * s
        && Math.abs(dy * q.c - dx * q.s) < q.hy + p.hx * s + p.hy * c;
  }

  const along = (x, y, a, from, to, w) =>
    obb(x + Math.cos(a) * (from + to) / 2, y + Math.sin(a) * (from + to) / 2, (to - from) / 2, w / 2, a);

  // Collision boxes. The last one is the part that has to sit in the bay.
  function bodies(t) {
    const r = RIGS[t.rig], out = [along(t.x, t.y, t.a, -r.rear, r.base + r.front, r.w)];
    const p = t.loose || t;
    if (r.trailer) out.push(along(p.x, p.y, p.ta, -r.trailer.D - r.trailer.rear, r.trailer.front, r.w));
    return out;
  }

  // The tractor's frame fits under the front of a loose trailer, up to its landing legs. The cab does not.
  const LEGS = 1.5;
  function hitsOwnTrailer(t) {
    if (!t.loose) return false;
    const r = RIGS[t.rig], q = r.trailer, p = t.loose, nose = r.base + r.front;
    return hit(along(t.x, t.y, t.a, -r.rear, 2.3, r.w), along(p.x, p.y, p.ta, -q.D - q.rear, -LEGS, r.w))
        || hit(along(t.x, t.y, t.a, 2.3, nose, r.w), along(p.x, p.y, p.ta, -q.D - q.rear, q.front, r.w));
  }
  const canCouple = t => !!t.loose && Math.abs(t.v) < 0.5 && Math.hypot(t.x - t.loose.x, t.y - t.loose.y) < 0.6 && Math.abs(wrap(t.a - t.loose.ta)) < 0.8;
  function couple(t) { // the trailer's wheels stay put and its nose swings onto the hitch
    const p = t.loose, D = RIGS[t.rig].trailer.D;
    t.ta = Math.atan2(t.y - p.y + D * Math.sin(p.ta), t.x - p.x + D * Math.cos(p.ta)); t.loose = null;
  }
  const uncouple = t => { t.loose = { x: t.x, y: t.y, ta: t.ta }; t.ta = t.a; };
  function clearOf(t) { // tractor has pulled away from the dropped trailer
    if (!t.loose) return false;
    const [cab, tr] = bodies(t); return !hit(cab, obb(tr.x, tr.y, tr.hx + 1, tr.hy + 1, tr.a));
  }

  const inWorld = (b, W, H) => corners(b).every(([x, y]) => x > 0 && y > 0 && x < W && y < H);

  // How well the load sits in the bay: ok, angle error, and offsets in the bay's own frame.
  function parkState(t, bay) {
    const b = bodies(t).at(-1), c = Math.cos(bay.a), s = Math.sin(bay.a);
    const loc = (x, y) => [(x - bay.x) * c + (y - bay.y) * s, (y - bay.y) * c - (x - bay.x) * s];
    let ang = wrap(b.a - bay.a);
    if (bay.any && Math.abs(ang) > Math.PI / 2) ang = wrap(ang + Math.PI);
    const out = corners(b).map(([x, y]) => loc(x, y))
      .filter(([u, v]) => Math.abs(u) > bay.len / 2 || Math.abs(v) > bay.wid / 2).length;
    const [u, v] = loc(b.x, b.y);
    return { ok: out === 0 && Math.abs(ang) < 0.12, out, ang, u, v, near: Math.hypot(u, v) < bay.len * 0.8 };
  }

  return { RIGS, MAX_STEER, JACKKNIFE, clamp, wrap, makeTruck, spawn, hitsOwnTrailer, canCouple, couple, uncouple, clearOf, roll, control, obb, rect, corners, hit, bodies, inWorld, parkState };
})();
if (typeof module !== 'undefined') module.exports = Sim;
