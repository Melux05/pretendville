import {
  Color, DoubleSide, Group, InstancedMesh, MathUtils, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  Object3D, PlaneGeometry, Shape, ShapeGeometry, ExtrudeGeometry, Vector2, type BufferGeometry, type Material, type Scene,
} from "three";
import { createRng, type Rng } from "../../shared/random.ts";
import { Builder, flatMaterial } from "./builder.ts";
import { drawCottage } from "./buildings.ts";
import { BLOCK, LOT, PITCH, ROAD, type Block, type Layout, type Lot } from "./layout.ts";

export const WATER = "#3fbfe6";
const GRASS = "#8ed36b", LAWN = "#9bdc74", SAND = "#ffe3a6", PAVEMENT = "#f3e9d8", ASPHALT = "#6a7190", LINE = "#fdf6e3";
const COAST = 15;

interface Spot { x: number; y?: number; z: number; scale: number; ry?: number; color?: string }

export function instanced(geometry: BufferGeometry, spots: Spot[], material: Material = flatMaterial): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, Math.max(1, spots.length));
  const dummy = new Object3D();
  spots.forEach((spot, i) => {
    dummy.position.set(spot.x, spot.y ?? 0, spot.z);
    dummy.rotation.y = spot.ry ?? 0;
    dummy.scale.setScalar(spot.scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    if (spot.color) mesh.setColorAt(i, new Color(spot.color));
  });
  mesh.count = spots.length;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

/** The coastline: a rounded rectangle with a slightly wobbly edge. */
function outline(halfW: number, halfD: number, grow: number): Vector2[] {
  const w = halfW + COAST + grow, d = halfD + COAST + grow, r = 16 + grow;
  const points: Vector2[] = [];
  const corners = [[w - r, d - r, 0], [-w + r, d - r, 1], [-w + r, -d + r, 2], [w - r, -d + r, 3]] as const;
  corners.forEach(([cx, cz, quarter], c) => {
    for (let i = 0; i <= 8; i++) {
      const angle = ((quarter + i / 8) * Math.PI) / 2;
      points.push(new Vector2(cx + Math.cos(angle) * r, cz + Math.sin(angle) * r));
    }
    // Points along the straight side, so that it can wobble too.
    const next = corners[(c + 1) % 4]!;
    const from = points.at(-1)!;
    const angle = (next[2] * Math.PI) / 2;
    const to = new Vector2(next[0] + Math.cos(angle) * r, next[1] + Math.sin(angle) * r);
    const steps = Math.max(2, Math.round(from.distanceTo(to) / 7));
    for (let i = 1; i < steps; i++) points.push(from.clone().lerp(to, i / steps));
  });
  return points.map((p, i) => {
    const wobble = Math.sin(i * 0.9) * 1.1 + Math.sin(i * 2.3 + 1) * 0.8;
    return p.multiplyScalar(1 + wobble / Math.max(p.length(), 1));
  });
}

function slab(points: Vector2[], height: number, color: string, top: number): Mesh {
  // Shapes are drawn in x and y, then laid down flat.
  const shape = new Shape(points.map((p) => new Vector2(p.x, -p.y)));
  const geometry = new ExtrudeGeometry(shape, { depth: height, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, top - height, 0);
  const mesh = new Mesh(geometry, new MeshLambertMaterial({ color, flatShading: true }));
  mesh.receiveShadow = true;
  return mesh;
}

function treeShapes(): BufferGeometry[] {
  const round = new Builder().cylinder(0.14, 0.22, 1.1, "#a3714c", 0, 0, 0, {}, 6).ball(0.95, "#ffffff", 0, 1.75, 0).ball(0.62, "#f2ffe8", 0.35, 2.4, 0.25);
  const pine = new Builder().cylinder(0.14, 0.2, 0.7, "#8f6243", 0, 0, 0, {}, 6).cone(1.05, 1.5, "#e6f5ee", 0, 0.55, 0, 7).cone(0.82, 1.3, "#f3fbf6", 0, 1.35, 0, 7).cone(0.55, 1.1, "#ffffff", 0, 2.15, 0, 7);
  const tall = new Builder().cylinder(0.12, 0.18, 0.8, "#a3714c", 0, 0, 0, {}, 6).ball(0.68, "#ffffff", 0, 2, 0, 1, 2, 1);
  return [round.build(), pine.build(), tall.build()];
}
const LEAVES = [["#58b85c", "#74c95b", "#46a863", "#8fd050", "#ffb35c", "#ff9fb8"], ["#3d9b6b", "#2f8a66", "#55ab6a"], ["#6cc05a", "#4eae62"]];

export interface Scenery {
  update(time: number, delta: number): void;
  /** Smoke comes out of these points. */
  setSmoke(points: { x: number; y: number; z: number }[]): void;
}

export function createScenery(scene: Scene, layout: Layout, forSale: Lot[], calm: boolean): Scenery {
  const { halfW, halfD, blocks } = layout;
  const rng = createRng("pretendville:scenery");
  const group = new Group();
  scene.add(group);
  const updates: ((time: number, delta: number) => void)[] = [];

  // The sea. A flat shaded sheet whose points move up and down.
  const span = Math.max(halfW, halfD) * 2 + 700;
  const sea = new MeshLambertMaterial({ color: WATER, flatShading: true });
  const clock = { value: 0 };
  sea.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = clock;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        transformed.y += sin(position.x * .23 + uTime * .9) * .2 + sin(position.z * .31 + uTime * 1.2 + position.x * .11) * .2;`);
  };
  const water = new Mesh(new PlaneGeometry(span, span, 110, 110).rotateX(-Math.PI / 2).translate(0, -1.9, 0), sea);
  group.add(water);

  const shallow = new Mesh(new ShapeGeometry(new Shape(outline(halfW, halfD, 9).map((p) => new Vector2(p.x, -p.y)))).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: "#8ce9ee", transparent: true, opacity: 0.55, depthWrite: false }));
  shallow.position.y = -1.36;
  const foam = new Mesh(new ShapeGeometry(new Shape(outline(halfW, halfD, 5).map((p) => new Vector2(p.x, -p.y)))).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.8, depthWrite: false }));
  foam.position.y = -1.32;
  foam.renderOrder = 1;
  group.add(shallow, foam, slab(outline(halfW, halfD, 3.6), 2, SAND, -0.75), slab(outline(halfW, halfD, 0), 2, GRASS, 0));
  updates.push((time) => {
    clock.value = time;
    const swell = (Math.sin(time * 0.8) + 1) / 2;
    foam.scale.set(1 + (swell * 0.9) / (halfW + COAST), 1, 1 + (swell * 0.9) / (halfD + COAST));
    foam.material.opacity = 0.85 - swell * 0.35;
  });

  // Streets, pavements and lawns.
  const b = new Builder();
  b.box(halfW * 2 + ROAD, 0.08, halfD * 2 + ROAD, ASPHALT, 0, 0, 0);
  b.box(halfW * 2 + ROAD + 1.6, 0.06, halfD * 2 + ROAD + 1.6, PAVEMENT, 0, 0, 0);
  for (let i = 0; i <= layout.columns; i++) for (let j = 0; j <= layout.rows; j++) {
    const x = i * PITCH - halfW, z = j * PITCH - halfD;
    const right = i < layout.columns, down = j < layout.rows;
    for (let t = 6; t < PITCH - 5; t += 3) {
      if (right) b.box(1.4, 0.02, 0.16, LINE, x + t, 0.08, z);
      if (down) b.box(0.16, 0.02, 1.4, LINE, x, 0.08, z + t);
    }
    for (let s = -1.8; s <= 1.81; s += 0.9) {
      if (right) b.box(1.3, 0.02, 0.46, LINE, x + 3.8, 0.08, z + s);
      if (i > 0) b.box(1.3, 0.02, 0.46, LINE, x - 3.8, 0.08, z + s);
      if (down) b.box(0.46, 0.02, 1.3, LINE, x + s, 0.08, z + 3.8);
      if (j > 0) b.box(0.46, 0.02, 1.3, LINE, x + s, 0.08, z - 3.8);
    }
  }

  const trees: Spot[][] = [[], [], []];
  const bushes: Spot[] = [];
  const lamps: Spot[] = [];
  const plantTree = (x: number, z: number, kind = rng.pick([0, 0, 0, 1, 2]), scale = rng.range(0.85, 1.35), y = 0.2) =>
    trees[kind]!.push({ x, y, z, scale, ry: rng.range(0, 6), color: rng.pick(LEAVES[kind]!) });
  const plantBush = (x: number, z: number) =>
    bushes.push({ x, y: 0.2, z, scale: rng.range(0.7, 1.15), ry: rng.range(0, 6), color: rng.pick(["#5cb85f", "#79c95e", "#4aa968", "#ff9fb8", "#fff0a0"]) });

  const saleIds = new Set(forSale.map((lot) => lot.id));
  const freeIds = new Set(layout.free.map((lot) => lot.id));
  for (const block of blocks) {
    b.box(BLOCK, 0.2, BLOCK, PAVEMENT, block.x, 0, block.z);
    b.box(BLOCK - 2.6, 0.06, BLOCK - 2.6, LAWN, block.x, 0.19, block.z);
    for (const [sx, sz] of [[-1, 1], [1, 1], [1, -1], [-1, -1]] as const) lamps.push({ x: block.x + sx * (BLOCK / 2 - 0.55), y: 0.2, z: block.z + sz * (BLOCK / 2 - 3.4), scale: 1, ry: sx > 0 ? 0 : Math.PI });
    if (block.park) drawPark(b, rng, block, plantTree, plantBush);
    else drawGarden(b, rng, block, plantTree, plantBush);
  }
  for (const lot of layout.lots) {
    b.at(lot.x, 0.2, lot.z, { ry: lot.ry }, () => {
      if (saleIds.has(lot.id)) return;
      if (freeIds.has(lot.id)) {
        b.at(rng.range(-0.8, 0.8), 0.05, 0, {}, () => drawCottage(b, rng), 1.15);
        b.box(1, 0.08, 2.2, PAVEMENT, -0.9, 0, 3.2);
        fence(b, -4.7, 4.1, 4.7, rng.pick(["#ffffff", "#f1d9b5"]));
      } else {
        b.box(8.4, 0.08, 2.3, PAVEMENT, 0, 0, 3.2);
      }
    });
    if (saleIds.has(lot.id)) continue;
    const free = freeIds.has(lot.id);
    // Local corners behind the house, turned the same way as the lot.
    const place = (lx: number, lz: number) => [lot.x + lx * Math.cos(lot.ry) + lz * Math.sin(lot.ry), lot.z - lx * Math.sin(lot.ry) + lz * Math.cos(lot.ry)] as const;
    for (const lx of [-4.6, 4.6]) if (rng.chance(0.75)) plantTree(...place(lx * 0.98, rng.range(-4.4, -3.4)), undefined, rng.range(0.7, 1.05));
    for (let i = 0; i < 3; i++) if (rng.chance(0.6)) plantBush(...place(rng.range(-4.4, 4.4), -4.4));
    if (free) for (const lx of [-3.9, 3.9]) plantTree(...place(lx, rng.range(0.5, 2.6)), undefined, rng.range(0.7, 1.1));
  }

  // The green belt between the last street and the beach.
  const belt = Math.round((halfW + halfD) * 1.7);
  for (let i = 0; i < belt; i++) {
    const side = rng.int(0, 3), out = rng.range(4.8, COAST - 3.5);
    const along = rng.range(-1, 1);
    const [x, z] = side % 2 ? [along * halfW, (halfD + out) * (side > 1 ? 1 : -1)] : [(halfW + out) * (side > 1 ? 1 : -1), along * halfD];
    if (Math.abs(x) < 4 && z > halfD) continue;
    if (rng.chance(0.75)) plantTree(x, z, rng.pick([0, 1, 1, 2]), rng.range(0.9, 1.6), 0);
    else bushes.push({ x, y: 0, z, scale: rng.range(0.8, 1.6), color: "#6cc05a" });
  }
  drawHarbor(b, halfD);

  const ground = new Mesh(b.build(), flatMaterial);
  ground.castShadow = true;
  ground.receiveShadow = true;
  group.add(ground);

  treeShapes().forEach((shape, kind) => group.add(instanced(shape, trees[kind]!)));
  group.add(instanced(new Builder().ball(0.48, "#ffffff", 0, 0.28, 0, 1.15, 0.85, 1).ball(0.3, "#f4ffe9", 0.35, 0.26, 0.2).build(), bushes));
  group.add(instanced(new Builder().cylinder(0.06, 0.1, 2.5, "#4a5273", 0, 0, 0, {}, 6).box(0.75, 0.08, 0.1, "#4a5273", 0.33, 2.45).box(0.38, 0.14, 0.24, "#fff3b0", 0.6, 2.33).build(), lamps));

  // The lighthouse has its own rock, just off the corner.
  const light = new Builder();
  light.cylinder(4.4, 6, 2.2, "#b6a894", 0, -2.2, 0, {}, 9).cylinder(3.6, 4.4, 0.5, GRASS, 0, -0.1, 0, {}, 9);
  ["#ffffff", "#ef5a5f", "#ffffff", "#ef5a5f", "#ffffff"].forEach((color, i) => light.cylinder(1.55 - i * 0.14, 1.69 - i * 0.14, 1.8, color, 0, 0.4 + i * 1.8, 0, {}, 12));
  light.cylinder(1.5, 1.5, 0.3, "#4a5273", 0, 9.4, 0, {}, 12).cylinder(0.75, 0.75, 1.2, "#fff0a0", 0, 9.7, 0, {}, 10).cone(1.15, 1, "#ef5a5f", 0, 10.9, 0, 12);
  light.box(2.4, 1.8, 2, "#fff8ea", 1.6, 0.4, 1.6).gable(2.9, 1, 2.5, "#ef5a5f", 1.6, 2.2, 1.6);
  const lighthouse = new Mesh(light.build(), flatMaterial);
  lighthouse.position.set(halfW + COAST + 5, 0, -halfD - COAST + 6);
  lighthouse.castShadow = lighthouse.receiveShadow = true;
  group.add(lighthouse);

  // Sailboats on slow laps around the island.
  const boat = (sail: string, hull: string) => {
    const shape = new Builder().plate([[-1.6, 0.5], [1.9, 0.5], [1.2, -0.3], [-1.3, -0.3]], 1.2, hull).box(2.6, 0.14, 1.05, "#e6b983", -0.05, 0.45);
    shape.box(0.12, 3.8, 0.12, "#8b6b4e", 0.2, 0.5).plate([[0, 0], [-1.6, 0], [0, 3.1]], 0.08, sail, 0.08, 1.05).plate([[0, 0], [1.2, 0], [0, 2.3]], 0.08, "#ffffff", 0.36, 1.05);
    const mesh = new Mesh(shape.build(), flatMaterial);
    mesh.castShadow = true;
    group.add(mesh);
    return mesh;
  };
  const fleet = [["#ff7a6b", "#ffffff"], ["#ffd257", "#4d7bd6"], ["#ffffff", "#e8605f"], ["#8be0c0", "#ffffff"]].map(([sail, hull]) => boat(sail!, hull!));
  updates.push((time) => fleet.forEach((mesh, i) => {
    const angle = (i / fleet.length) * Math.PI * 2 + 0.55 + (time * 1.4) / (halfW + 40);
    const rx = halfW + COAST + 17 + i * 3, rz = halfD + COAST + 17 + i * 3;
    // A squared off lap keeps the boats clear of the corners.
    const c = Math.cos(angle), s = Math.sin(angle);
    const k = 1 / Math.pow(c ** 4 + s ** 4, 0.25);
    const x = c * k * rx, z = s * k * rz;
    if (mesh.position.lengthSq() > 0 && time > 0) {
      const dx = x - mesh.position.x, dz = z - mesh.position.z;
      if (dx * dx + dz * dz > 1e-7) mesh.rotation.y = Math.atan2(-dz, dx);
    }
    mesh.position.set(x, -1.55 + Math.sin(time * 1.3 + i) * 0.12, z);
    mesh.rotation.z = Math.sin(time * 1.1 + i * 2) * 0.05;
  }));

  // A hot air balloon with nowhere special to be.
  const air = new Builder();
  for (let i = 0; i < 10; i++) {
    const color = i % 2 ? "#fff8ea" : "#ff6b5e";
    air.at(0, 0, 0, { ry: (i * Math.PI) / 5 }, () => { air.ball(1.55, color, 0, 5, 1.25, 0.66, 1.75, 0.95); });
  }
  air.cylinder(1.5, 0.6, 1.2, "#ffd257", 0, 1.9, 0, {}, 10).box(1.1, 0.8, 1.1, "#b57a48", 0, 0);
  for (const x of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) air.box(0.05, 1.5, 0.05, "#8b6b4e", x, 0.7, z);
  const balloon = new Mesh(air.build(), flatMaterial);
  balloon.castShadow = true;
  group.add(balloon);
  updates.push((time) => {
    balloon.position.set(Math.cos(time * 0.035 + 3.6) * halfW * 0.85, 17 + Math.sin(time * 0.4) * 1.2, Math.sin(time * 0.05 + 3.9) * halfD * 0.85);
    balloon.rotation.y = time * 0.08;
  });

  // Small people on the pavements.
  const amount = Math.min(280, blocks.length * 5);
  const walkers = Array.from({ length: amount }, () => ({
    block: rng.pick(blocks), offset: rng.range(0, 1), speed: rng.range(0.7, 1.3) * (rng.chance(0.5) ? 1 : -1), scale: rng.range(0.85, 1.1), lane: rng.range(0.3, 0.85),
  }));
  const people = instanced(
    new Builder().cylinder(0.16, 0.24, 0.62, "#ffffff", 0, 0.12, 0, {}, 7).box(0.26, 0.16, 0.2, "#4a5273", 0, 0).ball(0.18, "#e8b48c", 0, 0.92, 0).build(),
    walkers.map(() => ({ x: 0, z: 0, scale: 1, color: rng.pick(["#ff6b6b", "#ffd257", "#5aa9e6", "#7bd389", "#c792ea", "#ff9f5a", "#ffffff"]) })),
  );
  people.frustumCulled = false;
  group.add(people);
  const dummy = new Object3D();
  updates.push((time) => {
    walkers.forEach((walker, i) => {
      const half = BLOCK / 2 - walker.lane, side = half * 2;
      const t = MathUtils.euclideanModulo(walker.offset * side * 4 + time * walker.speed, side * 4);
      const leg = Math.floor(t / side), along = t - leg * side - half;
      const [x, z] = leg === 0 ? [along, half] : leg === 1 ? [half, -along] : leg === 2 ? [-along, -half] : [-half, along];
      dummy.position.set(walker.block.x + x, 0.2 + Math.abs(Math.sin(time * 6 * walker.speed + i)) * 0.07, walker.block.z + z);
      dummy.scale.setScalar(walker.scale);
      dummy.updateMatrix();
      people.setMatrixAt(i, dummy.matrix);
    });
    people.instanceMatrix.needsUpdate = true;
  });

  // Chimney smoke.
  const PUFFS = 4;
  let chimneys: { x: number; y: number; z: number }[] = [];
  const smoke = new InstancedMesh(new Builder().ball(0.5, "#ffffff").build(), new MeshLambertMaterial({ color: "#ffffff", transparent: true, opacity: 0.75, flatShading: true }), 60 * PUFFS);
  smoke.count = 0;
  smoke.frustumCulled = false;
  group.add(smoke);
  const matrix = new Matrix4();
  updates.push((time) => {
    chimneys.forEach((chimney, c) => {
      for (let i = 0; i < PUFFS; i++) {
        const t = (time * 0.28 + i / PUFFS + c * 0.37) % 1;
        const size = Math.sin(t * Math.PI) * 0.75 + 0.05;
        matrix.makeScale(size, size, size).setPosition(chimney.x + t * t * 1.8, chimney.y + 0.2 + t * 3.4, chimney.z - t * 0.6);
        smoke.setMatrixAt(c * PUFFS + i, matrix);
      }
    });
    smoke.instanceMatrix.needsUpdate = true;
  });

  // The fountain in the central park.
  const center = blocks.find((block) => block.center)!;
  const spray = new InstancedMesh(new Builder().ball(0.13, "#ffffff").build(), new MeshBasicMaterial({ color: "#e4fbff", side: DoubleSide }), 40);
  spray.frustumCulled = false;
  group.add(spray);
  updates.push((time) => {
    for (let i = 0; i < 40; i++) {
      const t = (time * 0.75 + i / 40 * 7) % 1, angle = i * 2.4;
      matrix.makeTranslation(center.x + Math.cos(angle) * t * 1.7, 2.35 + t * 2.4 - t * t * 4.1, center.z + Math.sin(angle) * t * 1.7);
      spray.setMatrixAt(i, matrix);
    }
    spray.instanceMatrix.needsUpdate = true;
  });

  return {
    update: (time, delta) => { for (const run of updates) run(calm ? time * 0.25 : time, delta); },
    setSmoke(points) {
      chimneys = points.slice(0, 60);
      smoke.count = chimneys.length * PUFFS;
    },
  };
}

function fence(b: Builder, x1: number, z: number, x2: number, color: string) {
  for (let x = x1; x <= x2 + 0.01; x += 0.94) if (Math.abs(x + 0.9) > 0.8) b.box(0.14, 0.62, 0.12, color, x, 0, z);
  b.box(3, 0.1, 0.07, color, x1 + 1.45, 0.34, z).box(x2 + 0.2, 0.1, 0.07, color, (x2 - 0.2) / 2, 0.34, z);
}

type Plant = (x: number, z: number, kind?: number, scale?: number) => void;

/** The back corner of each block: a small home, a vegetable patch or a grove. */
function drawGarden(b: Builder, rng: Rng, block: Block, tree: Plant, bush: (x: number, z: number) => void) {
  const x = block.x - LOT / 2, z = block.z - LOT / 2;
  const kind = rng.int(0, 3);
  if (kind <= 1) {
    b.at(x - 0.4, 0.25, z, {}, () => drawCottage(b, rng), 1.15);
    tree(x - 3.7, z + 2.8); tree(x + 3.4, z - 3.3); bush(x + 3, z + 2.6);
  } else if (kind === 2) {
    for (let row = 0; row < 5; row++) {
      b.box(6.5, 0.22, 0.75, "#a9764f", x - 0.2, 0.22, z - 2.6 + row * 1.3);
      for (let i = 0; i < 8; i++) b.ball(0.27, ["#6cc05a", "#ff8f5a", "#58b85c", "#e85d75", "#b6de5a"][row]!, x - 3.1 + i * 0.83, 0.58, z - 2.6 + row * 1.3);
    }
    tree(x - 4.1, z - 3.8);
  } else {
    for (let i = 0; i < 8; i++) tree(x + rng.range(-4, 3.6), z + rng.range(-4, 3.6));
    b.box(2, 0.12, 0.6, "#c98d5a", x + 0.6, 0.6, z + 4.2).box(0.14, 0.4, 0.5, "#4a5273", x - 0.1, 0.22, z + 4.2).box(0.14, 0.4, 0.5, "#4a5273", x + 1.3, 0.22, z + 4.2);
  }
}

function drawPark(b: Builder, rng: Rng, block: Block, tree: Plant, bush: (x: number, z: number) => void) {
  const { x, z } = block;
  const bench = (bx: number, bz: number, ry: number) => b.at(x + bx, 0.25, z + bz, { ry }, () => {
    b.box(1.8, 0.12, 0.55, "#c98d5a", 0, 0.42).box(1.8, 0.5, 0.1, "#c98d5a", 0, 0.6, -0.28).box(0.12, 0.42, 0.5, "#4a5273", -0.7).box(0.12, 0.42, 0.5, "#4a5273", 0.7);
  });
  for (const [w, d] of [[2, BLOCK - 1], [BLOCK - 1, 2]] as const) b.box(w, 0.08, d, "#f7dfb0", x, 0.2, z);
  // The fountain square in the middle of town. Other parks have a pond and a playground.
  if (block.center) {
    b.cylinder(5.2, 5.2, 0.14, "#f7dfb0", x, 0.2, z, {}, 20).cylinder(3.3, 3.5, 0.7, "#fffaf0", x, 0.25, z, {}, 16).cylinder(2.95, 2.95, 0.1, "#62d2f0", x, 0.9, z, {}, 16);
    b.cylinder(0.4, 0.55, 1.4, "#fffaf0", x, 0.9, z, {}, 10).cylinder(1.25, 0.5, 0.35, "#fffaf0", x, 1.9, z, {}, 12).cylinder(1.05, 1.05, 0.08, "#8ce3f5", x, 2.22, z, {}, 12);
    for (let i = 0; i < 4; i++) bench(Math.cos(i * Math.PI / 2 + Math.PI / 4) * 4.6, Math.sin(i * Math.PI / 2 + Math.PI / 4) * 4.6, -i * Math.PI / 2 + Math.PI / 4);
  } else {
    b.cylinder(1, 1, 0.1, "#f7dfb0", x, 0.22, z, {}, 14);
    b.cylinder(4, 4.2, 0.12, SAND, x + 5, 0.22, z + 5, {}, 14).cylinder(3.5, 3.5, 0.08, "#62d2f0", x + 5, 0.3, z + 5, {}, 14);
    for (const [dx, dz] of [[4, 5], [5.6, 4.2], [6, 6]] as const) b.ball(0.25, "#ffffff", x + dx, 0.55, z + dz, 1.4, 0.9, 0.9).ball(0.14, "#ffffff", x + dx + 0.3, 0.85, z + dz).box(0.14, 0.05, 0.08, "#ff9642", x + dx + 0.47, 0.82, z + dz);
    // A slide and a sandbox.
    b.at(x - 5.5, 0.25, z + 4.5, {}, () => {
      b.box(3, 0.2, 3, SAND, 2, 0, 1).box(1.2, 0.12, 1.2, "#ff7a6b", -1.8, 1.7).box(0.8, 0.1, 2.8, "#ffd257", -1.8, 0.75, 1.6, { rx: 0.62 });
      for (const lx of [-2.3, -1.3]) for (const lz of [-0.5, 0.5]) b.box(0.12, 2.4, 0.12, "#5aa9e6", lx, 0, lz);
      b.pyramid(1.5, 0.7, 1.5, "#5aa9e6", -1.8, 2.4);
    });
    bench(-2, -4, 0); bench(2.2, -4, 0);
  }
  // Flower beds and trees around the edge.
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
    for (let i = 0; i < 4; i++) {
      tree(x + sx * rng.range(5.4, 9), z + sz * (i < 2 ? rng.range(7.6, 9) : rng.range(2.4, 4)));
    }
    if (block.center) for (let i = 0; i < 7; i++) b.ball(0.24, rng.pick(["#ff8fb1", "#ffd257", "#ffffff", "#c792ea"]), x + sx * (2 + i * 0.55), 0.42, z + sz * 6.6);
    bush(x + sx * 9.2, z + sz * 9.2);
  }
}

function drawHarbor(b: Builder, halfD: number) {
  const z = halfD + COAST - 3;
  b.box(2.6, 0.08, COAST - 5, "#f7dfb0", 0, 0, halfD + COAST / 2);
  for (let i = 0; i < 16; i++) b.box(2.6, 0.18, 0.85, i % 2 ? "#d49a63" : "#c98d5a", 0, 0.05, z + i * 0.95);
  for (let i = 0; i < 6; i++) for (const x of [-1.2, 1.2]) b.cylinder(0.16, 0.16, 3, "#8b6b4e", x, -2.2, z + 1 + i * 2.7, {}, 6);
  b.box(7, 0.18, 2.6, "#c98d5a", 0, 0.05, z + 15.6);
  for (const x of [-3.2, 3.2]) b.cylinder(0.16, 0.16, 3, "#8b6b4e", x, -2.2, z + 16.5, {}, 6).cylinder(0.3, 0.3, 0.35, "#ef5a5f", x, 0.23, z + 15.6, {}, 8);
  // Rowing boats tied up along the pier.
  for (const [x, dz, color] of [[2.6, 6, "#ffd257"], [-2.6, 9, "#ff7a6b"], [2.6, 11, "#8be0c0"]] as const) {
    b.box(1.2, 0.5, 2.6, color, x, -1.55, z + dz).box(0.85, 0.12, 2.2, "#e6b983", x, -1.08, z + dz).box(1.1, 0.12, 0.35, "#8b6b4e", x, -1, z + dz);
  }
}
