import type { BufferGeometry } from "three";
import type { Building, BuildingType } from "../../shared/company.ts";
import { createRng, type Rng } from "../../shared/random.ts";
import { Builder, tint } from "./builder.ts";

export interface BuiltHouse {
  geometry: BufferGeometry;
  /** Where the name board hangs, on the front of the house. */
  board: { y: number; z: number; width: number };
  /** Where the big rooftop symbol floats. */
  symbol: { x: number; y: number; z: number };
  smoke: { x: number; y: number; z: number }[];
}
type Result = Omit<BuiltHouse, "geometry">;
interface Plan { b: Builder; wall: string; roof: string; floors: number; rng: Rng }

const FLOOR = 1.75;
/** Extra height above the ground floor, where the name board hangs. */
const FASCIA = 0.75;
const GLASS = ["#4c7fa8", "#5b93bd", "#446f9a"];
const LIT = "#ffe08a";
const TRIM = "#fff8ea";
const DOOR = "#5b4636";

/** Rows of windows around a box of the given size. */
function windows(p: Plan, w: number, d: number, from: number, to: number, opt: { x?: number; z?: number; ww?: number; wh?: number; gap?: number } = {}) {
  const { x = 0, z = 0, ww = 0.72, wh = 0.95, gap = 1.45 } = opt;
  for (const [length, depth, ry] of [[w, d, 0], [d, w, Math.PI / 2], [w, d, Math.PI], [d, w, -Math.PI / 2]] as const) {
    const amount = Math.max(1, Math.floor((length - 0.5) / gap));
    p.b.at(x, 0, z, { ry }, () => {
      for (let floor = from; floor < to; floor++) for (let i = 0; i < amount; i++) {
        const wx = (i - (amount - 1) / 2) * gap;
        const y = floor * FLOOR + 0.45 + (floor > 0 ? FASCIA : 0);
        p.b.box(ww + 0.2, wh + 0.2, 0.08, TRIM, wx, y - 0.1, depth / 2);
        p.b.box(ww, wh, 0.14, p.rng.chance(0.2) ? LIT : p.rng.pick(GLASS), wx, y, depth / 2);
        p.b.box(ww + 0.34, 0.1, 0.3, tint(p.wall, -0.18), wx, y - 0.16, depth / 2 + 0.04);
      }
    });
  }
}

function door(p: Plan, x: number, z: number, color = DOOR) {
  p.b.box(1.15, 1.5, 0.12, TRIM, x, 0, z).box(0.88, 1.35, 0.2, color, x, 0, z).box(0.6, 0.4, 0.24, LIT, x, 0.8, z);
  p.b.ball(0.06, "#ffd45e", x + 0.3, 0.65, z + 0.13).box(1.4, 0.14, 0.6, "#cfc7ba", x, 0, z + 0.3);
}

function shopWindow(p: Plan, w: number, x: number, z: number) {
  p.b.box(w + 0.2, 1.2, 0.1, TRIM, x, 0.2, z).box(w, 1, 0.18, "#9fdcf2", x, 0.3, z);
  // A few cheerful things on display.
  for (let i = 0; i < Math.floor(w / 0.6); i++) {
    p.b.box(0.3, p.rng.range(0.25, 0.6), 0.1, p.rng.pick(["#ff7f6b", "#ffcf4d", "#7bd389", "#c792ea"]), x - w / 2 + 0.4 + i * 0.6, 0.32, z + 0.08);
  }
}

function awning(p: Plan, w: number, y: number, z: number, x = 0) {
  const stripes = Math.max(5, Math.round(w / 0.55) | 1);
  for (let i = 0; i < stripes; i++) {
    const color = i % 2 ? TRIM : p.roof;
    const sx = x + (i - (stripes - 1) / 2) * (w / stripes);
    p.b.box(w / stripes, 0.1, 1.25, color, sx, y, z + 0.5, { rx: 0.42 }).box(w / stripes, 0.24, 0.08, color, sx, y - 0.4, z + 1.06);
  }
}

function plant(p: Plan, x: number, z: number, scale = 1) {
  p.b.cylinder(0.26 * scale, 0.19 * scale, 0.4 * scale, "#d97b5c", x, 0, z, {}, 8);
  p.b.ball(0.36 * scale, p.rng.pick(["#4caf6d", "#6bbf59", "#3f9e74"]), x, 0.65 * scale, z);
}

function parapet(p: Plan, w: number, d: number, y: number) {
  const color = tint(p.wall, 0.4);
  p.b.box(w + 0.3, 0.45, 0.25, color, 0, y, d / 2).box(w + 0.3, 0.45, 0.25, color, 0, y, -d / 2);
  p.b.box(0.25, 0.45, d, color, w / 2 + 0.02, y).box(0.25, 0.45, d, color, -w / 2 - 0.02, y).box(w, 0.12, d, p.roof, 0, y);
}

function chimney(p: Plan, x: number, y: number, z: number, h: number, r = 0.42) {
  p.b.cylinder(r * 0.8, r, h, "#e9ded0", x, y, z, {}, 10).cylinder(r * 0.92, r * 0.92, 0.3, "#ef6f5e", x, y + h * 0.6, z, {}, 10);
  p.b.cylinder(r * 0.98, r * 0.98, 0.22, "#ef6f5e", x, y + h - 0.1, z, {}, 10);
  return { x, y: y + h, z };
}

/** The symbol stands on a small post, so it reads as a sign and not as weather. */
function post(p: Plan, x: number, y: number, z: number): { x: number; y: number; z: number } {
  p.b.cylinder(0.5, 0.6, 0.25, "#565f7d", x, y, z, {}, 10).cylinder(0.1, 0.1, 1.1, "#7a84a3", x, y, z, {}, 6);
  return { x, y: y + 2.3, z };
}

const types: Record<BuildingType, (p: Plan) => Result> = {
  shop(p) {
    const w = 7, d = 5.4, h = p.floors * FLOOR + 0.25 + FASCIA;
    p.b.box(w, h, d, p.wall).box(w + 0.12, 0.35, d + 0.12, tint(p.wall, -0.25)).box(w + 0.16, 0.16, d + 0.16, tint(p.wall, 0.45), 0, FLOOR + 0.05);
    shopWindow(p, 2.1, -2.05, d / 2); shopWindow(p, 2.1, 2.05, d / 2); door(p, 0, d / 2);
    awning(p, w - 0.3, FLOOR - 0.05, d / 2);
    windows(p, w, d, 1, p.floors);
    parapet(p, w, d, h);
    p.b.box(1.2, 0.7, 1, "#c9d1dc", 2.2, h, -1.4).cylinder(0.35, 0.35, 0.1, "#8d97ab", 2.2, h + 0.7, -1.4);
    plant(p, -3.1, d / 2 + 0.9); plant(p, 3.1, d / 2 + 0.9);
    return { board: { y: FLOOR + 0.6, z: d / 2 + 0.2, width: 5.2 }, symbol: post(p, -0.6, h + 0.1, 0), smoke: [] };
  },
  cafe(p) {
    const w = 6, d = 4.8, h = p.floors * FLOOR + 0.2 + FASCIA;
    p.b.box(w, h, d, p.wall, 0, 0, -0.3).box(w + 0.1, 0.6, d + 0.1, tint(p.wall, -0.3), 0, 0, -0.3);
    shopWindow(p, 2.4, 1.3, d / 2 - 0.3); door(p, -1.6, d / 2 - 0.3, p.roof);
    awning(p, w, FLOOR, d / 2 - 0.3);
    windows(p, w, d, 1, p.floors, { z: -0.3 });
    p.b.box(w + 0.7, 0.2, d + 0.7, TRIM, 0, h, -0.3).pyramid(w + 0.6, 1.7, d + 0.6, p.roof, 0, h + 0.2, -0.3);
    const smoke = [chimney(p, 1.9, h + 0.4, -1.4, 1.7, 0.3)];
    // The terrace.
    for (const x of [-0.1, 2.3]) {
      p.b.cylinder(0.5, 0.5, 0.08, TRIM, x, 0.6, 3.55, {}, 10).cylinder(0.06, 0.06, 1.7, "#8b6b4e", x, 0, 3.55, {}, 6).cone(1.05, 0.5, p.roof, x, 1.65, 3.55, 8).cone(0.55, 0.28, TRIM, x, 1.9, 3.55, 8);
      for (const s of [-0.75, 0.75]) p.b.box(0.32, 0.36, 0.32, "#c98d5a", x + s, 0, 3.55).box(0.08, 0.4, 0.32, "#c98d5a", x + s * 1.2, 0.36, 3.55);
    }
    plant(p, -2.8, 2.7);
    return { board: { y: FLOOR + 0.55, z: d / 2 - 0.08, width: 4.7 }, symbol: post(p, 0, h + 1.7, -0.3), smoke };
  },
  townhouse(p) {
    const parts = [
      { x: -2.35, w: 2.25, f: Math.max(1, p.floors - 1), c: tint(p.wall, 0.35), r: tint(p.roof, 0.15) },
      { x: 0, w: 2.45, f: p.floors, c: p.wall, r: p.roof },
      { x: 2.35, w: 2.25, f: Math.max(1, p.floors - (p.floors > 2 ? 1 : 0)), c: tint(p.wall, -0.16), r: tint(p.roof, -0.15) },
    ];
    const d = 5;
    let smoke: Result["smoke"] = [];
    for (const { x, w, f, c, r } of parts) {
      const h = f * FLOOR + 0.3 + FASCIA;
      p.b.box(w, h, d, c, x).box(w + 0.08, 0.35, d + 0.08, tint(c, -0.25), x);
      p.b.gable(d + 0.5, 1.9, w + 0.12, r, x, h, 0, { ry: Math.PI / 2 }).gable(d + 0.2, 1.65, w - 0.25, c, x, h, 0.2, { ry: Math.PI / 2 });
      p.b.cylinder(0.28, 0.28, 0.12, LIT, x, h + 0.48, d / 2 + 0.3, { rx: Math.PI / 2 }, 10);
      windows({ ...p, wall: c }, w, d, 1, f, { x, gap: 1, ww: 0.55 });
      if (x) { shopWindow(p, 1.3, x, d / 2); p.b.box(1.7, 0.3, 0.5, "#8fce7a", x, 0, d / 2 + 0.35); } else door(p, 0, d / 2, r);
    }
    smoke = [chimney(p, 2.35, parts[2]!.f * FLOOR + 0.8 + FASCIA, -1.5, 1.8, 0.28)];
    return { board: { y: FLOOR + 0.42, z: d / 2 + 0.2, width: 5.4 }, symbol: post(p, 0, p.floors * FLOOR + 2.1 + FASCIA, 0), smoke };
  },
  workshop(p) {
    const w = 7.2, d = 5.4, h = p.floors * FLOOR + 0.7 + FASCIA;
    p.b.box(w, h, d, p.wall).box(w + 0.1, 0.5, d + 0.1, tint(p.wall, -0.3));
    // Roll-up door.
    p.b.box(3.3, 2, 0.14, TRIM, -1.3, 0, d / 2);
    for (let i = 0; i < 6; i++) p.b.box(3, 0.27, 0.22, i % 2 ? tint(p.roof, 0.3) : p.roof, -1.3, 0.05 + i * 0.3, d / 2);
    door(p, 2.2, d / 2);
    windows(p, w, d, 1, p.floors, { ww: 0.95 });
    p.b.gable(w + 0.6, 1.8, d + 0.9, p.roof, 0, h).box(w + 0.7, 0.16, 0.3, TRIM, 0, h - 0.06, d / 2 + 0.4);
    // Crates and pipes waiting outside.
    p.b.box(0.8, 0.8, 0.8, "#d9a05b", 3.1, 0, d / 2 + 0.95, { ry: 0.3 }).box(0.6, 0.6, 0.6, "#e8b878", 3.05, 0.8, d / 2 + 0.95, { ry: 0.8 });
    for (const [x, y] of [[-3.5, 0.18], [-3.15, 0.18], [-3.32, 0.48]] as const) p.b.cylinder(0.17, 0.17, 1.7, "#a9b8c9", x, y - 0.85, d / 2 + 1, { rx: Math.PI / 2 }, 8);
    return { board: { y: FLOOR + 0.66, z: d / 2 + 0.16, width: 5 }, symbol: post(p, 0, h + 1.6, 0), smoke: [chimney(p, -2.4, h + 0.5, -1.4, 1.9, 0.34)] };
  },
  factory(p) {
    const w = 7.6, d = 5.4, h = p.floors * FLOOR + 0.3 + FASCIA;
    p.b.box(w, h, d, p.wall).box(w + 0.1, 0.45, d + 0.1, tint(p.wall, -0.3)).box(w + 0.1, 0.4, d + 0.1, tint(p.wall, 0.35), 0, h - 0.4);
    // Sawtooth roof with glass on the steep side.
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * (w / 3), s = w / 3;
      p.b.plate([[-s / 2, 0], [s / 2, 0], [s / 2, 1.3]], d, p.roof, x, h).box(0.1, 0.85, d - 0.8, "#bdeaf7", x + s / 2, h + 0.2);
    }
    for (const x of [-2.4, 0]) p.b.box(1.9, 1.5, 0.14, TRIM, x, 0.15, d / 2).box(1.65, 1.35, 0.22, tint(p.roof, 0.35), x, 0.15, d / 2).box(1.65, 0.08, 0.26, "#6b7590", x, 0.7, d / 2);
    door(p, 2.5, d / 2);
    windows(p, w, d, 1, p.floors, { ww: 1.05, wh: 0.8, gap: 1.6 });
    const smoke = [chimney(p, -2.9, h, -1.9, 4, 0.48), chimney(p, -1.5, h, -1.9, 3.2, 0.42)];
    p.b.cylinder(0.75, 0.75, 1.9, "#d8e0ea", 3.2, 0, d / 2 + 0.9 - 0.2, {}, 12).cone(0.8, 0.4, p.roof, 3.2, 1.9, d / 2 + 0.7, 12);
    return { board: { y: FLOOR + 0.4, z: d / 2 + 0.16, width: 5.2 }, symbol: post(p, 1.2, h + 0.7, 0.4), smoke };
  },
  tower(p) {
    const w = 5.4, d = 5, h = p.floors * FLOOR + 0.4 + FASCIA;
    p.b.box(w + 1.2, FLOOR + 0.2, d + 0.6, tint(p.wall, 0.45)).box(w + 1.4, 0.2, d + 0.8, p.roof, 0, FLOOR + 0.2);
    p.b.box(w, h, d, p.wall);
    for (const x of [-1, 1]) for (const z of [-1, 1]) p.b.box(0.5, h + 0.3, 0.5, tint(p.wall, 0.25), x * w / 2, 0, z * d / 2);
    shopWindow(p, 1.7, -2, d / 2 + 0.3); shopWindow(p, 1.7, 2, d / 2 + 0.3); door(p, 0, d / 2 + 0.3, p.roof);
    p.b.box(1.9, 0.14, 1.1, p.roof, 0, 1.62, d / 2 + 0.75);
    windows(p, w, d, 1, p.floors, { gap: 1.2, ww: 0.75, wh: 1.05 });
    p.b.box(w + 0.7, 0.35, d + 0.7, p.roof, 0, h).box(w - 1.2, 0.9, d - 1.2, tint(p.wall, 0.3), 0, h + 0.35).box(w - 0.8, 0.2, d - 0.8, p.roof, 0, h + 1.25);
    p.b.cylinder(0.05, 0.08, 2.2, "#7a84a3", 1.9, h + 0.35, -1.7, {}, 6).ball(0.16, "#ff5964", 1.9, h + 2.6, -1.7);
    plant(p, -3, d / 2 + 1.1); plant(p, 3, d / 2 + 1.1);
    return { board: { y: FLOOR + 0.75, z: d / 2 + 0.36, width: 5 }, symbol: post(p, 0, h + 1.4, 0), smoke: [] };
  },
  barn(p) {
    const w = 6.2, d = 5.4, h = p.floors * FLOOR * 0.8 + 0.7;
    const front = { ry: Math.PI / 2 };
    p.b.box(w, h, d, p.wall).box(w + 0.1, 0.35, d + 0.1, "#cfc4b2");
    // Two pitches give the classic barn outline.
    p.b.plate([[-w / 2, 0], [w / 2, 0], [w / 2 - 0.9, 1.5], [0, 2.4], [-w / 2 + 0.9, 1.5]], d, p.wall, 0, h);
    for (const s of [1, -1]) {
      p.b.box(1.95, 0.2, d + 0.8, p.roof, s * (w / 2 - 0.38), h + 0.65, 0, { rz: -s * 1.03 });
      p.b.box(2.6, 0.2, d + 0.8, p.roof, s * 1.1, h + 1.88, 0, { rz: -s * 0.39 });
    }
    p.b.box(2.7, 2, 0.12, TRIM, 0, 0, d / 2);
    for (const x of [-0.62, 0.62]) p.b.box(1.14, 1.8, 0.2, tint(p.wall, -0.25), x, 0.05, d / 2).box(0.12, 2, 0.26, TRIM, x, -0.05, d / 2, { rz: 0.56 }).box(0.12, 2, 0.26, TRIM, x, -0.05, d / 2, { rz: -0.56 });
    for (const x of [-2.3, 2.3]) p.b.box(0.95, 1, 0.1, TRIM, x, 0.75, d / 2).box(0.75, 0.8, 0.16, GLASS[1]!, x, 0.85, d / 2);
    if (p.floors > 1) for (let f = 1; f < p.floors; f++) for (const s of [1, -1]) for (const z of [-1.4, 0, 1.4]) p.b.at(s * w / 2, 0, z, front, () => { p.b.box(0.9, 0.9, 0.1, TRIM, 0, f * 1.5 + 0.4).box(0.7, 0.7, 0.16, GLASS[0]!, 0, f * 1.5 + 0.5); });
    // Silo.
    p.b.cylinder(0.85, 0.85, h + 1.8, "#dfe6ee", -3.75, 0, -1.4, {}, 12).ball(0.86, p.roof, -3.75, h + 1.8, -1.4, 1, 0.8, 1).cylinder(0.88, 0.88, 0.14, "#b4c0ce", -3.75, h * 0.6, -1.4, {}, 12);
    p.b.cylinder(0.5, 0.5, 0.9, "#f0cf6b", 3.2, 0.05, d / 2 + 0.8, { rz: Math.PI / 2 }, 10);
    return { board: { y: h + 0.32, z: d / 2 + 0.12, width: 4.2 }, symbol: post(p, 0, h + 2.3, 0), smoke: [] };
  },
  greenhouse(p) {
    const w = 7, d = 5, h = (p.floors - 1) * FLOOR + 0.8;
    p.b.box(w, h, d, p.wall).box(w + 0.15, 0.2, d + 0.15, TRIM, 0, h);
    windows(p, w, d, 0, p.floors - 1);
    const glass = "#c8f0ee", y = h + 0.2;
    p.b.box(w - 0.2, 1.9, d - 0.2, glass, 0, y).gable(w - 0.2, 1.6, d - 0.2, "#dcf8f5", 0, y + 1.9);
    // Shadows of green pressed against the glass.
    for (let i = 0; i < 6; i++) {
      const x = -2.7 + i * 1.08;
      p.b.ball(0.5, p.rng.pick(["#56b870", "#7ccf6d", "#3e9c6b"]), x, y + 0.45 + p.rng.next() * 0.3, d / 2 - 0.45, 1, 1.1, 0.8);
      if (i < 4) p.b.ball(0.5, p.rng.pick(["#56b870", "#7ccf6d", "#ff8fb1"]), w / 2 - 0.45, y + 0.5 + p.rng.next() * 0.3, -1.6 + i * 1.05, 0.8, 1.1, 1);
    }
    for (let i = 0; i <= 5; i++) {
      const x = -w / 2 + 0.1 + (i * (w - 0.2)) / 5;
      for (const s of [1, -1]) p.b.box(0.13, 1.9, 0.13, p.roof, x, y, s * (d / 2 - 0.1)).box(0.13, 0.13, 2.95, p.roof, x, y + 2.64, s * 1.21, { rx: s * 0.59 });
    }
    for (const z of [-1.2, 0, 1.2]) p.b.box(0.13, 1.9, 0.13, p.roof, w / 2 - 0.1, y, z);
    p.b.box(w, 0.2, 0.2, p.roof, 0, y + 3.45).box(w, 0.16, 0.16, p.roof, 0, y + 1.85, d / 2 - 0.08).box(0.16, 0.16, d, p.roof, w / 2 - 0.08, y + 1.85);
    p.b.box(1.7, 2.2, 0.8, p.wall, 0, 0, d / 2 + 0.2).gable(2, 0.7, 1.1, p.roof, 0, 2.2, d / 2 + 0.2);
    door(p, 0, d / 2 + 0.6, tint(p.roof, -0.3));
    plant(p, -1.6, d / 2 + 0.7, 1.3); plant(p, -2.7, d / 2 + 0.7); plant(p, 1.6, d / 2 + 0.7, 1.3); plant(p, 2.7, d / 2 + 0.7);
    return { board: { y: 2.75, z: d / 2 + 0.8, width: 4.6 }, symbol: post(p, 0, y + 3.4, 0), smoke: [] };
  },
};

export function buildHouse(seed: string, building: Building): BuiltHouse {
  const b = new Builder();
  const result = types[building.type]({ b, wall: building.color, roof: building.roofColor, floors: building.floors, rng: createRng(`${seed}:house`) });
  return { geometry: b.build(), ...result };
}

/** The brand color of Styrke, from styrke.eu. */
export const STYRKE_COLOR = "#7442b8";
const STYRKE_SIGN = { width: 5.6, height: 1.5 };

/** The Styrke office: three glass floors between pale slabs, a violet stairwell and a roof terrace. */
export function buildStyrke(): { geometry: BufferGeometry; sign: { x: number; y: number; z: number; width: number; height: number }; height: number } {
  const b = new Builder();
  const w = 7.8, d = 5.6, storey = 2.05, violet = STYRKE_COLOR, pale = "#f4f0fa", frame = "#4a3d66";
  const h = storey * 3 + 0.3, front = d / 2;
  b.box(w + 0.7, 0.16, d + 1.2, "#ddd3ea", 0, 0, 0.2);
  for (let floor = 0; floor < 3; floor++) {
    const y = floor * storey;
    b.box(w - 0.3, storey, d - 0.3, floor ? "#5b93bd" : "#8fd0ea", 0, y);
    b.box(w + 0.2, 0.45, d + 0.2, pale, 0, y + storey - 0.15);
    // Slim window frames, with a few rooms where someone is still at work.
    for (const [length, depth, ry, amount] of [[w, d, 0, 6], [d, w, Math.PI / 2, 4], [w, d, Math.PI, 6], [d, w, -Math.PI / 2, 4]] as const) b.at(0, 0, 0, { ry }, () => {
      const step = (length - 0.3) / amount;
      for (let i = 0; i <= amount; i++) b.box(0.12, storey, 0.12, frame, i * step - (length - 0.3) / 2, y, depth / 2 - 0.13);
      if (floor) for (let i = 0; i < amount; i++) if ((i * 3 + floor * 2 + amount) % 5 === 0) b.box(step - 0.2, storey - 0.65, 0.04, LIT, (i + 0.5) * step - (length - 0.3) / 2, y + 0.4, depth / 2 - 0.14);
    });
  }
  b.box(w + 0.25, 0.14, d + 0.25, violet, 0, storey * 3 - 0.15);
  // The stairwell runs up one corner, a little taller than the rest.
  b.box(1.9, h + 0.9, d + 0.55, violet, -w / 2 + 0.85).box(2, 0.16, d + 0.65, tint(violet, 0.35), -w / 2 + 0.85, h + 0.9);
  for (let i = 0; i < 3; i++) b.box(0.55, 1.1, 0.1, "#d9c8f2", -w / 2 + 0.85, 0.65 + i * storey, front + 0.27);
  // The entrance.
  b.box(2, 1.6, 0.16, frame, 0.95, 0, front).box(0.84, 1.42, 0.24, "#d5f1fb", 0.5, 0.05, front).box(0.84, 1.42, 0.24, "#d5f1fb", 1.4, 0.05, front);
  b.box(2.8, 0.18, 1.4, violet, 0.95, 1.72, front + 0.6);
  for (const x of [-0.3, 2.2]) b.cylinder(0.05, 0.05, 1.72, frame, x, 0, front + 1.15, {}, 6);
  for (const x of [-1.3, 3.2]) b.box(1.1, 0.4, 0.55, pale, x, 0.1, front + 0.55).ball(0.36, "#4caf6d", x - 0.24, 0.65, front + 0.55).ball(0.3, "#6bbf59", x + 0.26, 0.6, front + 0.55);
  // Solar panels and greenery on the roof.
  for (const x of [0.1, 1.6, 3.1]) b.box(1.3, 0.08, 1.5, "#33507f", x, h + 0.35, -1.5, { rx: 0.35 }).box(0.1, 0.35, 0.1, frame, x, h, -1.5);
  for (const z of [-0.2, 0.75]) b.box(0.5, 0.3, 0.8, pale, 3.4, h, z).ball(0.34, "#6bbf59", 3.4, h + 0.45, z);
  // The frame that holds the rooftop sign.
  const sign = { x: 0.8, y: h + 1.25, z: front - 0.3, ...STYRKE_SIGN };
  b.box(sign.width + 0.24, sign.height + 0.24, 0.2, "#ffffff", sign.x, sign.y - sign.height / 2 - 0.12, sign.z - 0.12);
  for (const x of [-2, 0, 2]) b.box(0.14, 0.8, 0.14, frame, sign.x + x, h, sign.z - 0.12);
  return { geometry: b.build(), sign, height: sign.y + sign.height / 2 + 0.12 };
}

/** A small private home, for the neighbors between the companies. */
export function drawCottage(b: Builder, rng: Rng): void {
  const wall = rng.pick(["#fff1d6", "#ffd9c7", "#d9ecf7", "#e6f3d3", "#f6dcec", "#ffeaa8"]);
  const roof = rng.pick(["#e4745f", "#c95f55", "#5f86b8", "#7d6b91", "#4f9d86"]);
  const w = rng.range(3.4, 4.4), d = 3.3, h = rng.chance(0.4) ? 2.9 : 1.8;
  b.box(w, h, d, wall).gable(w + 0.5, 1.5, d + 0.6, roof, 0, h).box(0.45, 1.4, 0.45, "#d8a58c", w / 4, h + 0.4, -0.6);
  b.box(0.75, 1.25, 0.12, roof, -w / 4, 0, d / 2);
  const pane = (x: number, y: number, z: number, ry: number) => b.at(x, y, z, { ry }, () => { b.box(0.85, 0.75, 0.1, TRIM).box(0.65, 0.55, 0.16, rng.chance(0.3) ? LIT : GLASS[1]!, 0, 0.1); });
  pane(w / 5, 0.6, d / 2, 0);
  pane(w / 2, 0.6, 0.3, Math.PI / 2);
  if (h > 2) { pane(w / 5, 1.85, d / 2, 0); pane(-w / 4, 1.85, d / 2, 0); pane(w / 2, 1.85, 0.3, Math.PI / 2); }
}
