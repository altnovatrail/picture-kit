import { type CubesScene, cubesOf } from "../kinds/cubes.ts";
import { asksOf, known, type ViewsScene } from "../kinds/views.ts";
import {
  type Bounds,
  bounded,
  completions,
  fewest,
  fits,
  hidden,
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
import { isObj, oneOf, type Problems } from "../read.ts";
import { alike, choicesOf, pick } from "./choice-scenes.ts";
import {
  letters,
  noScene,
  type Offered,
  type Proof,
  type Solver,
  solved,
  unsolved,
} from "./proof.ts";
import { askOf, flagOf, noGivens, refOf, sceneless } from "./question.ts";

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
 * - `which-building`: which picture option is the building that shows every view the scene
 *   draws, the scene its views alone, each from a side it names; each option one building, a
 *   scene of views of a building told whole and no view, or a scene of cubes of one structure
 *   whose cubes stand in stacks on the floor. A building and its views are read without the
 *   rows and places that hold no cube at the edges.
 * - `surface`: how many unit squares cover the building, a number: of each stack its top, its bottom
 *   and, to each side, as many squares as it is higher than the stack or the empty place beside it.
 *   `bottom`, true when left out, says whether the squares beneath count; false leaves them out. With
 *   `part` "pits", only the squares that none of the six views shows — from the front, the back,
 *   both sides, above and below —, the walls of a pit: the whole surface less the six views; `bottom`
 *   does not go with it. The building is told whole by `heights`, drawn or as a plan, and a stack
 *   "?" is refused. It reads the building alone, so a view drawn beside it is a fact not needed.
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
        | "lakes"
        | "which-building";
    }
  | { ask: "stack"; at?: [number, number] }
  | { ask: "side"; view: number | string }
  | { ask: "surface"; bottom?: boolean; part?: "pits" };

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
  "which-building": [],
  surface: ["bottom", "part"],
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

/** trim leaves out the rows and places of a building that hold no cube at its edges. */
function trim(map: readonly (readonly number[])[]): number[][] {
  const rows = map.flatMap((row, y) => (row.some((h) => h > 0) ? [y] : []));
  const places = map[0]!.flatMap((_, x) => (map.some((row) => row[x]! > 0) ? [x] : []));
  const [y0, y1, x0, x1] = [rows[0]!, rows.at(-1)!, places[0]!, places.at(-1)!];
  return map.slice(y0, y1 + 1).map((row) => row.slice(x0, x1 + 1));
}

/** trimView leaves out the edges of a view that show no square. */
function trimView(view: View): View {
  if (Array.isArray(view[0])) return trim(view as number[][]);
  const v = view as number[];
  const at = v.flatMap((h, x) => (h > 0 ? [x] : []));
  return v.slice(at[0]!, at.at(-1)! + 1);
}

/**
 * buildingOf is the height map of a picture option of which-building, or the problem with it: a
 * scene of views of a building told whole and no view, or a scene of cubes of one structure, its
 * cubes in stacks on the floor, none hidden.
 */
function buildingOf(choice: unknown): number[][] | string {
  const own = "a picture option of which-building is one building";
  if (!isObj(choice)) return `must be a scene of views or of cubes; ${own}`;
  if (choice.kind === "views") {
    const scene = choice as ViewsScene;
    const map = known(scene);
    if (!map || (scene.views ?? []).length > 0)
      return `${own}, its every stack a number, and no view`;
    return trim(map);
  }
  if (choice.kind !== "cubes") return `must be a scene of views or of cubes; ${own}`;
  const structures = (choice as CubesScene).structures;
  if (structures.length !== 1) return `${own}, and the scene holds ${structures.length}`;
  const st = structures[0]!;
  if (st.marks !== undefined) return `${own}, with no marks on its faces`;
  const cubes = cubesOf(st);
  const xs = cubes.map((c) => c.x);
  const ys = cubes.map((c) => c.y);
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
  const map = Array.from({ length: Math.max(...ys) - y0 + 1 }, () =>
    Array.from({ length: Math.max(...xs) - x0 + 1 }, () => 0),
  );
  for (const c of cubes) map[c.y - y0]![c.x - x0]! += 1;
  const at = new Set(cubes.map((c) => `${c.x} ${c.y} ${c.z}`));
  if (cubes.some((c) => c.z > 0 && !at.has(`${c.x} ${c.y} ${c.z - 1}`)))
    return `${own}, its cubes in stacks on the floor`;
  if (hidden(map)) return `${own} that the picture shows whole, with no place a cube could hide`;
  return trim(map);
}

/** checkBuilding holds a question of which-building to views alone and to buildings as options. */
function checkBuilding(scene: ViewsScene, offered: Offered | undefined, problems: Problems): void {
  const choices = offered?.choices ?? [];
  if (choices.length < 2)
    problems.push(
      `choices: which-building answers by the letter of a picture option, and the task has ${choices.length === 0 ? "none" : "one"}; give two or more`,
    );
  const maps = choices.map((c, i) => {
    const map = buildingOf(c);
    if (typeof map === "string") problems.push(`choices[${i}]: ${map}`);
    return map;
  });
  const keys = maps.map((m) => JSON.stringify(m));
  keys.forEach((k, i) => {
    const first = keys.indexOf(k);
    if (typeof maps[i] !== "string" && first < i)
      problems.push(`choices[${i}]: is the same building as choices[${first}]`);
  });
  if (scene.heights !== undefined)
    problems.push("heights: which-building finds the building of the views; leave heights out");
  const panels = scene.views ?? [];
  if (panels.length === 0 || panels.some((p) => p.from === undefined))
    problems.push("views: which-building reads views, each from a side it names");
}

/** surfaceOf counts the unit squares that cover a building: its tops, its walls and, if asked, its bottoms. */
function surfaceOf(map: readonly (readonly number[])[], bottom: boolean): number {
  const at = (y: number, x: number) => map[y]?.[x] ?? 0;
  let squares = 0;
  map.forEach((row, y) => {
    row.forEach((h, x) => {
      if (h > 0) squares += bottom ? 2 : 1;
      for (const beside of [at(y - 1, x), at(y + 1, x), at(y, x - 1), at(y, x + 1)])
        squares += Math.max(0, h - beside);
    });
  });
  return squares;
}

/** pitsOf counts the squares of a building's surface that none of its six views shows. */
function pitsOf(map: number[][]): number {
  const flat = (side: Side) => (viewOf(map, side) as number[]).reduce((a, h) => a + h, 0);
  const top = sum(viewOf(map, "top") as number[][]);
  return surfaceOf(map, true) - 2 * (top + flat("front") + flat("left"));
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
  if (ask === "surface") {
    flagOf(q.bottom, "question.bottom", problems);
    if (q.part !== undefined) oneOf(q.part, ["pits"], "question.part", problems);
    if (q.part !== undefined && q.bottom !== undefined)
      problems.push("question.bottom: a pit holds no bottom; leave bottom out with part");
  }
  if (!scene) {
    sceneless(ask, "a scene of views", problems);
    return problems;
  }
  const panels = scene.views ?? [];
  const asked = panels.findIndex((p) => p.ask);
  if (asked >= 0 && ask !== "which-view")
    problems.push(`views[${asked}].ask: only which-view reads a view asked`);
  if (ask === "which-building") {
    checkBuilding(scene, offered, problems);
    return problems;
  }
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
  if (question.ask === "which-building") {
    const right = (offered?.choices ?? []).flatMap((c, i) => {
      const building = buildingOf(c) as number[][];
      const all = panels.every((p) =>
        sameView(trimView(viewOf(building, p.from!)), trimView(p.shows!)),
      );
      return all ? [{ letter: letters[i]! }] : [];
    });
    if (right.length === 1) return solved(right[0]!, reads);
    return unsolved(
      right.length === 0
        ? "no picture option is a building that shows every view"
        : "more than one picture option shows every view",
      reads,
      right,
    );
  }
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
    // Its surface, and the water on it, are of the building alone: the views carry nothing of them.
    case "surface":
      return solved(
        { number: question.part ? pitsOf(map) : surfaceOf(map, question.bottom !== false) },
        ["heights"],
      );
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
