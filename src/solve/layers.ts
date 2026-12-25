import {
  fromBehind,
  type Layer,
  type LayersScene,
  layers,
  overlaps,
  wordKey,
} from "../kinds/layers.ts";
import { int, isObj, only, type Problems } from "../read.ts";
import { colors } from "../style.ts";
import { alike, byCodeUnits, choicesOf, pick } from "./choice-scenes.ts";
import {
  letters,
  noScene,
  type Offered,
  type Proof,
  type Solver,
  solved,
  unsolved,
  type Value,
} from "./proof.ts";
import { askOf, sceneless } from "./question.ts";

/**
 * The questions about a pile of sheets put down one after another, each
 * covering what lies under it.
 *
 * - `layer-order`: the sheet put down at a place of the pile, the givens'
 *   place: "first", at the bottom; "last", on top; or a number counted from
 *   the first, `{"place": 2}`. The answer is the sheet's label as a text, or,
 *   where the sheets have none, the name of its colour, `{"text": "red"}`;
 *   so unlabelled sheets each need a colour of their own.
 * - `seen-from-behind`: which of the task's picture options, scenes of
 *   layers, is the pile seen from its back, a letter: every sheet mirrored
 *   from left to right within the box of the whole pile — its `at[0]` is the
 *   pile's left edge and right edge added, less its own `at[0]` and width —, a
 *   triangle's turn of 90 as 270 and 270 as 90, and the sheets in the
 *   opposite order, the last put down first. It takes no givens. Two piles
 *   are alike when the picture's words for them are the same: each sheet's
 *   shape, colour, way and place, one of nine, as "at the top left", and
 *   which of two that overlap lies on the other. The words tell no size and
 *   no exact place, so an option that differs from another in these alone is
 *   refused as alike, and there is no proof when the option with the words of
 *   the back has a sheet of another size or place in the pile than the back
 *   has. Refused too are labels, in the pile or an option, two
 *   sheets of one colour, a pile that is alike from behind, and one whose
 *   back the kind cannot draw, for a sheet hides too much of another there.
 *
 * Of `layer-order`:
 * The picture shows, for every two sheets that overlap, which lies on the
 * other, and nothing of two that do not: the order is any that keeps every
 * sheet above each sheet it is seen lying on. A sheet with a sheets that
 * must lie under it and b that must lie on it can be put down anywhere from
 * place a + 1 to place n − b, so the answer is proved when one sheet alone
 * can be at the place, and otherwise the candidates are every sheet that can.
 * Two sheets overlap where the kind sees them both, at the samples it looks
 * at the picture by. Every sheet is read.
 */
export type LayersQuestion = { ask: "layer-order" | "seen-from-behind" };

/** The givens of layer-order, the place in the pile asked about; seen-from-behind takes none. */
export type LayersGivens = { place?: "first" | "last" | number };

const members = { "layer-order": [], "seen-from-behind": [] } as const;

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

/** checkBare refuses labels and two sheets of one colour, in the pile, or in the option at path. */
function checkBare(scene: LayersScene, path: string, problems: Problems): void {
  const seen = new Map<string, number>();
  scene.sheets.forEach((s, i) => {
    if (s.label !== undefined)
      problems.push(`${path}sheets[${i}].label: seen-from-behind reads a pile with no labels`);
    const other = seen.get(s.color);
    if (other !== undefined)
      problems.push(
        `${path}sheets[${i}]: is ${colors[s.color].word} as sheets[${other}] is; give each sheet its own colour`,
      );
    seen.set(s.color, i);
  });
}

/** checkBehind holds seen-from-behind to a pile whose back differs, and to options that do. */
function checkBehind(
  givens: unknown,
  scene: LayersScene | undefined,
  offered: Offered | undefined,
  problems: Problems,
): void {
  if (givens !== undefined && !isObj(givens)) problems.push("givens: must be an object");
  else only(givens ?? {}, [], "givens", problems, "the givens of seen-from-behind");
  const before = problems.length;
  const choices = choicesOf<LayersScene>(
    offered,
    "seen-from-behind",
    "layers",
    (o, path) => {
      checkBare(o, `${path}.`, problems);
    },
    problems,
  );
  if (problems.length === before) alike(choices, (o) => wordKey(o.sheets), problems);
  if (!scene) return;
  checkBare(scene, "", problems);
  const back = fromBehind(scene.sheets);
  if (wordKey(back) === wordKey(scene.sheets))
    problems.push(
      "sheets: the pile looks the same from behind, so an unchanged one would be right",
    );
  const unseen: Problems = [];
  layers.check({ kind: "layers", sheets: back }, unseen);
  if (unseen.length > 0)
    problems.push(
      "sheets: from behind, a sheet hides too much of another for a picture to show it; move them",
    );
}

function check(
  question: unknown,
  givens: unknown,
  scene: LayersScene | undefined,
  offered?: Offered,
): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (read && !scene) sceneless(read.ask, "a scene of layers, the pile", problems);
  if (read?.ask === "seen-from-behind") {
    checkBehind(givens, scene, offered, problems);
    return problems;
  }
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

/** laid names the size and the place in the pile of every sheet, each of a colour of its own. */
function laid(sheets: readonly Layer[]): string {
  const [left, top] = [0, 1].map((k) => Math.min(...sheets.map((s) => s.at[k]!))) as [
    number,
    number,
  ];
  return sheets
    .map((s) => `${s.color} ${s.at[0] - left} ${s.at[1] - top} ${s.size.join(" ")}`)
    .sort(byCodeUnits)
    .join("; ");
}

/** solveBehind picks the option that is the back of the pile, by its words and then to the unit. */
function solveBehind(scene: LayersScene, offered: Offered | undefined, reads: string[]): Proof {
  const choices = (offered?.choices ?? []) as LayersScene[];
  const back = fromBehind(scene.sheets);
  const proof = pick(
    choices,
    wordKey(back),
    (o) => wordKey(o.sheets),
    reads,
    "the pile seen from behind",
  );
  if (!proof.proved) return proof;
  const { letter } = proof.answer as { letter: string };
  if (laid(choices[letters.indexOf(letter)]!.sheets) === laid(back)) return proof;
  return unsolved(
    `picture option ${letter} has the words of the pile seen from behind, but sheets of other sizes or places`,
    reads,
  );
}

function solve(
  scene: LayersScene | undefined,
  question: LayersQuestion,
  givens: LayersGivens,
  offered?: Offered,
): Proof {
  if (!scene) return noScene;
  const n = scene.sheets.length;
  const reads = scene.sheets.map((_, i) => `sheets[${i}]`);
  if (question.ask === "seen-from-behind") return solveBehind(scene, offered, reads);
  const place = givens.place === "first" ? 1 : givens.place === "last" ? n : givens.place!;
  const can = spans(scene.sheets).flatMap(([a, b], i) => (a <= place && place <= b ? [i] : []));
  if (can.length === 1) return solved(nameOf(scene.sheets[can[0]!]!), reads);
  return unsolved(
    `the overlaps leave place ${place} to more than one sheet`,
    reads,
    can.map((i) => nameOf(scene.sheets[i]!)),
  );
}

/** layersSolver reads a pile of sheets, its order and its back: the questions of LayersQuestion. */
export const layersSolver: Solver<LayersScene, LayersQuestion, LayersGivens> = {
  name: "layers",
  kinds: ["layers"],
  questions: Object.keys(members),
  check,
  facts: (scene) => scene.sheets.map((_, i) => `sheets[${i}]`),
  solve,
};
