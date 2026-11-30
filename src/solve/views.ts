import { asksOf, known, type ViewsScene } from "../kinds/views.ts";
import {
  type Bounds,
  bounded,
  completions,
  fewest,
  fits,
  highest,
  lakesOf,
  readViews,
  type Side,
  sameView,
  sides,
  sum,
  type View,
  viewOf,
  waterOf,
} from "../kinds/views-parts.ts";
import type { Problems } from "../read.ts";
import { alike, choicesOf, pick } from "./choice-scenes.ts";
import { noScene, type Offered, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, noGivens, refOf, sceneless } from "./question.ts";

/**
 * The questions of a building of cubes and its views. The building is a height map; a view from
 * the front shows each column of places as high as its highest stack, a view from a side each row,
 * and the view from above where stacks stand.
 *
 * - `most-cubes`: the most cubes a building can hold and show the views drawn — a building known
 *   by its views alone, or a plan with stacks marked "?".
 * - `fewest-cubes`: the fewest cubes it can hold.
 * - `how-many-cubes`: how many cubes the building of a plan with stacks marked "?" holds, the
 *   views telling each stack.
 * - `stack`: how many cubes the stack marked "?" at `at` holds, [row, place] from 0, the rows from
 *   the back and the places from the left; `at` left out when one stack alone is marked.
 * - `which-view`: which picture option is the view the scene asks, a box with a question mark;
 *   each option a scene of views of one view with no side named.
 * - `side`: from which side the view `view`, by its index or its label, is seen: the text
 *   "front", "back", "left", "right" or "top".
 * - `spare`: the most cubes that can be taken off the tops of the stacks while every view drawn
 *   stays the same.
 * - `water`: how many cubes of water stand on the building when rain fills it to the brim, the
 *   water running off the edge of the floor.
 * - `lakes`: how many pools of water it holds, apart from one another.
 *
 * The most cubes stand where each place is as high as its column and its row let it; the fewest
 * pair the columns and the rows of the same height on one stack, a search of at most 5 columns
 * each tried against at most 5 rows (see views-parts.ts). A plan with stacks marked "?" tries every
 * height of each, at most 4 marks from 0 to 6 cubes, so at most 2401 buildings, and keeps those
 * that show the views. A count the buildings kept do not agree on cannot be told.
 */
export type ViewsQuestion =
  | {
      ask:
        | "most-cubes"
        | "fewest-cubes"
        | "how-many-cubes"
        | "which-view"
        | "spare"
        | "water"
        | "lakes";
    }
  | { ask: "stack"; at?: [number, number] }
  | { ask: "side"; view: number | string };

const members = {
  "most-cubes": [],
  "fewest-cubes": [],
  "how-many-cubes": [],
  stack: ["at"],
  "which-view": [],
  side: ["view"],
  spare: [],
  water: [],
  lakes: [],
} as const;
type Ask = keyof typeof members;

/** The asks that read the views of a building not told whole. */
const byViews: readonly Ask[] = ["most-cubes", "fewest-cubes", "how-many-cubes", "stack"];

/** keyOf names a view as it is drawn, for telling picture options apart. */
const keyOf = (v: View) => JSON.stringify(v);

/**
 * boundsOf reads the views a scene draws from a side it names as bounds: those it shows of a
 * building not told whole, which the kind has held to agree, or those of the building drawn.
 */
function boundsOf(scene: ViewsScene): Bounds {
  const panels = (scene.views ?? []).filter((p) => !p.ask && p.from !== undefined);
  const map = known(scene);
  if (!map) {
    const h = scene.heights;
    const grid = h && { rows: h.length, places: h[0]!.length };
    return readViews(
      panels.map((p) => ({ side: p.from!, view: p.shows! })),
      grid,
    ) as Bounds;
  }
  const has = (...these: Side[]) => panels.some((p) => these.includes(p.from!));
  return {
    rows: map.length,
    places: map[0]!.length,
    ...(has("front", "back") ? { front: viewOf(map, "front") as number[] } : {}),
    ...(has("left", "right") ? { side: viewOf(map, "left") as number[] } : {}),
    ...(has("top") ? { top: viewOf(map, "top") as number[][] } : {}),
  };
}

/** stackAt finds the stack marked "?" a question names, undefined for none. */
function stackAt(scene: ViewsScene, at: unknown, problems: Problems): [number, number] | undefined {
  const marks = asksOf(scene);
  if (at === undefined) {
    if (marks.length === 1) return marks[0];
    problems.push(`question.at: ${marks.length} stacks are marked "?"; name one, as [row, place]`);
    return undefined;
  }
  const hit = Array.isArray(at) ? marks.find(([y, x]) => y === at[0] && x === at[1]) : undefined;
  if (!hit || (at as unknown[]).length !== 2)
    problems.push('question.at: must be [row, place], from 0, of a stack marked "?"');
  return hit;
}

/** checkViews holds a question that reads views to a scene that has them. */
function checkViews(ask: Ask, scene: ViewsScene, problems: Problems): void {
  const panels = scene.views ?? [];
  const marks = asksOf(scene);
  if (known(scene)) {
    problems.push(
      `heights: ${ask} finds what the views leave open, and every stack is told; mark stacks "?" or leave heights out`,
    );
    return;
  }
  if (panels.length === 0 || panels.some((p) => p.from === undefined)) {
    problems.push(`views: ${ask} reads views, each from a side it names`);
    return;
  }
  const b = boundsOf(scene);
  if ((ask === "how-many-cubes" || ask === "stack") && marks.length === 0)
    problems.push(`heights: ${ask} finds stacks marked "?", and none is`);
  else if (marks.length === 0 && !bounded(b))
    problems.push(
      `views: ${ask} needs a view from the front or the back and one from a side, or one of them and the view from above`,
    );
  else if (marks.length > 0 && b.front === undefined && b.side === undefined)
    problems.push('views: no view bounds how high the stacks marked "?" stand');
}

/** checkChoice holds a picture option of which-view: one view of no side, and no building. */
function checkChoice(choice: ViewsScene, path: string, problems: Problems): void {
  const panels = choice.views ?? [];
  if (choice.heights !== undefined || panels.length !== 1 || panels[0]!.from !== undefined)
    problems.push(`${path}: a picture option of views is one view of no side, and no building`);
}

function check(
  question: unknown,
  givens: unknown,
  scene: ViewsScene | undefined,
  offered?: Offered,
): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (ask === "which-view") {
    const before = problems.length;
    const choices = choicesOf<ViewsScene>(offered, ask, "views", checkChoice, problems);
    if (problems.length === before) alike(choices, (c) => keyOf(c.views![0]!.shows!), problems);
  }
  if (!scene) {
    sceneless(ask, "a scene of views", problems);
    return problems;
  }
  const panels = scene.views ?? [];
  const asked = panels.findIndex((p) => p.ask);
  if (asked >= 0 && ask !== "which-view")
    problems.push(`views[${asked}].ask: only which-view reads a view asked`);
  if (byViews.includes(ask)) {
    checkViews(ask, scene, problems);
    if (ask === "stack" && problems.length === 0) stackAt(scene, q.at, problems);
    return problems;
  }
  const map = known(scene);
  if (!map) {
    problems.push(`heights: ${ask} reads a building told whole, every stack a number`);
    return problems;
  }
  const found = panels.findIndex((p) => p.from === undefined);
  if (found >= 0 && ask !== "side")
    problems.push(`views[${found}]: only side reads a view whose side is for the reader to find`);
  if (ask === "which-view" && asked < 0)
    problems.push("views: which-view finds the view asked, and none is; set ask on one");
  if (ask === "side") {
    const labels = panels.map((p) => p.label);
    const at = refOf(q.view, labels, "views", "question.view", problems);
    if (at !== undefined && panels[at]!.from !== undefined)
      problems.push(`question.view: views[${at}] names its side; ask about a view that does not`);
  }
  if (ask === "spare" && !panels.some((p) => p.from !== undefined && !p.ask))
    problems.push("views: spare keeps the views drawn the same, and none is drawn");
  return problems;
}

/** factsOf are the paths of what a scene of views shows: the building, and every view not asked. */
function facts(scene: ViewsScene): string[] {
  return [
    ...(scene.heights ? ["heights"] : []),
    ...(scene.views ?? []).flatMap((p, i) => (p.ask ? [] : [`views[${i}]`])),
  ];
}

/** settled proves a count all buildings kept agree on, or gives the counts they do not. */
function settled(counts: readonly number[], reads: string[], what: string): Proof {
  const distinct = [...new Set(counts)].sort((a, b) => a - b);
  if (distinct.length === 1) return solved({ number: distinct[0]! }, reads);
  return unsolved(
    `the views leave ${what} open`,
    reads,
    distinct.map((number) => ({ number })),
  );
}

function solve(
  scene: ViewsScene | undefined,
  question: ViewsQuestion,
  _givens: unknown,
  offered?: Offered,
): Proof {
  if (!scene) return noScene;
  const reads = facts(scene);
  const map = known(scene);
  const panels = scene.views ?? [];
  if (map === undefined) {
    const b = boundsOf(scene);
    const kept = scene.heights ? completions(scene.heights, (h) => fits(h, b)) : undefined;
    switch (question.ask) {
      case "most-cubes":
        return solved(
          { number: kept ? Math.max(...kept.map((h) => sum(h))) : sum(highest(b)) },
          reads,
        );
      case "fewest-cubes":
        return solved({ number: kept ? Math.min(...kept.map((h) => sum(h))) : fewest(b)! }, reads);
      case "how-many-cubes":
        return settled(
          kept!.map((h) => sum(h)),
          reads,
          'the stacks marked "?"',
        );
      default: {
        const [y, x] = stackAt(scene, (question as { at?: unknown }).at, [])!;
        return settled(
          kept!.map((h) => h[y]![x]!),
          reads,
          'the stack marked "?"',
        );
      }
    }
  }
  switch (question.ask) {
    case "which-view": {
      const asked = panels.find((p) => p.ask)!;
      const choices = (offered?.choices ?? []) as ViewsScene[];
      const where = asked.from === "top" ? "from above" : `from the ${asked.from}`;
      return pick(
        choices,
        keyOf(viewOf(map, asked.from!)),
        (c) => keyOf(c.views![0]!.shows!),
        [...reads, `views[${panels.indexOf(asked)}]`],
        `the view ${where}`,
      );
    }
    case "side": {
      const labels = panels.map((p) => p.label);
      const at = refOf(question.view, labels, "views", "question.view", [])!;
      const from: Side[] = sides.filter((side) => sameView(viewOf(map, side), panels[at]!.shows!));
      if (from.length === 1) return solved({ text: from[0]! }, reads);
      return unsolved(
        "the building shows this view from more than one side",
        reads,
        from.map((text) => ({ text })),
      );
    }
    case "spare":
      return solved({ number: sum(map) - fewest(boundsOf(scene), map)! }, reads);
    // Water stands on the building alone: the views carry nothing of it.
    case "water":
      return solved({ number: sum(waterOf(map)) }, ["heights"]);
    default:
      return solved({ number: lakesOf(waterOf(map)) }, ["heights"]);
  }
}

/** viewsSolver answers the questions of ViewsQuestion about a building of cubes and its views. */
export const viewsSolver: Solver<ViewsScene, ViewsQuestion, Record<string, never>> = {
  name: "views",
  kinds: ["views"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
