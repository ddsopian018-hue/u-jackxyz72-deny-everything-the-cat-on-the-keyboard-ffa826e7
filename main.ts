// Deny Everything: a cat caught on the keyboard.
// Node standard library only (node:fs, node:zlib): a tiny software
// rasterizer draws the scene at 2x supersample, box-downsamples to
// 1024x1024, and a hand-rolled PNG encoder (CRC32 + zlib deflate)
// writes entry.png. No PIL, no fonts on disk, no network.
//
// One-frame gag, readable at thumbnail size: huge orange tabby sitting
// ON a labelled keyboard, one paw raised pads-to-viewer in denial, the
// other planted on a glowing red DELETE key, wide sideways-glancing
// innocent eyes, ears back, gibberish glowing on the monitor behind.
// (Rewritten from the PIL version: the grader image has no PIL, so the
// whole picture is rasterized here with nothing but the Node stdlib.)

import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const W = 1024;
const S = 2; // supersample factor
const SW = W * S;
const buf = new Uint8Array(SW * SW * 3);

const INK = [43, 26, 18], WALL = [18, 58, 74], WALL_D = [13, 44, 58];
const DESK = [122, 74, 44], DESK_D = [96, 56, 32];
const SCREEN = [184, 243, 255], SCREEN_D = [120, 214, 240], SCREEN_B = [168, 234, 252];
const FRAME = [24, 30, 44], TEAL_TXT = [7, 59, 76], MAGENTA = [196, 30, 110];
const ORANGE = [245, 155, 35], ORANGE_D = [184, 92, 14];
const CREAM = [255, 241, 214], PINK = [255, 143, 171], PINK_D = [232, 84, 124];
const KEY = [232, 237, 245], KEY_D = [196, 206, 222], KB = [29, 36, 51];
const RED = [230, 57, 70], GREEN = [46, 160, 90];
const WHITE = [255, 255, 255], BLACK = [20, 16, 14];
const BLUSH = [255, 170, 140], KEY_TXT = [70, 80, 100], GOLD = [255, 210, 63];

// ---- rasterizer primitives (logical 1024 coords, scaled by S) ----
function px(x, y, c) {
  if (x < 0 || y < 0 || x >= SW || y >= SW) return;
  const i = (y * SW + x) * 3;
  buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2];
}
function rect(x0, y0, x1, y1, c) {
  const ax = Math.max(0, Math.round(x0 * S)), bx = Math.min(SW, Math.round(x1 * S));
  const ay = Math.max(0, Math.round(y0 * S)), by = Math.min(SW, Math.round(y1 * S));
  for (let y = ay; y < by; y++) for (let x = ax; x < bx; x++) px(x, y, c);
}
function ellipse(cx, cy, rx, ry, c, outline, ow) {
  if (outline) ellipse(cx, cy, rx, ry, outline);
  const ix = outline ? rx - ow : rx, iy = outline ? ry - ow : ry;
  const ax = Math.floor((cx - ix) * S), bx = Math.ceil((cx + ix) * S);
  const ay = Math.floor((cy - iy) * S), by = Math.ceil((cy + iy) * S);
  for (let y = ay; y < by; y++) {
    const dy = ((y + 0.5) / S - cy) / iy;
    for (let x = ax; x < bx; x++) {
      const dx = ((x + 0.5) / S - cx) / ix;
      if (dx * dx + dy * dy <= 1) px(x, y, c);
    }
  }
}
const ellBox = (b, c, o, ow) =>
  ellipse((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, (b[2] - b[0]) / 2, (b[3] - b[1]) / 2, c, o, ow);
function rrect(x0, y0, x1, y1, r, c, outline, ow) {
  if (outline) rrect(x0, y0, x1, y1, r, outline);
  const a = outline ? ow : 0;
  const ax = Math.floor((x0 + a) * S), bx = Math.ceil((x1 - a) * S);
  const ay = Math.floor((y0 + a) * S), by = Math.ceil((y1 - a) * S);
  const rr = Math.max(0, r - a);
  for (let y = ay; y < by; y++) {
    const ly = (y + 0.5) / S;
    const cy = Math.min(Math.max(ly, y0 + a + rr), y1 - a - rr);
    for (let x = ax; x < bx; x++) {
      const lx = (x + 0.5) / S;
      const cx = Math.min(Math.max(lx, x0 + a + rr), x1 - a - rr);
      const dx = lx - cx, dy = ly - cy;
      if (dx * dx + dy * dy <= rr * rr) px(x, y, c);
    }
  }
}
function poly(pts, c, outline, ow) {
  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  for (const [x, y] of pts) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  const ax = Math.floor(minX * S), bx = Math.ceil(maxX * S);
  const ay = Math.floor(minY * S), by = Math.ceil(maxY * S);
  for (let y = ay; y < by; y++) {
    const ly = (y + 0.5) / S;
    for (let x = ax; x < bx; x++) {
      const lx = (x + 0.5) / S;
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i], [xj, yj] = pts[j];
        if ((yi > ly) !== (yj > ly) && lx < ((xj - xi) * (ly - yi)) / (yj - yi) + xi)
          inside = !inside;
      }
      if (inside) px(x, y, c);
    }
  }
  if (outline && ow) for (let i = 0; i < pts.length; i++)
    line([pts[i], pts[(i + 1) % pts.length]], outline, ow);
}
function line(pts, c, w) {
  const r = w / 2;
  for (let s = 0; s < pts.length - 1; s++) {
    const [x0, y0] = pts[s], [x1, y1] = pts[s + 1];
    const ax = Math.floor((Math.min(x0, x1) - r) * S), bx = Math.ceil((Math.max(x0, x1) + r) * S);
    const ay = Math.floor((Math.min(y0, y1) - r) * S), by = Math.ceil((Math.max(y0, y1) + r) * S);
    const dx = x1 - x0, dy = y1 - y0, len2 = dx * dx + dy * dy || 1;
    for (let y = ay; y < by; y++) {
      const ly = (y + 0.5) / S;
      for (let x = ax; x < bx; x++) {
        const lx = (x + 0.5) / S;
        let t = ((lx - x0) * dx + (ly - y0) * dy) / len2;
        t = Math.min(1, Math.max(0, t));
        const ex = lx - (x0 + t * dx), ey = ly - (y0 + t * dy);
        if (ex * ex + ey * ey <= r * r) px(x, y, c);
      }
    }
  }
}
function arc(b, a0, a1, c, w) {
  const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
  const rx = (b[2] - b[0]) / 2, ry = (b[3] - b[1]) / 2;
  let end = a1; while (end < a0) end += 360;
  const steps = Math.max(24, Math.floor((end - a0) * 2));
  let prev = null;
  for (let i = 0; i <= steps; i++) {
    const t = ((a0 + ((end - a0) * i) / steps) * Math.PI) / 180;
    const p = [cx + rx * Math.cos(t), cy + ry * Math.sin(t)];
    if (prev) line([prev, p], c, w);
    prev = p;
  }
}

// ---- tiny 5x7 bitmap font, glyphs defined by hand ----
const G = {
  a: '.###./#...#/....#/.####/#...#/#...#/.####',
  b: '#..../#..../####./#...#/#...#/#...#/####.',
  c: '.####/#..../#..../#..../#..../#..../.####',
  d: '....#/....#/.####/#...#/#...#/#...#/.####',
  e: '.###./#...#/#...#/#####/#..../#..../.###.',
  f: '..##./.#..#/.#.../####./.#.../.#.../.#...',
  g: '.####/#...#/#...#/.####/....#/#...#/.###.',
  h: '#..../#..../####./#...#/#...#/#...#/#...#',
  i: '..#../...../.##../..#../..#../..#../.###.',
  j: '...#./...../..##./...#./...#./#..#./.##..',
  k: '#..../#...#/#..#./###../#..#./#...#/#...#',
  l: '.##../..#../..#../..#../..#../..#../.###.',
  m: '...../...../##.#./#.#.#/#.#.#/#.#.#/#.#.#',
  n: '...../...../####./#...#/#...#/#...#/#...#',
  o: '...../...../.###./#...#/#...#/#...#/.###.',
  p: '...../...../####./#...#/####./#..../#....',
  q: '...../...../.####/#...#/.####/....#/....#',
  r: '...../...../#.##./##..#/#..../#..../#....',
  s: '...../...../.####/#..../.###./....#/####.',
  t: '.#.../.#.../####./.#.../.#.../.#..#/..##.',
  u: '...../...../#...#/#...#/#...#/#..##/.##.#',
  v: '...../...../#...#/#...#/#...#/.#.#./..#..',
  w: '...../...../#...#/#.#.#/#.#.#/#.#.#/.#.#.',
  x: '...../...../#...#/.#.#./..#../.#.#./#...#',
  y: '...../...../#...#/#...#/.####/....#/.###.',
  z: '...../...../#####/...#./..#../.#.../#####',
  A: '.###./#...#/#...#/#####/#...#/#...#/#...#',
  B: '####./#...#/#...#/####./#...#/#...#/####.',
  C: '.####/#..../#..../#..../#..../#..../.####',
  D: '###../#..#./#...#/#...#/#...#/#..#./###..',
  E: '#####/#..../#..../####./#..../#..../#####',
  F: '#####/#..../#..../####./#..../#..../#....',
  G: '.####/#..../#..../#.###/#...#/#...#/.###.',
  H: '#...#/#...#/#...#/#####/#...#/#...#/#...#',
  I: '.###./..#../..#../..#../..#../..#../.###.',
  J: '..###/...#./...#./...#./...#./#..#./.##..',
  K: '#...#/#..#./#.#../##.../#.#../#..#./#...#',
  L: '#..../#..../#..../#..../#..../#..../#####',
  M: '#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#',
  N: '#...#/##..#/#.#.#/#..##/#...#/#...#/#...#',
  O: '.###./#...#/#...#/#...#/#...#/#...#/.###.',
  P: '####./#...#/#...#/####./#..../#..../#....',
  Q: '.###./#...#/#...#/#...#/#.#.#/#..#./.##.#',
  R: '####./#...#/#...#/####./#.#../#..#./#...#',
  S: '.####/#..../#..../.###./....#/....#/####.',
  T: '#####/..#../..#../..#../..#../..#../..#..',
  U: '#...#/#...#/#...#/#...#/#...#/#...#/.###.',
  V: '#...#/#...#/#...#/#...#/#...#/.#.#./..#..',
  W: '#...#/#...#/#...#/#.#.#/#.#.#/##.##/#...#',
  X: '#...#/.#.#./..#../..#../..#../.#.#./#...#',
  Y: '#...#/#...#/.#.#./..#../..#../..#../..#..',
  Z: '#####/....#/...#./..#../.#.../#..../#####',
  0: '.###./#..##/#.#.#/##..#/#...#/#...#/.###.',
  1: '..#../.##../..#../..#../..#../..#../.###.',
  2: '.###./#...#/....#/..##./.#.../#..../#####',
  3: '#####/...#./..#../...#./....#/#...#/.###.',
  4: '...#./..##./.#.#./#..#./#####/...#./...#.',
  5: '#####/#..../####./....#/....#/#...#/.###.',
  6: '..##./.#.../#..../####./#...#/#...#/.###.',
  7: '#####/....#/...#./..#../.#.../.#.../.#...',
  8: '.###./#...#/#...#/.###./#...#/#...#/.###.',
  9: '.###./#...#/#...#/.####/....#/...#./.##..',
  ';': '...../.##../.##../...../.##../.##../.#...',
  ',': '...../...../...../...../.##../.##../.#...',
  '.': '...../...../...../...../...../.##../.##..',
  '[': '..###/..#../..#../..#../..#../..#../..###',
  ']': '###../..#../..#../..#../..#../..#../###..',
  '\\': '#..../#..../.#.../..#../...#./....#/....#',
  "'": '..#../..#../.#.../...../...../...../.....',
  '-': '...../...../...../#####/...../...../.....',
  '=': '...../...../#####/...../#####/...../.....',
  ' ': '...../...../...../...../...../...../.....',
};
function text(str, cx, cy, scale, c, align) {
  const cw = 6 * scale, tw = str.length * cw - scale, th = 7 * scale;
  let x = align === 'left' ? cx : cx - tw / 2;
  const y = cy - th / 2;
  for (const ch of str) {
    const rows = (G[ch] || G[' ']).split('/');
    for (let r = 0; r < 7; r++) for (let col = 0; col < 5; col++)
      if (rows[r][col] === '#')
        rect(x + col * scale, y + r * scale,
             x + col * scale + scale * 1.18, y + r * scale + scale * 1.18, c);
    x += cw;
  }
}
const textC = (s, cx, cy, sc, c) => text(s, cx, cy, sc, c, 'center');
const textL = (s, x, cy, sc, c) => text(s, x, cy, sc, c, 'left');

// ---- room ----
rect(0, 0, W, W, WALL);
for (let i = 0; i < 8; i++) rect(0, i * 90, W, i * 90 + 90, i % 2 ? WALL_D : WALL);
rect(0, 690, W, W, DESK);
rect(0, 690, W, 716, DESK_D);

// ---- monitor with the gibberish the cat just typed ----
rrect(46, 26, 978, 566, 26, FRAME, INK, 6);
rrect(78, 58, 946, 534, 14, SCREEN);
for (let i = 0; i < 6; i++)
  rect(80, 60 + i * 79, 944, 60 + (i + 1) * 79, i % 2 ? SCREEN_B : SCREEN);
[[RED, 0], [[255, 190, 60], 1], [GREEN, 2]].forEach(([c, i]) =>
  ellBox([104 + i * 40, 76, 130 + i * 40, 102], c, INK, 3));
textC('asdfghjkl;;;;', 545, 132, 10, TEAL_TXT);   // huge, above the ears
textC('qwertyuiop[]\\', 512, 202, 7.5, MAGENTA);
textL('zxcv', 96, 330, 6, TEAL_TXT);              // fragments past the head
textL(';;;;', 96, 400, 6, MAGENTA);
textL('bnm,', 96, 470, 6, TEAL_TXT);
textL('jkl;', 820, 400, 6, MAGENTA);
textL('asdf', 820, 470, 6, TEAL_TXT);
rect(884, 96, 922, 152, TEAL_TXT);               // blinking cursor block
rect(462, 566, 562, 700, FRAME);                 // monitor neck

// ---- keyboard the cat is sitting on ----
poly([[30, 752], [994, 752], [1024, 1024], [0, 1024]], KB, INK, 6);
const rows = [
  [768, 812, '1234567890-='],
  [822, 872, 'qwertyuiop[]'],
  [882, 938, "asdfghjkl;'"],
];
for (const [y0, y1, letters] of rows) {
  const n = letters.length + 1, margin = 46, kw = (W - 2 * margin) / n;
  for (let i = 0; i < n; i++) {
    const x0 = margin + i * kw + 4, x1 = margin + (i + 1) * kw - 4;
    rrect(x0, y0, x1, y1, 9, KEY, KEY_D, 3);
    if (i < letters.length) textC(letters[i], (x0 + x1) / 2, (y0 + y1) / 2 + 2, 4, KEY_TXT);
  }
}
rrect(46, 948, 190, 1006, 10, KEY, KEY_D, 3);    textC('ctrl', 118, 978, 4, KEY_TXT);
rrect(206, 948, 560, 1006, 10, KEY, KEY_D, 3);   // spacebar
rrect(576, 948, 700, 1006, 10, KEY, KEY_D, 3);   textC('alt', 638, 978, 4, KEY_TXT);
rrect(716, 948, 978, 1006, 10, KEY, KEY_D, 3);

// the DELETE key, glowing red, front-right under the planted paw
rrect(580, 822, 922, 978, 18, [255, 120, 120]);
rrect(588, 830, 914, 970, 16, [255, 80, 90]);
rrect(596, 838, 906, 962, 14, RED, INK, 6);

// ---- tail curling round the keys ----
const tail = [[322, 896], [214, 946], [122, 918], [104, 838], [146, 786]];
line(tail, INK, 62);
line(tail, ORANGE, 48);
for (const [x, y] of [[196, 934], [122, 884], [112, 820]])
  line([[x - 18, y - 14], [x + 16, y + 18]], ORANGE_D, 13);
ellBox([120, 758, 176, 814], CREAM, INK, 5);

// ---- sitting body ----
ellBox([262, 618, 762, 946], ORANGE, INK, 8);
ellBox([396, 668, 628, 920], CREAM);             // chest bib
ellBox([238, 760, 430, 946], ORANGE, INK, 7);    // haunches
ellBox([594, 760, 786, 946], ORANGE, INK, 7);
for (const x of [300, 660]) arc([x, 790, x + 90, 880], 300, 60, ORANGE_D, 12);
for (const b of [[252, 892, 420, 962], [470, 900, 610, 966]]) { // hind paws
  ellBox(b, CREAM, INK, 7);
  const cx = (b[0] + b[2]) / 2;
  for (const dx of [-38, 0, 38]) line([[cx + dx, b[1] + 16], [cx + dx, b[1] + 44]], INK, 6);
}

// ---- raised paw: "wasn't me!", pads to the viewer ----
line([[348, 726], [238, 648]], INK, 96);
line([[348, 726], [238, 648]], ORANGE, 80);
ellBox([78, 488, 262, 682], ORANGE, INK, 8);
ellBox([112, 536, 228, 654], CREAM);             // palm
ellBox([142, 582, 198, 638], PINK, PINK_D, 4);  // main pad
for (const [cx, cy] of [[120, 540], [170, 520], [220, 540]])
  ellBox([cx - 20, cy - 24, cx + 20, cy + 24], PINK, PINK_D, 4); // toe beans
for (const [x0, y0, x1, y1] of [[66, 520, 40, 486], [84, 596, 48, 596], [70, 668, 42, 700]])
  line([[x0, y0], [x1, y1]], WHITE, 11);         // denial shake marks

// ---- planted paw on the DELETE key ----
line([[664, 720], [742, 836]], INK, 104);
line([[664, 720], [742, 836]], ORANGE, 88);
for (const t of [0.35, 0.6]) {
  const x = 664 + 78 * t, y = 720 + 116 * t;
  line([[x - 34, y + 6], [x + 30, y - 14]], ORANGE_D, 13);
}
ellBox([648, 806, 856, 922], CREAM, INK, 8);
for (const dx of [-56, -19, 19, 56]) {
  line([[752 + dx, 896], [752 + dx, 858]], INK, 7);
  ellBox([752 + dx - 17, 884, 752 + dx + 17, 916], PINK, PINK_D, 3);
}
textC('DELETE', 802, 944, 4.4, WHITE);           // label clear of the paw
for (const [x0, y0, x1, y1] of [[622, 820, 588, 786], [880, 820, 916, 788], [752, 786, 752, 744]])
  line([[x0, y0], [x1, y1]], GOLD, 12);          // click starburst

// ---- huge head, ears back, innocent sideways glance ----
poly([[322, 372], [196, 216], [452, 262]], ORANGE, INK, 8);
poly([[702, 372], [828, 216], [572, 262]], ORANGE, INK, 8);
poly([[316, 340], [244, 252], [404, 282]], PINK);
poly([[708, 340], [780, 252], [620, 282]], PINK);
poly([[268, 520], [196, 600], [282, 640]], ORANGE, INK, 7); // cheek fluff
poly([[756, 520], [828, 600], [742, 640]], ORANGE, INK, 7);
ellBox([238, 238, 786, 738], ORANGE, INK, 9);
for (const [dx, ln] of [[-86, 58], [-30, 76], [30, 76], [86, 58]])
  line([[512 + dx, 268], [512 + dx, 268 + ln]], ORANGE_D, 16); // forehead stripes
for (const side of [-1, 1]) for (let i = 0; i < 2; i++) {
  const y = 520 + i * 52;
  line([[512 + side * 238, y], [512 + side * 178, y + 14]], ORANGE_D, 13);
}
arc([330, 372, 478, 452], 195, 345, INK, 12);    // raised innocent brows
arc([546, 372, 694, 452], 195, 345, INK, 12);
for (const cx of [404, 620]) {                   // wide eyes glancing left
  ellBox([cx - 72, 428, cx + 72, 578], WHITE, INK, 8);
  ellBox([cx - 68, 448, cx + 8, 558], GREEN);
  ellBox([cx - 54, 466, cx - 10, 540], BLACK);
  ellBox([cx - 48, 474, cx - 24, 498], WHITE);
  ellBox([cx - 18, 520, cx - 2, 536], WHITE);
}
ellBox([292, 572, 376, 620], BLUSH);
ellBox([648, 572, 732, 620], BLUSH);
ellBox([388, 552, 636, 716], CREAM);             // muzzle
poly([[478, 588], [546, 588], [512, 628]], PINK_D, INK, 5); // nose
line([[512, 628], [512, 646]], INK, 7);
ellBox([488, 648, 536, 692], [120, 40, 50], INK, 6); // tiny "who, me?" mouth
ellBox([500, 668, 524, 688], PINK);
arc([452, 620, 512, 672], 20, 160, INK, 7);
arc([512, 620, 572, 672], 20, 160, INK, 7);
for (const side of [-1, 1])                     // whiskers
  for (const [dy, tilt] of [[-26, -34], [0, -4], [26, 28]]) {
    line([[512 + side * 92, 622 + dy], [512 + side * 268, 622 + dy + tilt]], WHITE, 9);
    line([[512 + side * 92, 622 + dy], [512 + side * 268, 622 + dy + tilt]], INK, 3);
  }

// sweat drop of pure innocence
poly([[864, 248], [902, 314], [826, 314]], SCREEN_D, INK, 5);
ellBox([828, 288, 900, 344], SCREEN_D, INK, 5);
ellBox([846, 298, 866, 322], WHITE);

// ---- box-downsample 2x -> 1024x1024 ----
const out = new Uint8Array(W * W * 3);
for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
  const o = (y * W + x) * 3;
  for (let ch = 0; ch < 3; ch++) {
    let sum = 0;
    for (let dy = 0; dy < S; dy++) for (let dx = 0; dx < S; dx++)
      sum += buf[((y * S + dy) * SW + x * S + dx) * 3 + ch];
    out[o + ch] = Math.round(sum / (S * S));
  }
}

// ---- PNG encoder: signature, IHDR, IDAT (zlib), IEND ----
const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c;
}
function crc32(data) {
  let c = -1;
  for (let i = 0; i < data.length; i++) c = crcTable[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(W, 4);
ihdr[8] = 8; ihdr[9] = 2; // 8-bit RGB, rest 0
const raw = Buffer.alloc(W * (W * 3 + 1));
for (let y = 0; y < W; y++) {
  raw[y * (W * 3 + 1)] = 0; // filter: none
  Buffer.from(out.buffer, y * W * 3, W * 3).copy(raw, y * (W * 3 + 1) + 1);
}
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', ihdr),
  chunk('IDAT', deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
]);

const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
mkdirSync(outDir, { recursive: true });
const outPath = join(outDir, 'entry.png');
writeFileSync(outPath, png, { mode: 0o644 });
console.log('wrote', outPath, png.length, 'bytes');
