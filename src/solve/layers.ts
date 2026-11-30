import type { Layer, LayersScene } from "../kinds/layers.ts";
import { int, isObj, only, type Problems } from "../read.ts";
import { colors } from "../style.ts";
import { noScene, type Proof, type Solver, solved, unsolved, type Value } from "./proof.ts";
import { askOf } from "./question.ts";

/**
 * The question about a pile of sheets put down one after another, each
 * covering what lies under it.
 *
 * - `layer-order`: the sheet put down at a place of the pile, the givens'
 *   place: "first", at the bottom; "last", on top; or a number counted from
 *   the first, `{"place": 2}`. The answer is the sheet's label as a text, or,
 *   where the sheets have none, the name of its colour, `{"text": "red"}`;
 *   so unlabelled sheets each need a colour of their own.
 *
 * The picture shows, for every two sheets that overlap, which lies on the
 * other, and nothing of two that do not: the order is any that keeps every
 * sheet above each sheet it is seen lying on. A sheet with a sheets that
 * must lie under it and b that must lie on it can be put down anywhere from
 * place a + 1 to place n − b, so the answer is proved when one sheet alone
 * can be at the place, and otherwise the candidates are every sheet that can.
 * Two sheets overlap where the kind's check sees them both, at the samples it
 * looks at the picture by. Every sheet is read.
 */
export type LayersQuestion = { ask: "layer-order" };

/** The givens of layer-order: the place in the pile asked about. */
export type LayersGivens = { place: "first" | "last" | number };

const members = { "layer-order": [] } as const;

/** Samples per unit of the grid, as the kind's check looks at the picture. */
const fine = 10;

/** containsOf tells whether a point in units lies inside a sheet, as the kind draws it. */
function containsOf(sheet: Layer): (x: number, y: number) => boolean {
  const [x0, y0] = sheet.at;
  const [w, h] = sheet.size;
  const [x1, y1] = [x0 + w, y0 + h];
  const [cx, cy] = [x0 + w / 2, y0 + h / 2];
  if (sheet.shape === "circle") return (x, y) => (x - cx) ** 2 + (y - cy) ** 2 < (w / 2) ** 2;
  const corners: Record<Exclude<Layer["shape"], "circle" | "triangle">, [number, number][]> = {
    rectangle: [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ],
    diamond: [
      [cx, y0],
      [x1, cy],
      [cx, y1],
      [x0, cy],
    ],
    hexagon: [
      [x0, cy],
      [x0 + w / 4, y0],
      [x1 - w / 4, y0],
      [x1, cy],
      [x1 - w / 4, y1],
      [x0 + w / 4, y1],
    ],
  };
  const triangles: Record<number, [number, number][]> = {
    0: [
      [cx, y0],
      [x1, y1],
      [x0, y1],
    ],
    90: [
      [x1, cy],
      [x0, y1],
      [x0, y0],
    ],
    180: [
      [cx, y1],
      [x0, y0],
      [x1, y0],
    ],
    270: [
      [x0, cy],
      [x1, y0],
      [x1, y1],
    ],
  };
  const points = sheet.shape === "triangle" ? triangles[sheet.turn ?? 0]! : corners[sheet.shape];
  return (x, y) =>
    points.every(([ax, ay], i) => {
      const [bx, by] = points[(i + 1) % points.length]!;
      return (bx - ax) * (y - ay) - (by - ay) * (x - ax) > 0;
    });
}

/** overlaps tells, for every two sheets, whether some sample of the picture lies in both. */
export function overlaps(sheets: readonly Layer[]): boolean[][] {
  const x0 = Math.min(...sheets.map((s) => s.at[0]));
  const y0 = Math.min(...sheets.map((s) => s.at[1]));
  const x1 = Math.max(...sheets.map((s) => s.at[0] + s.size[0]));
  const y1 = Math.max(...sheets.map((s) => s.at[1] + s.size[1]));
  const inside = sheets.map(containsOf);
  const out = sheets.map(() => sheets.map(() => false));
  for (let r = 0; r < (y1 - y0) * fine; r++)
    for (let c = 0; c < (x1 - x0) * fine; c++) {
      const x = x0 + (c + 0.5) / fine;
      const y = y0 + (r + 0.5) / fine;
      const here = inside.flatMap((f, i) => (f(x, y) ? [i] : []));
      for (const i of here) for (const j of here) if (i !== j) out[i]![j] = true;
    }
  return out;
}

/** spans gives each sheet the first and the last place in the pile the picture allows it. */
function spans(sheets: readonly Layer[]): [number, number][] {
  const touch = overlaps(sheets);
  const n = sheets.length;
  // below[i][j]: sheet j lies under sheet i, seen so or through sheets between.
  const below = sheets.map((_, i) => sheets.map((_, j) => j < i && touch[i]![j]!));
  for (let k = 0; k < n; k++)
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) if (below[i]![k] && below[k]![j]) below[i]![j] = true;
  return sheets.map((_, i) => {
    const under = below[i]!.filter(Boolean).length;
    const over = below.filter((row) => row[i]).length;
    return [under + 1, n - over];
  });
}

const nameOf = (sheet: Layer): Value => ({ text: sheet.label ?? sheet.color });

function check(question: unknown, givens: unknown, scene: LayersScene | undefined): string[] {
  const problems: Problems = [];
  askOf(question, members, problems);
  if (!isObj(givens)) {
    problems.push('givens: must give the place asked, as {"place": "first"}');
    return problems;
  }
  only(givens, ["place"], "givens", problems, "the givens of layer-order");
  const n = scene?.sheets.length ?? 8;
  if (givens.place !== "first" && givens.place !== "last") {
    if (typeof givens.place === "string" || givens.place === undefined)
      problems.push('givens.place: must be "first", "last" or a number from 1, the first');
    else int(givens.place, "givens.place", problems, 1, n);
  }
  if (scene?.sheets.every((s) => s.label === undefined)) {
    const seen = new Map<string, number>();
    scene.sheets.forEach((s, i) => {
      const other = seen.get(s.color);
      if (other !== undefined)
        problems.push(
          `sheets[${i}]: is ${colors[s.color].word} as sheets[${other}] is; the answer names a sheet by its colour, so give each its own, or label them`,
        );
      seen.set(s.color, i);
    });
  }
  return problems;
}

function solve(
  scene: LayersScene | undefined,
  _question: LayersQuestion,
  givens: LayersGivens,
): Proof {
  if (!scene) return noScene;
  const n = scene.sheets.length;
  const place = givens.place === "first" ? 1 : givens.place === "last" ? n : givens.place;
  const reads = scene.sheets.map((_, i) => `sheets[${i}]`);
  const can = spans(scene.sheets).flatMap(([a, b], i) => (a <= place && place <= b ? [i] : []));
  if (can.length === 1) return solved(nameOf(scene.sheets[can[0]!]!), reads);
  return unsolved(
    `the overlaps leave place ${place} to more than one sheet`,
    reads,
    can.map((i) => nameOf(scene.sheets[i]!)),
  );
}

/** layersSolver reads the order of a pile of sheets: the question of LayersQuestion. */
export const layersSolver: Solver<LayersScene, LayersQuestion, LayersGivens> = {
  name: "layers",
  kinds: ["layers"],
  questions: Object.keys(members),
  check,
  facts: (scene) => scene.sheets.map((_, i) => `sheets[${i}]`),
  solve,
};
