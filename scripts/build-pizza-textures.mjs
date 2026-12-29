// Builds the 3D pizza builder's textures from photos already used on the site.
// Run: node scripts/build-pizza-textures.mjs   (output: public/images/builder/)
// To use a new photo, change the source path and check that the masks still fit it.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const images = join(root, 'public/images');
const out = join(images, 'builder');
mkdirSync(out, { recursive: true });

let seed = 7;
const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const load = async (file, resize) => {
  let image = sharp(join(images, file)).ensureAlpha();
  if (resize) image = image.resize(resize);
  const { data, info } = await image.raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
};
const save = (rgb, w, h, name, quality = 82) =>
  sharp(Buffer.from(rgb), { raw: { width: w, height: h, channels: rgb.length / (w * h) } }).webp({ quality }).toFile(join(out, name));

/** Chamfer distance from every pixel to the nearest pixel where bad() is true. */
function distanceFrom(bad, w, h) {
  const d = new Float32Array(w * h).fill(1e6);
  for (let i = 0; i < w * h; i++) if (bad(i)) d[i] = 0;
  const relax = (i, j, cost) => { if (d[j] + cost < d[i]) d[i] = d[j] + cost; };
  for (let y = 1; y < h; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x; relax(i, i - 1, 1); relax(i, i - w, 1); relax(i, i - w - 1, 1.414); relax(i, i - w + 1, 1.414);
  }
  for (let y = h - 2; y >= 0; y--) for (let x = w - 2; x > 0; x--) {
    const i = y * w + x; relax(i, i + 1, 1); relax(i, i + w, 1); relax(i, i + w + 1, 1.414); relax(i, i + w - 1, 1.414);
  }
  return d;
}

/** Image quilting: grows a larger photo texture out of the clean patches of a source photo. */
function quilt(src, usable, size, block, overlap) {
  const { data, w, h } = src;
  const blocked = new Int32Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) for (let x = 0, row = 0; x < w; x++) {
    row += usable(y * w + x) ? 0 : 1;
    blocked[(y + 1) * (w + 1) + x + 1] = blocked[y * (w + 1) + x + 1] + row;
  }
  const patches = [];
  for (let y = 0; y + block <= h; y += 3) for (let x = 0; x + block <= w; x += 3) {
    const bad = blocked[(y + block) * (w + 1) + x + block] - blocked[y * (w + 1) + x + block] - blocked[(y + block) * (w + 1) + x] + blocked[y * (w + 1) + x];
    if (bad === 0) patches.push([x, y]);
  }
  if (!patches.length) throw new Error('No clean patches in the source photo.');
  const step = block - overlap;
  const count = Math.ceil((size - overlap) / step);
  const full = count * step + overlap;
  const rgb = new Float32Array(full * full * 3);
  const used = new Map();
  for (let by = 0; by < count; by++) for (let bx = 0; bx < count; bx++) {
    const ox = bx * step, oy = by * step;
    const pool = patches.length > 2500 ? Array.from({ length: 2500 }, () => patches[Math.floor(rand() * patches.length)]) : patches;
    let best = null, bestScore = Infinity;
    for (const [px, py] of pool) {
      const cell = `${px >> 5},${py >> 5}`;
      let score = (used.get(cell) ?? 0) * 60000 + rand() * 1000;
      for (let y = 0; y < block && score < bestScore; y += 3) for (let x = 0; x < block; x += 3) {
        if (!((bx && x < overlap) || (by && y < overlap))) continue;
        const a = ((oy + y) * full + ox + x) * 3, b = ((py + y) * w + px + x) * 4;
        score += (rgb[a] - data[b]) ** 2 + (rgb[a + 1] - data[b + 1]) ** 2 + (rgb[a + 2] - data[b + 2]) ** 2;
      }
      if (score < bestScore) { bestScore = score; best = [px, py]; }
    }
    const [px, py] = best;
    const cell = `${px >> 5},${py >> 5}`;
    used.set(cell, (used.get(cell) ?? 0) + 1);
    const diff = (x, y) => {
      const a = ((oy + y) * full + ox + x) * 3, b = ((py + y) * w + px + x) * 4;
      return Math.abs(rgb[a] - data[b]) + Math.abs(rgb[a + 1] - data[b + 1]) + Math.abs(rgb[a + 2] - data[b + 2]);
    };
    // Cheapest seam through an overlap: at(line, across) is the mismatch.
    const seam = (at) => {
      const cost = Array.from({ length: block }, () => new Float32Array(overlap));
      for (let i = 0; i < block; i++) for (let j = 0; j < overlap; j++) {
        cost[i][j] = at(i, j) + (i ? Math.min(cost[i - 1][Math.max(0, j - 1)], cost[i - 1][j], cost[i - 1][Math.min(overlap - 1, j + 1)]) : 0);
      }
      const path = new Int32Array(block);
      path[block - 1] = cost[block - 1].indexOf(Math.min(...cost[block - 1]));
      for (let i = block - 2; i >= 0; i--) {
        let j = path[i + 1];
        for (const k of [path[i + 1] - 1, path[i + 1] + 1]) if (k >= 0 && k < overlap && cost[i][k] < cost[i][j]) j = k;
        path[i] = j;
      }
      return path;
    };
    const left = bx ? seam((i, j) => diff(j, i)) : null;
    const top = by ? seam((i, j) => diff(i, j)) : null;
    const ramp = (distance) => Math.min(1, Math.max(0, distance / 6 + 0.5));
    for (let y = 0; y < block; y++) for (let x = 0; x < block; x++) {
      const alpha = Math.min(left && x < overlap ? ramp(x - left[y]) : 1, top && y < overlap ? ramp(y - top[x]) : 1);
      const a = ((oy + y) * full + ox + x) * 3, b = ((py + y) * w + px + x) * 4;
      for (let c = 0; c < 3; c++) rgb[a + c] = rgb[a + c] * (1 - alpha) + data[b + c] * alpha;
    }
  }
  const result = new Uint8Array(size * size * 3);
  for (let y = 0; y < size; y++) for (let x = 0; x < size * 3; x++) result[y * size * 3 + x] = rgb[y * full * 3 + x];
  return result;
}

const heart = await load('heart-pizza.png');
const { data: px, w, h } = heart;
// The cutout has semi-transparent spots inside, so "outside" is what a fill from the corner reaches.
const outside = new Uint8Array(w * h);
for (const stack = [0]; stack.length;) {
  const i = stack.pop();
  if (outside[i] || px[i * 4 + 3] >= 200) continue;
  outside[i] = 1;
  const x = i % w;
  if (x > 0) stack.push(i - 1);
  if (x < w - 1) stack.push(i + 1);
  if (i >= w) stack.push(i - w);
  if (i < w * (h - 1)) stack.push(i + w);
}
const edge = distanceFrom((i) => outside[i] === 1, w, h);

// ---- Cheese and sauce: the inside of the heart, without crust or basil.
// Basil leaves in heart-pizza.png as [centre x, centre y, half length, half width, degrees].
const leaves = [[482, 475, 92, 60, 25], [877, 426, 110, 66, 20], [806, 640, 112, 60, -58], [606, 712, 96, 64, 55], [394, 728, 68, 58, -40]];
const onLeaf = (i) => leaves.some(([cx, cy, a, b, deg]) => {
  const t = (deg * Math.PI) / 180, dx = (i % w) - cx, dy = Math.floor(i / w) - cy;
  return ((dx * Math.cos(t) + dy * Math.sin(t)) / a) ** 2 + ((dy * Math.cos(t) - dx * Math.sin(t)) / b) ** 2 < 1;
});
const top = quilt(heart, (i) => edge[i] > 108 && !onLeaf(i), 1024, 104, 34);
await save(top, 1024, 1024, 'margherita-top.webp', 84);
const relief = new Uint8Array(1024 * 1024);
for (let i = 0; i < relief.length; i++) relief[i] = Math.min(255, 40 + 0.85 * Math.min(top[i * 3 + 1], top[i * 3 + 2] * 1.25));
await sharp(Buffer.from(relief), { raw: { width: 1024, height: 1024, channels: 1 } }).blur(2.2).resize(512).webp({ quality: 80 }).toFile(join(out, 'margherita-relief.webp'));

// ---- Crust: walk along both sides of the heart and unroll the rim into a straight strip.
const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h && !outside[y * w + x];
const sideOf = (direction) => {
  const points = [];
  for (let y = 0; y < h; y += 1) {
    let x = direction > 0 ? w - 1 : 0;
    while (x >= 0 && x < w && !inside(x, y)) x -= direction;
    if (x >= 0 && x < w) points.push([x, y]);
  }
  // Leave out the flat top of the lobe and the tip, where the rim turns too sharply.
  return points.slice(Math.round(points.length * 0.05), Math.round(points.length * 0.88));
};
const smooth = (points, radius) => points.map((_, i) => {
  let sx = 0, sy = 0, n = 0;
  for (let k = Math.max(0, i - radius); k <= Math.min(points.length - 1, i + radius); k++) { sx += points[k][0]; sy += points[k][1]; n++; }
  return [sx / n, sy / n];
});
const DEPTH = 112, ROWS = 128;
const unroll = (direction) => {
  const line = smooth(sideOf(direction), 48);
  const columns = [];
  let carry = 0;
  for (let i = 1; i < line.length - 1; i++) {
    const [ax, ay] = line[i - 1], [bx, by] = line[i + 1];
    const length = Math.hypot(bx - ax, by - ay) / 2;
    carry += length;
    while (carry >= 1) {
      carry -= 1;
      const l = Math.hypot(bx - ax, by - ay) || 1;
      const nx = (-(by - ay) / l) * direction, ny = ((bx - ax) / l) * direction;
      const column = [];
      for (let r = 0; r < ROWS; r++) {
        const depth = 5 + (r / (ROWS - 1)) * DEPTH;
        const x = Math.min(w - 2, Math.max(0, line[i][0] + nx * depth)), y = Math.min(h - 2, Math.max(0, line[i][1] + ny * depth));
        const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
        for (let c = 0; c < 3; c++) {
          const at = (xx, yy) => px[(yy * w + xx) * 4 + c];
          column.push((at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy);
        }
      }
      columns.push(column);
    }
  }
  return columns;
};
// Join the two sides and close the loop with cross-fades.
const FADE = 60;
const join2 = (a, b) => [
  ...a.slice(0, a.length - FADE),
  ...Array.from({ length: FADE }, (_, i) => a[a.length - FADE + i].map((v, k) => v * (1 - i / FADE) + b[i][k] * (i / FADE))),
  ...b.slice(FADE),
];
let strip = join2(unroll(1), unroll(-1));
strip = [...strip.slice(FADE, strip.length - FADE), ...Array.from({ length: FADE }, (_, i) => strip[strip.length - FADE + i].map((v, k) => v * (1 - i / FADE) + strip[i][k] * (i / FADE)))];
const crust = new Uint8Array(strip.length * ROWS * 3);
strip.forEach((column, x) => { for (let r = 0; r < ROWS; r++) for (let c = 0; c < 3; c++) crust[(r * strip.length + x) * 3 + c] = column[r * 3 + c]; });
await sharp(Buffer.from(crust), { raw: { width: strip.length, height: ROWS, channels: 3 } }).resize(2048, 128, { fit: 'fill' }).webp({ quality: 86 }).toFile(join(out, 'crust.webp'));
console.log('crust strip', strip.length);

// ---- Work surface and wooden board, from the hero and toppings photos.
const hero = await load('hero/hero-pizza-1672.webp');
const table = quilt(hero, (i) => { const x = i % hero.w, y = Math.floor(i / hero.w); return x > 10 && x < 540 && y > 520; }, 512, 150, 50);
await save(table, 512, 512, 'table.webp', 70);
const boardPhoto = await load('menu/special-toppings-1122.webp');
const board = quilt(boardPhoto, (i) => { const x = i % boardPhoto.w, y = Math.floor(i / boardPhoto.w); return x > 110 && x < 960 && y > 582 && y < 652; }, 512, 64, 20);
await save(board, 512, 512, 'board.webp', 76);

// ---- Mushroom slices: trace the outline of each cutout so it can be extruded into a solid slice.
const cutouts = join(root, 'src/assets/builder');
const outlines = [];
for (const n of [1, 2]) {
  const { data, info } = await sharp(join(cutouts, `mushroom-${n}.webp`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  // The slice is the largest connected blob; leftovers of neighbouring slices are dropped.
  const label = new Int32Array(width * height);
  let best = 0, bestSize = 0, labels = 0;
  for (let s = 0; s < label.length; s++) {
    if (label[s] || data[s * 4 + 3] < 128) continue;
    labels++;
    let size = 0;
    for (const stack = [s]; stack.length;) {
      const i = stack.pop();
      if (label[i] || data[i * 4 + 3] < 128) continue;
      label[i] = labels; size++;
      const x = i % width;
      if (x > 0) stack.push(i - 1);
      if (x < width - 1) stack.push(i + 1);
      if (i >= width) stack.push(i - width);
      if (i < width * (height - 1)) stack.push(i + width);
    }
    if (size > bestSize) { bestSize = size; best = labels; }
  }
  const solid = (x, y) => x >= 0 && y >= 0 && x < width && y < height && label[y * width + x] === best;
  // Moore boundary trace.
  const ring = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  const first = label.indexOf(best);
  let [x, y] = [first % width, Math.floor(first / width)];
  const start = [x, y], path = [];
  let direction = 6;
  do {
    path.push([x, y]);
    let turned = false;
    for (let k = 0; k < 8; k++) {
      const d = (direction + 6 + k) % 8;
      if (solid(x + ring[d][0], y + ring[d][1])) { x += ring[d][0]; y += ring[d][1]; direction = d; turned = true; break; }
    }
    if (!turned) break;
  } while ((x !== start[0] || y !== start[1]) && path.length < 5000);
  const centre = path.reduce(([a, b], [px2, py2]) => [a + px2 / path.length, b + py2 / path.length], [0, 0]);
  const points = [];
  for (let i = 0; i < path.length; i += 7) {
    let sx = 0, sy = 0;
    for (let k = -4; k <= 4; k++) { const p = path[(i + k + path.length) % path.length]; sx += p[0] / 9; sy += p[1] / 9; }
    // Pull in slightly so the texture edge never shows its transparent fringe.
    points.push([(sx + (centre[0] - sx) * 0.035) / width, (sy + (centre[1] - sy) * 0.035) / height].map((v) => Math.round(v * 1000) / 1000));
  }
  outlines.push(points);
  await sharp(join(cutouts, `mushroom-${n}.webp`)).flatten({ background: '#d9c3a3' }).webp({ quality: 84 }).toFile(join(out, `mushroom-${n}.webp`));
}
writeFileSync(join(root, 'src/lib/pizza-3d/mushroom-outlines.json'), `${JSON.stringify(outlines)}\n`);
