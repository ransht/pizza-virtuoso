import {
  BufferGeometry, Color, CylinderGeometry, DirectionalLight, ExtrudeGeometry, Float32BufferAttribute, Fog, Group,
  HemisphereLight, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshStandardMaterial, MirroredRepeatWrapping,
  NeutralToneMapping, NoColorSpace, Object3D, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator,
  RepeatWrapping, Scene, Shape, SRGBColorSpace, TextureLoader, Vector2, WebGLRenderer,
  type Texture,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import outlines from './mushroom-outlines.json';
import { PIZZA_QUARTERS, type PizzaQuarter, type SelectedTopping, type SizeId, type ToppingId } from './order';

/** Radius of each size; 1 is a large pizza. Estimates until the real diameters are known. */
const RADIUS: Record<SizeId, number> = { M: 0.84, L: 1, XL: 1.18 };
/** Pieces on a whole pizza. Always a multiple of 4, so every quarter gets the same share. */
const PIECES: Record<ToppingId, Record<SizeId, number>> = {
  'green-olives': { M: 24, L: 32, XL: 44 },
  mushrooms: { M: 12, L: 16, XL: 24 },
};
const BACKGROUND = '#1a1411';
const CRUST_REPEAT = 2;
/** World width covered by the cheese texture; keeps bubbles the same size on every pizza. */
const CHEESE_SPAN = 2.06;

function randomFrom(text: string) {
  let n = 2166136261;
  for (const char of text) n = Math.imul(n ^ char.charCodeAt(0), 16777619);
  return () => {
    n = (n + 0x6d2b79f5) | 0;
    let t = Math.imul(n ^ (n >>> 15), n | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Gentle unevenness of the baked surface, in pizza-relative coordinates (-1..1). */
const cheeseHeight = (x: number, z: number) =>
  0.05 + 0.006 * Math.sin(x * 7.1 + 1.3) * Math.cos(z * 6.3 - 0.4) + 0.004 * Math.sin(x * 13.7 - z * 11.2)
  - 0.008 * (x * x + z * z);

/** Hand-stretched rim: whole-number frequencies so the circle closes. */
const rim = (a: number) => 0.012 * Math.sin(a * 3 + 0.6) + 0.007 * Math.sin(a * 7 + 2.1) + 0.004 * Math.sin(a * 13 + 4);
const puff = (a: number) => 1 + 0.16 * Math.sin(a * 5 + 1) + 0.12 * Math.sin(a * 9 + 3.3) + 0.08 * Math.sin(a * 17);

/** Grid of rows around a circle, with the seam between last and first column smoothed. */
function ringGeometry(rows: number, columns: number, point: (row: number, angle: number) => { p: number[]; uv: number[]; alpha: number }) {
  const position: number[] = [], uv: number[] = [], color: number[] = [], index: number[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c <= columns; c++) {
    const v = point(r, (c / columns) * Math.PI * 2);
    position.push(...v.p); uv.push(...v.uv); color.push(1, 1, 1, v.alpha);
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

function crustGeometry(columns: number) {
  // Texture rows follow the arc length and mirror near the widest point, so nothing stretches.
  // Cross-section from under the outer edge, over the top, down to the sauce: [distance from edge, height, texture row].
  const profile = [
    [0.045, 0, 0.47], [0.012, 0.008, 0.32], [0, 0.03, 0.2], [0.005, 0.055, 0.08], [0.011, 0.068, 0.02], [0.026, 0.084, 0.13], [0.052, 0.097, 0.27],
    [0.08, 0.094, 0.41], [0.104, 0.079, 0.54], [0.124, 0.062, 0.64], [0.142, 0.054, 0.73], [0.166, 0.051, 0.86], [0.194, 0.05, 1],
  ];
  return ringGeometry(profile.length, columns, (row, angle) => {
    const [inset, height, v] = profile[row];
    const outer = Math.max(0, 1 - inset / 0.15);
    const r = 1 + rim(angle) * outer - inset * (1 + 0.1 * Math.sin(angle * 4 + 2) * (1 - outer));
    const x = Math.cos(angle) * r, z = Math.sin(angle) * r;
    const settle = Math.min(1, Math.max(0, (inset - 0.1) / 0.05));
    const y = row < 2 ? height : height * puff(angle) * (1 - settle) + (cheeseHeight(x, z) + 0.004) * settle;
    return { p: [x, y, z], uv: [(angle / (Math.PI * 2)) * CRUST_REPEAT, 1 - v], alpha: 1 - Math.min(1, Math.max(0, (v - 0.72 - 0.07 * Math.sin(angle * 11) - 0.05 * Math.sin(angle * 23 + 1)) / 0.16)) };
  });
}

const cheeseGeometry = (columns: number) => ringGeometry(26, columns, (row, angle) => {
  const r = 0.9 * (1 - row / 25);
  const x = Math.cos(angle) * r, z = Math.sin(angle) * r;
  return { p: [x, cheeseHeight(x, z), z], uv: [0.5 + x / 2, 0.5 - z / 2], alpha: 1 };
});

function oliveGeometry() {
  // Slice of a pitted olive: rounded ring, dark skin outside, pale flesh on the cut face.
  const section: [number, number, string][] = [
    [0.018, 0.001, '#4d4413'], [0.018, 0.016, '#6f6526'], [0.021, 0.0195, '#a39a4c'], [0.034, 0.02, '#a8a355'], [0.045, 0.0195, '#938f3f'],
    [0.0495, 0.017, '#666a22'], [0.052, 0.01, '#4f5519'], [0.049, 0.001, '#434813'],
  ];
  const geometry = new LatheGeometry(section.map(([x, y]) => new Vector2(x, y)).reverse(), 22);
  const colors: number[] = [], color = new Color();
  const rows = section.length;
  for (let i = 0; i < geometry.getAttribute('position').count; i++) {
    color.set(section[rows - 1 - (i % rows)][2]);
    colors.push(color.r, color.g, color.b);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geometry;
}

function mushroomGeometry(outline: number[][]) {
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

interface Spot { x: number; z: number; turn: number; scale: number; variant: number; shade: number }

/**
 * Fixed spots for every topping and quarter, best-spread first, so a bigger pizza keeps the pieces
 * it had and adds more, and the same order always looks the same.
 */
function layoutSpots() {
  const spots = {} as Record<ToppingId, Record<PizzaQuarter, Spot[]>>;
  const taken: { x: number; z: number; r: number }[] = [];
  const reach: Record<ToppingId, number> = { mushrooms: 0.1, 'green-olives': 0.05 };
  // Screen directions with the camera in front: right is +x, away from the viewer is -z.
  const from: Record<PizzaQuarter, number> = { TOP_RIGHT: -Math.PI / 2, BOTTOM_RIGHT: 0, BOTTOM_LEFT: Math.PI / 2, TOP_LEFT: Math.PI };
  for (const topping of ['mushrooms', 'green-olives'] as ToppingId[]) {
    const own: { x: number; z: number }[] = [];
    const random = randomFrom(`virtuoso:${topping}`);
    spots[topping] = { TOP_RIGHT: [], BOTTOM_RIGHT: [], BOTTOM_LEFT: [], TOP_LEFT: [] };
    for (let i = 0; i < PIECES[topping].XL / 4; i++) for (const quarter of PIZZA_QUARTERS) {
      let best = { x: 0, z: 0 }, bestScore = -Infinity;
      for (let k = 0; k < 90; k++) {
        const radius = 0.12 + 0.65 * Math.sqrt(random());
        // Keep whole pieces inside their quarter, or a half would spill over the line.
        const margin = Math.min(0.7, Math.asin(Math.min(0.64, (reach[topping] * 0.9) / radius)));
        const angle = from[quarter] + margin + random() * (Math.PI / 2 - margin * 2);
        const x = Math.cos(angle) * radius, z = Math.sin(angle) * radius;
        const spread = Math.min(0.6, ...own.map((o) => Math.hypot(o.x - x, o.z - z)));
        const clash = Math.max(0, ...taken.map((o) => o.r + reach[topping] - Math.hypot(o.x - x, o.z - z)));
        const score = spread - clash * 3;
        if (score > bestScore) { bestScore = score; best = { x, z }; }
      }
      own.push(best); taken.push({ ...best, r: reach[topping] });
      spots[topping][quarter].push({ ...best, turn: random() * Math.PI * 2, scale: 0.88 + random() * 0.26, variant: random() < 0.5 ? 0 : 1, shade: 0.82 + random() * 0.18 });
    }
  }
  return spots;
}

interface Piece { key: string; topping: ToppingId; spot: Spot; age: number; leaving: number }

export interface PizzaScene {
  update(sizeId: SizeId, toppings: SelectedTopping[]): void;
  /** Turns the pizza back so "right half" is on the viewer's right. */
  faceFront(): void;
  rotate(radians: number): void;
}

export async function createPizzaScene(canvas: HTMLCanvasElement, options: { textures: string; reducedMotion: boolean }): Promise<PizzaScene> {
  const small = Math.min(screen.width, screen.height) < 700;
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 0.98;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  let pixelRatio = Math.min(devicePixelRatio, 2);

  const loader = new TextureLoader();
  const load = async (name: string, colour = true): Promise<Texture> => {
    const texture = await loader.loadAsync(`${options.textures}/${name}.webp`);
    texture.colorSpace = colour ? SRGBColorSpace : NoColorSpace;
    texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return texture;
  };
  const [cheeseMap, reliefMap, crustMap, tableMap, boardMap, ...mushroomMaps] = await Promise.all([
    load('margherita-top'), load('margherita-relief', false), load('crust'), load('table'), load('board'), load('mushroom-1'), load('mushroom-2'),
  ]);
  for (const map of [cheeseMap, reliefMap, tableMap, boardMap]) map.wrapS = map.wrapT = MirroredRepeatWrapping;
  crustMap.wrapS = RepeatWrapping;
  tableMap.repeat.set(5, 5);

  const scene = new Scene();
  scene.background = new Color(BACKGROUND);
  scene.fog = new Fog(BACKGROUND, 5.2, 9);
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.34;
  pmrem.dispose();
  scene.add(new HemisphereLight('#fff3df', '#5a3a26', 0.55));
  const key = new DirectionalLight('#ffe6c2', 2.35);
  key.position.set(-2.2, 3.4, -1.7);
  key.castShadow = true;
  key.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -1.7, right: 1.7, top: 1.7, bottom: -1.7, near: 1, far: 8 });
  key.shadow.normalBias = 0.008;
  key.shadow.radius = 4;
  const oven = new DirectionalLight('#ff8a3c', 0.9);
  oven.position.set(3, 1.2, -2.4);
  scene.add(key, oven);

  const table = new Mesh(new PlaneGeometry(24, 24), new MeshStandardMaterial({ map: tableMap, color: '#8d8177', roughness: 0.95 }));
  table.rotation.x = -Math.PI / 2;
  table.position.y = -0.09;
  table.receiveShadow = true;
  scene.add(table);

  const turntable = new Group();
  scene.add(turntable);
  const board = new Mesh(new CylinderGeometry(1.36, 1.33, 0.09, 96), new MeshStandardMaterial({ map: boardMap, roughness: 0.62 }));
  board.position.y = -0.046;
  board.castShadow = board.receiveShadow = true;
  const flat = board.geometry.getAttribute('position'), boardUv = board.geometry.getAttribute('uv');
  for (let i = 0; i < flat.count; i++) boardUv.setXY(i, flat.getX(i) * 0.7 + 0.5, flat.getZ(i) * 0.7 + 0.5);
  turntable.add(board);

  const columns = small ? 120 : 180;
  const cheese = new Mesh(cheeseGeometry(columns), new MeshStandardMaterial({ map: cheeseMap, bumpMap: reliefMap, bumpScale: 2.2, roughness: 0.5 }));
  const crust = new Mesh(crustGeometry(columns), new MeshStandardMaterial({ map: crustMap, bumpMap: crustMap, bumpScale: 1.6, roughness: 0.8, vertexColors: true, transparent: true }));
  for (const mesh of [cheese, crust]) { mesh.castShadow = mesh.receiveShadow = true; turntable.add(mesh); }

  const oliveMesh = new InstancedMesh(oliveGeometry(), new MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }), PIECES['green-olives'].XL);
  const mushroomMeshes = mushroomMaps.map((map, i) =>
    new InstancedMesh(mushroomGeometry(outlines[i]), new MeshStandardMaterial({ map, roughness: 0.6, color: '#f0dcc0' }), PIECES.mushrooms.XL));
  const pieceMeshes = [oliveMesh, ...mushroomMeshes];
  for (const mesh of pieceMeshes) {
    mesh.count = 0; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
    mesh.setColorAt(0, new Color());
    turntable.add(mesh);
  }

  const spots = layoutSpots();
  const pieces = new Map<string, Piece>();
  let radius = RADIUS.L, radiusSpeed = 0, targetRadius = radius;
  const camera = new PerspectiveCamera(30, 1, 0.1, 30);
  let yaw = options.reducedMotion ? 0 : -0.5, yawSpeed = 0, homing = true;
  let tilt = 0.62, tiltTarget = tilt;

  const dummy = new Object3D(), shade = new Color(), hidden = new Matrix4().makeScale(0, 0, 0);
  function placePieces() {
    const counts = new Map(pieceMeshes.map((mesh) => [mesh, 0]));
    for (const { topping, spot, age, leaving } of pieces.values()) {
      const mesh = topping === 'green-olives' ? oliveMesh : mushroomMeshes[spot.variant];
      const slot = counts.get(mesh)!;
      if (slot >= mesh.instanceMatrix.count) continue;
      counts.set(mesh, slot + 1);
      if (age < 0) { mesh.setMatrixAt(slot, hidden); continue; }
      const fall = Math.min(1, age / 0.34);
      const bounce = age > 0.34 ? Math.abs(Math.sin((age - 0.34) * 17)) * 0.07 * Math.exp(-(age - 0.34) * 9) : 0;
      const step = 0.03;
      dummy.position.set(spot.x * radius, cheeseHeight(spot.x, spot.z) - 0.003 + (1 - fall * fall) * 1.1 + bounce + leaving * 0.5, spot.z * radius);
      dummy.rotation.set(
        (cheeseHeight(spot.x, spot.z + step) - cheeseHeight(spot.x, spot.z - step)) / (2 * step) + (1 - fall) * 2.4, spot.turn + (1 - fall) * 2,
        -(cheeseHeight(spot.x + step, spot.z) - cheeseHeight(spot.x - step, spot.z)) / (2 * step), 'XZY');
      const grown = spot.scale * (1 - leaving);
      // No two olive slices are perfectly round.
      dummy.scale.set(grown, grown, topping === 'green-olives' ? grown * (0.74 + spot.shade * 0.24) : grown);
      dummy.updateMatrix();
      mesh.setMatrixAt(slot, dummy.matrix);
      mesh.setColorAt(slot, shade.setScalar(spot.shade));
    }
    for (const [mesh, count] of counts) {
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  function applyRadius() {
    for (const mesh of [cheese, crust]) mesh.scale.set(radius, 1, radius);
    const span = (radius * 2) / CHEESE_SPAN;
    for (const map of [cheeseMap, reliefMap]) { map.repeat.setScalar(span); map.offset.setScalar(0.5 - span / 2); }
  }

  function placeCamera() {
    const half = Math.tan((camera.fov * Math.PI) / 360);
    const distance = Math.max(1.3 / (half * camera.aspect), 1.16 / half);
    camera.position.set(0, Math.cos(tilt) * distance, Math.sin(tilt) * distance);
    camera.lookAt(0, 0, 0.02);
    const fog = scene.fog as Fog;
    fog.near = distance + 0.6; fog.far = distance + 5;
    turntable.rotation.y = yaw;
  }

  // Draws only while something moves, so an idle pizza costs no battery.
  let running = false, last = 0, frames = 0, slow = 0;
  function frame(now: number) {
    const raw = (now - last) / 1000;
    const dt = Math.min(0.04, raw);
    last = now; frames++;
    let moving = dragging;
    let piecesMoved = false;

    if (Math.abs(targetRadius - radius) > 0.0005 || Math.abs(radiusSpeed) > 0.002) {
      radiusSpeed += ((targetRadius - radius) * 190 - radiusSpeed * 15) * dt;
      radius += radiusSpeed * dt;
      moving = piecesMoved = true;
    } else radius = targetRadius;
    for (const piece of pieces.values()) {
      if (piece.leaving > 0) {
        piece.leaving += dt * 5;
        if (piece.leaving >= 1) pieces.delete(piece.key);
        moving = piecesMoved = true;
      } else if (piece.age < 1) { piece.age += dt; moving = piecesMoved = true; }
    }
    if (homing) {
      yaw += (0 - yaw) * (1 - Math.exp(-dt * 6));
      if (Math.abs(yaw) < 0.002) { yaw = 0; homing = false; } else moving = true;
    } else if (!dragging && Math.abs(yawSpeed) > 0.01) {
      yaw += yawSpeed * dt; yawSpeed *= Math.exp(-dt * 3.2); moving = true;
    }
    if (Math.abs(tiltTarget - tilt) > 0.001) { tilt += (tiltTarget - tilt) * (1 - Math.exp(-dt * 14)); moving = true; }

    applyRadius();
    if (piecesMoved) placePieces();
    placeCamera();
    renderer.render(scene, camera);

    // Below 30 frames a second: lower the resolution. Phones in battery saver are capped at 30, which is fine.
    if (frames > 12 && raw < 0.25) {
      slow = raw > 0.036 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 14 && pixelRatio > 1) { pixelRatio = Math.max(1, pixelRatio * 0.8); slow = 0; resize(); }
    }
    running = moving;
    if (moving) requestAnimationFrame(frame);
  }
  function wake() {
    if (running) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  let dragging = false, pointer = -1, px = 0, py = 0, moved = 0;
  canvas.addEventListener('pointerdown', (event) => {
    if (pointer !== -1) return;
    pointer = event.pointerId; px = event.clientX; py = event.clientY; moved = event.timeStamp;
    dragging = true; homing = false; yawSpeed = 0;
    canvas.setPointerCapture(pointer);
    wake();
  });
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerId !== pointer) return;
    const turn = ((event.clientX - px) / canvas.clientWidth) * 3.6;
    yaw += turn;
    yawSpeed = yawSpeed * 0.6 + (turn / Math.max(0.008, (event.timeStamp - moved) / 1000)) * 0.4;
    tiltTarget = Math.min(1.15, Math.max(0.12, tiltTarget - ((event.clientY - py) / canvas.clientHeight) * 1.6));
    px = event.clientX; py = event.clientY; moved = event.timeStamp;
  });
  const release = (event: PointerEvent) => {
    if (event.pointerId !== pointer) return;
    pointer = -1; dragging = false;
    if (options.reducedMotion || event.timeStamp - moved > 80) yawSpeed = 0;
    // Whole turns are invisible; dropping them keeps faceFront() from spinning back.
    yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    wake();
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  new ResizeObserver(() => { resize(); wake(); }).observe(canvas);
  resize();
  applyRadius();
  placeCamera();
  await renderer.compileAsync(scene, camera);
  wake();

  return {
    update(sizeId, toppings) {
      targetRadius = RADIUS[sizeId];
      if (options.reducedMotion) radius = targetRadius;
      const wanted = new Set<string>();
      let order = 0;
      for (const { toppingId, quarters } of toppings) {
        for (let i = 0; i < PIECES[toppingId][sizeId] / 4; i++) for (const quarter of quarters) {
          const key = `${toppingId}:${quarter}:${i}`;
          wanted.add(key);
          const existing = pieces.get(key);
          if (existing && existing.leaving === 0) continue;
          pieces.set(key, { key, topping: toppingId, spot: spots[toppingId][quarter][i], age: options.reducedMotion ? 1 : -0.022 * order++, leaving: 0 });
        }
      }
      for (const piece of pieces.values()) {
        if (wanted.has(piece.key) || piece.leaving > 0) continue;
        if (options.reducedMotion) pieces.delete(piece.key); else piece.leaving = 0.01;
      }
      placePieces();
      wake();
    },
    faceFront() {
      yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw)); yawSpeed = 0;
      if (options.reducedMotion) yaw = 0; else homing = true;
      wake();
    },
    rotate(radians) { homing = false; yawSpeed = 0; yaw += radians; wake(); },
  };
}
