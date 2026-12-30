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

/**
 * Fills the unknown pixels of a square photo with matching patches from its clean areas, working
 * inwards from the edges of each hole. Only the inscribed circle is filled: a pizza is round.
 */
function repaint(rgb, known, size) {
  const block = 60, grid = 20;
  const blocked = new Int32Array((size + 1) * (size + 1));
  for (let y = 0; y < size; y++) for (let x = 0, row = 0; x < size; x++) {
    row += known[y * size + x] ? 0 : 1;
    blocked[(y + 1) * (size + 1) + x + 1] = blocked[y * (size + 1) + x + 1] + row;
  }
  const patches = [];
  for (let y = 0; y + block <= size; y += 2) for (let x = 0; x + block <= size; x += 2) {
    if (blocked[(y + block) * (size + 1) + x + block] - blocked[y * (size + 1) + x + block] - blocked[(y + block) * (size + 1) + x] + blocked[y * (size + 1) + x] === 0) patches.push([x, y]);
  }
  if (!patches.length) throw new Error('No clean patches in the source photo.');
  const source = rgb.slice(), used = new Map();
  const wanted = (x, y) => Math.hypot(x - size / 2, y - size / 2) < size / 2 + 4;
  const spots = [];
  for (let y = 0; y + block <= size; y += grid) for (let x = 0; x + block <= size; x += grid) spots.push([x, y]);
  spots.push(...spots.filter(([x]) => x === 0).map(([, y]) => [size - block, y]), ...spots.filter(([, y]) => y === 0).map(([x]) => [x, size - block]));
  const tally = ([ox, oy]) => {
    let have = 0, need = 0;
    for (let y = oy; y < oy + block; y += 2) for (let x = ox; x < ox + block; x += 2) { 
      if (known[y * size + x]) have++;
      // Only the middle must get filled here; neighbouring spots cover the rest.
      else if (Math.abs(x - ox - block / 2) <= 14 && Math.abs(y - oy - block / 2) <= 14 && wanted(x, y)) need++;
    }
    return need ? have : -1;
  };
  const score = spots.map(tally);
  for (;;) {
    let next = -1;
    for (let i = 0; i < spots.length; i++) if (score[i] > 0 && (next < 0 || score[i] > score[next])) next = i;
    if (next < 0) break;
    const [ox, oy] = spots[next];
    const sample = [];
    for (let y = 0; y < block; y += 3) for (let x = 0; x < block; x += 3) if (known[(oy + y) * size + ox + x]) sample.push([x, y]);
    let best = patches[0], bestCost = Infinity;
    for (let k = 0; k < 1100; k++) {
      const patch = patches[Math.floor(rand() * patches.length)];
      let cost = (used.get(`${patch[0] >> 5},${patch[1] >> 5}`) ?? 0) * 700 * sample.length;
      for (const [x, y] of sample) {
        const a = ((oy + y) * size + ox + x) * 3, b = ((patch[1] + y) * size + patch[0] + x) * 3;
        cost += (rgb[a] - source[b]) ** 2 + (rgb[a + 1] - source[b + 1]) ** 2 + (rgb[a + 2] - source[b + 2]) ** 2;
        if (cost > bestCost) break;
      }
      if (cost < bestCost) { bestCost = cost; best = patch; }
    }
    const cell = `${best[0] >> 5},${best[1] >> 5}`;
    used.set(cell, (used.get(cell) ?? 0) + 1);
    // Blend over the last few known pixels so the join does not show.
    // The brush has a wavy outline: straight edges are what the eye catches.
    const phase = rand() * 6.28;
    const brush = Array.from({ length: block * block }, (_, i) => {
      const dx = (i % block) - block / 2 + 0.5, dy = Math.floor(i / block) - block / 2 + 0.5, turn = Math.atan2(dy, dx);
      return Math.hypot(dx, dy) < 25 + 2.5 * Math.sin(turn * 3 + phase) + 2 * Math.sin(turn * 7 + phase * 2);
    });
    const depth = distanceFrom((i) => !known[(oy + Math.floor(i / block)) * size + ox + (i % block)], block, block);
    for (let y = 0; y < block; y++) for (let x = 0; x < block; x++) {
      if (!brush[y * block + x]) continue;
      const i = (oy + y) * size + ox + x, b = ((best[1] + y) * size + best[0] + x) * 3;
      const keep = known[i] ? Math.min(1, depth[y * block + x] / 13) : 0;
      for (let c = 0; c < 3; c++) rgb[i * 3 + c] = rgb[i * 3 + c] * keep + source[b + c] * (1 - keep);
    }
    brush.forEach((painted, i) => { if (painted) known[(oy + Math.floor(i / block)) * size + ox + (i % block)] = 1; });
    spots.forEach((spot, i) => { if (Math.abs(spot[0] - ox) < block && Math.abs(spot[1] - oy) < block) score[i] = tally(spot); });
  }
  return Uint8Array.from(rgb);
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

// ---- Pesto, Alfredo and Rosa: clean areas of each menu photo, given by hand as polygons.
// "holes" are toppings to leave out [x, y, radius x, radius y]; "cuts" are slice lines.
const inPolygon = (points, x, y) => {
  let hit = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, ay] = points[i], [bx, by] = points[j];
    if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
  }
  return hit;
};
const sauces = {
  pesto: {
    zones: [
      [[115, 400], [420, 368], [590, 360], [585, 390], [490, 520], [330, 690], [310, 640], [180, 620], [110, 560]],
      [[110, 130], [230, 115], [420, 185], [560, 300], [530, 330], [420, 345], [150, 355], [110, 330]],
      [[700, 360], [960, 300], [1060, 310], [1080, 710], [810, 780], [430, 730], [480, 620], [640, 420]],
      [[570, 110], [880, 20], [1000, 150], [980, 250], [880, 280], [670, 285], [600, 200]],
    ],
    holes: [[450, 408, 42, 42], [380, 465, 68, 46], [245, 550, 40, 48], [177, 214, 48, 26], [325, 222, 42, 50], [255, 300, 58, 56], [480, 218, 50, 64], [512, 323, 42, 26], [348, 340, 28, 32], [548, 250, 26, 24]],
    cuts: [[[650, 330], [700, 480]], [[700, 480], [780, 660]], [[780, 660], [805, 830]]],
  },
  alfredo: {
    zones: [
      [[150, 90], [300, 30], [375, 85], [570, 320], [585, 368], [130, 398], [75, 380], [95, 250]],
      [[375, 10], [790, 10], [700, 215], [625, 320], [510, 180]],
      [[840, 30], [940, 20], [1010, 160], [1040, 185], [700, 325], [745, 240]],
      [[690, 385], [1000, 285], [1070, 262], [1080, 420], [1000, 508], [800, 418]],
      [[110, 475], [565, 415], [300, 720], [250, 670], [130, 600]],
      [[625, 440], [715, 690], [765, 790], [345, 790], [355, 750]],
      [[685, 430], [780, 455], [1070, 590], [1010, 720], [900, 780], [805, 800], [735, 560]],
    ],
    holes: [[290, 65, 48, 52], [205, 175, 48, 30], [410, 170, 66, 72], [190, 300, 64, 50], [460, 25, 44, 38], [680, 45, 54, 62], [645, 245, 64, 64], [890, 98, 72, 36], [935, 235, 48, 32], [840, 385, 74, 62], [1040, 350, 66, 44], [320, 490, 66, 64], [258, 620, 66, 54], [590, 515, 88, 40], [700, 760, 64, 86], [510, 795, 70, 46], [965, 625, 72, 68], [880, 735, 70, 62]],
    cuts: [],
  },
  rose: {
    zones: [
      [[695, 392], [840, 455], [1090, 580], [1000, 640], [985, 720], [805, 790], [715, 480]],
      [[670, 338], [1000, 232], [1095, 212], [1100, 530], [960, 475], [800, 405]],
      [[840, 30], [940, 30], [1005, 110], [1045, 175], [700, 300], [790, 150]],
      [[345, 720], [490, 520], [625, 405], [680, 560], [735, 780], [345, 785], [315, 740]],
      [[120, 445], [565, 370], [400, 565], [240, 710], [150, 600]],
      [[140, 122], [540, 305], [560, 335], [115, 385], [130, 250]],
      [[575, 30], [770, 60], [645, 300]],
    ],
    holes: [[240, 48], [283, 30], [360, 30], [433, 33], [208, 90], [328, 88], [440, 92], [355, 130], [527, 67], [524, 133], [415, 162], [562, 195], [196, 180], [267, 236], [435, 255], [395, 294], [231, 345], [523, 347], [69, 378], [238, 414], [118, 452], [425, 439], [201, 492], [353, 499], [262, 552], [195, 572], [605, 493], [646, 577], [434, 643], [508, 672], [249, 680], [563, 730], [638, 707], [725, 682], [562, 428], [620, 375], [610, 410], [470, 520], [372, 605]].map(([x, y]) => [x, y, 44, 42]).concat([[600, 35, 45, 48], [702, 60, 48, 50], [770, 108, 42, 48], [688, 210, 48, 50], [877, 83, 56, 44], [893, 198, 50, 54], [968, 185, 50, 46], [1047, 253, 60, 44], [875, 297, 62, 46], [770, 350, 48, 60], [902, 383, 58, 56], [1060, 415, 62, 52], [895, 490, 54, 44], [988, 488, 64, 56], [832, 602, 68, 68], [832, 770, 58, 34]]),
    cuts: [],
  },
};
for (const [name, { zones, holes, cuts }] of Object.entries(sauces)) {
  const photo = await load(`menu/${name}-1122.webp`);
  const red = distanceFrom((i) => photo.data[i * 4] > 130 && photo.data[i * 4] > photo.data[i * 4 + 1] * 2.3, photo.w, photo.h);
  const clean = new Uint8Array(photo.w * photo.h);
  for (let i = 0; i < clean.length; i++) {
    const x = i % photo.w, y = Math.floor(i / photo.w);
    clean[i] = zones.some((zone) => inPolygon(zone, x, y)) && (name === 'rose' || red[i] > 13)
      && !holes.some(([cx, cy, rx, ry]) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1)
      && !cuts.some(([[ax, ay], [bx, by]]) => {
        const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
        return Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)) < 12;
      }) ? 1 : 0;
  }
  // Straighten the photo (it was taken at an angle), then repaint what is not clean.
  const size = 1024, flat = new Float32Array(size * size * 3), known = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const sx = 600 + ((x + 0.5) / size - 0.5) * 1000, sy = 400 + ((y + 0.5) / size - 0.5) * 796;
    const x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0, to = y * size + x;
    known[to] = clean[Math.round(sy) * photo.w + Math.round(sx)];
    for (let c = 0; c < 3; c++) {
      const at = (xx, yy) => photo.data[(yy * photo.w + xx) * 4 + c];
      flat[to * 3 + c] = (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
    }
  }
  const texture = repaint(flat, known, size);
  await save(texture, 1024, 1024, `${name}-top.webp`, 72);
  const height = new Uint8Array(1024 * 1024);
  for (let i = 0; i < height.length; i++) height[i] = Math.min(255, 40 + 0.5 * texture[i * 3 + 1] + 0.35 * texture[i * 3 + 2]);
  await sharp(Buffer.from(height), { raw: { width: 1024, height: 1024, channels: 1 } }).blur(2.2).resize(512).webp({ quality: 76 }).toFile(join(out, `${name}-relief.webp`));
}

// ---- Toppings cut out of the photos: an ellipse [x, y, radius x, radius y, degrees] straightened to a square.
const photos = {
  rose: await load('menu/rose-1122.webp'), margherita: await load('menu/margherita-1122.webp'), regular: await load('menu/regular-toppings-1122.webp'),
};
const cut = async (name, from, [cx, cy, rx, ry, degrees = 0], paint = (rgb) => rgb, size = 128) => {
  const { data, w: pw } = photos[from];
  const rgb = new Uint8Array(size * size * 3), t = (degrees * Math.PI) / 180;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let u = (x + 0.5) / size * 2 - 1, v = (y + 0.5) / size * 2 - 1;
    const reach = Math.hypot(u, v);
    if (reach > 0.97) { u *= 0.97 / reach; v *= 0.97 / reach; } // carry the skin colour past the edge
    const sx = cx + u * rx * Math.cos(t) - v * ry * Math.sin(t), sy = cy + u * rx * Math.sin(t) + v * ry * Math.cos(t);
    const x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0;
    const at = (xx, yy, c) => data[(yy * pw + xx) * 4 + c];
    const colour = [0, 1, 2].map((c) => (at(x0, y0, c) * (1 - fx) + at(x0 + 1, y0, c) * fx) * (1 - fy) + (at(x0, y0 + 1, c) * (1 - fx) + at(x0 + 1, y0 + 1, c) * fx) * fy);
    paint(colour).forEach((value, c) => { rgb[(y * size + x) * 3 + c] = Math.min(255, value); });
  }
  await save(rgb, size, size, `${name}.webp`, 86);
};
// Black olives are the same slices, recoloured: the photo of the black ones is too small and dark to use.
const black = ([r, g, b]) => { const light = (r * 0.3 + g * 0.6 + b * 0.1) / 160; return [22 + 44 * light ** 2.2, 17 + 36 * light ** 2.2, 18 + 33 * light ** 2.2]; };
const oliveSlices = [[605.5, 493, 36, 33.5], [646, 577, 36, 34], [262, 552, 36, 33]];
for (const [i, slice] of oliveSlices.entries()) {
  await cut(`green-olive-${i + 1}`, 'rose', slice);
  await cut(`black-olive-${i + 1}`, 'rose', slice, black);
}
await cut('tomato-1', 'rose', [832, 602, 60, 43, 50]);
await cut('tomato-2', 'margherita', [857, 596, 62, 45, 50]);
await cut('egg-1', 'regular', [737, 600, 47, 47]);
await cut('egg-2', 'regular', [809, 555, 47, 53]);
await sharp(join(images, 'menu/special-toppings-1122.webp')).extract({ left: 525, top: 330, width: 170, height: 170 }).resize(192).webp({ quality: 84 }).toFile(join(out, 'tuna.webp'));

// ---- Extra cheese: thin baked patches with golden blisters, from the margherita photo. The edge is
// ragged and fades out, because melted cheese runs into the pizza instead of ending in a rim.
{
  const lattice = Float32Array.from({ length: 64 * 64 }, rand);
  const wave = (x, y) => {
    const x0 = Math.floor(x), y0 = Math.floor(y), ease = (t) => t * t * (3 - 2 * t), fx = ease(x - x0), fy = ease(y - y0);
    const v = (a, b) => lattice[(b & 63) * 64 + (a & 63)];
    return (v(x0, y0) * (1 - fx) + v(x0 + 1, y0) * fx) * (1 - fy) + (v(x0, y0 + 1) * (1 - fx) + v(x0 + 1, y0 + 1) * fx) * fy;
  };
  for (const [n, cx, cy, radius] of [[1, 325, 584, 33], [2, 508, 580, 50], [3, 577, 578, 49]]) {
    const cheese = await sharp(join(images, 'menu/margherita-1122.webp')).extract({ left: cx - radius, top: cy - radius, width: radius * 2, height: radius * 2 })
      .resize(256, 256, { kernel: 'lanczos3' }).removeAlpha().raw().toBuffer();
    const rgba = new Uint8Array(256 * 256 * 4);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
      const from = (y * 256 + x) * 3, to = (y * 256 + x) * 4;
      const ragged = 0.55 * wave(x / 46 + n * 9, y / 46) + 0.3 * wave(x / 17, y / 17 + n * 7) + 0.15 * wave(x / 6 + n * 5, y / 6);
      const body = 1.02 - Math.hypot(x - 127.5, y - 127.5) / 128 + (ragged - 0.5) * 1.25;
      const alpha = Math.max(0, Math.min(1, (body - 0.14) / 0.34)) * Math.min(1, (128 - Math.hypot(x - 127.5, y - 127.5)) / 12);
      // The photo was shot darker and warmer than the pizza it lands on.
      for (let c = 0; c < 3; c++) rgba[to + c] = 255 * (cheese[from + c] / 255) ** [0.72, 0.74, n === 1 ? 0.84 : 0.7][c];
      rgba[to + 3] = Math.max(1, 255 * alpha);
    }
    await sharp(rgba, { raw: { width: 256, height: 256, channels: 4 } }).webp({ quality: 80 }).toFile(join(out, `melted-cheese-${n}.webp`));
  }
}

// ---- Hot pepper: the restaurant serves green rings, the photo shows red ones. Same rings, recoloured:
// the share of green in a red pixel tells skin, flesh and seeds apart.
const chiliRamp = [[0.05, [50, 88, 20]], [0.16, [82, 126, 32]], [0.32, [136, 170, 66]], [0.5, [196, 208, 122]], [0.75, [240, 232, 178]]];
function greenChili(r, g) {
  const t = Math.min(0.749, Math.max(0.05, g / Math.max(1, r)));
  const k = chiliRamp.findIndex((_, i) => t < chiliRamp[i + 1][0]);
  const [[a, from], [b, to]] = [chiliRamp[k], chiliRamp[k + 1]];
  return from.map((c, i) => (c + ((to[i] - c) * (t - a)) / (b - a)) * Math.min(1.12, r / 215));
}
{
  const { data, w } = await load('menu/regular-toppings-1122.webp');
  const at = (x, y, c) => {
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, p = (px, py) => data[(py * w + px) * 4 + c];
    return (p(x0, y0) * (1 - fx) + p(x0 + 1, y0) * fx) * (1 - fy) + (p(x0, y0 + 1) * (1 - fx) + p(x0 + 1, y0 + 1) * fx) * fy;
  };
  const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  // Cut faces as ellipses: [x, y, radius x, radius y, degrees].
  const rings = [[741.2, 339, 28, 24, -14], [819.5, 252.5, 31, 23.5, 22], [828, 356, 29.5, 21.5, 80]];
  for (const [n, [cx, cy, rx, ry, degrees]] of rings.entries()) {
    const size = 192, rgba = Buffer.alloc(size * size * 4);
    const cos = Math.cos((degrees * Math.PI) / 180), sin = Math.sin((degrees * Math.PI) / 180);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const u = ((x + 0.5) / size) * 2 - 1, v = ((y + 0.5) / size) * 2 - 1;
      const px = cx + u * rx * cos - v * ry * sin, py = cy + u * rx * sin + v * ry * cos;
      const red = at(px, py, 0), green = at(px, py, 1), to = (y * size + x) * 4;
      greenChili(red, green).forEach((c, i) => { rgba[to + i] = Math.min(255, c); });
      // Between the seeds the photo shows whatever lay underneath; there the ring is open.
      rgba[to + 3] = 255 * Math.max(smooth(0.7, 0.8, Math.hypot(u, v)), smooth(34, 56, green));
    }
    await sharp(rgba, { raw: { width: size, height: size, channels: 4 } }).webp({ quality: 86 }).toFile(join(out, `chili-${n + 1}.webp`));
  }
  const [cx, cy, r] = [785, 304, 84], bowl = Buffer.alloc(r * r * 4 * 3);
  for (let y = 0; y < r * 2; y++) for (let x = 0; x < r * 2; x++) {
    const [red, green, blue] = [0, 1, 2].map((c) => at(cx - r + x, cy - r + y, c));
    const paint = Math.max(smooth(0.12, 0.45, (red - green) / Math.max(1, red)) * smooth(0, 6, 96 - Math.hypot(x - r, y - r)), smooth(0, 8, 74 - Math.hypot(x - r, y - r)));
    greenChili(red, green).forEach((c, i) => { bowl[(y * r * 2 + x) * 3 + i] = Math.min(255, c * paint + [red, green, blue][i] * (1 - paint)); });
  }
  mkdirSync(join(out, 'thumbs'), { recursive: true });
  await sharp(bowl, { raw: { width: r * 2, height: r * 2, channels: 3 } }).resize(128).webp({ quality: 80 }).toFile(join(out, 'thumbs/pepper.webp'));
}

// ---- Buttons: every topping in its bowl, or a cutout where the bowl shows it sliced differently from the pizza.
const thumbs = join(out, 'thumbs');
mkdirSync(thumbs, { recursive: true });
const bowls = {
  'green-olives': ['regular', 555, 172, 84], olives: ['regular', 345, 294, 84], corn: ['regular', 565, 407, 84], onion: ['regular', 326, 537, 84], egg: ['regular', 768, 560, 84],
  'extra-cheese': ['special', 218, 412, 150], tuna: ['special', 608, 413, 112], bulgarian: ['special', 922, 413, 116],
};
for (const [name, [photo, x, y, r]] of Object.entries(bowls)) {
  await sharp(join(images, `menu/${photo}-toppings-1122.webp`)).extract({ left: x - r, top: y - r, width: r * 2, height: r * 2 }).resize(128).webp({ quality: 80 }).toFile(join(thumbs, `${name}.webp`));
}
await sharp(join(cutouts, 'mushrooms.webp')).resize(128, 128, { fit: 'cover' }).flatten({ background: '#efe6d6' }).webp({ quality: 80 }).toFile(join(thumbs, 'mushrooms.webp'));
await sharp(join(images, 'menu/margherita-1122.webp')).extract({ left: 795, top: 534, width: 124, height: 124 }).resize(128).webp({ quality: 80 }).toFile(join(thumbs, 'tomato.webp'));
