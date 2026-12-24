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
import { askOf, flagOf, sceneless } from "./question.ts";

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
 *   With `across` true, for a text with "=" alone, a match moved from any
 *   digit or sign to any other is proved too, a + left as − and a − made +
 *   among them; the = keeps its two matches. The answer is the one option
 *   that is reached and true. An option reached that is false, "13 − 7 = 9",
 *   is a wrong one and no reason to refuse. There is no proof when no option,
 *   or two or more, are reached and true, or when a move also makes a true
 *   sum that is no option, one with a number written 07 among them. A text or
 *   an option with such a number is refused.
 * - `fewest-taken`: the fewest matches to take away so that exactly so many
 *   whole squares are left as the givens say, `{"left": 2}`, 0 or more, a
 *   number. Squares of all sizes count, as count-squares counts them, and a
 *   match left that is a side of no square does not matter. It reads every
 *   match of a square grid of at most 24, and tries every set of 1, then of
 *   2, up to 5; when 5 are not enough there is no proof. An empty place in
 *   the picture is refused, and so is a `left` that is not fewer than the
 *   squares there are.
 *
 * A coloured match or an empty place marked on a text is a fact no question
 * reads: the picture never shows which match moves.
 */
export type MatchsticksQuestion =
  | { ask: "how-many-matches" }
  | { ask: "count-squares" }
  | { ask: "fewest-taken" }
  | { ask: "move-one"; across?: boolean };

/** The givens of matches: the length of the longer row, and the squares to be left. */
export type MatchsticksGivens = { length?: number; left?: number };

const members = {
  "how-many-matches": [],
  "count-squares": [],
  "move-one": ["across"],
  "fewest-taken": [],
} as const;

/** The givens each question may take. */
const givensOf: Record<keyof typeof members, readonly string[]> = {
  "how-many-matches": ["length"],
  "count-squares": [],
  "move-one": [],
  "fewest-taken": ["left"],
};

/** The most matches fewest-taken reads, and the most it takes away. */
const mostRead = 24;
const mostTaken = 5;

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

/**
 * squaresOf lists the whole squares of a square grid's matches, each as the matches of its sides,
 * a bit for each in the order of the scene. They are the squares countfig counts, but it gives how
 * many there are alone, and counting them anew for every set of matches taken would be too slow.
 */
function squaresOf(sticks: readonly { at: Stick }[]): number[] {
  const key = (x1: number, y1: number, x2: number, y2: number) =>
    `${Math.min(x1, x2)},${Math.min(y1, y2)},${x1 === x2 ? "down" : "across"}`;
  const bits = new Map(sticks.map((s, i) => [key(...s.at), 1 << i]));
  const xs = sticks.flatMap((s) => [s.at[0], s.at[2]]);
  const ys = sticks.flatMap((s) => [s.at[1], s.at[3]]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const out: number[] = [];
  for (let size = 1; size <= Math.min(x1 - x0, y1 - y0); size++)
    for (let y = y0; y + size <= y1; y++)
      for (let x = x0; x + size <= x1; x++) {
        const sides = Array.from({ length: size }, (_, k) => [
          bits.get(`${x + k},${y},across`),
          bits.get(`${x + k},${y + size},across`),
          bits.get(`${x},${y + k},down`),
          bits.get(`${x + size},${y + k},down`),
        ]).flat();
        if (!sides.includes(undefined)) out.push(sides.reduce<number>((m, b) => m | b!, 0));
      }
  return out;
}

/** fewestTaken is the fewest matches, at most mostTaken, that leave exactly so many squares whole. */
function fewestTaken(count: number, squares: readonly number[], left: number): number | undefined {
  const whole = (taken: number) => squares.filter((s) => (s & taken) === 0).length;
  const take = (more: number, from: number, taken: number): boolean => {
    if (more === 0) return whole(taken) === left;
    for (let i = from; i + more <= count; i++)
      if (take(more - 1, i + 1, taken | (1 << i))) return true;
    return false;
  };
  for (let n = 1; n <= mostTaken; n++) if (take(n, 0, 0)) return n;
  return undefined;
}

/** padded finds a number of a text written with a 0 before it, as 07. */
const padded = (t: string) => /(?<![0-9])0[0-9]+/.exec(plain(t))?.[0];

/** checkAcross holds the text and the options of a move across the signs to a sum of plain numbers. */
function checkAcross(
  scene: MatchsticksScene,
  offered: Offered | undefined,
  problems: Problems,
): void {
  const refuse = (t: string, path: string) => {
    const bad = padded(t);
    if (bad) problems.push(`${path}: writes the number ${bad}, with a 0 before it`);
  };
  if (!symbolsOf(scene).includes("="))
    problems.push('question.across: is for a sum, a text with "="');
  refuse(scene.text ?? "", "text");
  (offered?.options ?? []).forEach((o, i) => {
    if ("text" in o) refuse(o.text, `options[${i}]`);
  });
}

/** checkTaken holds fewest-taken to a square grid of whole matches and to fewer squares than it has. */
function checkTaken(scene: MatchsticksScene, left: unknown, problems: Problems): void {
  const sticks = sticksOf(scene);
  if (scene.text !== undefined || (scene.grid ?? "square") !== "square") {
    problems.push("question.ask: fewest-taken counts the squares of sticks on a square grid");
    return;
  }
  for (const s of sticks)
    if (s.ghost) problems.push(`${s.path}: is an empty place; fewest-taken takes matches that lie`);
  if (sticks.length > mostRead)
    problems.push(`sticks: fewest-taken reads at most ${mostRead} matches, not ${sticks.length}`);
  if (left === undefined) {
    problems.push('givens.left: say how many squares are to be left, as {"left": 2}');
    return;
  }
  int(left, "givens.left", problems, 0, 100);
  if (problems.length > 0) return;
  const squares = squaresOf(sticks).length;
  if ((left as number) >= squares)
    problems.push(`givens.left: the picture has ${squares} squares; ask for fewer to be left`);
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
  only(g, givensOf[ask], "givens", problems, `the givens of ${ask}`);
  flagOf(read.q.across, "question.across", problems);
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
  if (ask === "fewest-taken") {
    checkTaken(scene, g.left, problems);
    return problems;
  }
  if (grid) problems.push("question.ask: move-one moves a match of a text of digits");
  else {
    checkOptions(offered, symbolsOf(scene).includes("="), problems);
    if (read.q.across === true) checkAcross(scene, offered, problems);
  }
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
  if (question.ask === "fewest-taken") {
    const reads = sticks.map((s) => s.path);
    const n = fewestTaken(sticks.length, squaresOf(sticks), givens.left!);
    if (n !== undefined) return solved({ number: n }, reads);
    return unsolved(`${mostTaken} matches taken away never leave ${givens.left} squares`, reads);
  }
  const across = question.across === true;
  const symbols = symbolsOf(scene);
  const sum = symbols.includes("=");
  const made = reached(symbols);
  const options = (offered?.options ?? []).filter((o): o is Value => !("undecided" in o));
  const hits = options.filter((o) => {
    const t = said(o);
    return made.has(t) && (!sum || trueSum(t));
  });
  if (hits.length === 1) {
    const other = across && [...made.keys()].find((t) => trueSum(t) && t !== said(hits[0]!));
    if (other) return unsolved(`one match moved also makes ${other}, which is no option`, ["text"]);
    if (across || made.get(said(hits[0]!))) return solved(hits[0]!, ["text"]);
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
