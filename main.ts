// Deny Everything v2: the alibi sign.
// Node standard library only (node:fs, node:zlib): a tiny software
// rasterizer draws the scene at 2x supersample, box-downsamples to
// 1024x1024, and a hand-rolled PNG encoder (CRC32 + zlib deflate)
// writes entry.png. No PIL, no fonts on disk, no network.
//
// Changed hinge vs v1 (54.42% R1): instead of gibberish on the monitor,
// the screen is now the evidence board -- "47 FILES DELETED!" in huge
// red type -- while the cat holds up a handwritten-style alibi sign
// reading "NOT ME!" and its other paw stays planted on a giant glowing
// DELETE key. Three beats, one frame, all readable at thumbnail size:
// evidence, denial, paw still on the key. Bigger face, bolder contrast,
// far less keyboard clutter.

import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const W = 1024;
const S = 2; // supersample factor
const SW = W * S;
const buf = new Uint8Array(SW * SW * 3);

const INK = [35, 22, 16], WALL = [16, 52, 68], WALL_D = [11, 40, 54];
const SCREEN = [255, 248, 225], FRAME = [22, 28, 42];
const ORANGE = [250, 160, 32], ORANGE_D = [190, 94, 12];
const CREAM = [255, 242, 214], PINK = [255, 143, 171], PINK_D = [232, 84, 124];
const KEY = [235, 240, 248], KEY_D = [196, 206, 222], KB = [26, 33, 48];
const RED = [228, 40, 54], RED_D = [170, 22, 38], GREEN = [46, 160, 90];
const WHITE = [255, 255, 255], BLACK = [18, 14, 12];
const BLUSH = [255, 170, 140], GOLD = [255, 210, 63], TEAL = [7, 70, 88];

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
  A: '.###./#...#/#...#/#####/#...#/#...#/#...#',
  C: '.####/#..../#..../#..../#..../#..../.####',
  D: '###../#..#./#...#/#...#/#...#/#..#./###..',
  E: '#####/#..../#..../####./#..../#..../#####',
  F: '#####/#..../#..../####./#..../#..../#....',
  G: '.####/#..../#..../#.###/#...#/#...#/.###.',
  I: '.###./..#../..#../..#../..#../..#../.###.',
  L: '#..../#..../#..../#..../#..../#..../#####',
  M: '#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#',
  N: '#...#/##..#/#.#.#/#..##/#...#/#...#/#...#',
  O: '.###./#...#/#...#/#...#/#...#/#...#/.###.',
  S: '.####/#..../#..../.###./....#/....#/####.',
  T: '#####/..#../..#../..#../..#../..#../..#..',
  4: '...#./..##./.#.#./#..#./#####/...#./...#.',
  7: '#####/....#/...#./..#../.#.../.#.../.#...',
  '!': '..#../..#../..#../..#../..#../...../..#..',
  ':': '...../.##../.##../...../.##../.##../.....',
  ' ': '...../...../...../...../...../...../.....',
};
function text(str, cx, cy, scale, c) {
  const cw = 6 * scale, tw = str.length * cw - scale, th = 7 * scale;
  let x = cx - tw / 2;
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

// ---- room: dark wall so the orange cat pops ----
rect(0, 0, W, W, WALL);
for (let i = 0; i < 6; i++) rect(0, i * 96, W, i * 96 + 96, i % 2 ? WALL_D : WALL);

// ---- monitor = evidence board ----
rrect(30, 24, 994, 446, 28, FRAME, INK, 7);
rrect(60, 54, 964, 416, 16, SCREEN);
rect(60, 54, 964, 112, RED);                       // alert banner
text('47 FILES', 512, 172, 13, RED_D);
text('DELETED!', 512, 272, 13, RED_D);
text('LAST LOGIN: CAT', 512, 83, 6.5, WHITE);
for (const [x, y] of [[112, 356], [912, 356]]) {
  ellBox([x - 26, y - 18, x + 26, y + 24], PINK);  // paw-print evidence
  for (const dx of [-30, 0, 30]) ellBox([x + dx - 11, y - 48, x + dx + 11, y - 22], PINK);
}
rect(462, 446, 562, 540, FRAME);                   // monitor neck

// ---- keyboard slab, deliberately uncluttered ----
poly([[0, 852], [1024, 852], [1024, 1024], [0, 1024]], KB, INK, 6);
for (let i = 0; i < 4; i++) {
  const x0 = 34 + i * 132;
  rrect(x0, 884, x0 + 112, 962, 14, KEY, KEY_D, 4);
}
rrect(34, 976, 540, 1014, 12, KEY, KEY_D, 4);      // spacebar hint

// ---- body ----
ellBox([216, 660, 820, 1000], ORANGE, INK, 9);
ellBox([392, 730, 640, 990], CREAM);               // chest bib

// ---- huge head, ears back ----
poly([[300, 486], [182, 336], [452, 366]], ORANGE, INK, 9);
poly([[724, 486], [842, 336], [572, 366]], ORANGE, INK, 9);
poly([[296, 452], [238, 376], [398, 394]], PINK);
poly([[728, 452], [786, 376], [626, 394]], PINK);
poly([[240, 620], [150, 716], [262, 756]], ORANGE, INK, 8); // cheek fluff
poly([[784, 620], [874, 716], [762, 756]], ORANGE, INK, 8);
ellBox([196, 330, 828, 856], ORANGE, INK, 10);
for (const [dx, ln] of [[-92, 62], [-32, 84], [32, 84], [92, 62]])
  line([[512 + dx, 366], [512 + dx, 366 + ln]], ORANGE_D, 18);
arc([306, 470, 470, 560], 195, 345, INK, 14);      // raised innocent brows
arc([554, 470, 718, 560], 195, 345, INK, 14);
for (const cx of [388, 636]) {                     // huge eyes, glancing at the sign
  ellBox([cx - 80, 526, cx + 80, 696], WHITE, INK, 9);
  ellBox([cx - 78, 548, cx - 2, 676], GREEN);
  ellBox([cx - 62, 568, cx - 16, 656], BLACK);
  ellBox([cx - 56, 578, cx - 28, 606], WHITE);
  ellBox([cx - 24, 630, cx - 6, 648], WHITE);
}
ellBox([252, 686, 352, 742], BLUSH);
ellBox([672, 686, 772, 742], BLUSH);
ellBox([368, 664, 656, 838], CREAM);               // muzzle
poly([[474, 700], [550, 700], [512, 744]], PINK_D, INK, 6); // nose
line([[512, 744], [512, 764]], INK, 8);
ellBox([484, 766, 540, 816], [120, 40, 50], INK, 7); // tiny "who, me?" mouth
ellBox([498, 790, 526, 812], PINK);
for (const side of [-1, 1])                        // whiskers
  for (const [dy, tilt] of [[-28, -36], [0, -4], [28, 30]]) {
    line([[512 + side * 100, 736 + dy], [512 + side * 292, 736 + dy + tilt]], WHITE, 10);
    line([[512 + side * 100, 736 + dy], [512 + side * 292, 736 + dy + tilt]], INK, 3);
  }

// ---- the alibi sign, held up in the left paw ----
line([[340, 880], [238, 796]], INK, 100);          // raised arm, mostly behind the sign
line([[340, 880], [238, 796]], ORANGE, 84);
rrect(12, 500, 302, 792, 18, WHITE, INK, 10);
rect(12, 500, 302, 534, GOLD);                     // tape strip on top
text('NOT', 157, 608, 14.5, INK);
text('ME!', 157, 720, 14.5, RED);
ellBox([97, 466, 217, 562], CREAM, INK, 8);        // paw gripping the top edge
for (const dx of [-38, 0, 38]) {
  line([[157 + dx, 546], [157 + dx, 508]], INK, 7);
  ellBox([157 + dx - 16, 532, 157 + dx + 16, 560], PINK, PINK_D, 3);
}
for (const [x0, y0, x1, y1] of [[36, 452, 12, 414], [96, 438, 82, 398], [262, 452, 288, 416]])
  line([[x0, y0], [x1, y1]], GOLD, 13);            // denial shake marks

// ---- giant DELETE key, right paw still planted on it ----
rrect(596, 818, 998, 1002, 24, [255, 130, 130]);
rrect(606, 828, 988, 992, 22, RED, INK, 8);
text('DELETE', 882, 866, 6.2, WHITE);
line([[678, 820], [716, 892]], INK, 102);          // planted arm
line([[678, 820], [716, 892]], ORANGE, 86);
for (const t of [0.4, 0.65]) {
  const x = 686 + 38 * t, y = 820 + 72 * t;
  line([[x - 36, y + 8], [x + 32, y - 16]], ORANGE_D, 14);
}
ellBox([622, 872, 826, 976], CREAM, INK, 9);       // paw on the key
for (const dx of [-56, -19, 19, 56]) {
  line([[724 + dx, 960], [724 + dx, 920]], INK, 8);
  ellBox([724 + dx - 18, 946, 724 + dx + 18, 974], PINK, PINK_D, 3);
}
for (const [x0, y0, x1, y1] of [[612, 838, 576, 800], [884, 838, 922, 802], [749, 822, 749, 776]])
  line([[x0, y0], [x1, y1]], GOLD, 13);            // click starburst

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
