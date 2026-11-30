// The parts of the kind blocks: cuboid blocks as the unit cubes they fill, the picture they make
// in the isometric grid of small triangles that the kind cubes draws in, the lines between the
// faces of that picture, and the flat views of the blocks from the front, the right and above.

import { type Face, faces, type Place, pictureOf } from "./cubes.ts";

/** A place [x, y, z] and a size [w, d, h]: x to the right, y toward the front, z up. */
export type Xyz = [number, number, number];
export type Solid = { at: Xyz; size?: Xyz };

/** sizeOf is a block's size, a cube of side 1 when it gives none. */
export function sizeOf(b: Solid): Xyz {
  return b.size ?? [1, 1, 1];
}

/** unitsOf lists the unit cubes a block fills. */
export function unitsOf(b: Solid): Place[] {
  const [x0, y0, z0] = b.at;
  const [w, d, h] = sizeOf(b);
  const out: Place[] = [];
  for (let z = z0; z < z0 + h; z++)
    for (let y = y0; y < y0 + d; y++) for (let x = x0; x < x0 + w; x++) out.push({ x, y, z });
  return out;
}

/** cellKey names a unit cube by its place. */
export const cellKey = (c: Place) => `${c.x},${c.y},${c.z}`;

/** A triangle of the picture in sight: the block, the face and the unit cube it shows. */
export type Seen = { block: number; face: Face; cube: number };

/** The unit cubes of all blocks, each with its block, and the picture they make. */
export type Picture = { units: Place[]; owner: number[]; seen: Map<string, Seen> };

export function pictureOfBlocks(blocks: readonly Solid[]): Picture {
  const units: Place[] = [];
  const owner: number[] = [];
  blocks.forEach((b, i) => {
    for (const u of unitsOf(b)) {
      units.push(u);
      owner.push(i);
    }
  });
  const seen = new Map<string, Seen>();
  for (const [name, { face, cube }] of pictureOf(units))
    seen.set(name, { block: owner[cube]!, face, cube });
  return { units, owner, seen };
}

/** How much of each face of each block is in sight: triangles shown of all it has. */
export type Shown = Record<Face, { shown: number; all: number }>;

export function shownOf(blocks: readonly Solid[], picture: Picture): Shown[] {
  const out = blocks.map((b): Shown => {
    const [w, d, h] = sizeOf(b);
    return {
      top: { shown: 0, all: 2 * w * d },
      front: { shown: 0, all: 2 * w * h },
      right: { shown: 0, all: 2 * d * h },
    };
  });
  for (const s of picture.seen.values()) out[s.block]![s.face].shown++;
  return out;
}

/** wholly tells whether a face of a block is wholly in sight. */
export function wholly(shown: Shown, face: Face): boolean {
  return shown[face].shown === shown[face].all;
}

/** readable tells whether a block shows two of its three faces whole, which tells its size. */
export function readable(shown: Shown): boolean {
  return faces.filter((f) => wholly(shown, f)).length >= 2;
}

/**
 * A corner of the triangle grid: u along the rows of the picture, each step
 * a cube's width across, and m down, each step half a cube's edge.
 */
export type Corner = [number, number];

function parse(name: string): { k: number; m: number; left: boolean; u: number } {
  const [k, m] = name.split(",").map((v) => Number(v)) as [number, number];
  // A triangle k = 3u − 1 points left from its upright side at u; one k = 3u + 1 points right.
  const left = ((k % 3) + 3) % 3 === 2;
  return { k, m, left, u: left ? (k + 1) / 3 : (k - 1) / 3 };
}

/** cornersOfTriangle are a triangle's corners: the top and bottom of its upright side, then its tip. */
export function cornersOfTriangle(name: string): [Corner, Corner, Corner] {
  const { m, left, u } = parse(name);
  return [
    [u, m - 1],
    [u, m + 1],
    [left ? u - 1 : u + 1, m],
  ];
}

/** acrossOf names the triangles across each side of a triangle, in the order of its corners. */
export function acrossOf(name: string): [string, string, string] {
  const { m, left, u } = parse(name);
  if (left) return [`${3 * u + 1},${m}`, `${3 * u - 2},${m + 1}`, `${3 * u - 2},${m - 1}`];
  return [`${3 * u - 1},${m}`, `${3 * u + 2},${m + 1}`, `${3 * u + 2},${m - 1}`];
}

/** A side between two triangles, by its two corners, and what it parts. */
export type Line = { a: Corner; b: Corner; kind: "outline" | "unit" };

/**
 * linesOf are the sides to draw: an outline where the picture changes from
 * one block to another, from one face of a block to another, or to nothing;
 * a unit line between two unit cubes of one face of a block that shows its
 * cubes.
 */
export function linesOf(picture: Picture, ruled: (block: number) => boolean): Line[] {
  const out: Line[] = [];
  for (const [name, here] of picture.seen) {
    const corners = cornersOfTriangle(name);
    acrossOf(name).forEach((other, i) => {
      const there = picture.seen.get(other);
      // Each side between two triangles in sight is looked at once, from the lesser name.
      if (there && other < name) return;
      const a = corners[i]!;
      const b = corners[(i + 1) % 3]!;
      if (!there || there.block !== here.block || there.face !== here.face)
        out.push({ a, b, kind: "outline" });
      else if (there.cube !== here.cube && ruled(here.block)) out.push({ a, b, kind: "unit" });
    });
  }
  return out;
}

export const views = ["front", "right", "top"] as const;
export type View = (typeof views)[number];

/**
 * viewOf is the flat view of the blocks from the front, from the right or
 * from above: the squares of side 1 it fills, each "column,row", the rows
 * from the top and the columns from the left, the least of each 0. From the
 * right the front of the blocks is on the left; from above the back is at
 * the top.
 */
export function viewOf(blocks: readonly Solid[], from: View): Set<string> {
  const cells: [number, number][] = [];
  for (const b of blocks)
    for (const c of unitsOf(b))
      cells.push(from === "front" ? [c.x, -c.z] : from === "right" ? [-c.y, -c.z] : [c.x, c.y]);
  const c0 = Math.min(...cells.map((c) => c[0]));
  const r0 = Math.min(...cells.map((c) => c[1]));
  return new Set(cells.map(([c, r]) => `${c - c0},${r - r0}`));
}

/** viewKey names a view, one name for views that look the same. */
export function viewKey(cells: ReadonlySet<string>): string {
  return [...cells].sort((a, b) => a.localeCompare(b)).join(" ");
}
