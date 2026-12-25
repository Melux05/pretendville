import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, Euler,
  ExtrudeGeometry, IcosahedronGeometry, Matrix4, MeshLambertMaterial, Quaternion, Shape, TorusGeometry, Vector2, Vector3,
} from "three";

export interface Turn { rx?: number; ry?: number; rz?: number }

/** One material for nearly everything: flat, bright and cheap to draw. */
export const flatMaterial = new MeshLambertMaterial({ vertexColors: true, flatShading: true });

const cache = new Map<string, BufferGeometry>();
function shared(key: string, make: () => BufferGeometry): BufferGeometry {
  let geometry = cache.get(key);
  if (!geometry) {
    const made = make();
    geometry = made.index ? made.toNonIndexed() : made;
    cache.set(key, geometry);
  }
  return geometry;
}

/** Mixes a color with white (amount > 0) or with a deep blue (amount < 0), which looks better than black. */
export function tint(color: string, amount: number): string {
  const target = new Color(amount > 0 ? "#ffffff" : "#1b2140");
  return `#${new Color(color).lerp(target, Math.abs(amount)).getHexString()}`;
}

const euler = new Euler();
const quaternion = new Quaternion();
const position = new Vector3();
const scaling = new Vector3();
const vertex = new Vector3();

/** Collects simple shapes and merges them into a single colored geometry, so a whole house is one draw call. */
export class Builder {
  private positions: number[] = [];
  private colors: number[] = [];
  private stack: Matrix4[] = [new Matrix4()];
  private color = new Color();
  private local = new Matrix4();

  /** Runs a drawing function with its own origin and rotation. */
  at(x: number, y: number, z: number, turn: Turn, draw: () => void, scale = 1): void {
    const matrix = new Matrix4().compose(
      new Vector3(x, y, z),
      new Quaternion().setFromEuler(new Euler(turn.rx ?? 0, turn.ry ?? 0, turn.rz ?? 0)),
      new Vector3(scale, scale, scale),
    );
    this.stack.push(this.stack.at(-1)!.clone().multiply(matrix));
    draw();
    this.stack.pop();
  }

  private add(geometry: BufferGeometry, color: string, x: number, y: number, z: number, sx: number, sy: number, sz: number, turn: Turn): this {
    quaternion.setFromEuler(euler.set(turn.rx ?? 0, turn.ry ?? 0, turn.rz ?? 0));
    this.local.compose(position.set(x, y, z), quaternion, scaling.set(sx, sy, sz)).premultiply(this.stack.at(-1)!);
    this.color.set(color);
    const source = geometry.getAttribute("position");
    for (let i = 0; i < source.count; i++) {
      vertex.fromBufferAttribute(source, i).applyMatrix4(this.local);
      this.positions.push(vertex.x, vertex.y, vertex.z);
      this.colors.push(this.color.r, this.color.g, this.color.b);
    }
    return this;
  }

  /** A box standing on y. */
  box(w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0, turn: Turn = {}): this {
    return this.add(shared("box", () => new BoxGeometry(1, 1, 1)), color, x, y + h / 2, z, w, h, d, turn);
  }
  /** A cylinder standing on y. Different radii make a cone or a tapered shape. */
  cylinder(top: number, bottom: number, h: number, color: string, x = 0, y = 0, z = 0, turn: Turn = {}, sides = 10): this {
    const ratio = bottom === 0 ? 0 : top / bottom;
    const flip = ratio > 1;
    const r = flip ? bottom / top : ratio;
    const geometry = shared(`cyl${sides}:${r.toFixed(3)}:${flip}`, () =>
      flip ? new CylinderGeometry(1, r, 1, sides) : new CylinderGeometry(r, 1, 1, sides));
    const radius = Math.max(top, bottom);
    return this.add(geometry, color, x, y + h / 2, z, radius, h, radius, turn);
  }
  cone(r: number, h: number, color: string, x = 0, y = 0, z = 0, sides = 8, turn: Turn = {}): this {
    return this.add(shared(`cone${sides}`, () => new ConeGeometry(1, 1, sides)), color, x, y + h / 2, z, r, h, r, turn);
  }
  /** A four sided roof with square edges. */
  pyramid(w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0): this {
    const geometry = shared("pyramid", () => new ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4));
    return this.add(geometry, color, x, y + h / 2, z, w, h, d, {});
  }
  /** A ball around its center. */
  ball(r: number, color: string, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1): this {
    return this.add(shared("ball", () => new IcosahedronGeometry(1, 1)), color, x, y, z, r * sx, r * sy, r * sz, {});
  }
  ring(radius: number, tube: number, color: string, x = 0, y = 0, z = 0, turn: Turn = {}, arc = Math.PI * 2): this {
    const geometry = shared(`ring${(tube / radius).toFixed(3)}:${arc.toFixed(2)}`, () => new TorusGeometry(1, tube / radius, 6, 18, arc));
    return this.add(geometry, color, x, y, z, radius, radius, radius, turn);
  }
  /** A flat outline with some thickness, centered on z. */
  plate(shape: Shape | [number, number][], depth: number, color: string, x = 0, y = 0, z = 0, turn: Turn = {}): this {
    const outline = Array.isArray(shape) ? new Shape(shape.map(([px, py]) => new Vector2(px, py))) : shape;
    const made = new ExtrudeGeometry(outline, { depth, bevelEnabled: false, curveSegments: 7 }).translate(0, 0, -depth / 2);
    this.add(made.index ? made.toNonIndexed() : made, color, x, y, z, 1, 1, 1, turn);
    made.dispose();
    return this;
  }
  /** A pitched roof standing on y. The ridge runs along x. */
  gable(w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0, turn: Turn = {}): this {
    const geometry = shared("gable", () =>
      new ExtrudeGeometry(new Shape([[-0.5, 0], [0.5, 0], [0, 1]].map(([a, c]) => new Vector2(a!, c!))), { depth: 1, bevelEnabled: false })
        .translate(0, 0, -0.5).rotateY(Math.PI / 2));
    return this.add(geometry, color, x, y, z, w, h, d, turn);
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(this.positions), 3));
    geometry.setAttribute("color", new BufferAttribute(new Float32Array(this.colors), 3));
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
  }
}
