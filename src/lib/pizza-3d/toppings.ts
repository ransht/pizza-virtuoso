import {
  BoxGeometry, BufferGeometry, Color, ExtrudeGeometry, Float32BufferAttribute, IcosahedronGeometry, MeshStandardMaterial,
  QuadraticBezierCurve3, RepeatWrapping, Shape, SphereGeometry, TubeGeometry, Vector2, Vector3,
  type MeshStandardMaterialParameters, type Texture,
} from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import outlines from './mushroom-outlines.json';
import type { SizeId, ToppingId } from './order';

/**
 * How each topping looks: solid pieces, most of them wrapped in photos of the real thing.
 * Sizes are in pizza units (1 = radius of a large pizza). Pieces rest on y = 0.
 */
export interface ToppingLook {
  /** Pieces on a whole pizza. Always a multiple of 4, so every quarter gets the same share. */
  pieces: Record<SizeId, number>;
  /** Roughly half a piece: keeps pieces apart and inside their quarter. */
  reach: number;
  /** How far a piece may lean, in radians. */
  lean: number;
  /** Raised a little so crossing pieces lie on each other instead of merging. */
  lift: number;
  textures: string[];
  build(maps: Texture[]): { geometry: BufferGeometry; material: MeshStandardMaterial }[];
}

/** Grid of rows around a circle, with the seam between last and first column smoothed. */
export function ringGeometry(rows: number, columns: number, point: (row: number, angle: number) => { p: number[]; uv?: number[]; colour?: Color; alpha?: number }) {
  const position: number[] = [], uv: number[] = [], color: number[] = [], index: number[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c <= columns; c++) {
    const v = point(r, (c / columns) * Math.PI * 2);
    position.push(...v.p); uv.push(...(v.uv ?? [0, 0]));
    color.push(v.colour?.r ?? 1, v.colour?.g ?? 1, v.colour?.b ?? 1, v.alpha ?? 1);
    if (r < rows - 1 && c < columns) {
      const a = r * (columns + 1) + c, b = a + columns + 1;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setAttribute('color', new Float32BufferAttribute(color, 4));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const normal = geometry.getAttribute('normal');
  for (let r = 0; r < rows; r++) {
    const a = r * (columns + 1), b = a + columns;
    const x = normal.getX(a) + normal.getX(b), y = normal.getY(a) + normal.getY(b), z = normal.getZ(a) + normal.getZ(b);
    const l = Math.hypot(x, y, z) || 1;
    normal.setXYZ(a, x / l, y / l, z / l); normal.setXYZ(b, x / l, y / l, z / l);
  }
  return geometry;
}

/** A slice seen from above: a photo laid over a round profile of [distance from centre, height]. */
function slice(profile: number[][], width: number, depth: number, options: { wobble?: number; seed?: number; sag?: number; columns?: number } = {}) {
  const { wobble = 0, seed = 0, sag = 0, columns = 28 } = options;
  return ringGeometry(profile.length, columns, (row, angle) => {
    const [r, y] = profile[row];
    const uneven = 1 + wobble * (Math.sin(angle * 2 + seed) + 0.6 * Math.sin(angle * 3 + seed * 2.3) + 0.35 * Math.sin(angle * 5 + seed * 3.7));
    const x = Math.cos(angle) * r * uneven, z = Math.sin(angle) * r * uneven;
    return { p: [x * width, y - sag * x * x, z * depth], uv: [0.5 + Math.cos(angle) * r * 0.475, 0.5 - Math.sin(angle) * r * 0.475] };
  });
}

const material = (parameters: MeshStandardMaterialParameters) => new MeshStandardMaterial(parameters);
const noise = (x: number, y: number, z: number) => Math.sin(x * 1.7 + y * 2.3 + 0.5) * Math.cos(z * 1.9 - x * 1.1) + 0.5 * Math.sin(x * 4.1 - z * 3.3 + y * 2.7);

/**
 * Olive slices: a flat, paler cut face, dark skin bulging around the side, an off-centre uneven hole,
 * and here and there the closed end of an olive. Identical shiny rings read as metal nuts.
 */
function oliveSlice(seed: number, oval: number, skin: Color) {
  const face = new Color('#ffffff');
  const profile: [number, number, Color][] = [
    [0.9, -0.004, skin], [0.99, 0.004, skin], [1, 0.01, skin], [0.975, 0.0155, skin], [0.925, 0.0178, face],
    [0.7, 0.0182, face], [0.45, 0.0175, face], [0.4, 0.013, skin], [0.4, -0.004, skin],
  ];
  return ringGeometry(profile.length, 32, (row, angle) => {
    const [r, y, colour] = profile[row];
    const hole = Math.max(0, 1 - (r - 0.4) / 0.35); // 1 at the hole, 0 on the outside
    const uneven = 1 + 0.02 * Math.sin(angle * 2 + seed) + 0.014 * Math.sin(angle * 3 + seed * 2.3)
      + hole * (0.12 * Math.sin(angle * 2 + seed * 1.7) + 0.09 * Math.sin(angle * 5 + seed));
    const x = Math.cos(angle) * r * uneven + hole * 0.06 * Math.cos(seed), z = Math.sin(angle) * r * uneven + hole * 0.06 * Math.sin(seed);
    return { p: [x * 0.055, y - 0.9 * (x * 0.055) ** 2 * (1 + Math.sin(seed)), z * 0.055 * oval], uv: [0.5 + x * 0.465, 0.5 - z * 0.465], colour };
  });
}
function oliveEnd(skin: Color) {
  const dark = skin.clone().multiplyScalar(0.72);
  const profile: [number, number][] = [[0.9, -0.004], [1, 0.006], [0.93, 0.019], [0.75, 0.03], [0.48, 0.037], [0.2, 0.0395], [0, 0.0385]];
  // The texture's skin colour is taken from one spot near the edge of the slice.
  return ringGeometry(profile.length, 24, (row, angle) => ({
    p: [Math.cos(angle) * profile[row][0] * 0.047, profile[row][1], Math.sin(angle) * profile[row][0] * 0.041],
    uv: [0.5 + 0.4 * Math.cos(angle * 0.2 + 2), 0.5 + 0.4 * Math.sin(angle * 0.2 + 2)], colour: row > 4 ? dark : skin,
  }));
}
const olives = (colour: 'green' | 'black'): ToppingLook => ({
  pieces: { M: 24, L: 32, XL: 44 }, reach: 0.055, lean: 0.2, lift: 0,
  textures: [1, 2, 3].map((n) => `${colour}-olive-${n}`),
  build: (maps) => {
    const green = colour === 'green';
    const skin = new Color(green ? '#8f9a5a' : '#8a8088');
    const materials = maps.map((map) => material({ map, vertexColors: true, color: green ? '#c3d6a6' : '#ffffff', roughness: green ? 0.46 : 0.4 }));
    const slices = [[0.7, 0.93], [2.9, 0.84], [4.8, 0.97], [1.8, 0.88], [5.9, 0.95]].map(([seed, oval], i) => ({ geometry: oliveSlice(seed, oval, skin), material: materials[i % 3] }));
    return [...slices, { geometry: oliveEnd(skin), material: materials[0] }];
  },
});

function mushroom(outline: number[][]) {
  const size = 0.27;
  const shape = new Shape(outline.map(([x, y]) => new Vector2((x - 0.5) * size, (0.5 - y) * size)));
  const geometry = new ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 1 });
  const position = geometry.getAttribute('position'), uv = geometry.getAttribute('uv');
  for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / size + 0.5, position.getY(i) / size + 0.5);
  geometry.rotateX(-Math.PI / 2);
  // Slices droop a little as they bake.
  for (let i = 0; i < position.count; i++) position.setY(i, position.getY(i) + 0.004 - 0.9 * position.getX(i) ** 2);
  geometry.computeVertexNormals();
  return geometry;
}

function cornKernel() {
  const geometry = new SphereGeometry(1, 12, 9);
  const position = geometry.getAttribute('position'), colours: number[] = [];
  const tip = new Color('#f3dc8c'), body = new Color('#f2b411'), colour = new Color();
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    const narrow = 1 - 0.32 * Math.max(0, x); // the end that sat on the cob
    position.setXYZ(i, x * 0.026, 0.011 + Math.sign(y) * Math.abs(y) ** 0.8 * 0.014 * narrow, Math.sign(z) * Math.abs(z) ** 0.8 * 0.021 * narrow);
    colour.copy(body).lerp(tip, Math.max(0, x - 0.45) * 1.6);
    colours.push(colour.r, colour.g, colour.b);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function onionRing(radius: number, oval: number, seed: number) {
  // Thin wall: purple skin outside, nearly white inside.
  const wall = [[1, -0.003, '#6f2a5a'], [1.02, 0.005, '#8a3a72'], [1, 0.0125, '#a45c8e'], [0.95, 0.0145, '#d9b3cd'], [0.88, 0.0145, '#f0e2ec'], [0.82, 0.012, '#eedfe9'], [0.8, 0.005, '#d8bace'], [0.82, -0.003, '#c39ab6']] as const;
  return ringGeometry(wall.length, 40, (row, angle) => {
    const [scale, y, colour] = wall[row];
    const r = radius * scale * (1 + 0.08 * Math.sin(angle * 2 + seed) + 0.06 * Math.sin(angle * 3 + seed * 2) + 0.03 * Math.sin(angle * 5 + seed * 3));
    return { p: [Math.cos(angle) * r, y + 0.006 * (1 + Math.sin(angle * 2 + seed * 1.7)), Math.sin(angle) * r * oval], colour: new Color(colour) };
  });
}

function pepperStrip(bend: number, length: number) {
  const curve = new QuadraticBezierCurve3(new Vector3(-length / 2, 0, 0), new Vector3(0, 0.012, bend), new Vector3(length / 2, 0, bend * 0.1));
  const rows = 18, sides = 8;
  const geometry = new TubeGeometry(curve, rows, 0.0125, sides);
  const position = geometry.getAttribute('position'), colours: number[] = [];
  const skin = new Color('#b9150c'), flesh = new Color('#e2502f'), colour = new Color(), centre = new Vector3();
  for (let i = 0; i < position.count; i++) {
    const t = Math.floor(i / (sides + 1)) / rows;
    curve.getPointAt(t, centre);
    const taper = Math.min(1, 0.25 + 5 * Math.min(t, 1 - t));
    const y = centre.y + (position.getY(i) - centre.y) * taper * 0.62;
    position.setXYZ(i, centre.x + (position.getX(i) - centre.x) * taper, y + 0.006, centre.z + (position.getZ(i) - centre.z) * taper);
    colour.copy(skin).lerp(flesh, position.getZ(i) < centre.z ? 0.7 : 0);
    colours.push(colour.r, colour.g, colour.b);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** Joins the separate faces, so light rolls softly over the edges. */
function welded(geometry: BufferGeometry) {
  geometry.deleteAttribute('uv'); geometry.deleteAttribute('normal');
  return mergeVertices(geometry, 1e-4);
}

function tunaFlake(seed: number) {
  const geometry = welded(new IcosahedronGeometry(1, 5));
  const position = geometry.getAttribute('position'), uv: number[] = [];
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    // Muscle fibres run along x, so the flake is ridged across z.
    const r = 1 + 0.2 * noise(x * 1.4 + seed, y * 1.4, z * 2 + seed) + 0.05 * Math.sin(z * 15 + x * 2.5 + seed);
    position.setXYZ(i, x * r * 0.062, Math.max(-0.004, 0.007 + y * r * 0.0165), z * r * 0.036);
    uv.push(0.5 + position.getX(i) * 4.2 + seed * 0.23, 0.5 + position.getZ(i) * 4.2 + seed * 0.31);
  }
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  return geometry;
}

function cheeseCube(seed: number) {
  const geometry = welded(new BoxGeometry(1, 1, 1, 6, 6, 6));
  const position = geometry.getAttribute('position');
  const p = new Vector3(), round = new Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    round.copy(p).normalize().multiplyScalar(0.66);
    p.lerp(round, 0.2).multiplyScalar(1 + 0.055 * noise(p.x * 6 + seed, p.y * 6, p.z * 6 - seed));
    position.setXYZ(i, p.x * 0.06, 0.015 + p.y * 0.042, p.z * 0.052);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function meltedCheese(seed: number) {
  const profile = [[1, -0.003, 0], [0.9, 0.003, 0.55], [0.74, 0.009, 1], [0.5, 0.0145, 1], [0.25, 0.0165, 1], [0, 0.017, 1]];
  return ringGeometry(profile.length, 36, (row, angle) => {
    const [r, y, alpha] = profile[row];
    const reach = 0.088 * r * (1 + 0.16 * Math.sin(angle * 2 + seed) + 0.12 * Math.sin(angle * 3 + seed * 2.7) + 0.07 * Math.sin(angle * 5 + seed * 1.3));
    const x = Math.cos(angle) * reach, z = Math.sin(angle) * reach;
    return { p: [x, y + 0.002 * noise(x * 40, seed, z * 40) * alpha, z], uv: [x * 4 + seed * 0.3, z * 4 + seed * 0.2], alpha };
  });
}

export const LOOKS: Record<ToppingId, ToppingLook> = {
  'extra-cheese': {
    pieces: { M: 20, L: 28, XL: 36 }, reach: 0.085, lean: 0, lift: 0, textures: ['mozzarella'],
    build: ([map]) => {
      map.wrapS = map.wrapT = RepeatWrapping;
      const shared = material({ map, roughness: 0.4, vertexColors: true, transparent: true, depthWrite: false });
      return [1, 2.6, 4.4].map((seed) => ({ geometry: meltedCheese(seed), material: shared }));
    },
  },
  egg: {
    pieces: { M: 8, L: 12, XL: 16 }, reach: 0.105, lean: 0.015, lift: 0.006, textures: ['egg-1', 'egg-2'],
    build: (maps) => maps.map((map, i) => ({
      geometry: slice([[0.97, -0.004], [1, 0.006], [0.98, 0.013], [0.93, 0.0155], [0.56, 0.0165], [0.5, 0.0195], [0.3, 0.022], [0, 0.023]], 0.105, 0.105 * [0.96, 1.06][i], { wobble: 0.012, seed: i * 3 }),
      material: material({ map, roughness: 0.45 }),
    })),
  },
  tomato: {
    pieces: { M: 12, L: 16, XL: 20 }, reach: 0.085, lean: 0.08, lift: 0.002, textures: ['tomato-1', 'tomato-2'],
    build: (maps) => maps.map((map, i) => ({
      geometry: slice([[0.93, -0.004], [1, 0.008], [0.99, 0.018], [0.94, 0.024], [0.7, 0.026], [0.35, 0.025], [0, 0.0255]], 0.092, 0.069, { wobble: 0.015, seed: i * 2 + 1 }),
      material: material({ map, roughness: 0.28 }),
    })),
  },
  mushrooms: {
    pieces: { M: 12, L: 16, XL: 24 }, reach: 0.1, lean: 0.04, lift: 0.003, textures: ['mushroom-1', 'mushroom-2'],
    build: (maps) => maps.map((map, i) => ({ geometry: mushroom(outlines[i]), material: material({ map, roughness: 0.6, color: '#f0dcc0' }) })),
  },
  tuna: {
    pieces: { M: 20, L: 28, XL: 36 }, reach: 0.065, lean: 0.12, lift: 0.002, textures: ['tuna'],
    build: ([map]) => {
      map.wrapS = map.wrapT = RepeatWrapping;
      const shared = material({ map, roughness: 0.62 });
      return [0.4, 2.2, 3.9].map((seed) => ({ geometry: tunaFlake(seed), material: shared }));
    },
  },
  bulgarian: {
    pieces: { M: 20, L: 28, XL: 36 }, reach: 0.05, lean: 0.22, lift: 0.001, textures: [],
    build: () => {
      const shared = material({ color: '#f4efe0', roughness: 0.72 });
      return [0.3, 1.9].map((seed) => ({ geometry: cheeseCube(seed), material: shared }));
    },
  },
  onion: {
    pieces: { M: 12, L: 16, XL: 20 }, reach: 0.1, lean: 0.05, lift: 0.008, textures: [],
    build: () => {
      const shared = material({ vertexColors: true, roughness: 0.38 });
      return [[0.115, 0.82, 0.5], [0.085, 0.92, 2.2], [0.1, 0.7, 4]].map(([r, oval, seed]) => ({ geometry: onionRing(r, oval, seed), material: shared }));
    },
  },
  'green-olives': olives('green'),
  olives: olives('black'),
  pepper: {
    pieces: { M: 20, L: 28, XL: 36 }, reach: 0.065, lean: 0.08, lift: 0.004, textures: [],
    build: () => {
      const shared = material({ vertexColors: true, roughness: 0.3 });
      return [[0.05, 0.15], [-0.075, 0.13], [0.025, 0.17]].map(([bend, length]) => ({ geometry: pepperStrip(bend, length), material: shared }));
    },
  },
  corn: {
    pieces: { M: 56, L: 76, XL: 100 }, reach: 0.028, lean: 0.35, lift: 0.001, textures: [],
    build: () => [{ geometry: cornKernel(), material: material({ vertexColors: true, roughness: 0.34 }) }],
  },
};
