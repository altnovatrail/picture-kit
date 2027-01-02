import { type Shape, sameShape } from "../kinds/cut-parts.ts";
import { type At, type Cell, edgeKey, type GridScene, sides } from "../kinds/grid.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { checkThing, sameThing, type Thing, wordOf } from "../things.ts";
import { article } from "../words.ts";
import { alike, byCodeUnits, choicesOf, pick } from "./choice-scenes.ts";
import {
  checkOneFromEach,
  type OneFromEachGivens,
  type OneFromEachQuestion,
  solveOneFromEach,
} from "./grid-each.ts";
import {
  checkFillings,
  type FillingsGivens,
  type FillingsQuestion,
  solveFillings,
} from "./grid-fillings.ts";
import { checkMarks, type MarksQuestion, solveMarks } from "./grid-marks.ts";
import {
  checkOddNeighbours,
  type OddNeighboursGivens,
  type OddNeighboursQuestion,
  solveOddNeighbours,
} from "./grid-neighbours.ts";
import {
  checkFromWindows,
  type FromWindowsGivens,
  type FromWindowsQuestion,
  solveFromWindows,
} from "./grid-windows.ts";
import { noScene, type Offered, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, flagOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions about a maze or a board of squares, a grid with things in
 * its cells. The walker moves one cell up, down, left or right at a step: to
 * a cell of the board beside its own, never through a wall but through a
 * door in it, and never onto a rock, the thing `nature.rock`; every other
 * thing it may walk over. The statement names the walker, and the goal, in
 * the givens: each must stand in exactly one cell.
 *
 * - `reaches`: which of the things on the board, the walker and the rocks
 *   aside, the walker can reach, a thing; exactly one must be reached, and
 *   none or two different things have no answer. Givens: the walker.
 * - `fewest-steps`: the fewest steps from the walker to the goal, a number;
 *   a goal the walker cannot reach has no answer. Givens: the walker, the
 *   goal and, if the walker must first come to a third thing, `via`: the
 *   fewest steps to it and from it to the goal, added, the goal passed on the
 *   way or not. `via` stands in one cell too, is no rock and neither the
 *   walker nor the goal.
 *
 * Both read every cell that holds a thing or is left out of the board, the
 * walls and the doors: the way is found by trying every cell. A cell that
 * holds a text or a "?" is refused, as is a drawn path, which would show the
 * way.
 *
 * The questions of places read a board of things, every cell of it, and take
 * no givens. A thing they name stands in exactly one cell; "left", "right",
 * "up" and "down" are as we look at the picture, one cell a step. A cell that
 * holds a text or a "?", or is left out of the board, is refused.
 *
 * - `next-to`: the thing in the cell beside `of` on `side`.
 * - `two-steps`: the thing at the end of `steps`, two or three, from `of`;
 *   a step off the board is refused.
 * - `between`: the one thing between the two things `of`, which stand in one
 *   row or one column; with `count` true, how many things stand between them.
 * - `how-many-beside`: how many things stand on `side` of `of`, in its row
 *   for left and right, in its column for up and down.
 * - `at-cell`: the thing at row `row` and column `col`, both from 1 at the
 *   top left.
 * - `at-crossing`: the thing where the row of the thing `row` meets the
 *   column of the thing `column`.
 *
 * Each answers a thing or a number; an empty cell where a thing is asked has
 * no answer, nor has between with two things or none between.
 *
 * The questions of cuts read a sheet, its cells empty, cut along its walls,
 * every cell and wall, and take no givens: `pieces-after-cuts`, how many
 * pieces the sheet falls into, and `largest-piece`, how many cells the
 * biggest piece holds. A wall on the sheet's edge, or one the sheet holds
 * together across, as a cut that stops halfway, is refused, as are doors.
 *
 * `right-cut` reads a sheet drawn with no cut and picture options, each a
 * grid of the same cells whose walls are its cut, every wall parting the
 * sheet: the letter of the one option whose pieces are all of one shape,
 * each another turned, or turned over too with `flip`, and `k` of them when
 * the question names k.
 *
 * The questions of a table read whole numbers in its cells, "?" and empty cells:
 * `from-windows`, what follows from the sums of every window of a size, in
 * FromWindowsQuestion; `one-from-each`, a cell chosen from every row and every
 * column, in OneFromEachQuestion; `odd-neighbours`, numbers of which every two
 * neighbours make an odd sum, in OddNeighboursQuestion; and `how-many-fillings`,
 * in how many ways the cells are filled by rules, in FillingsQuestion, which
 * also answers with no scene. `by-marks` and `same-marks` read a table of
 * coloured cells, in MarksQuestion.
 */
export type GridQuestion =
  | { ask: "reaches" }
  | { ask: "fewest-steps" }
  | { ask: "next-to"; of: Thing; side: Way }
  | { ask: "two-steps"; of: Thing; steps: Way[] }
  | { ask: "between"; of: [Thing, Thing]; count?: boolean }
  | { ask: "how-many-beside"; of: Thing; side: Way }
  | { ask: "at-cell"; row: number; col: number }
  | { ask: "at-crossing"; row: Thing; column: Thing }
  | { ask: "pieces-after-cuts" }
  | { ask: "largest-piece" }
  | { ask: "right-cut"; k?: number; flip?: boolean }
  | TableQuestion;

/** The questions of a table of numbers or of marks. */
type TableQuestion =
  | FromWindowsQuestion
  | OneFromEachQuestion
  | OddNeighboursQuestion
  | MarksQuestion
  | FillingsQuestion;

/**
 * The givens of a maze: the thing that walks, and for fewest-steps the thing it walks to and, if
 * there is one, the thing it must come to first.
 */
export type WalkGivens = { walker: Thing; goal?: Thing; via?: Thing };

/** The givens of the questions of a maze, and of those of a table, each its own type. */
export type GridGivens =
  WalkGivens | FromWindowsGivens | OneFromEachGivens | OddNeighboursGivens | FillingsGivens;

const members = {
  reaches: [],
  "fewest-steps": [],
  "next-to": ["of", "side"],
  "two-steps": ["of", "steps"],
  between: ["of", "count"],
  "how-many-beside": ["of", "side"],
  "at-cell": ["row", "col"],
  "at-crossing": ["row", "column"],
  "pieces-after-cuts": [],
  "largest-piece": [],
  "right-cut": ["k", "flip"],
  "from-windows": ["want"],
  "one-from-each": ["want"],
  "odd-neighbours": ["want"],
  "by-marks": ["on"],
  "same-marks": [],
  "how-many-fillings": [],
} as const;

type Ask = keyof typeof members;

/** A way a step goes, as we look at the picture. */
const ways = ["left", "right", "up", "down"] as const;
type Way = (typeof ways)[number];
const wayStep: Record<Way, At> = { left: [0, -1], right: [0, 1], up: [-1, 0], down: [1, 0] };
const wayWords: Record<Way, string> = {
  left: "left of",
  right: "right of",
  up: "above",
  down: "below",
};

const walks = (ask: Ask): ask is "reaches" | "fewest-steps" =>
  ask === "reaches" || ask === "fewest-steps";
const cuts = (ask: Ask): ask is "pieces-after-cuts" | "largest-piece" =>
  ask === "pieces-after-cuts" || ask === "largest-piece";

/** The questions of a table, which read the numbers or the colours of its cells. */
const tables = [
  "from-windows",
  "one-from-each",
  "odd-neighbours",
  "by-marks",
  "same-marks",
  "how-many-fillings",
] as const;
const ofTable = (ask: Ask): ask is (typeof tables)[number] =>
  (tables as readonly Ask[]).includes(ask);

const rock = "nature.rock";

const cellAt = (scene: GridScene, at: At): Cell => scene.cells[at[0] - 1]![at[1] - 1]!;

function thingOf(cell: Cell): Thing | undefined {
  return cell !== null && typeof cell === "object" ? cell.thing : undefined;
}

/** placesOf lists the places of the cells that hold a thing, in the order of the rows. */
function placesOf(scene: GridScene, thing: Thing): At[] {
  const out: At[] = [];
  scene.cells.forEach((row, r) => {
    row.forEach((cell, c) => {
      const t = thingOf(cell);
      if (t !== undefined && sameThing(t, thing)) out.push([r + 1, c + 1]);
    });
  });
  return out;
}

function checkGiven(
  value: unknown,
  path: string,
  scene: GridScene | undefined,
  problems: Problems,
): void {
  const before = problems.length;
  checkThing(value, path, problems);
  if (problems.length > before || !scene) return;
  const thing = value as Thing;
  if (sameThing(thing, rock))
    problems.push(`${path}: is a rock, which only stands in the way; it is no ${path.slice(7)}`);
  const at = placesOf(scene, thing).length;
  if (at === 0) problems.push(`${path}: no cell holds ${wordOf(thing)}`);
  if (at > 1) problems.push(`${path}: ${at} cells hold ${wordOf(thing, 2)}; it stands in one`);
}

function check(
  question: unknown,
  givens: unknown,
  scene: GridScene | undefined,
  offered?: Offered,
): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (walks(ask)) return checkWalk(ask, givens, scene, problems);
  if (ofTable(ask)) return checkTable(ask, q, givens, scene, problems);
  if (ask === "right-cut") {
    noGivens(givens, problems);
    if (!scene) sceneless(ask, "a scene of grid, the sheet to cut", problems);
    else checkRightCut(q, scene, offered, problems);
    return problems;
  }
  if (!scene)
    sceneless(
      ask,
      cuts(ask) ? "a scene of grid, the sheet and its cuts" : "a scene of grid, the board",
      problems,
    );
  noGivens(givens, problems);
  if (cuts(ask)) {
    if (scene) checkSheet(ask, scene, problems);
  } else checkPlaces(ask, q, scene, problems);
  return problems;
}

/** checkTable reads a question of a table, its givens and the table. */
function checkTable(
  ask: (typeof tables)[number],
  q: Obj,
  givens: unknown,
  scene: GridScene | undefined,
  problems: Problems,
): string[] {
  const marks = ask === "by-marks" || ask === "same-marks";
  if (marks) noGivens(givens, problems, ask);
  else if (givens !== undefined && !isObj(givens)) problems.push("givens: must be an object");
  const g = isObj(givens) ? givens : {};
  if (ask === "how-many-fillings") checkFillings(g, scene, problems);
  else if (!scene) sceneless(ask, "a scene of grid, the table", problems);
  else if (marks) checkMarks(ask, q, scene, problems);
  else if (ask === "from-windows") checkFromWindows(q, g, scene, problems);
  else if (ask === "one-from-each") checkOneFromEach(q, g, scene, problems);
  else checkOddNeighbours(q, g, scene, problems);
  return problems;
}

function checkWalk(
  ask: "reaches" | "fewest-steps",
  givens: unknown,
  scene: GridScene | undefined,
  problems: Problems,
): string[] {
  const wanted = ask === "reaches" ? ["walker"] : ["walker", "goal"];
  if (!scene) sceneless(ask, "a scene of grid, the maze", problems);
  if (!isObj(givens)) {
    problems.push(
      `givens: must be an object with ${wanted.join(" and ")}, as {"walker": "animal.mouse"}`,
    );
    return problems;
  }
  const named = ask === "fewest-steps" && givens.via !== undefined ? [...wanted, "via"] : wanted;
  only(givens, named, "givens", problems, `the givens of ${ask}`);
  for (const member of named) checkGiven(givens[member], `givens.${member}`, scene, problems);
  if (!scene) return problems;
  if (ask === "fewest-steps" && problems.length === 0) {
    const { walker, goal, via } = givens as { walker: Thing; goal: Thing; via?: Thing };
    if (sameThing(walker, goal)) problems.push("givens.goal: is the walker itself");
    if (via !== undefined && sameThing(walker, via))
      problems.push("givens.via: is the walker itself");
    if (via !== undefined && sameThing(goal, via)) problems.push("givens.via: is the goal itself");
  }
  scene.cells.forEach((row, r) => {
    row.forEach((cell, c) => {
      if (cell === null) return;
      const o = typeof cell === "string" ? (cell === "" ? {} : { text: cell }) : cell;
      if (o.text !== undefined)
        problems.push(
          `cells[${r}][${c}]: holds the text "${o.text}"; ${ask} reads things, rocks, walls and doors`,
        );
      const asked = o.ask === true || (isObj(o.thing) && "ask" in o.thing);
      if (asked) problems.push(`cells[${r}][${c}]: holds a "?", which would show the answer`);
    });
  });
  if (
    ask === "reaches" &&
    problems.length === 0 &&
    targetsOf(scene, givens.walker as Thing).length === 0
  )
    problems.push("question.ask: reaches needs a thing on the board besides the walker and rocks");
  return problems;
}

/** targetsOf lists the cells whose thing is neither the walker nor a rock. */
function targetsOf(scene: GridScene, walker: Thing): { at: At; thing: Thing }[] {
  const out: { at: At; thing: Thing }[] = [];
  scene.cells.forEach((row, r) => {
    row.forEach((cell, c) => {
      const t = thingOf(cell);
      if (t !== undefined && !sameThing(t, walker) && !sameThing(t, rock))
        out.push({ at: [r + 1, c + 1], thing: t });
    });
  });
  return out;
}

const steps: Record<(typeof sides)[number], At> = {
  top: [-1, 0],
  right: [0, 1],
  bottom: [1, 0],
  left: [0, -1],
};

/** distances walks out from a place, every way at once, and gives each cell's fewest steps. */
function distances(scene: GridScene, from: At): Map<string, number> {
  const walls = scene.walls;
  const listed = new Set(
    walls === "all" || !walls ? [] : walls.map((w) => edgeKey(w.cell, w.side)),
  );
  const doors = new Set((scene.doors ?? []).map((d) => edgeKey(d.cell, d.side)));
  const shut = (key: string) => (walls === "all" || listed.has(key)) && !doors.has(key);
  const name = (at: At) => `${at[0]},${at[1]}`;
  const out = new Map([[name(from), 0]]);
  const todo = [from];
  for (let i = 0; i < todo.length; i++) {
    const here = todo[i]!;
    for (const side of sides) {
      const next: At = [here[0] + steps[side][0], here[1] + steps[side][1]];
      const row = scene.cells[next[0] - 1];
      if (!row || next[1] < 1 || next[1] > row.length) continue;
      const cell = cellAt(scene, next);
      const t = thingOf(cell);
      if (cell === null || (t !== undefined && sameThing(t, rock))) continue;
      if (shut(edgeKey(here, side)) || out.has(name(next))) continue;
      out.set(name(next), out.get(name(here))! + 1);
      todo.push(next);
    }
  }
  return out;
}

/** named reads a thing a question names, which stands in exactly one cell, and gives its place. */
function named(
  value: unknown,
  path: string,
  scene: GridScene | undefined,
  problems: Problems,
): At | undefined {
  const before = problems.length;
  checkThing(value, path, problems);
  if (problems.length > before || !scene) return undefined;
  const thing = value as Thing;
  const at = placesOf(scene, thing);
  if (at.length === 0) problems.push(`${path}: no cell holds ${wordOf(thing)}`);
  if (at.length > 1)
    problems.push(`${path}: ${at.length} cells hold ${wordOf(thing, 2)}; it stands in one`);
  return at.length === 1 ? at[0] : undefined;
}

const inside = (scene: GridScene, at: At): boolean =>
  at[0] >= 1 && at[0] <= scene.cells.length && at[1] >= 1 && at[1] <= scene.cells[0]!.length;
const go = (at: At, way: Way): At => [at[0] + wayStep[way][0], at[1] + wayStep[way][1]];

/** checkPlaces reads a question of places and the board it asks about. */
function checkPlaces(ask: Ask, q: Obj, scene: GridScene | undefined, problems: Problems): void {
  if (scene)
    scene.cells.forEach((row, r) => {
      row.forEach((cell, c) => {
        const at = `cells[${r}][${c}]`;
        if (cell === null) {
          problems.push(`${at}: is left out of the board; ${ask} reads whole rows and columns`);
          return;
        }
        const o = typeof cell === "string" ? (cell === "" ? {} : { text: cell }) : cell;
        if (o.text !== undefined)
          problems.push(`${at}: holds the text "${o.text}"; ${ask} reads things`);
        if (o.ask === true || (isObj(o.thing) && "ask" in o.thing))
          problems.push(`${at}: holds a "?", which would show the answer`);
      });
    });
  if (ask === "at-cell") {
    int(q.row, "question.row", problems, 1, scene?.cells.length ?? 10);
    int(q.col, "question.col", problems, 1, scene?.cells[0]?.length ?? 10);
    return;
  }
  if (ask === "at-crossing") {
    const row = named(q.row, "question.row", scene, problems);
    const column = named(q.column, "question.column", scene, problems);
    if (row && column && row[0] === column[0] && row[1] === column[1])
      problems.push("question.column: is the thing of question.row; name another");
    return;
  }
  if (ask === "between") {
    const of = list(q.of, "question.of", problems, 2, 2);
    const ends = of.map((t, i) => named(t, `question.of[${i}]`, scene, problems));
    flagOf(q.count, "question.count", problems);
    const [a, b] = ends;
    if (!a || !b) return;
    if (a[0] === b[0] && a[1] === b[1])
      problems.push("question.of[1]: is the thing of question.of[0]; name another");
    else if (a[0] !== b[0] && a[1] !== b[1])
      problems.push(
        `question.of: ${wordOf(of[0] as Thing)} and ${wordOf(of[1] as Thing)} stand in no one row or column`,
      );
    return;
  }
  const from = named(q.of, "question.of", scene, problems);
  if (ask === "two-steps") {
    const path = list(q.steps, "question.steps", problems, 2, 3);
    let at = from;
    path.forEach((way, i) => {
      const before = problems.length;
      const w = oneOf(way, ways, `question.steps[${i}]`, problems);
      if (problems.length > before || !at || !scene) {
        at = undefined;
        return;
      }
      at = go(at, w);
      if (!inside(scene, at)) {
        problems.push(`question.steps[${i}]: goes off the board`);
        at = undefined;
      }
    });
    if (at && from && at[0] === from[0] && at[1] === from[1])
      problems.push("question.steps: come back to where they start, which names the answer");
    return;
  }
  const before = problems.length;
  const side = oneOf(q.side, ways, "question.side", problems);
  if (ask !== "next-to" || problems.length > before || !from || !scene) return;
  if (!inside(scene, go(from, side)))
    problems.push(
      `question.side: no cell stands ${wayWords[side]} ${article(wordOf(q.of as Thing))}, which is at the edge of the board`,
    );
}

/** piecesOf labels each cell of the board with the piece it falls into when cut along the walls. */
function piecesOf(scene: GridScene): Map<string, number> {
  const walls = scene.walls;
  const listed = new Set(
    walls === "all" || !walls ? [] : walls.map((w) => edgeKey(w.cell, w.side)),
  );
  const cut = (key: string) => walls === "all" || listed.has(key);
  const key = (at: At) => `${at[0]},${at[1]}`;
  const out = new Map<string, number>();
  let piece = 0;
  scene.cells.forEach((row, r) => {
    row.forEach((cell, c) => {
      const start: At = [r + 1, c + 1];
      if (cell === null || out.has(key(start))) return;
      out.set(key(start), piece);
      const todo = [start];
      for (let i = 0; i < todo.length; i++) {
        const here = todo[i]!;
        for (const side of sides) {
          const next: At = [here[0] + steps[side][0], here[1] + steps[side][1]];
          if (!inside(scene, next) || cellAt(scene, next) === null) continue;
          if (cut(edgeKey(here, side)) || out.has(key(next))) continue;
          out.set(key(next), piece);
          todo.push(next);
        }
      }
      piece++;
    });
  });
  return out;
}

/** checkSheet refuses a sheet that holds something, a gap in a cut, or a cut that parts nothing. */
function checkSheet(ask: Ask, scene: GridScene, problems: Problems): void {
  scene.cells.forEach((row, r) => {
    row.forEach((cell, c) => {
      if (cell === null || cell === "") return;
      const o = typeof cell === "string" ? { text: cell } : cell;
      const what =
        o.text !== undefined
          ? `the text "${o.text}"`
          : o.ask === true || (isObj(o.thing) && "ask" in o.thing)
            ? 'a "?"'
            : o.thing !== undefined
              ? article(wordOf(o.thing))
              : undefined;
      if (what)
        problems.push(`cells[${r}][${c}]: holds ${what}; ${ask} reads an empty sheet and its cuts`);
    });
  });
  if (scene.doors !== undefined)
    problems.push(`doors: ${ask} reads cuts from edge to edge, and a door is a gap in one`);
  if (scene.walls === undefined || scene.walls === "all") return;
  const pieces = piecesOf(scene);
  const key = (at: At) => `${at[0]},${at[1]}`;
  scene.walls.forEach((w, i) => {
    const next: At = [w.cell[0] + steps[w.side][0], w.cell[1] + steps[w.side][1]];
    if (!inside(scene, next) || cellAt(scene, next) === null)
      problems.push(`walls[${i}]: lies on the edge of the sheet, and cuts nothing`);
    else if (pieces.get(key(w.cell)) === pieces.get(key(next)))
      problems.push(
        `walls[${i}]: the sheet holds together across it; a cut runs on until it parts the sheet`,
      );
  });
}

/** The extras a sheet to cut may not carry, which the cut or its pieces would have to read. */
const sheetExtras = [
  "doors",
  "path",
  "rowLabels",
  "colLabels",
  "rightLabels",
  "bottomLabels",
] as const;

/** checkRightCut reads a sheet with no cut and the cuts its picture options draw. */
function checkRightCut(
  q: Obj,
  scene: GridScene,
  offered: Offered | undefined,
  problems: Problems,
): void {
  if (q.k !== undefined) int(q.k, "question.k", problems, 2, 9);
  flagOf(q.flip, "question.flip", problems);
  if (scene.walls !== undefined)
    problems.push("walls: the sheet is drawn uncut; each picture option draws its cut");
  for (const extra of sheetExtras)
    if (scene[extra] !== undefined) problems.push(`${extra}: right-cut reads an empty sheet`);
  checkSheet("right-cut", scene, problems);
  scene.cells.forEach((row, r) => {
    row.forEach((cell, c) => {
      if (cell === null && !reachesEdge(scene, [r + 1, c + 1]))
        problems.push(
          `cells[${r}][${c}]: a hole inside the sheet; a place left out reaches its edge`,
        );
    });
  });
  const cells = JSON.stringify(scene.cells);
  const choices = choicesOf<GridScene>(
    offered,
    "right-cut",
    "grid",
    (o, path, problems) => {
      if (JSON.stringify(o.cells) !== cells)
        problems.push(`${path}.cells: a picture option cuts the cells of the sheet`);
      else if (o.walls === undefined || o.walls === "all")
        problems.push(`${path}.walls: a picture option draws its cut as walls`);
      else {
        const own: Problems = [];
        checkSheet("right-cut", o, own);
        for (const extra of sheetExtras)
          if (o[extra] !== undefined) own.push(`${extra}: a cut is its walls alone`);
        for (const p of own) problems.push(`${path}.${p}`);
      }
    },
    problems,
  );
  if (problems.length > 0) return;
  alike(choices, wallsKey, problems);
}

/** reachesEdge tells whether a place left out joins the edge through places left out. */
function reachesEdge(scene: GridScene, start: At): boolean {
  const key = (at: At) => `${at[0]},${at[1]}`;
  const seen = new Set([key(start)]);
  const todo = [start];
  for (let i = 0; i < todo.length; i++) {
    const here = todo[i]!;
    for (const side of sides) {
      const next: At = [here[0] + steps[side][0], here[1] + steps[side][1]];
      if (!inside(scene, next)) return true;
      if (cellAt(scene, next) !== null || seen.has(key(next))) continue;
      seen.add(key(next));
      todo.push(next);
    }
  }
  return false;
}

/** wallsKey names a cut by the lines its walls lie on, whatever their order. */
const wallsKey = (o: GridScene): string =>
  (o.walls === "all" || !o.walls ? [] : o.walls.map((w) => edgeKey(w.cell, w.side)))
    .sort(byCodeUnits)
    .join(" ");

/** piecesShapes gives each piece of a cut sheet as its quarters, four to a cell. */
function piecesShapes(scene: GridScene): Shape[] {
  const out: Shape[] = [];
  for (const [at, piece] of piecesOf(scene)) {
    const [r, c] = at.split(",").map(Number) as [number, number];
    out[piece] ??= [];
    for (let k = 0; k < 4; k++) out[piece]!.push([r, c, k]);
  }
  return out;
}

function solveRightCut(
  scene: GridScene,
  question: Extract<GridQuestion, { ask: "right-cut" }>,
  offered: Offered | undefined,
): Proof {
  const choices = (offered?.choices ?? []) as GridScene[];
  const right = (o: GridScene) => {
    const pieces = piecesShapes(o);
    return (
      pieces.length >= 2 &&
      (question.k === undefined || pieces.length === question.k) &&
      pieces.every((p) => sameShape(p, pieces[0]!, question.flip === true))
    );
  };
  return pick(
    choices,
    "right",
    (o) => (right(o) ? "right" : "wrong"),
    readsOf(scene),
    "the sheet cut into pieces of one shape",
  );
}

function solvePlaces(scene: GridScene, question: GridQuestion): Proof {
  const reads = ["cells"];
  const where = (t: Thing) => placesOf(scene, t)[0]!;
  const thingAt = (at: At, what: string): Proof => {
    const t = thingOf(cellAt(scene, at));
    return t === undefined ? unsolved(`${what} is empty`, reads) : solved({ thing: t }, reads);
  };
  switch (question.ask) {
    case "next-to":
      return thingAt(
        go(where(question.of), question.side),
        `the cell ${wayWords[question.side]} ${article(wordOf(question.of))}`,
      );
    case "two-steps":
      return thingAt(
        question.steps.reduce((at, way) => go(at, way), where(question.of)),
        "the cell at the end of the steps",
      );
    case "at-cell":
      return thingAt(
        [question.row, question.col],
        `the cell at row ${question.row}, column ${question.col}`,
      );
    case "at-crossing":
      return thingAt(
        [where(question.row)[0], where(question.column)[1]],
        "the cell where the row and the column meet",
      );
    case "how-many-beside": {
      let at = go(where(question.of), question.side);
      let count = 0;
      for (; inside(scene, at); at = go(at, question.side))
        if (thingOf(cellAt(scene, at)) !== undefined) count++;
      return solved({ number: count }, reads);
    }
    default: {
      const q = question as Extract<GridQuestion, { ask: "between" }>;
      const [a, b] = [where(q.of[0]), where(q.of[1])];
      const way: Way =
        a[0] === b[0] ? (b[1] > a[1] ? "right" : "left") : b[0] > a[0] ? "down" : "up";
      const found: Thing[] = [];
      for (let at = go(a, way); at[0] !== b[0] || at[1] !== b[1]; at = go(at, way)) {
        const t = thingOf(cellAt(scene, at));
        if (t !== undefined) found.push(t);
      }
      if (q.count === true) return solved({ number: found.length }, reads);
      if (found.length === 1) return solved({ thing: found[0]! }, reads);
      if (found.length === 0)
        return unsolved(
          `nothing stands between ${article(wordOf(q.of[0]))} and ${article(wordOf(q.of[1]))}`,
          reads,
        );
      return unsolved(
        `${found.length} things stand between them`,
        reads,
        found.map((thing) => ({ thing })),
      );
    }
  }
}

function solveCuts(scene: GridScene, ask: "pieces-after-cuts" | "largest-piece"): Proof {
  const reads = ["cells", ...(scene.walls === undefined ? [] : ["walls"])];
  const sizes: number[] = [];
  for (const piece of piecesOf(scene).values()) sizes[piece] = (sizes[piece] ?? 0) + 1;
  return solved({ number: ask === "pieces-after-cuts" ? sizes.length : Math.max(...sizes) }, reads);
}

/** readsOf names every cell that holds a thing or is left out, and the walls and the doors. */
function readsOf(scene: GridScene): string[] {
  const cells = scene.cells.flatMap((row, r) =>
    row.flatMap((cell, c) =>
      cell === null || thingOf(cell) !== undefined ? [`cells[${r}][${c}]`] : [],
    ),
  );
  return [
    ...cells,
    ...(scene.walls === undefined ? [] : ["walls"]),
    ...(scene.doors === undefined ? [] : ["doors"]),
  ];
}

function solve(
  scene: GridScene | undefined,
  question: GridQuestion,
  givens: GridGivens | undefined,
  offered?: Offered,
): Proof {
  if (question.ask === "how-many-fillings") return solveFillings(scene, givens as FillingsGivens);
  if (!scene) return noScene;
  if (question.ask === "from-windows")
    return solveFromWindows(scene, question, (givens ?? {}) as FromWindowsGivens);
  if (question.ask === "one-from-each")
    return solveOneFromEach(scene, question, givens as OneFromEachGivens | undefined);
  if (question.ask === "odd-neighbours")
    return solveOddNeighbours(scene, question, givens as OddNeighboursGivens);
  if (question.ask === "by-marks" || question.ask === "same-marks")
    return solveMarks(scene, question);
  if (question.ask === "right-cut") return solveRightCut(scene, question, offered);
  if (cuts(question.ask)) return solveCuts(scene, question.ask);
  if (!walks(question.ask)) return solvePlaces(scene, question);
  return solveWalk(scene, question, givens as WalkGivens);
}

function solveWalk(scene: GridScene, question: GridQuestion, givens: WalkGivens): Proof {
  const reads = readsOf(scene);
  const start = placesOf(scene, givens.walker)[0]!;
  const dist = distances(scene, start);
  const key = (at: At) => `${at[0]},${at[1]}`;
  if (question.ask === "fewest-steps") {
    const stops = [givens.walker, ...(givens.via === undefined ? [] : [givens.via]), givens.goal!];
    let total = 0;
    for (const [i, to] of stops.slice(1).entries()) {
      const from = stops[i]!;
      const leg = i === 0 ? dist : distances(scene, placesOf(scene, from)[0]!);
      const d = leg.get(key(placesOf(scene, to)[0]!));
      if (d === undefined)
        return unsolved(`no way leads from ${wordOf(from)} to ${wordOf(to)}`, reads);
      total += d;
    }
    return solved({ number: total }, reads);
  }
  const reached: Thing[] = [];
  for (const t of targetsOf(scene, givens.walker))
    if (dist.has(key(t.at)) && !reached.some((r) => sameThing(r, t.thing))) reached.push(t.thing);
  if (reached.length === 1) return solved({ thing: reached[0]! }, reads);
  if (reached.length === 0)
    return unsolved(`${wordOf(givens.walker)} reaches none of the things on the board`, reads);
  return unsolved(
    `${wordOf(givens.walker)} reaches ${reached.map((t) => article(wordOf(t))).join(" and ")}`,
    reads,
  );
}

/**
 * The facts of a grid are its cells that hold a text, a thing or a "?", or
 * are left out of the board; its walls, its doors and its path; and the
 * labels beside its rows and columns on the right and below, such as sums.
 */
function facts(scene: GridScene): string[] {
  const cells = scene.cells.flatMap((row, r) =>
    row.flatMap((cell, c) => {
      const fact =
        cell === null ||
        (typeof cell === "string"
          ? cell !== ""
          : cell.text !== undefined || cell.thing !== undefined || cell.ask === true);
      return fact ? [`cells[${r}][${c}]`] : [];
    }),
  );
  const listed = (member: "walls" | "doors") => {
    const value = scene[member];
    if (value === undefined) return [];
    return value === "all" ? [member] : value.map((_, i) => `${member}[${i}]`);
  };
  return [
    ...cells,
    ...listed("walls"),
    ...listed("doors"),
    ...(scene.path ? ["path"] : []),
    ...(scene.rightLabels ? ["rightLabels"] : []),
    ...(scene.bottomLabels ? ["bottomLabels"] : []),
  ];
}

/**
 * gridSolver walks a maze or a board of squares, finds places on a board of
 * things, counts the pieces of a cut sheet and reads tables of numbers and of
 * marks: the questions of GridQuestion.
 */
export const gridSolver: Solver<GridScene, GridQuestion, GridGivens | undefined> = {
  name: "grid",
  kinds: ["grid"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
