import { type CountfigScene, countShapes } from "../kinds/countfig.ts";
import { type MatchsticksScene, placesOf, type Stick, shapes } from "../kinds/matchsticks.ts";
import { int, isObj, only, type Problems } from "../read.ts";
import {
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
 * The questions about matches laid on a table.
 *
 * - `how-many-matches`: how many matches the picture shows, a number: every
 *   match of every digit and sign of a text, or every stick of a grid but the
 *   empty places; or, with the givens' length, `{"length": 5}`, how many a
 *   row of that many squares side by side takes, when the picture is a
 *   shorter row of squares: 3 for each square and 1 more.
 * - `count-squares`: how many squares of a square grid are whole, a number:
 *   counted as countfig counts the squares of a figure, small and big, along
 *   the matches that lie there; an empty place is no match. It takes no
 *   givens.
 * - `move-one`: which of the task's options, each a number, `{"number": 9}`,
 *   or a text, `{"text": "5 + 2 = 7"}`, one match of a text moved to an
 *   empty place reaches: a digit or a number for a text of digits, a true
 *   sum, a text, for a text with "=". Every match of every symbol is
 *   tried in every empty place of every symbol, signs too, and a symbol that
 *   is then no digit or sign makes no text; a move adds no symbol. The
 *   answer is the one offered option reached, the offered value itself, and
 *   it is proved only when a match moved within one number reaches it: a
 *   move between two numbers, or between a number and a sign, proves none.
 *   An option is read without its spaces, "−" as "-".
 *
 * A coloured match or an empty place marked on a text is a fact no question
 * reads: the picture never shows which match moves.
 */
export type MatchsticksQuestion = { ask: "how-many-matches" | "count-squares" | "move-one" };

/** The givens of matches: the length of the longer row. */
export type MatchsticksGivens = { length?: number };

const members = {
  "how-many-matches": [],
  "count-squares": [],
  "move-one": [],
} as const;

const symbolsOf = (scene: MatchsticksScene) =>
  [...(scene.text ?? "")].map((c) => (c === "−" ? "-" : c));
const isDigit = (c: string) => /[0-9]/.test(c);
const key = (places: readonly string[]) => [...places].sort((a, b) => a.localeCompare(b)).join(" ");

/** symbolOf names the symbol the matches at places make, where a symbol of that sort once was. */
function symbolOf(was: string, places: readonly string[]): string | undefined {
  const k = key(places);
  return Object.keys(shapes).find(
    (c) => isDigit(c) === isDigit(was) && (c === "=") === (was === "=") && key(shapes[c]!) === k,
  );
}

/** numbersOf gives each symbol of a text the number it is a digit of, by the order of the numbers. */
function numbersOf(symbols: readonly string[]): (number | undefined)[] {
  let n = -1;
  return symbols.map((c, i) => {
    if (!isDigit(c)) return undefined;
    if (i === 0 || !isDigit(symbols[i - 1]!)) n++;
    return n;
  });
}

const plain = (t: string) => t.replace(/ /g, "").replace(/−/g, "-");

/** reached lists every text one match moved makes, each with whether a move within a number makes it. */
function reached(symbols: readonly string[]): Map<string, boolean> {
  const out = new Map<string, boolean>();
  const numbers = numbersOf(symbols);
  const has = symbols.map((c) => shapes[c] ?? []);
  symbols.forEach((_, i) => {
    for (const p of has[i]!)
      symbols.forEach((to, j) => {
        if (!(to in shapes)) return;
        for (const q of placesOf(to)) {
          if (has[j]!.includes(q)) continue;
          const next = has.map((s) => [...s]);
          next[i] = next[i]!.filter((x) => x !== p);
          next[j]!.push(q);
          const made = symbols.map((c, k) => (c === " " ? " " : symbolOf(c, next[k]!)));
          if (made.some((c) => c === undefined)) continue;
          const words = plain(made.join(""));
          const within = numbers[i] !== undefined && numbers[i] === numbers[j];
          out.set(words, (out.get(words) ?? false) || within);
        }
      });
  });
  return out;
}

/** trueSum tells whether a text of numbers, + and − is a true equality. */
function trueSum(t: string): boolean {
  const sides = plain(t).split("=");
  if (sides.length < 2 || sides.some((s) => !/^[0-9]+([+-][0-9]+)*$/.test(s))) return false;
  const value = (s: string) =>
    (s.match(/[+-]?[0-9]+/g) ?? []).reduce((sum, term) => sum + Number(term), 0);
  return sides.every((s) => value(s) === value(sides[0]!));
}

const sticksOf = (scene: MatchsticksScene) =>
  (scene.sticks ?? []).map((v, i) => {
    const s = Array.isArray(v) ? { at: v as Stick } : v;
    return { at: s.at, ghost: s.mark === "ghost", path: `sticks[${i}]` };
  });

/** rowOf is how many squares the matches make side by side in a row, if they make one and nothing else. */
function rowOf(scene: MatchsticksScene): number | undefined {
  const sticks = sticksOf(scene);
  if (sticks.some((s) => s.ghost) || (scene.grid ?? "square") !== "square") return undefined;
  const xs = sticks.flatMap((s) => [s.at[0], s.at[2]]);
  const ys = sticks.flatMap((s) => [s.at[1], s.at[3]]);
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
  const [w, h] = [Math.max(...xs) - x0, Math.max(...ys) - y0];
  const k = Math.max(w, h);
  // A row of k squares has 3k + 1 places for a match, so 3k + 1 matches in its box fill them all.
  return Math.min(w, h) === 1 && sticks.length === 3 * k + 1 ? k : undefined;
}

/** figureOf is the figure of the matches of a square grid that lie there, as countfig reads one. */
function figureOf(scene: MatchsticksScene): CountfigScene {
  const names = new Map<string, string>();
  const name = (x: number, y: number) => {
    const k = `${x},${y}`;
    if (!names.has(k)) names.set(k, `P${names.size}`);
    return names.get(k)!;
  };
  const segments = sticksOf(scene)
    .filter((s) => !s.ghost)
    .map((s) => [name(s.at[0], s.at[1]), name(s.at[2], s.at[3])] as [string, string]);
  const points = [...names].map(([k, n]) => ({
    name: n,
    at: k.split(",").map(Number) as [number, number],
  }));
  return { kind: "countfig", points, segments };
}

/** said is an option of move-one as the text it names, its spaces left out. */
const said = (o: Value) => ("number" in o ? String(o.number) : plain((o as { text: string }).text));

function checkOptions(offered: Offered | undefined, sum: boolean, problems: Problems): void {
  const options = offered?.options ?? [];
  if (options.length === 0)
    problems.push("options: move-one asks which option one match moved reaches; offer them");
  const seen = new Map<string, number>();
  options.forEach((o, i) => {
    const path = `options[${i}]`;
    if (!("number" in o) && !("text" in o)) {
      problems.push(`${path}: move-one offers a number or a text`);
      return;
    }
    if ("number" in o && (!Number.isInteger(o.number) || o.number < 0))
      problems.push(`${path}.number: must be a whole number, as a text of digits shows`);
    if ("number" in o && sum)
      problems.push(`${path}: a sum's options are texts, as {"text": "5 + 2 = 7"}`);
    const other = seen.get(said(o));
    if (other !== undefined) problems.push(`${path}: is the same as options[${other}]`);
    seen.set(said(o), i);
  });
}

function check(
  question: unknown,
  givens: unknown,
  scene: MatchsticksScene | undefined,
  offered?: Offered,
): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (givens !== undefined && !isObj(givens)) {
    problems.push("givens: must be an object");
    return problems;
  }
  const g = isObj(givens) ? givens : {};
  if (!read) return problems;
  const { ask } = read;
  only(g, ask === "how-many-matches" ? ["length"] : [], "givens", problems, `the givens of ${ask}`);
  if (!scene) {
    sceneless(ask, "a scene of matchsticks", problems);
    return problems;
  }
  const grid = scene.text === undefined;
  if (ask === "how-many-matches") {
    if (g.length === undefined) return problems;
    const before = problems.length;
    const length = int(g.length, "givens.length", problems, 2, 20);
    if (problems.length > before) return problems;
    const k = grid ? rowOf(scene) : undefined;
    if (k === undefined)
      problems.push(
        "givens.length: a longer row is counted from a row of squares side by side, and the picture is none",
      );
    else if (length <= k)
      problems.push(`givens.length: the row drawn has ${k} squares already; ask a longer one`);
    return problems;
  }
  if (ask === "count-squares") {
    if (!grid || (scene.grid ?? "square") !== "square")
      problems.push("question.ask: count-squares counts the squares of sticks on a square grid");
    return problems;
  }
  if (grid) problems.push("question.ask: move-one moves a match of a text of digits");
  else checkOptions(offered, symbolsOf(scene).includes("="), problems);
  return problems;
}

function solve(
  scene: MatchsticksScene | undefined,
  question: MatchsticksQuestion,
  givens: MatchsticksGivens = {},
  offered?: Offered,
): Proof {
  if (!scene) return noScene;
  const sticks = sticksOf(scene);
  if (question.ask === "how-many-matches") {
    if (scene.text !== undefined) {
      const total = symbolsOf(scene).reduce((sum, c) => sum + (shapes[c]?.length ?? 0), 0);
      return solved({ number: total }, ["text"]);
    }
    const lying = sticks.filter((s) => !s.ghost);
    const reads = lying.map((s) => s.path);
    if (givens.length !== undefined) return solved({ number: 3 * givens.length + 1 }, reads);
    return solved({ number: lying.length }, reads);
  }
  if (question.ask === "count-squares")
    return solved(
      { number: countShapes(figureOf(scene)).squares },
      sticks.map((s) => s.path),
    );
  const symbols = symbolsOf(scene);
  const sum = symbols.includes("=");
  const made = reached(symbols);
  const options = (offered?.options ?? []).filter((o): o is Value => !("undecided" in o));
  const hits = options.filter((o) => {
    const t = said(o);
    return made.has(t) && (!sum || trueSum(t));
  });
  if (hits.length === 1) {
    if (made.get(said(hits[0]!))) return solved(hits[0]!, ["text"]);
    return unsolved(
      "only a match moved between two numbers, or between a number and a sign, reaches it",
      ["text"],
    );
  }
  return unsolved(
    hits.length === 0
      ? `no option offered is reached by moving one match${sum ? " to a true sum" : ""}`
      : "more than one option offered is reached by moving one match",
    ["text"],
    hits,
  );
}

/** The facts of matches: a text and its marks, or each stick of a grid. */
function facts(scene: MatchsticksScene): string[] {
  if (scene.text !== undefined)
    return ["text", ...(scene.marks ?? []).map((_, i) => `marks[${i}]`)];
  return sticksOf(scene).map((s) => s.path);
}

/** matchsticksSolver counts and moves matches: the questions of MatchsticksQuestion. */
export const matchsticksSolver: Solver<MatchsticksScene, MatchsticksQuestion, MatchsticksGivens> = {
  name: "matchsticks",
  kinds: ["matchsticks"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
