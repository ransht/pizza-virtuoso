import {
  Color, CylinderGeometry, DirectionalLight, Fog, Group, HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial,
  MirroredRepeatWrapping, NeutralToneMapping, NoColorSpace, Object3D, PCFShadowMap, PerspectiveCamera, Plane, PlaneGeometry,
  PMREMGenerator, Raycaster, RepeatWrapping, Scene, ShaderMaterial, SRGBColorSpace, TextureLoader, Vector2, Vector3, WebGLRenderer,
  type Texture,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PIZZA_QUARTERS, type Coverage, type PizzaId, type PizzaQuarter, type PizzaState, type SizeId, type ToppingId } from './order';
import { LOOKS, ringGeometry } from './toppings';

/** Radius of each size; 1 is a large pizza. Estimates until the real diameters are known. */
const RADIUS: Record<SizeId, number> = { M: 0.84, L: 1, XL: 1.18 };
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

/** `sauceRing`: the photographed rim ends in tomato sauce, which only suits a margherita. */
function crustGeometry(columns: number, sauceRing: boolean) {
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
    return { p: [x, y, z], uv: [(angle / (Math.PI * 2)) * CRUST_REPEAT, 1 - v], alpha: 1 - Math.min(1, Math.max(0, (v - (sauceRing ? 0.72 : 0.5) - (sauceRing ? 0.07 : 0.03) * Math.sin(angle * 11) - 0.05 * Math.sin(angle * 23 + 1) * (sauceRing ? 1 : 0.4)) / (sauceRing ? 0.16 : 0.09))) };
  });
}

const cheeseGeometry = (columns: number) => ringGeometry(26, columns, (row, angle) => {
  const r = 0.9 * (1 - row / 25);
  const x = Math.cos(angle) * r, z = Math.sin(angle) * r;
  return { p: [x, cheeseHeight(x, z), z], uv: [0.5 + x / 2, 0.5 - z / 2], alpha: 1 };
});

interface Spot { x: number; z: number; turn: number; scale: number; variant: number; shade: number; leanX: number; leanZ: number }

/**
 * Fixed spots for every topping and quarter, best-spread first, so a bigger pizza keeps the pieces
 * it had and adds more, and the same order always looks the same.
 */
function layoutSpots() {
  const spots = {} as Record<ToppingId, Record<PizzaQuarter, Spot[]>>;
  const taken: { x: number; z: number; r: number }[] = [];
  // Screen directions with the camera in front: right is +x, away from the viewer is -z.
  const from: Record<PizzaQuarter, number> = { TOP_RIGHT: -Math.PI / 2, BOTTOM_RIGHT: 0, BOTTOM_LEFT: Math.PI / 2, TOP_LEFT: Math.PI };
  // LOOKS lists big pieces first; small ones find room between them.
  for (const topping of Object.keys(LOOKS) as ToppingId[]) {
    const { reach, lean, pieces } = LOOKS[topping];
    const own: { x: number; z: number }[] = [];
    const random = randomFrom(`virtuoso:${topping}`);
    spots[topping] = { TOP_RIGHT: [], BOTTOM_RIGHT: [], BOTTOM_LEFT: [], TOP_LEFT: [] };
    for (let i = 0; i < pieces.XL / 4; i++) for (const quarter of PIZZA_QUARTERS) {
      let best = { x: 0, z: 0 }, bestScore = -Infinity;
      for (let k = 0; k < 45; k++) {
        const radius = 0.12 + 0.65 * Math.sqrt(random());
        // Keep whole pieces inside their quarter, or a half would spill over the line.
        const margin = Math.min(0.7, Math.asin(Math.min(0.64, (reach * 0.9) / radius)));
        const angle = from[quarter] + margin + random() * (Math.PI / 2 - margin * 2);
        const x = Math.cos(angle) * radius, z = Math.sin(angle) * radius;
        const spread = Math.min(0.6, ...own.map((o) => Math.hypot(o.x - x, o.z - z)));
        const clash = Math.max(0, ...taken.map((o) => o.r + reach - Math.hypot(o.x - x, o.z - z)));
        const score = spread - clash * 3;
        if (score > bestScore) { bestScore = score; best = { x, z }; }
      }
      own.push(best); taken.push({ ...best, r: reach });
      spots[topping][quarter].push({ ...best, turn: random() * Math.PI * 2, scale: 0.88 + random() * 0.26, variant: Math.floor(random() * 6), shade: 0.84 + random() * 0.16, leanX: (random() - 0.5) * 2 * lean, leanZ: (random() - 0.5) * 2 * lean });
    }
  }
  return spots;
}

/** `bowl`: where the topping's button is, in turntable coordinates. Pieces fly from there and back to it. */
interface Piece { key: string; topping: ToppingId; spot: Spot; age: number; leaving: number; bowl: Vector3 | null }

/** Seconds from the button to the pizza, and until the last little bounce is over. */
const FLIGHT = 0.55, SETTLED = 1.15;

export interface PizzaScene {
  update(pizza: PizzaState): void;
  /** Lights up the half being worked on; nothing is marked for the whole pizza. */
  focusOn(area: Coverage): void;
  /** Turns the pizza back so "right half" is on the viewer's right. */
  faceFront(): void;
  rotate(radians: number): void;
}

export async function createPizzaScene(canvas: HTMLCanvasElement, options: { textures: string; /** The pizza is framed inside this element, clear of the buttons around it. */ frame: HTMLElement; /** A tap, not a drag, on one half of the pizza. */ onTapHalf(half: 'right' | 'left'): void; /** The button a topping comes from, or null while it is not on screen. */ bowlOf(topping: ToppingId): Element | null; reducedMotion: boolean; pizza: PizzaId }): Promise<PizzaScene> {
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
  const loadSauce = async (pizza: PizzaId) => {
    const maps = await Promise.all([load(`${pizza}-top`), load(`${pizza}-relief`, false)]);
    for (const map of maps) map.wrapS = map.wrapT = MirroredRepeatWrapping;
    return { map: maps[0], relief: maps[1] };
  };
  const sauces = new Map<PizzaId, ReturnType<typeof loadSauce>>();
  const sauceOf = (pizza: PizzaId) => {
    if (!sauces.has(pizza)) sauces.set(pizza, loadSauce(pizza));
    return sauces.get(pizza)!;
  };
  const [firstSauce, crustMap, tableMap, boardMap] = await Promise.all([sauceOf(options.pizza), load('crust'), load('table'), load('board')]);
  for (const map of [tableMap, boardMap]) map.wrapS = map.wrapT = MirroredRepeatWrapping;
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
  const cheeseMaterial = new MeshStandardMaterial({ map: firstSauce.map, bumpMap: firstSauce.relief, bumpScale: 2.2, roughness: 0.5 });
  // A new sauce is ladled on: it spreads over the old one in a spiral from the centre.
  const pour = { nextSauce: { value: firstSauce.map }, poured: { value: 0 } };
  cheeseMaterial.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, pour);
    shader.fragmentShader = `uniform sampler2D nextSauce;\nuniform float poured;\n${shader.fragmentShader}`.replace('#include <map_fragment>', `#include <map_fragment>
      if (poured > 0.0) {
        vec2 fromCentre = vMapUv - 0.5;
        float turn = atan(fromCentre.y, fromCentre.x);
        float edge = length(fromCentre) * 2.0 + 0.05 * sin(turn * 5.0 + 1.0) + 0.03 * sin(turn * 11.0) + 0.2 * fract(turn / 6.2832 - poured * 1.5);
        diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(nextSauce, vMapUv).rgb, 1.0 - smoothstep(poured - 0.05, poured, edge));
      }`);
  };
  const cheese = new Mesh(cheeseGeometry(columns), cheeseMaterial);
  const crusts = { red: crustGeometry(columns, true), plain: crustGeometry(columns, false) };
  const crustFor = (pizza: PizzaId) => (pizza === 'margherita' ? crusts.red : crusts.plain);
  const crust = new Mesh(crustFor(options.pizza), new MeshStandardMaterial({ map: crustMap, bumpMap: crustMap, bumpScale: 1.6, roughness: 0.8, vertexColors: true, transparent: true }));
  for (const mesh of [cheese, crust]) { mesh.castShadow = mesh.receiveShadow = true; turntable.add(mesh); }

  // Marks the chosen half: a gold outline with a soft glow, lying flat and turning with the pizza.
  // The other half stays as it is, so the eye goes to the part being worked on.
  const mark = { strength: { value: 0 }, pulse: { value: 0 }, gold: { value: new Color('#ffb71c') } };
  const halfMark = new Mesh(new PlaneGeometry(2.7, 2.7).rotateX(-Math.PI / 2), new ShaderMaterial({
    uniforms: mark, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 at; void main() { at = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform float strength; uniform float pulse; uniform vec3 gold; varying vec2 at;
      void main() {
        const float R = 1.0;
        // Distance to the outline of the half on +x: negative inside, positive outside.
        float edge = at.x > 0.0 ? max(length(at) - R, -at.x) : length(vec2(at.x, max(abs(at.y) - R, 0.0)));
        float soft = fwidth(edge) + 0.001;
        float line = 1.0 - smoothstep(0.014, 0.014 + soft, abs(edge));
        float casing = 0.6 * (1.0 - smoothstep(0.022, 0.022 + soft * 2.0, abs(edge)));
        float glow = edge > 0.0
          ? 0.7 * smoothstep(0.0, 0.3, at.x) * exp(-edge * (13.0 - 6.0 * pulse))
          : 0.10 + 0.12 * pulse + 0.35 * exp(edge * 16.0);
        float dark = casing * (1.0 - line);
        float alpha = max(line, max(dark, glow));
        gl_FragColor = vec4(mix(gold, vec3(0.03, 0.015, 0.005), dark), alpha * strength);
        #include <colorspace_fragment>
      }`,
  }));
  halfMark.position.y = 0.05;
  halfMark.renderOrder = 10;
  halfMark.visible = false;
  turntable.add(halfMark);
  let markTarget = 0;

  let shownSauce = options.pizza, wantedSauce = options.pizza;
  let pouring: Awaited<ReturnType<typeof loadSauce>> | null = null;
  function finishPour() {
    if (!pouring) return;
    cheeseMaterial.map = pouring.map; cheeseMaterial.bumpMap = pouring.relief;
    pouring = null; pour.poured.value = 0;
    crust.geometry = crustFor(shownSauce);
  }
  async function setSauce(pizza: PizzaId) {
    if (pizza === wantedSauce) return;
    wantedSauce = pizza;
    const sauce = await sauceOf(pizza).catch(() => null);
    if (!sauce) { sauces.delete(pizza); return; }
    if (wantedSauce !== pizza || shownSauce === pizza) return; // another one was picked while this loaded
    finishPour();
    shownSauce = pizza; pouring = sauce;
    pour.nextSauce.value = sauce.map;
    if (pizza !== 'margherita') crust.geometry = crusts.plain;
    if (options.reducedMotion) finishPour(); else pour.poured.value = 0.01;
    wake();
  }

  // Toppings are built once the pizza is on screen, so they never delay the first view.
  const toppingMeshes = new Map<ToppingId, InstancedMesh[]>();
  async function prepareToppings() {
    await Promise.all((Object.keys(LOOKS) as ToppingId[]).map(async (topping) => {
      const look = LOOKS[topping];
      const maps = await Promise.all(look.textures.map((name) => load(name)));
      const meshes = look.build(maps).map(({ geometry, material }) => {
        const mesh = new InstancedMesh(geometry, material, look.pieces.XL);
        mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false;
        mesh.castShadow = topping !== 'extra-cheese'; mesh.receiveShadow = true;
        // Melted cheese goes on right after the pizza itself, so the other toppings always lie on top of it.
        mesh.renderOrder = topping === 'extra-cheese' ? 1 : 2;
        mesh.setColorAt(0, new Color());
        turntable.add(mesh);
        return mesh;
      });
      toppingMeshes.set(topping, meshes);
      placePieces();
      wake();
    }));
  }

  const spots = layoutSpots();
  const pieces = new Map<string, Piece>();
  let radius = RADIUS.L, radiusSpeed = 0, targetRadius = radius;
  const camera = new PerspectiveCamera(30, 1, 0.1, 30);
  let yaw = options.reducedMotion ? 0 : -0.5, yawSpeed = 0, homing = true;
  let tilt = 0.62, tiltTarget = tilt;

  const dummy = new Object3D(), shade = new Color(), hidden = new Matrix4().makeScale(0, 0, 0);
  function placePieces() {
    const counts = new Map([...toppingMeshes.values()].flat().map((mesh) => [mesh, 0]));
    for (const { topping, spot, age, leaving, bowl } of pieces.values()) {
      const meshes = toppingMeshes.get(topping);
      if (!meshes) continue;
      const mesh = meshes[spot.variant % meshes.length];
      const slot = counts.get(mesh)!;
      if (slot >= mesh.instanceMatrix.count) continue;
      counts.set(mesh, slot + 1);
      if (age < 0) { mesh.setMatrixAt(slot, hidden); continue; }
      const fall = Math.min(1, age / FLIGHT);
      const bounce = age > FLIGHT ? Math.abs(Math.sin((age - FLIGHT) * 17)) * 0.07 * Math.exp(-(age - FLIGHT) * 9) : 0;
      const step = 0.03;
      dummy.position.set(spot.x * radius, cheeseHeight(spot.x, spot.z) + LOOKS[topping].lift + bounce, spot.z * radius);
      // How far from the pizza: 1 in the bowl, 0 lying in place.
      const away = Math.max(1 - (fall + fall * fall * (3 - 2 * fall)) / 2, leaving * leaving);
      if (bowl) {
        dummy.position.lerp(bowl, away);
        dummy.position.y += 2.2 * away * (1 - away);
      } else dummy.position.y += away * 1.1;
      dummy.rotation.set(
        (cheeseHeight(spot.x, spot.z + step) - cheeseHeight(spot.x, spot.z - step)) / (2 * step) + away * 4.5 + spot.leanX, spot.turn + away * 3,
        -(cheeseHeight(spot.x + step, spot.z) - cheeseHeight(spot.x - step, spot.z)) / (2 * step) + spot.leanZ, 'XZY');
      dummy.scale.setScalar(spot.scale * Math.min(1, (1 - away) * 3.5 + (leaving > 0 ? 0 : 0.25)));
      dummy.updateMatrix();
      mesh.setMatrixAt(slot, dummy.matrix);
      mesh.setColorAt(slot, shade.setScalar(spot.shade));
    }
    for (const [mesh, count] of counts) {
      mesh.count = count;
      mesh.visible = count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  function applyRadius() {
    for (const mesh of [cheese, crust, halfMark]) mesh.scale.set(radius, 1, radius);
    const span = (radius * 2) / CHEESE_SPAN;
    for (const map of [cheeseMaterial.map!, cheeseMaterial.bumpMap!, pour.nextSauce.value]) { map.repeat.setScalar(span); map.offset.setScalar(0.5 - span / 2); }
  }

  /** Room for the pizza and its centre, in pixels from the canvas corner. Glides to `room` when the layout changes. */
  const framed = { width: 1, height: 1, x: 0, y: 0 }, room = { ...framed };
  function placeCamera() {
    const half = Math.tan((camera.fov * Math.PI) / 360);
    const distance = (canvas.clientHeight / half) * Math.max(1.15 / framed.width, 1.08 / framed.height);
    camera.setViewOffset(canvas.clientWidth, canvas.clientHeight, canvas.clientWidth / 2 - framed.x, canvas.clientHeight / 2 - framed.y, canvas.clientWidth, canvas.clientHeight);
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

    if (pouring) {
      pour.poured.value += dt * 1.35;
      if (pour.poured.value >= 1.5) finishPour();
      moving = true;
    }

    if (Math.abs(targetRadius - radius) > 0.0005 || Math.abs(radiusSpeed) > 0.002) {
      radiusSpeed += ((targetRadius - radius) * 190 - radiusSpeed * 15) * dt;
      radius += radiusSpeed * dt;
      moving = piecesMoved = true;
    } else radius = targetRadius;
    for (const piece of pieces.values()) {
      if (piece.leaving > 0) {
        // Not all at once: each piece at its own pace.
        piece.leaving += dt * (1.6 + piece.spot.shade * 1.4);
        if (piece.leaving >= 1) pieces.delete(piece.key);
        moving = piecesMoved = true;
      } else if (piece.age < SETTLED && toppingMeshes.has(piece.topping)) { piece.age += dt; moving = piecesMoved = true; }
    }
    if (homing) {
      yaw += (0 - yaw) * (1 - Math.exp(-dt * 6));
      if (Math.abs(yaw) < 0.002) { yaw = 0; homing = false; } else moving = true;
    } else if (!dragging && Math.abs(yawSpeed) > 0.01) {
      yaw += yawSpeed * dt; yawSpeed *= Math.exp(-dt * 3.2); moving = true;
    }
    if (Math.abs(tiltTarget - tilt) > 0.001) { tilt += (tiltTarget - tilt) * (1 - Math.exp(-dt * 14)); moving = true; }

    if (mark.strength.value !== markTarget || mark.pulse.value > 0) {
      const left = markTarget - mark.strength.value, step = options.reducedMotion ? 1 : dt * 6;
      mark.strength.value = Math.abs(left) <= step ? markTarget : mark.strength.value + Math.sign(left) * step;
      mark.pulse.value = Math.max(0, mark.pulse.value - dt * 1.8);
      halfMark.visible = mark.strength.value > 0;
      moving = true;
    }

    for (const side of ['width', 'height', 'x', 'y'] as const) {
      const left = room[side] - framed[side];
      if (Math.abs(left) < 0.3) framed[side] = room[side]; else { framed[side] += left * (1 - Math.exp(-dt * 7)); moving = true; }
    }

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
    const box = canvas.getBoundingClientRect(), free = options.frame.getBoundingClientRect();
    Object.assign(room, { width: Math.max(60, free.width), height: Math.max(60, free.height), x: (free.left + free.right) / 2 - box.left, y: (free.top + free.bottom) / 2 - box.top });
    if (framed.width === 1 || options.reducedMotion) Object.assign(framed, room);
  }

  const ray = new Raycaster(), surface = new Plane(new Vector3(0, 1, 0), -0.06), touched = new Vector3();
  /** The half under a point on screen. It belongs to the pizza, so it stays right after turning it. */
  function halfAt(x: number, y: number) {
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera(new Vector2(((x - box.left) / box.width) * 2 - 1, 1 - ((y - box.top) / box.height) * 2), camera);
    if (!ray.ray.intersectPlane(surface, touched) || touched.length() > radius * 1.06) return null;
    return turntable.worldToLocal(touched).x > 0 ? 'right' : 'left';
  }

  /** The middle of a topping's button, brought into the scene a little above the pizza. */
  function bowlAt(topping: ToppingId) {
    const button = options.bowlOf(topping)?.getBoundingClientRect();
    if (!button) return null;
    const box = canvas.getBoundingClientRect();
    placeCamera();
    camera.updateMatrixWorld(); turntable.updateMatrixWorld();
    ray.setFromCamera(new Vector2(((button.left + button.width / 2 - box.left) / box.width) * 2 - 1, 1 - ((button.top + button.height / 2 - box.top) / box.height) * 2), camera);
    const point = ray.ray.intersectPlane(surface, new Vector3());
    return point && turntable.worldToLocal(point);
  }

  let dragging = false, pointer = -1, px = 0, py = 0, moved = 0;
  /** Set while the press may still be a tap: the finger has hardly moved. */
  let tap: { x: number; y: number; at: number } | null = null;
  canvas.addEventListener('pointerdown', (event) => {
    if (pointer !== -1) return;
    pointer = event.pointerId; px = event.clientX; py = event.clientY; moved = event.timeStamp;
    tap = { x: px, y: py, at: moved };
    dragging = true; homing = false; yawSpeed = 0;
    canvas.setPointerCapture(pointer);
    wake();
  });
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerId !== pointer) return;
    if (tap) {
      if (Math.hypot(event.clientX - tap.x, event.clientY - tap.y) < 9) return;
      tap = null; px = event.clientX; py = event.clientY; moved = event.timeStamp;
      return;
    }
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
    const half = tap && event.type === 'pointerup' && event.timeStamp - tap.at < 600 ? halfAt(tap.x, tap.y) : null;
    tap = null;
    if (half) options.onTapHalf(half);
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  const resized = new ResizeObserver(() => {
    resize();
    // Resizing empties the canvas; draw at once so it never flashes.
    placeCamera();
    renderer.render(scene, camera);
    wake();
  });
  resized.observe(canvas);
  resized.observe(options.frame);
  resize();
  applyRadius();
  placeCamera();
  await renderer.compileAsync(scene, camera);
  wake();
  prepareToppings().catch((error) => console.error('Some toppings could not be drawn', error));

  return {
    update({ pizzaId, sizeId, selectedToppings }) {
      void setSauce(pizzaId);
      targetRadius = RADIUS[sizeId];
      if (options.reducedMotion) radius = targetRadius;
      const wanted = new Set<string>();
      let order = 0;
      for (const { toppingId, quarters } of selectedToppings) {
        let bowl: Vector3 | null | undefined;
        for (let i = 0; i < LOOKS[toppingId].pieces[sizeId] / 4; i++) for (const quarter of quarters) {
          const key = `${toppingId}:${quarter}:${i}`;
          wanted.add(key);
          const existing = pieces.get(key);
          if (existing && existing.leaving === 0) continue;
          if (bowl === undefined) bowl = options.reducedMotion ? null : bowlAt(toppingId);
          pieces.set(key, { key, bowl, topping: toppingId, spot: spots[toppingId][quarter][i], age: options.reducedMotion ? SETTLED : -0.4 * (order++ / Math.max(20, LOOKS[toppingId].pieces[sizeId])), leaving: 0 });
        }
      }
      const back = new Map<ToppingId, Vector3 | null>();
      for (const piece of pieces.values()) {
        if (wanted.has(piece.key) || piece.leaving > 0) continue;
        if (options.reducedMotion || piece.age < 0) { pieces.delete(piece.key); continue; }
        if (!back.has(piece.topping)) back.set(piece.topping, bowlAt(piece.topping));
        piece.bowl = back.get(piece.topping)!;
        piece.leaving = 0.01;
      }
      placePieces();
      wake();
    },
    focusOn(area) {
      if (area !== 'whole') halfMark.rotation.y = area === 'right' ? 0 : Math.PI;
      markTarget = area === 'whole' ? 0 : 1;
      mark.pulse.value = markTarget && !options.reducedMotion ? 1 : 0;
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
