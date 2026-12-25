import { Shape } from "three";
import type { SignSymbol } from "../../shared/company.ts";
import type { Builder } from "./builder.ts";

const RED = "#f0525f", YELLOW = "#ffcf33", ORANGE = "#ff9642", GREEN = "#3fb871", BLUE = "#3d8bf2";
const WHITE = "#fffdf6", STEEL = "#b9c6d6", DARK = "#3a4260", BROWN = "#a9683c", TAN = "#e9b872", PINK = "#ff8fb1";
const PI = Math.PI;

const starPoints = (points: number, outer: number, inner: number): [number, number][] =>
  Array.from({ length: points * 2 }, (_, i) => {
    const angle = (i / (points * 2)) * PI * 2 + PI / 2;
    const r = i % 2 ? inner : outer;
    return [Math.cos(angle) * r, Math.sin(angle) * r];
  });

function leafShape(): Shape {
  const s = new Shape();
  s.moveTo(0, -1.2);
  s.bezierCurveTo(1.4, -0.7, 1.2, 0.8, 0, 1.5);
  s.bezierCurveTo(-1.2, 0.8, -1.4, -0.7, 0, -1.2);
  return s;
}

/** Oversized rooftop signs, about three units tall and centered on the origin. */
const symbols: Record<SignSymbol, (b: Builder) => void> = {
  anchor(b) {
    b.box(0.3, 2.2, 0.3, BLUE, 0, -1.1).box(1.3, 0.28, 0.28, BLUE, 0, 0.5).ring(0.34, 0.12, BLUE, 0, 1.3);
    b.ring(1.05, 0.16, BLUE, 0, -0.15, 0, { rz: PI }, PI).cone(0.32, 0.5, BLUE, 1.05, -0.2).cone(0.32, 0.5, BLUE, -1.05, -0.2);
  },
  bicycle(b) {
    for (const x of [-0.95, 0.95]) b.ring(0.72, 0.11, DARK, x, -0.5).cylinder(0.12, 0.12, 0.2, STEEL, x, -0.6, 0, { rx: PI / 2 });
    const bar = (x1: number, y1: number, x2: number, y2: number, color = RED) => {
      const length = Math.hypot(x2 - x1, y2 - y1);
      b.box(length, 0.15, 0.15, color, (x1 + x2) / 2, (y1 + y2) / 2 - 0.075, 0, { rz: Math.atan2(y2 - y1, x2 - x1) });
    };
    bar(-0.95, -0.5, -0.1, -0.5); bar(-0.1, -0.5, 0.65, 0.4); bar(-0.4, 0.4, 0.65, 0.4); bar(-0.95, -0.5, -0.4, 0.4);
    bar(-0.1, -0.5, -0.45, 0.65); bar(0.95, -0.5, 0.58, 0.8);
    b.box(0.6, 0.14, 0.3, DARK, -0.47, 0.65).box(0.16, 0.14, 0.9, DARK, 0.56, 0.8);
  },
  book(b) {
    b.box(1.15, 1.7, 0.16, BLUE, -0.55, -0.85, 0, { ry: 0.35 }).box(1.15, 1.7, 0.16, BLUE, 0.55, -0.85, 0, { ry: -0.35 });
    b.box(1.02, 1.5, 0.2, WHITE, -0.52, -0.75, 0.12, { ry: 0.35 }).box(1.02, 1.5, 0.2, WHITE, 0.52, -0.75, 0.12, { ry: -0.35 });
    b.box(0.2, 0.7, 0.06, RED, 0.6, 0.15, 0.24, { ry: -0.35 });
  },
  bread(b) {
    b.at(0, 0, 0, { rz: 0.32 }, () => {
      b.ball(0.85, "#d98a3d", 0, 0, 0, 1.75, 0.82, 0.8);
      for (const x of [-0.75, 0, 0.75]) b.box(0.17, 0.14, 0.95, "#ffe3ac", x, x === 0 ? 0.6 : 0.5, 0, { ry: 0.5, rz: -x * 0.35 });
    });
  },
  camera(b) {
    b.box(2.3, 1.45, 0.8, DARK, 0, -0.8).box(0.8, 0.35, 0.6, DARK, 0, 0.62).box(2.32, 0.35, 0.82, RED, 0, 0.1);
    b.cylinder(0.55, 0.55, 0.5, STEEL, 0, -0.35, 0.5, { rx: PI / 2 }, 14).cylinder(0.38, 0.38, 0.55, "#7fd6ff", 0, -0.375, 0.52, { rx: PI / 2 }, 14);
    b.box(0.3, 0.2, 0.3, YELLOW, 0.85, 0.65);
  },
  clock(b) {
    b.cylinder(1.35, 1.35, 0.5, ORANGE, 0, -0.25, 0, { rx: PI / 2 }, 20).cylinder(1.12, 1.12, 0.6, WHITE, 0, -0.3, 0, { rx: PI / 2 }, 20);
    for (const side of [1, -1]) {
      for (let i = 0; i < 12; i++) b.box(0.09, i % 3 ? 0.12 : 0.26, 0.05, DARK, Math.sin(i * PI / 6) * 0.92, Math.cos(i * PI / 6) * 0.92 - 0.1, 0.31 * side, { rz: -i * PI / 6 });
      b.box(0.13, 0.85, 0.06, DARK, 0.32 * side, 0.1 - 0.18, 0.34 * side, { rz: -1.15 * side }).box(0.13, 0.6, 0.06, RED, 0.02, 0, 0.36 * side);
    }
    b.ball(0.13, DARK, 0, 0, 0.34).ball(0.13, DARK, 0, 0, -0.34);
  },
  coffee(b) {
    b.cylinder(0.95, 0.68, 1.35, WHITE, -0.15, -0.95, 0, {}, 14).cylinder(0.82, 0.82, 0.06, "#6b4028", -0.15, 0.37, 0, {}, 14);
    b.cylinder(0.92, 0.84, 0.3, RED, -0.15, -0.35, 0, {}, 14).ring(0.42, 0.13, WHITE, 0.9, -0.2).cylinder(1.35, 1.05, 0.16, WHITE, -0.15, -1.1, 0, {}, 16);
    for (const [x, y] of [[-0.45, 0.75], [-0.3, 1.1], [0.15, 0.7], [0.3, 1.05], [0.12, 1.4]] as const) b.ball(0.17, "#ffffff", x, y, 0);
  },
  computer(b) {
    b.box(2.4, 1.6, 0.25, DARK, 0, -0.35).box(2.1, 1.3, 0.3, "#6fe3d6", 0, -0.2).box(0.35, 0.5, 0.2, STEEL, 0, -0.8).box(1.2, 0.14, 0.7, STEEL, 0, -0.95);
    b.box(0.9, 0.14, 0.34, WHITE, -0.45, 0.65).box(1.3, 0.14, 0.34, WHITE, -0.25, 0.35).box(0.6, 0.14, 0.34, YELLOW, -0.6, 0.05);
  },
  drop(b) {
    b.ball(0.95, "#38b6ff", 0, -0.35, 0).cone(0.82, 1.5, "#38b6ff", 0, 0.08, 0, 10).ball(0.22, WHITE, -0.4, -0.1, 0.72);
  },
  fish(b) {
    b.ball(0.8, ORANGE, -0.2, 0, 0, 1.55, 0.95, 0.6).plate([[0.7, 0], [1.6, 0.8], [1.35, 0], [1.6, -0.8]], 0.25, ORANGE);
    b.plate([[-0.5, 0.6], [0.4, 0.55], [0.2, 1.15]], 0.18, YELLOW).ball(0.17, WHITE, -0.95, 0.2, 0.32).ball(0.17, WHITE, -0.95, 0.2, -0.32);
    b.ball(0.09, DARK, -1.02, 0.2, 0.46).ball(0.09, DARK, -1.02, 0.2, -0.46).box(0.18, 1.1, 0.86, WHITE, -0.35, -0.55);
  },
  flower(b) {
    for (let i = 0; i < 6; i++) b.ball(0.48, PINK, Math.cos(i * PI / 3) * 0.72, Math.sin(i * PI / 3) * 0.72 + 0.45, 0, 1, 1, 0.5);
    b.ball(0.45, YELLOW, 0, 0.45, 0, 1, 1, 0.9).box(0.16, 1.5, 0.16, GREEN, 0, -1.5).ball(0.4, GREEN, 0.4, -0.95, 0, 1, 0.45, 0.4);
  },
  gear(b) {
    b.ring(0.8, 0.32, ORANGE);
    for (let i = 0; i < 8; i++) b.box(0.42, 0.5, 0.5, ORANGE, Math.sin(i * PI / 4) * 1.15, Math.cos(i * PI / 4) * 1.15 - 0.25, 0, { rz: -i * PI / 4 });
  },
  hammer(b) {
    b.at(0, 0, 0, { rz: -0.5 }, () => { b.box(0.32, 2.3, 0.32, BROWN, 0, -1.4).box(1.5, 0.6, 0.6, STEEL, 0, 0.7).box(0.3, 0.72, 0.72, DARK, 0.75, 0.64); });
  },
  heart(b) {
    const s = new Shape();
    s.moveTo(0, -1.2);
    s.bezierCurveTo(-1.8, 0, -1.3, 1.3, -0.6, 1.2);
    s.bezierCurveTo(-0.2, 1.15, 0, 0.8, 0, 0.6);
    s.bezierCurveTo(0, 0.8, 0.2, 1.15, 0.6, 1.2);
    s.bezierCurveTo(1.3, 1.3, 1.8, 0, 0, -1.2);
    b.plate(s, 0.6, RED);
  },
  icecream(b) {
    b.cone(0.72, 1.6, TAN, 0, -1.6, 0, 10, { rx: PI }).ball(0.72, PINK, -0.02, 0.15, 0).ball(0.58, WHITE, 0.05, 0.85, 0).ball(0.2, RED, 0.05, 1.45, 0);
  },
  key(b) {
    b.at(0, 0, 0, { rz: 0.6 }, () => { b.ring(0.6, 0.2, YELLOW, 0, 0.9).box(0.28, 1.9, 0.28, YELLOW, 0, -1.5).box(0.55, 0.24, 0.24, YELLOW, 0.35, -1.45).box(0.42, 0.24, 0.24, YELLOW, 0.3, -0.95); });
  },
  leaf(b) {
    b.at(0, 0, 0, { rz: -0.45 }, () => { b.plate(leafShape(), 0.35, GREEN).box(0.13, 2.7, 0.46, "#c9f2a6", 0, -1.6); });
  },
  lightning(b) {
    b.plate([[0.35, 1.5], [-0.9, -0.2], [-0.1, -0.2], [-0.4, -1.5], [0.9, 0.35], [0.1, 0.35], [0.75, 1.5]], 0.55, YELLOW);
  },
  music(b) {
    b.ball(0.48, DARK, -0.85, -0.95, 0, 1.15, 0.85, 0.7).ball(0.48, DARK, 0.75, -0.7, 0, 1.15, 0.85, 0.7);
    b.box(0.2, 1.9, 0.2, DARK, -0.45, -0.9).box(0.2, 1.9, 0.2, DARK, 1.15, -0.65).box(1.85, 0.42, 0.24, DARK, 0.35, 0.95, 0, { rz: 0.15 });
  },
  paintbrush(b) {
    b.at(0, 0, 0, { rz: -0.6 }, () => { b.cylinder(0.15, 0.24, 1.5, RED, 0, 0).cylinder(0.32, 0.32, 0.45, STEEL, 0, -0.45).cone(0.34, 1, BLUE, 0, -1.45, 0, 8, { rx: PI }); });
  },
  paw(b) {
    b.ball(0.72, WHITE, 0, -0.5, 0, 1.1, 0.9, 0.55);
    for (const [x, y] of [[-0.95, 0.2], [-0.35, 0.72], [0.35, 0.72], [0.95, 0.2]] as const) b.ball(0.32, WHITE, x, y, 0, 0.9, 1.2, 0.75);
  },
  pizza(b) {
    b.plate([[0, -1.5], [1.15, 0.85], [-1.15, 0.85]], 0.35, YELLOW).box(2.6, 0.45, 0.55, "#d98a3d", 0, 0.8);
    for (const [x, y] of [[-0.4, 0.35], [0.45, 0.2], [0, -0.55]] as const) b.cylinder(0.24, 0.24, 0.5, RED, x, y - 0.25, 0, { rx: PI / 2 });
  },
  rocket(b) {
    b.cylinder(0.55, 0.45, 1.6, WHITE, 0, -0.8, 0, {}, 12).cone(0.56, 0.9, RED, 0, 0.8, 0, 12).ball(0.24, "#6fc8ff", 0, 0.25, 0.42);
    for (let i = 0; i < 3; i++) b.at(0, 0, 0, { ry: i * PI * 2 / 3 }, () => { b.plate([[0.4, -0.1], [1, -1], [0.4, -0.75]], 0.14, RED); });
    b.cone(0.34, 0.7, ORANGE, 0, -1.5, 0, 8, { rx: PI });
  },
  scissors(b) {
    for (const s of [1, -1]) b.at(0, 0, 0.08 * s, { rz: 0.38 * s }, () => { b.box(0.26, 1.7, 0.13, STEEL, 0, -0.1).box(0.2, 0.6, 0.13, RED, 0, -0.65).ring(0.38, 0.13, RED, 0, -1); });
    b.ball(0.15, DARK, 0, 0, 0.14);
  },
  star(b) { b.plate(starPoints(5, 1.5, 0.68), 0.55, YELLOW); },
  sun(b) {
    b.ball(0.85, YELLOW);
    for (let i = 0; i < 8; i++) b.cone(0.26, 0.55, ORANGE, Math.sin(i * PI / 4) * 1.25, Math.cos(i * PI / 4) * 1.25 - 0.275, 0, 5, { rz: -i * PI / 4 });
  },
  truck(b) {
    b.box(1.7, 1.25, 1.05, YELLOW, -0.45, -0.55).box(0.9, 0.95, 1, RED, 0.95, -0.55).box(0.5, 0.4, 1.04, "#bfe9ff", 1.18, -0.08).box(2.8, 0.16, 0.9, DARK, 0, -0.7);
    for (const x of [-0.8, 0.85]) b.cylinder(0.34, 0.34, 1.2, DARK, x, -1.35, 0, { rx: PI / 2 });
  },
  umbrella(b) {
    b.cone(1.55, 0.95, RED, 0, 0.35, 0, 10).cone(1.05, 0.72, WHITE, 0, 0.68, 0, 10).cone(0.62, 0.5, RED, 0, 0.98, 0, 10);
    b.box(0.14, 2, 0.14, DARK, 0, -1.2).ring(0.27, 0.08, DARK, 0.27, -1.2, 0, { rz: PI }, PI);
  },
  wrench(b) {
    b.at(0, 0, 0, { rz: -0.65 }, () => {
      b.box(0.42, 2, 0.34, RED, 0, -1.1).ring(0.5, 0.21, STEEL, 0, 1.25, 0, { rz: PI * 0.75 }, PI * 1.5).ring(0.34, 0.17, STEEL, 0, -1.3);
    });
  },
};

export function drawSymbol(b: Builder, name: SignSymbol): void {
  symbols[name](b);
}
