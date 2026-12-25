import { hash } from "../../shared/random.ts";

export const LOT = 11;
export const BLOCK = LOT * 2;
export const ROAD = 5;
export const PITCH = BLOCK + ROAD;
const LOTS_PER_BLOCK = 3;

export interface Block { i: number; j: number; x: number; z: number; park: boolean; center: boolean }
/** A plot for a company. `side` is the road it faces: south (toward +z) or east (toward +x). */
export interface Lot { id: number; block: Block; x: number; z: number; ry: number; side: "south" | "east" }
export interface Layout {
  columns: number;
  rows: number;
  /** Half the size of the road grid. */
  halfW: number;
  halfD: number;
  blocks: Block[];
  lots: Lot[];
  bySlug: Map<string, Lot>;
  free: Lot[];
  /** The plot by the fountain park, kept for the landmark. No company gets it, and it is never free. */
  landmark: Lot;
}

function makeBlocks(columns: number, rows: number): Block[] {
  const blocks: Block[] = [];
  const centerI = Math.floor(columns / 2), centerJ = Math.floor(rows / 2);
  for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
    const center = i === centerI && j === centerJ;
    const near = Math.abs(i - centerI) + Math.abs(j - centerJ) < 2;
    blocks.push({
      i, j, x: (i - (columns - 1) / 2) * PITCH, z: (j - (rows - 1) / 2) * PITCH, center,
      park: center || (!near && columns * rows > 12 && (i * 2 + j * 5) % 11 === 0),
    });
  }
  return blocks;
}

/**
 * Finds a plot for every company. The town grows one row of blocks at a time, and always keeps
 * some plots free. Each company has a favorite plot, so a newcomer leaves most neighbors in place.
 */
export function createLayout(slugs: string[]): Layout {
  let columns = 3, rows = 3;
  let blocks = makeBlocks(columns, rows);
  const room = () => blocks.filter((block) => !block.park).length * LOTS_PER_BLOCK;
  while ((room() - 1) * 0.84 < slugs.length) {
    if (columns <= rows) columns++; else rows++;
    blocks = makeBlocks(columns, rows);
  }

  const lots: Lot[] = [];
  for (const block of blocks) {
    if (block.park) continue;
    const half = LOT / 2;
    lots.push({ id: lots.length, block, x: block.x - half, z: block.z + half, ry: 0, side: "south" });
    lots.push({ id: lots.length, block, x: block.x + half, z: block.z + half, ry: 0, side: "south" });
    lots.push({ id: lots.length, block, x: block.x + half, z: block.z - half, ry: Math.PI / 2, side: "east" });
  }
  // Tied to the park and not to a number, so it stays across the street from the fountain in any size of town.
  const center = blocks.find((block) => block.center)!;
  const landmark = lots.find(({ block, side }) => block.i === center.i && block.j === center.j - 1 && side === "south")!;
  const taken = new Set([landmark.id]);
  const bySlug = new Map<string, Lot>();
  for (const slug of [...slugs].sort()) {
    let id = hash(`${slug}:plot`) % lots.length;
    // A step of 7 spreads neighbors out. It must not divide the number of plots.
    const step = lots.length % 7 ? 7 : 5;
    while (taken.has(id)) id = (id + step) % lots.length;
    taken.add(id);
    bySlug.set(slug, lots[id]!);
  }
  return {
    columns, rows, halfW: (columns * PITCH) / 2, halfD: (rows * PITCH) / 2,
    blocks, lots, bySlug, landmark, free: lots.filter((lot) => !taken.has(lot.id)),
  };
}
