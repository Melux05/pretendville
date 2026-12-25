import { InstancedMesh, Mesh, Object3D, Vector2, type Scene } from "three";
import { createRng } from "../../shared/random.ts";
import { Builder, flatMaterial, tint } from "./builder.ts";
import { instanced } from "./scenery.ts";
import { PITCH, type Layout, type Lot } from "./layout.ts";

const LANE = 1.2;
const TURN = 2.6;
/** East, south, west, north. The next one is always a right turn. */
const DIRECTIONS = [new Vector2(1, 0), new Vector2(0, 1), new Vector2(-1, 0), new Vector2(0, -1)];
const rightOf = (dir: number) => DIRECTIONS[(dir + 1) % 4]!;
interface Node { i: number; j: number }

/** Something that drives along a line of points and keeps its distance to whoever is in front. */
class Vehicle {
  position = new Vector2();
  heading = new Vector2(1, 0);
  angle = 0;
  points: Vector2[];
  arrived = false;
  private index = 0;
  private along = 0;
  private speed: number;
  readonly top: number;

  constructor(points: Vector2[], top: number) {
    this.points = points;
    this.top = top;
    this.speed = top;
    this.position.copy(points[0]!);
    this.heading.copy(points[1]!).sub(points[0]!).normalize();
    this.angle = Math.atan2(-this.heading.y, this.heading.x);
  }

  get remaining() { return this.points.length - this.index; }

  move(delta: number, others: Vehicle[]) {
    let target = this.top;
    for (const other of others) {
      if (other === this || other.arrived) continue;
      const dx = other.position.x - this.position.x, dz = other.position.y - this.position.y;
      const ahead = dx * this.heading.x + dz * this.heading.y;
      if (ahead <= 0 || ahead > 4.6) continue;
      const beside = Math.abs(dx * this.heading.y - dz * this.heading.x);
      if (beside < 0.9 && other.heading.dot(this.heading) > 0.7) target = Math.min(target, ahead < 3.4 ? 0 : other.speed * 0.9);
    }
    this.speed += (target - this.speed) * Math.min(1, delta * 5);
    this.along += this.speed * delta;
    for (;;) {
      const from = this.points[this.index]!, to = this.points[this.index + 1];
      if (!to) { this.arrived = true; return; }
      const length = from.distanceTo(to);
      if (this.along < length) {
        this.position.lerpVectors(from, to, this.along / length);
        this.heading.subVectors(to, from).normalize();
        break;
      }
      this.along -= length;
      this.index++;
    }
    const goal = Math.atan2(-this.heading.y, this.heading.x);
    const turn = Math.atan2(Math.sin(goal - this.angle), Math.cos(goal - this.angle));
    this.angle += turn * Math.min(1, delta * 12);
  }

  extend(points: Vector2[]) {
    this.points = this.points.slice(this.index).concat(points);
    this.index = 0;
  }
}

export interface Delivery { mesh: Mesh; vehicle: Vehicle; done: () => void; wait: number; scale: number; leaving: boolean }

export class Traffic {
  readonly deliveries: Delivery[] = [];
  private rng = createRng("pretendville:traffic");
  private cars: { vehicle: Vehicle; node: Node; dir: number }[] = [];
  private fleets: { mesh: InstancedMesh; from: number; to: number }[] = [];
  private dummy = new Object3D();
  private scene: Scene;
  private layout: Layout;

  constructor(scene: Scene, layout: Layout) {
    this.scene = scene;
    this.layout = layout;
    const amount = Math.min(90, Math.round(layout.blocks.length * 1.7));
    for (let n = 0; n < amount; n++) {
      const node = { i: this.rng.int(0, layout.columns), j: this.rng.int(0, layout.rows) };
      const dir = this.rng.pick(this.exits(node, -1));
      const next = this.step(node, dir);
      const a = this.lanePoint(node, dir, TURN + this.rng.range(0, PITCH * 0.55)), b = this.lanePoint(next, dir, -TURN);
      this.cars.push({ vehicle: new Vehicle([a, b], this.rng.range(4.6, 6.4)), node: next, dir });
    }
    const colors = ["#ff6b5e", "#ffd257", "#5aa9e6", "#ffffff", "#7bd389", "#ff9f5a", "#c792ea", "#4fd0c4"];
    const shapes = [carShape(), carShape(), vanShape()];
    shapes.forEach((shape, k) => {
      const from = Math.floor((k * amount) / 3), to = Math.floor(((k + 1) * amount) / 3);
      const mesh = instanced(shape, this.cars.slice(from, to).map(() => ({ x: 0, z: 0, scale: 1, color: this.rng.pick(colors) })));
      mesh.frustumCulled = false;
      scene.add(mesh);
      this.fleets.push({ mesh, from, to });
    });
  }

  private at(node: Node): Vector2 {
    return new Vector2(node.i * PITCH - this.layout.halfW, node.j * PITCH - this.layout.halfD);
  }
  private step(node: Node, dir: number): Node {
    const d = DIRECTIONS[dir]!;
    return { i: node.i + d.x, j: node.j + d.y };
  }
  private inside(node: Node) {
    return node.i >= 0 && node.j >= 0 && node.i <= this.layout.columns && node.j <= this.layout.rows;
  }
  /** Ways out of a crossing. No U-turns. */
  private exits(node: Node, came: number): number[] {
    return [0, 1, 2, 3].filter((dir) => (came < 0 || dir !== (came + 2) % 4) && this.inside(this.step(node, dir)));
  }
  private lanePoint(node: Node, dir: number, along: number): Vector2 {
    return this.at(node).addScaledVector(DIRECTIONS[dir]!, along).addScaledVector(rightOf(dir), LANE);
  }
  private corner(node: Node, from: number, to: number): Vector2[] {
    const a = this.lanePoint(node, from, -TURN), c = this.lanePoint(node, to, TURN);
    if (from === to) return [a, c];
    const mid = this.at(node).addScaledVector(rightOf(from), LANE).addScaledVector(rightOf(to), LANE);
    return Array.from({ length: 8 }, (_, i) => {
      const t = i / 7;
      return new Vector2()
        .addScaledVector(a, (1 - t) * (1 - t)).addScaledVector(mid, 2 * t * (1 - t)).addScaledVector(c, t * t);
    });
  }

  /** The curb in front of a plot, on the side of the road where traffic passes the door. */
  private curb(lot: Lot): { point: Vector2; dir: number; before: Node; after: Node } {
    const { i, j } = lot.block;
    if (lot.side === "south") {
      return { point: new Vector2(lot.x, lot.block.z + PITCH / 2 - LANE), dir: 2, before: { i: i + 1, j: j + 1 }, after: { i, j: j + 1 } };
    }
    return { point: new Vector2(lot.block.x + PITCH / 2 - LANE, lot.z), dir: 1, before: { i: i + 1, j }, after: { i: i + 1, j: j + 1 } };
  }

  private route(from: Lot, to: Lot): Vector2[] {
    const start = this.curb(from), end = this.curb(to);
    const key = (node: Node, dir: number) => (node.j * 100 + node.i) * 4 + dir;
    const queue = [{ node: start.after, dir: start.dir, path: [start.dir] }];
    const seen = new Set([key(start.after, start.dir)]);
    while (queue.length > 0) {
      const { node, dir, path } = queue.shift()!;
      if (node.i === end.before.i && node.j === end.before.j && dir !== (end.dir + 2) % 4) {
        const points = [start.point];
        let at = start.after;
        const turns = [...path, end.dir];
        for (let n = 0; n < turns.length - 1; n++) {
          points.push(...this.corner(at, turns[n]!, turns[n + 1]!));
          at = this.step(at, turns[n + 1]!);
        }
        points.push(end.point);
        return points;
      }
      for (const next of this.exits(node, dir)) {
        const target = this.step(node, next);
        if (seen.has(key(target, next))) continue;
        seen.add(key(target, next));
        queue.push({ node: target, dir: next, path: [...path, next] });
      }
    }
    return [];
  }

  deliver(from: Lot, to: Lot, color: string, accent: string, done: () => void): Delivery | null {
    const points = this.route(from, to);
    if (points.length < 2) return null;
    const mesh = new Mesh(truckShape(color, accent), flatMaterial);
    mesh.castShadow = true;
    this.scene.add(mesh);
    const delivery: Delivery = { mesh, vehicle: new Vehicle(points, 8.5), done, wait: 0.9, scale: 0, leaving: false };
    this.deliveries.push(delivery);
    return delivery;
  }

  update(delta: number) {
    const all = this.cars.map((car) => car.vehicle).concat(this.deliveries.map((delivery) => delivery.vehicle));
    for (const car of this.cars) {
      if (car.vehicle.remaining < 4) {
        const dir = this.rng.pick(this.exits(car.node, car.dir));
        const next = this.step(car.node, dir);
        car.vehicle.extend([...this.corner(car.node, car.dir, dir).slice(1), this.lanePoint(next, dir, -TURN)]);
        car.node = next;
        car.dir = dir;
      }
      car.vehicle.move(delta, all);
    }
    for (const { mesh, from, to } of this.fleets) {
      for (let n = from; n < to; n++) {
        const { position, angle } = this.cars[n]!.vehicle;
        this.dummy.position.set(position.x, 0.08, position.y);
        this.dummy.rotation.y = angle;
        this.dummy.updateMatrix();
        mesh.setMatrixAt(n - from, this.dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
    for (const delivery of [...this.deliveries]) {
      const { mesh, vehicle } = delivery;
      delivery.wait -= delta;
      if (!vehicle.arrived && delivery.wait <= 0) {
        vehicle.move(delta, all);
        if (vehicle.arrived) { delivery.wait = 1.4; delivery.done(); }
      } else if (vehicle.arrived && delivery.wait <= 0) delivery.leaving = true;
      delivery.scale += ((delivery.leaving ? 0 : 1) - delivery.scale) * Math.min(1, delta * 9);
      mesh.scale.setScalar(Math.max(0.001, delivery.scale));
      mesh.position.set(vehicle.position.x, 0.08, vehicle.position.y);
      mesh.rotation.y = vehicle.angle;
      if (delivery.leaving && delivery.scale < 0.05) {
        this.scene.remove(mesh);
        mesh.geometry.dispose();
        this.deliveries.splice(this.deliveries.indexOf(delivery), 1);
      }
    }
  }
}

function wheels(b: Builder, front: number, back: number, width: number) {
  for (const x of [front, back]) for (const z of [-width / 2, width / 2]) {
    b.cylinder(0.27, 0.27, 0.2, "#39405c", x, 0.17, z, { rx: Math.PI / 2 }, 9).cylinder(0.13, 0.13, 0.24, "#dfe5ee", x, 0.15, z, { rx: Math.PI / 2 }, 7);
  }
}
// White parts take the color of each car.
function carShape() {
  const b = new Builder();
  b.box(2.3, 0.5, 1.1, "#ffffff", 0, 0.25).box(1.25, 0.5, 0.98, "#44597d", -0.12, 0.73).box(1.05, 0.12, 0.94, "#ffffff", -0.12, 1.18);
  b.box(0.06, 0.16, 0.24, "#fff3b0", 1.15, 0.48, 0.36).box(0.06, 0.16, 0.24, "#fff3b0", 1.15, 0.48, -0.36).box(0.06, 0.14, 0.9, "#f0525f", -1.15, 0.5);
  wheels(b, 0.72, -0.72, 1.06);
  return b.build();
}
function vanShape() {
  const b = new Builder();
  b.box(2.6, 1.05, 1.15, "#ffffff", 0, 0.27).box(2.3, 0.2, 1.05, "#f0f0f0", -0.1, 1.3).box(0.5, 0.42, 1.18, "#44597d", 0.85, 0.85).box(0.08, 0.4, 0.95, "#44597d", 1.29, 0.85).box(1.2, 0.3, 1.18, "#44597d", -0.35, 0.92);
  b.box(0.06, 0.16, 0.9, "#fff3b0", 1.31, 0.42);
  wheels(b, 0.8, -0.8, 1.1);
  return b.build();
}
function truckShape(color: string, accent: string) {
  const b = new Builder();
  b.box(2.1, 1.55, 1.35, color, -0.45, 0.35).box(2.14, 0.3, 1.39, accent, -0.45, 0.75).box(2.12, 0.12, 1.37, tint(color, 0.5), -0.45, 1.88);
  b.box(0.95, 1.1, 1.25, accent, 1.15, 0.3).box(0.5, 0.42, 1.28, "#44597d", 1.3, 0.88).box(0.08, 0.42, 1.05, "#44597d", 1.61, 0.88).box(3.1, 0.16, 1.1, "#39405c", 0.05, 0.22);
  b.box(0.06, 0.16, 1, "#fff3b0", 1.64, 0.45);
  wheels(b, 1.05, -0.95, 1.25);
  return b.build();
}
