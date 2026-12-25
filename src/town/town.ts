import {
  AmbientLight, Box3, Color, DirectionalLight, Group, HemisphereLight, InstancedMesh, MathUtils, Matrix4, Mesh, MeshBasicMaterial,
  MOUSE, OrthographicCamera, PCFShadowMap, Ray, Raycaster, Scene, Spherical, TOUCH, Vector2, Vector3, WebGLRenderer, RingGeometry,
} from "three";
import { MapControls } from "three/addons/controls/MapControls.js";
import type { Building } from "../../shared/company.ts";
import { Builder, flatMaterial } from "./builder.ts";
import { buildHouse, buildStyrke, STYRKE_COLOR, type BuiltHouse } from "./buildings.ts";
import { createLayout, type Layout, type Lot } from "./layout.ts";
import { createScenery, WATER, type Scenery } from "./scenery.ts";
import { landmarkSign, Signs, type Sign } from "./signs.ts";
import { drawSymbol } from "./symbols.ts";
import { Traffic, type Delivery } from "./traffic.ts";

export interface Resident { slug: string; name: string; building: Building }
/** Screen space covered by an open panel, so the camera can center in what is left. */
export interface Insets { top: number; right: number; bottom: number }

interface House {
  slug: string; name: string; lot: Lot; root: Group; body: Mesh; bounds: Box3; height: number;
  /** What a company has on its house. The landmark has its own sign instead. */
  company: { symbol: Mesh; sign: Sign; built: BuiltHouse } | null;
  /** A small spring that makes the house bounce. */
  squash: number; velocity: number;
  /** Where the spring comes to rest. Below zero when the house ducks to show the one behind it. */
  rest: number;
}
interface Tag { element: HTMLElement; anchor: () => Vector3 | null; lift: number }

const VIEW = 100;
const HOME_ANGLE = new Spherical(1, Math.PI / 2 - 0.62, Math.PI / 4);

export class Town {
  onSelect: (slug: string) => void = () => {};
  onLandmark: () => void = () => {};
  onEmptyPlot: () => void = () => {};
  insets: () => Insets = () => ({ top: 0, right: 0, bottom: 0 });

  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new OrthographicCamera();
  private controls: MapControls;
  private sun = new DirectionalLight("#fff3d6", 2.7);
  private layout: Layout;
  private scenery: Scenery;
  private traffic: Traffic;
  private signs = new Signs();
  private residents: Map<string, Resident>;
  private houses = new Map<string, House>();
  /** A real company, kept apart from the residents. It never trades. */
  private landmark: House;
  private preview: House | null = null;
  private previewLot: Lot;
  private previewSign: Sign | null = null;
  private forSale: { lot: Lot; mesh: Mesh; bounds: Box3 }[] = [];
  private hovered: House | null = null;
  private tags = new Set<Tag>();
  private hoverTag: Tag;
  private marker: Mesh;
  private marked: House | null = null;
  private glide: { target: Vector3; offset: Vector3; zoom: number; t: number; from: { target: Vector3; offset: Vector3; zoom: number } } | null = null;
  private confetti: { mesh: InstancedMesh; age: number; pieces: { p: Vector3; v: Vector3; spin: number }[] }[] = [];
  private size = new Vector2(1, 1);
  private time = 0;
  private last = 0;
  private calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private container: HTMLElement;
  private overlay: HTMLElement;
  private distance: number;
  /** Large towns save some work: shadows are redrawn every other frame. */
  private big: boolean;
  private frames = 0;

  constructor(container: HTMLElement, overlay: HTMLElement, residents: Resident[], landmarkName: string) {
    this.container = container;
    this.overlay = overlay;
    this.residents = new Map(residents.map((resident) => [resident.slug, resident]));
    this.big = residents.length > 60;
    const touch = matchMedia("(pointer: coarse)").matches;
    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, touch ? (this.big ? 1.25 : 1.75) : 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = !this.big;
    container.append(this.renderer.domElement);
    this.scene.background = new Color(WATER);

    this.scene.add(new HemisphereLight("#e4f3ff", "#b9b2d8", 1.55), new AmbientLight("#ffe9d6", 0.45));
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(touch ? 2048 : 4096);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;
    this.sun.shadow.radius = 2.5;
    this.scene.add(this.sun, this.sun.target);

    this.layout = createLayout(residents.map((resident) => resident.slug));
    this.distance = Math.max(this.layout.halfW, this.layout.halfD) * 2 + 160;
    const free = [...this.layout.free].sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
    // Every third free plot is up for grabs, starting with the one closest to the square.
    const sale = free.filter((_, i) => i % 3 === 0);
    this.previewLot = sale.find((lot) => lot.side === "south" && lot.z > 0) ?? sale[0]!;
    this.scenery = createScenery(this.scene, this.layout, sale, this.calm);
    for (const lot of sale) this.addSaleSign(lot);
    for (const { slug, name, building } of residents) this.houses.set(slug, this.addHouse(slug, name, building, this.layout.bySlug.get(slug)!));
    this.landmark = this.addLandmark(landmarkName, this.layout.landmark);
    this.scenery.setSmoke([...this.houses.values()].flatMap((house) => this.smokeOf(house)));
    this.traffic = new Traffic(this.scene, this.layout);

    this.marker = new Mesh(new RingGeometry(7.2, 7.9, 4, 1).rotateZ(Math.PI / 4).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: "#ffd23f", transparent: true }));
    this.marker.visible = false;
    this.scene.add(this.marker);

    this.controls = new MapControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.09;
    this.controls.zoomToCursor = true;
    this.controls.minPolarAngle = 0.45;
    this.controls.maxPolarAngle = 1.2;
    this.controls.mouseButtons = { LEFT: MOUSE.PAN, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.ROTATE };
    this.controls.touches = { ONE: TOUCH.PAN, TWO: TOUCH.DOLLY_ROTATE };
    this.controls.addEventListener("start", () => { this.glide = null; });

    const label = document.createElement("div");
    label.className = "tag tag-name";
    this.hoverTag = this.addTag(label, () => (this.hovered ? this.top(this.hovered) : null), 8);

    this.resize();
    this.home(true);
    new ResizeObserver(() => this.resize()).observe(container);
    this.listen();
    this.renderer.setAnimationLoop((now) => this.frame(now));
  }

  // Building the town

  private addHouse(slug: string, name: string, building: Building, lot: Lot, sign = this.signs.create()): House {
    const built = buildHouse(slug, building);
    const root = new Group();
    root.position.set(lot.x, 0.25, lot.z);
    root.rotation.y = lot.ry;
    const body = new Mesh(built.geometry, flatMaterial);
    const b = new Builder();
    drawSymbol(b, building.signSymbol);
    const symbol = new Mesh(b.build(), flatMaterial);
    symbol.position.set(built.symbol.x, built.symbol.y, built.symbol.z);
    body.castShadow = body.receiveShadow = symbol.castShadow = true;
    sign.write(name, building.roofColor);
    sign.mesh.scale.setScalar(built.board.width);
    sign.mesh.position.set(0, built.board.y, built.board.z);
    root.add(body, symbol, sign.mesh);
    this.scene.add(root);
    root.updateMatrixWorld();
    const bounds = built.geometry.boundingBox!.clone();
    bounds.max.y = built.symbol.y + 1.5;
    const height = bounds.max.y;
    bounds.applyMatrix4(root.matrixWorld);
    return { slug, name, lot, root, body, bounds, height, company: { symbol, sign, built }, squash: 0, velocity: 0, rest: 0 };
  }

  private addLandmark(name: string, lot: Lot): House {
    const { geometry, sign, height } = buildStyrke();
    const root = new Group();
    root.position.set(lot.x, 0.25, lot.z);
    root.rotation.y = lot.ry;
    const body = new Mesh(geometry, flatMaterial);
    body.castShadow = body.receiveShadow = true;
    const board = landmarkSign(name, STYRKE_COLOR, sign.width, sign.height);
    board.position.set(sign.x, sign.y, sign.z);
    root.add(body, board);
    this.scene.add(root);
    root.updateMatrixWorld();
    const bounds = geometry.boundingBox!.clone().applyMatrix4(root.matrixWorld);
    return { slug: "", name, lot, root, body, bounds, height, company: null, squash: 0, velocity: 0, rest: 0 };
  }

  private allHouses() { return [...this.houses.values(), this.landmark]; }

  private smokeOf(house: House) {
    return (house.company?.built.smoke ?? []).map(({ x, y, z }) => house.root.localToWorld(new Vector3(x, y, z)));
  }

  private addSaleSign(lot: Lot) {
    const b = new Builder();
    b.box(7.6, 0.1, 6, "#d9b382", 0, 0, 0);
    for (const x of [-1.9, 1.9]) b.box(0.22, 2.9, 0.22, "#a9764f", x, 0, 0);
    b.box(5.3, 0.95, 0.16, "#fff8ea", 0, 1.9, 0).box(4, 0.3, 0.12, "#ffd23f", 0, 1.35, 0.02);
    for (const [x, z] of [[-3.2, 2.4], [3.2, 2.4], [-3.2, -2.4], [3.2, -2.4]] as const) b.cone(0.3, 0.75, "#ff7a45", x, 0.1, z, 8).box(0.6, 0.08, 0.6, "#ff7a45", x, 0.08, z).cylinder(0.17, 0.2, 0.14, "#ffffff", x, 0.35, z, {}, 8);
    b.cone(1, 0.8, "#c99a63", 2.1, 0.05, -1.4, 7).cone(0.6, 0.5, "#c99a63", 1.2, 0.05, -1.9, 6);
    for (let i = 0; i < 3; i++) b.box(1.6, 0.16, 0.32, "#e6b983", -2, 0.1 + i * 0.17, -1.6, { ry: i * 0.12 });
    const mesh = new Mesh(b.build(), flatMaterial);
    mesh.position.set(lot.x, 0.25, lot.z);
    mesh.rotation.y = lot.ry;
    mesh.castShadow = mesh.receiveShadow = true;
    const sign = this.signs.create();
    sign.write("YOUR COMPANY HERE", "#0b7a55");
    sign.mesh.scale.setScalar(5.1);
    sign.mesh.position.set(0, 2.38, 0.1);
    mesh.add(sign.mesh);
    this.scene.add(mesh);
    mesh.updateMatrixWorld();
    this.forSale.push({ lot, mesh, bounds: mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrixWorld) });
  }

  // Building a new company

  /** Shows the visitor's own house on a free plot. Call it again after each change. */
  showPreview(name: string, building: Building): void {
    const first = !this.preview;
    this.removePreview();
    this.previewSign ??= this.signs.create();
    this.preview = this.addHouse("your-company", name || "Your company", building, this.previewLot, this.previewSign);
    this.preview.squash = first ? -0.9 : -0.16;
    this.saleSignAt(this.previewLot, false);
    this.marked = this.preview;
  }

  hidePreview(): void {
    this.removePreview();
    this.saleSignAt(this.previewLot, true);
    this.marked = null;
  }
  private removePreview() {
    if (!this.preview) return;
    this.scene.remove(this.preview.root);
    this.preview.body.geometry.dispose();
    this.preview.company?.symbol.geometry.dispose();
    this.preview = null;
  }
  private saleSignAt(lot: Lot, visible: boolean) {
    const sign = this.forSale.find((entry) => entry.lot === lot);
    if (sign) sign.mesh.visible = visible;
  }
  focusPreview(): void { if (this.preview) this.focusHouse(this.preview); }
  celebratePreview(): void { if (this.preview) this.celebrate(this.preview); }

  // Camera

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.container;
    if (!w || !h) return;
    this.size.set(w, h);
    this.renderer.setSize(w, h);
    this.camera.left = (-VIEW * w) / h / 2;
    this.camera.right = (VIEW * w) / h / 2;
    this.camera.top = VIEW / 2;
    this.camera.bottom = -VIEW / 2;
    this.camera.near = 1;
    this.camera.far = this.distance * 2.4;
    this.camera.updateProjectionMatrix();
    // Zoomed all the way out, the whole island fits.
    const full = this.fit(this.layout.halfW + this.layout.halfD + 50);
    this.controls.minZoom = Math.min(full, this.fit(110)) * 0.85;
    this.controls.maxZoom = Math.max(6, (VIEW * 1.3) / 18);
  }

  /** The zoom at which this many units fit across a wide screen, or fill the height of a tall one. */
  private fit(units: number) {
    const aspect = this.size.x / this.size.y;
    const across = units * Math.SQRT1_2 * 1.42;
    return Math.min((VIEW * aspect) / across, VIEW / (across * 0.66));
  }

  private glideTo(target: Vector3, zoom: number, offset: Vector3, instant = false) {
    if (instant || this.calm) {
      this.glide = null;
      this.controls.target.copy(target);
      this.camera.position.copy(target).add(offset);
      this.camera.zoom = zoom;
      this.camera.updateProjectionMatrix();
      this.controls.update();
      return;
    }
    const from = { target: this.controls.target.clone(), offset: this.camera.position.clone().sub(this.controls.target), zoom: this.camera.zoom };
    this.glide = { target, zoom, offset, t: 0, from };
  }

  home(instant = false): void {
    this.marked = null;
    const portrait = this.size.x < this.size.y;
    // Small towns show in full. Big ones start with the busy middle.
    const units = Math.min(this.layout.halfW + this.layout.halfD + 34, 190);
    const zoom = this.fit(units) * (portrait ? 1.75 : 1);
    this.glideTo(new Vector3(0, 0, 0), zoom, new Vector3().setFromSpherical(HOME_ANGLE).multiplyScalar(this.distance), instant);
  }

  focus(slug: string): void {
    const house = this.houses.get(slug);
    if (house) this.focusHouse(house);
  }

  focusLandmark(): void { this.focusHouse(this.landmark); }

  private focusHouse(house: House) {
    this.marked = house;
    house.velocity += 2.2;
    const offset = new Vector3().setFromSpherical(HOME_ANGLE).multiplyScalar(this.distance);
    const { top, right, bottom } = this.insets();
    const freeW = this.size.x - right, freeH = this.size.y - bottom - top;
    const span = Math.max(24, house.height * 2.1);
    const zoom = Math.min((VIEW * freeH) / this.size.y / span, (VIEW * freeW) / this.size.y / (span * 0.95), this.controls.maxZoom);
    const unit = VIEW / zoom / this.size.y;
    const look = offset.clone().normalize();
    const sideways = new Vector3(look.z, 0, -look.x).normalize();
    const upward = new Vector3(-look.x, 0, -look.z).normalize();
    const target = new Vector3(house.lot.x, 0, house.lot.z)
      .addScaledVector(sideways, (right / 2) * unit)
      // Moving along the ground looks shorter on screen than it is, because of the camera angle.
      .addScaledVector(upward, (house.height * 0.42 * Math.hypot(look.x, look.z) - ((bottom - top) / 2) * unit) / look.y);
    this.glideTo(target, zoom, offset);
  }

  // Input

  private listen() {
    const canvas = this.renderer.domElement;
    const pointers = new Set<number>();
    let down: { x: number; y: number; time: number } | null = null;
    canvas.addEventListener("pointerdown", (event) => {
      pointers.add(event.pointerId);
      down = pointers.size === 1 && event.button === 0 ? { x: event.clientX, y: event.clientY, time: performance.now() } : null;
    });
    const release = (event: PointerEvent) => pointers.delete(event.pointerId);
    window.addEventListener("pointercancel", release);
    window.addEventListener("pointerup", (event) => {
      release(event);
      const start = down;
      down = null;
      if (!start || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 7 || performance.now() - start.time > 600) return;
      const hit = this.pick(event.clientX, event.clientY);
      if (hit === "plot") this.onEmptyPlot();
      else if (hit === this.landmark) this.onLandmark();
      else if (hit) this.onSelect(hit.slug);
    });
    canvas.addEventListener("pointermove", (event) => {
      if (event.pointerType !== "mouse" || event.buttons) return;
      const hit = this.pick(event.clientX, event.clientY);
      canvas.style.cursor = hit ? "pointer" : "grab";
      const house = hit && hit !== "plot" ? hit : null;
      if (house === this.hovered) return;
      this.hovered = house;
      if (house) {
        house.velocity += 1.6;
        this.hoverTag.element.textContent = house.name;
      }
    });
    canvas.addEventListener("pointerleave", () => { this.hovered = null; });
    canvas.addEventListener("contextmenu", (event) => event.preventDefault());
  }

  private pick(x: number, y: number): House | "plot" | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const caster = new Raycaster();
    caster.setFromCamera(new Vector2(((x - rect.left) / rect.width) * 2 - 1, 1 - ((y - rect.top) / rect.height) * 2), this.camera);
    const ray: Ray = caster.ray;
    const point = new Vector3();
    let best: House | "plot" | null = null;
    let nearest = Infinity;
    const consider = (bounds: Box3, result: House | "plot") => {
      if (!ray.intersectBox(bounds, point)) return;
      const distance = point.distanceTo(ray.origin);
      if (distance < nearest) { nearest = distance; best = result; }
    };
    for (const house of this.allHouses()) consider(house.bounds, house);
    for (const sign of this.forSale) if (sign.mesh.visible) consider(sign.bounds, "plot");
    return best;
  }

  // Life in town

  private top(house: House) { return new Vector3(house.lot.x, house.height + 0.4, house.lot.z); }

  private addTag(element: HTMLElement, anchor: Tag["anchor"], lift: number): Tag {
    this.overlay.append(element);
    const tag = { element, anchor, lift };
    this.tags.add(tag);
    return tag;
  }

  get deliveriesOnTheRoad() { return this.traffic.deliveries.length; }

  /** Picks two companies that trade with each other, preferably close to what the visitor is looking at. */
  nearestPair(pairs: [string, string][]): [string, string] | null {
    const aspect = this.size.x / this.size.y, reach = (VIEW * Math.max(0.7, Math.min(aspect, 1.6))) / this.camera.zoom / 2;
    const away = (slug: string) => {
      const lot = this.houses.get(slug)?.lot;
      return lot ? Math.max(0, Math.hypot(lot.x - this.controls.target.x, lot.z - this.controls.target.z) - reach) : 1e6;
    };
    return pairs.map((pair) => ({ pair, cost: away(pair[0]) * 2 + away(pair[1]) })).sort((a, b) => a.cost - b.cost)[0]?.pair ?? null;
  }

  /** Sends a delivery truck from one company to another, with a small note floating above it. */
  deliver(from: string, to: string, note: HTMLElement): void {
    const seller = this.houses.get(from), buyer = this.houses.get(to);
    if (!seller || !buyer) return;
    const { color, roofColor } = this.residents.get(from)!.building;
    const delivery: Delivery | null = this.traffic.deliver(seller.lot, buyer.lot, color, roofColor, () => {
      this.celebrate(buyer);
      note.classList.add("tag-done");
      setTimeout(() => { this.tags.delete(tag); note.remove(); }, 1300);
    });
    if (!delivery) return;
    seller.velocity += 1.8;
    const { vehicle } = delivery;
    const tag = this.addTag(note, () => new Vector3(vehicle.position.x, 2.6, vehicle.position.y), 6);
  }
  private celebrate(house: House) {
    house.velocity += 3;
    if (this.calm) return;
    const colors = ["#ffd23f", "#ff6b6b", "#5aa9e6", "#7bd389", "#c792ea", "#ffffff"];
    const mesh = new InstancedMesh(new Builder().box(0.34, 0.06, 0.24, "#ffffff").build(), new MeshBasicMaterial({ color: "#ffffff" }), 36);
    mesh.frustumCulled = false;
    const pieces = Array.from({ length: 36 }, (_, i) => {
      mesh.setColorAt(i, new Color(colors[i % colors.length]));
      const angle = Math.random() * Math.PI * 2, speed = 1.5 + Math.random() * 3.5;
      return { p: this.top(house).setY(house.height - 1), v: new Vector3(Math.cos(angle) * speed, 5 + Math.random() * 4, Math.sin(angle) * speed), spin: Math.random() * 6 };
    });
    this.scene.add(mesh);
    this.confetti.push({ mesh, age: 0, pieces });
  }

  /** Tall houses standing between the camera and the marked one politely duck. */
  private duck() {
    const marked = this.marked?.lot;
    for (const house of this.allHouses()) {
      house.rest = 0;
      if (!marked || house === this.marked) continue;
      const dx = house.lot.x - marked.x, dz = house.lot.z - marked.z;
      const toward = (dx + dz) * Math.SQRT1_2, beside = Math.abs(dx - dz) * Math.SQRT1_2;
      const clear = toward * Math.tan(0.62) * 0.85;
      if (toward > 1 && beside < 9 && house.height > clear + 1) house.rest = Math.max(-0.8, clear / house.height - 1);
    }
  }

  private animateHouse(house: House, delta: number) {
    house.velocity += ((house.rest - house.squash) * 190 - house.velocity * 11) * delta;
    house.squash += house.velocity * delta;
    const tall = Math.max(0.04, 1 + house.squash);
    const wide = 1 - (house.squash - house.rest) * 0.35;
    house.root.scale.set(wide, tall, wide);
    if (!house.company) return;
    const { symbol, built } = house.company;
    symbol.rotation.y = -house.lot.ry + Math.PI / 4 + Math.sin(this.time * 0.8 + house.lot.id) * 0.5;
    symbol.position.y = built.symbol.y + Math.sin(this.time * 1.5 + house.lot.id * 1.7) * 0.09;
  }

  private frame(now: number) {
    const delta = Math.min(0.05, (now - this.last) / 1000 || 0.016);
    this.last = now;
    this.time += delta;

    if (this.glide) {
      const { from, target, offset, zoom } = this.glide;
      this.glide.t = Math.min(1, this.glide.t + delta / 1.25);
      const t = this.glide.t, e = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
      this.controls.target.lerpVectors(from.target, target, e);
      this.camera.position.lerpVectors(from.offset, offset, e).setLength(this.distance).add(this.controls.target);
      this.camera.zoom = from.zoom * (zoom / from.zoom) ** e;
      this.camera.updateProjectionMatrix();
      if (t >= 1) this.glide = null;
    } else {
      // Keep the visitor on the island.
      const { target } = this.controls;
      const x = MathUtils.clamp(target.x, -this.layout.halfW - 25, this.layout.halfW + 25);
      const z = MathUtils.clamp(target.z, -this.layout.halfD - 25, this.layout.halfD + 25);
      this.camera.position.x += x - target.x;
      this.camera.position.z += z - target.z;
      this.camera.position.y -= target.y;
      target.set(x, 0, z);
    }
    this.controls.update();

    this.duck();
    const near = this.camera.zoom > 1.15;
    for (const house of this.allHouses()) {
      this.animateHouse(house, delta);
      if (house.company) house.company.sign.mesh.visible = near;
    }
    if (this.preview) this.animateHouse(this.preview, delta);
    this.scenery.update(this.time, delta);
    this.traffic.update(delta);
    this.updateMarker();
    this.updateConfetti(delta);
    if (!this.big || this.frames++ % 2 === 0) {
      this.updateSun();
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.renderer.render(this.scene, this.camera);
    this.updateTags();
  }

  private updateMarker() {
    this.marker.visible = this.marked !== null;
    if (!this.marked) return;
    this.marker.position.set(this.marked.lot.x, 0.33, this.marked.lot.z);
    this.marker.scale.setScalar(1 + Math.sin(this.time * 4) * 0.025);
  }

  private updateConfetti(delta: number) {
    const matrix = new Matrix4();
    for (const burst of [...this.confetti]) {
      burst.age += delta;
      burst.pieces.forEach((piece, i) => {
        piece.v.y -= 11 * delta;
        piece.p.addScaledVector(piece.v, delta);
        matrix.makeRotationZ(piece.spin + burst.age * 7).setPosition(piece.p);
        burst.mesh.setMatrixAt(i, matrix);
      });
      burst.mesh.instanceMatrix.needsUpdate = true;
      if (burst.age > 1.7) {
        this.scene.remove(burst.mesh);
        burst.mesh.dispose();
        this.confetti.splice(this.confetti.indexOf(burst), 1);
      }
    }
  }

  /** The shadow map follows the camera, so shadows stay crisp in any size of town. */
  private updateSun() {
    const aspect = this.size.x / this.size.y;
    const visible = ((VIEW / this.camera.zoom) * Math.max(1.8, Math.hypot(aspect, 1.8))) / 2 + 8;
    const reach = Math.min(Math.ceil(visible / 10) * 10, Math.max(this.layout.halfW, this.layout.halfD) * 1.45 + 30);
    const shadow = this.sun.shadow.camera;
    if (shadow.right !== reach) {
      shadow.left = shadow.bottom = -reach;
      shadow.right = shadow.top = reach;
      shadow.near = 1;
      shadow.far = 700;
      shadow.updateProjectionMatrix();
    }
    // Moving in steps keeps the shadow edges from shimmering.
    const step = Math.max(1, reach / 20);
    const x = Math.round(this.controls.target.x / step) * step, z = Math.round(this.controls.target.z / step) * step;
    this.sun.target.position.set(x, 0, z);
    this.sun.position.set(x - 150, 230, z + 115);
  }

  private updateTags() {
    const { x: w, y: h } = this.size;
    for (const { element, anchor, lift } of this.tags) {
      const point = anchor()?.project(this.camera);
      const visible = point && Math.abs(point.x) < 1.1 && Math.abs(point.y) < 1.1;
      element.style.visibility = visible ? "visible" : "hidden";
      if (visible) element.style.transform = `translate(${((point.x + 1) / 2) * w}px, ${((1 - point.y) / 2) * h - lift}px) translate(-50%, -100%)`;
    }
  }
}
