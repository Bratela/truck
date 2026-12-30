// Every job in the game. To add one, copy an entry and run: node tools/check-levels.js
// Coordinates are metres from the top left corner. UP/DOWN/RIGHT/LEFT are headings.
//   buildings [x, y, w, h, height, colour, sign?]    walls [x, y, w, h]    cones [x, y]    trees [x, y, radius]
//   parked    [kind, centreX, centreY, heading, colour]    kind: car, box, short, long
//   bay       centre, length, width, a = heading of the parked truck, any = nose-in also counts
//   loose     [x, y, heading] of the trailer's kingpin: the tractor starts uncoupled and has to fetch it
//   drop      true = the job ends with the trailer uncoupled in the bay and the tractor clear of it
//   loads     several trailers to deliver in turn: { from: [x, y, heading] of the kingpin, bay, colour }
//   bot       { loads } for the helper tug, which works alongside you (helper.js)
//   collect   n = road trucks fetch a delivered trailer once n newer ones are due, which frees its bay
//   supply    n = only the next n trailers of the 'Load' phase stand on the quay, more arrive as they are taken
//   containers [x, y, w, h, colour, height]    solids [x, y, w, h] block the way but are not drawn
//   quay, ship  port maps: the quay ends at x = quay and the sea begins; ship names the vessel (drawn in render.js)
//   deck      length of the ship's cargo deck, 48 if left out; narrowBow = lanes 1 and 7 are one trailer shorter
//   traffic   loop: corner points driven in order, n = number of cars
const Levels = (() => {
  const UP = -Math.PI / 2, DOWN = Math.PI / 2, RIGHT = 0, LEFT = Math.PI;
  const RED = '#d8402f', BLUE = '#2f6fc4', WHITE = '#eceae4', YEL = '#f0b429', TEAL = '#2d8f8b', BRICK = '#b5654a', SAND = '#d8c3a0', SLATE = '#6b7486';
  // Trailers in these colours are open and show their load (see GOODS in render.js). SLATE carries pipes and BRICK timber.
  const BAGS = '#8a6f4d', SCRAP = '#7a4a35', COILS = '#4f6d8a', BRICKS = '#a8553c', CRATES = '#5f7d4f', GRAVEL = '#c2a14a';
  const paint = (x0, y, n, step, len, wid, a) => Array.from({ length: n }, (_, i) => ({ x: x0 + i * step, y, len, wid, a }));

  // The big ship: 7 lanes, 8 places each counted from the bow. Lanes 1 and 7 start at place 2 because the bow narrows.
  const COLOURS = [WHITE, SCRAP, YEL, BAGS, RED, SLATE, BRICK, TEAL, COILS, BLUE, CRATES, GRAVEL, BRICKS];
  const laneY = lane => 16 + lane * 4, placeX = place => 221 - 13 * (place - 1); // centre of the trailer
  const aboard = [1, 2, 6, 7].flatMap(lane => Array.from({ length: lane === 1 || lane === 7 ? 7 : 8 }, (_, i) => ({ lane, place: 8 - i, colour: COLOURS[(lane * 5 + i * 3) % 13] })));
  const OFF = [2, 6, 1, 7], ON = [4, 3, 5]; // lanes to discharge (stern trailer of each), then lanes to load (place 1)
  const goesOff = c => c.place === 8 && OFF.includes(c.lane);

  // Ship jobs are shared: you work lanes 1 to 4, the helper tug (helper.js) lanes 5 to 7. Each side has its own places on the quay.
  // `order` is the lane of every trailer in the combined list. Saved games rely on it, so only add to its end.
  const TINT = [BAGS, YEL, SCRAP, WHITE, BRICK, TEAL, COILS, CRATES, RED, SLATE, GRAVEL, BLUE, BRICKS];
  const QUAY = { you: { bays: [16, 21.2], from: [[60, 50, UP], [66, 50, UP], [72, 50, UP]] }, bot: { bays: [26.4, 31.6], from: [[38, 42, LEFT], [38, 47, LEFT]] } };
  const share = list => {
    const side = (mine, q) => {
      let off = 0, on = 0; const mix = mine ? 0 : 6;
      return list.filter(c => mine === c.lane < 5).map(c => c.off
        ? { phase: 'Discharge', from: [placeX(c.place) - 5, laneY(c.lane), LEFT], colour: c.colour, bay: { x: 26, y: q.bays[off++ % 2], len: 14.4, wid: 4.2, a: LEFT } }
        : { phase: 'Load', from: q.from[on % q.from.length], colour: TINT[(on++ + mix) % 13], bay: { x: placeX(c.place) - .2, y: laneY(c.lane), len: 14.4, wid: 3.9, a: LEFT } });
    };
    return { loads: side(true, QUAY.you), bot: { loads: side(false, QUAY.bot) }, order: list.map(c => c.lane) };
  };
  const offAt = place => OFF.map(lane => aboard.find(c => c.lane === lane && c.place === place)).filter(Boolean).map(c => ({ ...c, off: true }));

  const levels = [
    {
      name: 'First shift', rig: 'box', par: 30, W: 62, H: 42,
      brief: 'Drive the box truck across the yard and park in the marked bay.',
      start: [9, 32, RIGHT], bay: { x: 45, y: 9, len: 10, wid: 4.2, a: UP, any: true },
      paint: paint(27, 9, 7, 4.5, 10, 4.2, UP),
      buildings: [[8, 6, 14, 12, 6, BRICK, 'OFFICE']], walls: [[24, 25, 18, 1]],
      parked: [['box', 31.5, 9, UP, BLUE], ['box', 36, 9, DOWN, WHITE], ['box', 54, 9, UP, TEAL], ['car', 51, 37, RIGHT, YEL], ['car', 44, 37, RIGHT, WHITE]],
      trees: [[4, 4, 2.6], [58, 26, 2.4], [25, 38, 2.2]],
    },
    {
      name: 'Dock four', rig: 'box', par: 40, W: 56, H: 42,
      brief: 'Reverse up to the warehouse. The doors are at the back, so nose-in does not count.',
      start: [8, 32, RIGHT], bay: { x: 30, y: 15.2, len: 9.6, wid: 4, a: DOWN },
      paint: paint(15, 15.2, 7, 5, 9.6, 4, DOWN),
      buildings: [[6, 0, 46, 10, 9, SAND, 'NORTHSIDE COLD STORE']],
      parked: [['box', 25, 14.4, DOWN, WHITE], ['box', 35, 14.6, DOWN, BLUE], ['box', 45, 14.4, DOWN, YEL]],
      cones: [[39, 27], [41, 27], [43, 27]], trees: [[4, 38, 2.4], [52, 38, 2.6]],
    },
    {
      name: 'Kerbside', rig: 'box', par: 55, W: 96, H: 34,
      brief: 'Weave through the cones, then parallel park between the two trucks.',
      start: [6, 11, RIGHT], bay: { x: 78, y: 28.2, len: 13, wid: 4, a: RIGHT },
      paint: [],
      buildings: [[56, 0, 34, 8, 7, TEAL, 'TILE WORKS']], walls: [[52, 31, 44, 1]],
      parked: [['box', 65.5, 28.3, RIGHT, WHITE], ['box', 90.4, 28.3, RIGHT, RED]],
      cones: [[20, 9], [20, 11], [20, 13], [20, 15], [32, 14], [32, 16], [32, 18], [32, 20], [32, 22], [44, 9], [44, 11], [44, 13], [44, 15]],
      trees: [[8, 29, 3], [22, 30, 2.4], [38, 30, 2.8], [40, 4, 2]],
    },
    {
      name: 'Coupled up', rig: 'short', par: 65, W: 104, H: 62,
      brief: 'Your first trailer. It cuts the corner, so swing wide, then stop in the pull-through bay.',
      start: [20, 53, RIGHT], bay: { x: 34, y: 9, len: 13, wid: 4.4, a: LEFT, any: true },
      paint: [{ x: 34, y: 15, len: 13, wid: 4.4, a: LEFT }],
      buildings: [[24, 23, 28, 20, 8, BRICK, 'PAPER MILL'], [54, 23, 24, 20, 6, SLATE]],
      walls: [[26, 5.4, 16, 0.6], [0, 33, 24, 1]],
      parked: [['short', 34, 15, LEFT, SLATE], ['car', 100, 10, DOWN, RED], ['car', 100, 16, DOWN, WHITE], ['car', 6, 26, UP, YEL]],
      cones: [[88, 40], [88, 36], [88, 32], [88, 28]], trees: [[98, 56, 3], [5, 5, 2.6], [5, 57, 2.4]],
    },
    {
      name: 'Straight back', rig: 'short', par: 55, W: 70, H: 58,
      brief: 'Back the trailer onto the dock. Steer left and the trailer goes right.',
      start: [40, 36, DOWN], bay: { x: 34, y: 15.8, len: 11.2, wid: 4.4, a: DOWN },
      paint: paint(18, 15.8, 7, 5.35, 11.2, 4.2, DOWN).filter((_, i) => i !== 3),
      buildings: [[8, 0, 54, 10, 9, SAND, 'HARBOUR FOODS']],
      parked: [['short', 28.6, 15.2, DOWN, WHITE], ['short', 39.4, 15.2, DOWN, RED], ['short', 50.1, 15.2, DOWN, BAGS]],
      trees: [[5, 52, 3], [65, 52, 2.6], [65, 5, 2.2]],
    },
    {
      name: 'Town delivery', rig: 'short', par: 120, W: 150, H: 110,
      brief: 'Go round the block with the traffic and back into the supermarket. Sound the horn if a car boxes you in.',
      start: [23, 70, UP], bay: { x: 103, y: 48.8, len: 11.2, wid: 4.6, a: DOWN },
      paint: [{ x: 97.5, y: 48.8, len: 11.2, wid: 4.2, a: DOWN }, { x: 108.5, y: 48.8, len: 11.2, wid: 4.2, a: DOWN }],
      ground: 'town', roads: [[14, 14, 12, 82], [124, 14, 12, 82], [14, 14, 122, 12], [14, 84, 122, 12], [69, 14, 12, 82]],
      yards: [[88, 43, 31, 41]],
      buildings: [[85, 29, 36, 14, 8, WHITE, 'SUPERMARKET'], [29, 29, 17, 20, 10, BRICK, 'BAKERY'], [49, 29, 17, 14, 7, SAND], [29, 62, 22, 19, 9, SLATE, 'LIBRARY'], [54, 66, 12, 15, 12, TEAL],
        [30, 0, 24, 11, 8, TEAL], [62, 0, 26, 11, 11, BRICK, 'HOTEL'], [98, 0, 20, 11, 7, SAND], [0, 34, 11, 22, 9, SAND], [0, 64, 11, 18, 7, BRICK], [139, 30, 11, 26, 10, SLATE], [139, 66, 11, 14, 7, WHITE],
        [28, 99, 30, 11, 8, SAND, 'POST OFFICE'], [70, 99, 18, 11, 10, SLATE], [100, 99, 22, 11, 7, BRICK]],
      parked: [['short', 97.5, 48.2, DOWN, YEL], ['car', 116, 76, UP, RED], ['car', 116, 70, UP, BLUE]],
      trees: [[36, 55.5, 2.8], [48, 54, 3.2], [60, 50, 2.8], [60, 58, 2.4], [7, 7, 3], [143, 7, 3], [7, 103, 3], [143, 103, 3], [7, 25, 2.2], [121.5, 58, 1.8], [121.5, 66, 1.8]],
      traffic: [{ loop: [[17, 17], [17, 93], [133, 93], [133, 17]], n: 5 }, { loop: [[23, 23], [72, 23], [72, 87], [23, 87]], n: 2 }, { loop: [[78, 87], [78, 23], [127, 23], [127, 87]], n: 2 }],
    },
    {
      name: 'Alley dock', rig: 'long', par: 80, W: 84, H: 52,
      brief: 'The long trailer, a gap between two others, and a ninety degree turn in reverse.',
      start: [18, 38, RIGHT], bay: { x: 42, y: 15.4, len: 14.2, wid: 4.4, a: DOWN },
      paint: paint(20.6, 15.4, 9, 5.35, 14.2, 4.2, DOWN).filter((_, i) => i !== 4),
      buildings: [[8, 0, 68, 8, 9, SLATE, 'CENTRAL FREIGHT']],
      parked: [['long', 25.95, 14.8, DOWN, WHITE], ['long', 36.65, 14.8, DOWN, BLUE], ['long', 47.35, 14.8, DOWN, CRATES], ['long', 58, 14.8, DOWN, TEAL]],
      walls: [[70, 28, 1, 14]], trees: [[4, 4, 2.4], [79, 47, 2.8], [80, 12, 2.4]],
    },
    {
      name: 'Night freight', rig: 'long', par: 120, W: 170, H: 120, night: true,
      brief: 'After dark, through traffic, and dock across a live road. The cars will wait for you.',
      start: [23, 88, UP], bay: { x: 88, y: 41.4, len: 14.2, wid: 4.6, a: DOWN },
      paint: [{ x: 82, y: 41.4, len: 14.2, wid: 4.2, a: DOWN }, { x: 94, y: 41.4, len: 14.2, wid: 4.2, a: DOWN }],
      ground: 'town', roads: [[14, 14, 12, 92], [144, 14, 12, 92], [14, 14, 142, 12], [14, 94, 142, 12], [14, 54, 142, 12]],
      yards: [[70, 34, 38, 20]],
      buildings: [[70, 28.5, 38, 5.5, 9, SAND, 'NIGHT MAIL'], [29, 29, 34, 21, 9, SLATE], [113, 29, 28, 21, 10, BRICK, 'PRINT HOUSE'],
        [29, 70, 26, 21, 8, BRICK, 'GARAGE'], [62, 70, 34, 21, 11, TEAL, 'THEATRE'], [104, 70, 36, 21, 8, SLATE],
        [30, 0, 40, 11, 8, SAND], [84, 0, 40, 11, 10, SLATE], [0, 34, 11, 40, 9, BRICK], [159, 30, 11, 50, 9, SAND], [34, 109, 40, 11, 8, TEAL], [90, 109, 40, 11, 9, BRICK]],
      parked: [['long', 82, 40.8, DOWN, WHITE], ['car', 104, 40, DOWN, BLUE], ['car', 73, 40, DOWN, RED]],
      lamps: [[28, 52], [56, 52], [68, 52], [110, 52], [142, 52], [42, 68], [80, 68], [120, 68], [12, 80], [12, 40], [28, 86], [158, 60], [60, 12], [110, 12], [60, 108], [110, 108]],
      trees: [[7, 7, 3], [163, 7, 3], [7, 113, 3], [163, 113, 3], [7, 85, 2.4], [163, 90, 2.6]],
      traffic: [{ loop: [[17, 17], [17, 103], [153, 103], [153, 17]], n: 5 }, { loop: [[23, 63], [147, 63], [147, 97], [23, 97]], n: 3 }, { loop: [[23, 23], [147, 23], [147, 57], [23, 57]], n: 3 }],
    },
    {
      name: 'Hook up', rig: 'short', par: 110, W: 84, H: 56,
      brief: 'Back the tractor under the waiting trailer, couple it, then move it to the yellow bay.',
      start: [12, 44, RIGHT], loose: [62.1, 18.8, DOWN], bay: { x: 30, y: 15.8, len: 11.2, wid: 4.4, a: DOWN },
      paint: paint(19.3, 15.8, 10, 5.35, 11.2, 4.2, DOWN).filter((_, i) => i !== 2),
      buildings: [[8, 0, 68, 10, 9, BRICK, 'EASTGATE PARCELS']],
      parked: [['short', 24.65, 15.2, DOWN, BLUE], ['short', 35.35, 15.2, DOWN, YEL], ['short', 56.75, 15.2, DOWN, BRICKS]],
      trees: [[5, 51, 2.6], [79, 51, 3], [80, 5, 2.4]],
    },
    {
      name: 'Drop and go', rig: 'long', par: 130, W: 100, H: 60, drop: true,
      brief: 'Fetch the long trailer, dock it, uncouple, and pull the tractor clear.',
      start: [14, 48, RIGHT], loose: [78, 40, LEFT], bay: { x: 38, y: 15.4, len: 14.2, wid: 4.4, a: DOWN },
      paint: paint(16.6, 15.4, 12, 5.35, 14.2, 4.2, DOWN).filter((_, i) => i !== 4),
      buildings: [[10, 0, 74, 8, 9, TEAL, 'RIVERSIDE DEPOT']],
      parked: [['long', 21.95, 14.8, DOWN, WHITE], ['long', 32.65, 14.8, DOWN, RED], ['long', 43.35, 14.8, DOWN, BLUE], ['long', 54.05, 14.8, DOWN, COILS]],
      trees: [[5, 5, 2.6], [94, 54, 3], [93, 8, 2.8]],
    },
    {
      name: 'Ro-ro loading', rig: 'tug', par: 420, W: 152, H: 64, quay: 56, ship: 'MERIDIAN SEAWAYS',
      brief: 'Reverse three trailers up the ramp into their lanes and uncouple. The tug driver faces backwards in reverse, so steering swaps too.',
      start: [30, 20, LEFT],
      loads: [
        { from: [24, 50, UP], colour: SCRAP, bay: { x: 112.4, y: 28, len: 14.4, wid: 3.9, a: LEFT } },
        { from: [18, 50, UP], colour: TEAL, bay: { x: 112.4, y: 36, len: 14.4, wid: 3.9, a: LEFT } },
        { from: [12, 50, UP], colour: BRICK, bay: { x: 112.4, y: 32, len: 14.4, wid: 3.9, a: LEFT } },
      ],
      paint: paint(12, 55, 3, 6, 14, 4.2, UP),
      buildings: [[3, 0, 34, 9, 9, SAND, 'TERMINAL 3']],
      containers: [[34, 58, 12, 2.5, RED, 5], [34, 55, 12, 2.5, BLUE, 2.6], [40, 2, 12, 2.5, YEL, 5], [40, 5, 12, 2.5, TEAL, 2.6]],
      parked: [['long', 113, 20, LEFT, BLUE], ['long', 113, 24, LEFT, BAGS], ['long', 113, 40, LEFT, COILS], ['long', 113, 44, LEFT, RED],
        ['car', 101, 19.6, LEFT, WHITE], ['car', 95.5, 19.6, LEFT, TEAL], ['car', 101, 44.4, LEFT, SLATE], ['car', 95.5, 44.4, LEFT, YEL], ['car', 4, 14, DOWN, WHITE]],
      solids: [[56, 0, 16, 26], [56, 38, 16, 26], [72, 0, 48, 18], [72, 46, 48, 18], [120, 0, 32, 64]],
    },
    {
      name: 'Turnaround', rig: 'tug', par: 600, W: 260, H: 64, quay: 80, ship: 'BALTIC TERN', deck: 132, narrowBow: true,
      brief: 'You work lanes 1 to 4: two trailers off, then two on, right up at the bow. The blue helper tug does lanes 5 to 7.',
      start: [60, 27, LEFT],
      ...share([...offAt(8), ...ON.map(lane => ({ lane, place: 1 }))]),
      paint: [...paint(60, 55, 3, 6, 14, 4.2, UP), ...[42, 47].map(y => ({ x: 43, y, len: 14, wid: 4.2, a: LEFT })), ...OFF.map((_, i) => ({ x: 26, y: 16 + i * 5.2, len: 14.4, wid: 4.2, a: LEFT }))],
      buildings: [[3, 0, 44, 9, 9, BRICK, 'TERMINAL 5']],
      containers: [[4, 58, 12, 2.5, BLUE, 5], [4, 55, 12, 2.5, RED, 2.6], [18, 58, 12, 2.5, TEAL, 5], [64, 2, 12, 2.5, YEL, 5], [64, 5, 12, 2.5, BLUE, 2.6]],
      parked: [...aboard.filter(c => !goesOff(c)).map(c => ['tug', placeX(c.place), laneY(c.lane), LEFT, c.colour]), ['car', 4, 46, UP, WHITE], ['car', 7.500, 46, UP, RED]],
      solids: [[80, 0, 16, 26], [80, 38, 16, 26], [96, 0, 132, 18], [96, 46, 132, 18], [228, 0, 32, 64], [214.8, 18, 13.2, 4], [214.8, 42, 13.2, 4]],
    },
  ];
  // The same ship, emptied and filled again. Off: stern first, inner lanes before outer ones. On: bow first, middle lane last.
  const turn = levels.at(-1);
  levels.push({
    ...turn, name: 'Full turnaround', par: 8100, collect: 2, supply: 3,
    brief: 'Empty the ship, then fill it. You work lanes 1 to 4, the blue helper tug lanes 5 to 7. Progress is saved after every trailer.',
    ...share([
      ...[8, 7, 6, 5, 4, 3, 2, 1].flatMap(offAt),
      ...[1, 2, 3, 4, 5, 6, 7, 8].flatMap(place => (place === 1 ? [...ON, 2, 6] : [1, 7, 2, 6, 3, 5, 4]).map(lane => ({ lane, place }))),
    ]),
    parked: turn.parked.filter(p => p[0] === 'car'),
  });
  for (const L of levels) if (L.loads) Object.assign(L, { loose: L.loads[0].from, bay: L.loads[0].bay, drop: true });
  return levels;
})();

// A trailer on its own, given where its kingpin is.
const standing = (S, kind, x, y, a, colour) => {
  const q = S.RIGS[kind].trailer, half = (q.front + q.D + q.rear) / 2, off = q.front - half;
  return { kind, colour, box: S.obb(x + Math.cos(a) * off, y + Math.sin(a) * off, half, S.RIGS[kind].w / 2, a) };
};

const remove = (world, p) => { world.parked = world.parked.filter(q => q !== p); world.solids = world.solids.filter(b => b !== p.box); };

// The dropped trailer becomes part of the scenery and load i becomes the one to fetch. Returns the level with its new bay.
const nextLoad = (S, L, world, t, i) => {
  const left = { ...standing(S, L.rig, t.loose.x, t.loose.y, t.loose.ta, L.loads[i - 1].colour), done: i - 1 }, wait = world.parked.find(p => p.load === i);
  remove(world, wait); world.parked.push(left); world.solids.push(left.box);
  if (L.loads[i - 1].phase === 'Load') { // the tractor is aboard, so the quay can change out of sight
    const add = p => { world.parked.push(p); world.solids.push(p.box); }, j = i + L.supply - 1, d = L.loads[j];
    if (d) add({ ...standing(S, L.rig, ...d.from, d.colour), load: j }); // j is NaN without supply
    if (L.collect) world.parked.filter(p => L.loads[p.done]?.phase === 'Discharge').forEach(p => remove(world, p));
  }
  const [x, y, ta] = L.loads[i].from; t.loose = { x, y, ta };
  return { ...L, bay: L.loads[i].bay };
};

// Called when trailer i is coupled, far from the quay: the trailer that stood in its bay has been collected.
const collect = (L, world, i) => {
  const gone = L.collect && L.loads[i].phase === 'Discharge' && world.parked.find(p => p.done === i - L.collect);
  if (gone) remove(world, gone);
};

// Turns a level into collision boxes. `cones` are separate because they get knocked over, not hit.
const buildLevel = (L, S) => {
  const size = k => {
    if (k === 'car') return [4.4, 1.9];
    const r = S.RIGS[k], t = r.trailer;
    return [t ? t.front + t.D + t.rear : r.rear + r.base + r.front, r.w];
  };
  const parked = (L.parked || []).map(([kind, x, y, a, colour]) => {
    const [l, w] = size(kind);
    return { kind, colour, box: S.obb(x, y, l / 2, w / 2, a) };
  });
  // Trailers waiting for their turn stand in the way like any other parked vehicle.
  const first = (L.loads || []).findIndex(d => d.phase === 'Load');
  (L.loads || []).forEach((d, i) => { if (i && !(L.supply && i >= first + L.supply)) parked.push({ ...standing(S, L.rig, ...d.from, d.colour), load: i }); });
  const solids = [
    ...(L.solids || []).map(b => S.rect(...b)),
    ...(L.containers || []).map(b => S.rect(b[0], b[1], b[2], b[3])),
    ...(L.buildings || []).map(b => S.rect(b[0], b[1], b[2], b[3])),
    ...(L.walls || []).map(b => S.rect(...b)),
    ...(L.trees || []).map(([x, y]) => S.obb(x, y, 0.45, 0.45)),
    ...parked.map(p => p.box),
  ];
  return { parked, solids, cones: (L.cones || []).map(([x, y]) => ({ x, y, box: S.obb(x, y, 0.25, 0.25), hit: 0, vx: 0, vy: 0, a: 0 })) };
};
if (typeof module !== 'undefined') module.exports = { Levels, buildLevel, nextLoad, collect, standing, remove };
