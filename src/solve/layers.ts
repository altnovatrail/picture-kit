import { type Layer, type LayersScene, overlaps } from "../kinds/layers.ts";
import { int, isObj, only, type Problems } from "../read.ts";
import { colors } from "../style.ts";
import { noScene, type Proof, type Solver, solved, unsolved, type Value } from "./proof.ts";
import { askOf, sceneless } from "./question.ts";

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
 * Two sheets overlap where the kind sees them both, at the samples it looks
 * at the picture by. Every sheet is read.
 */
export type LayersQuestion = { ask: "layer-order" };

/** The givens of layer-order: the place in the pile asked about. */
export type LayersGivens = { place: "first" | "last" | number };

const members = { "layer-order": [] } as const;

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

const nameOf = (sheet: Layer): Value => ({ text: sheet.label ?? colors[sheet.color].word });

function check(question: unknown, givens: unknown, scene: LayersScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (read && !scene) sceneless(read.ask, "a scene of layers, the pile", problems);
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
