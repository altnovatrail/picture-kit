import { type CountfigScene, countShapes } from "../kinds/countfig.ts";
import { type MatchsticksScene, placesOf, type Stick, shapes } from "../kinds/matchsticks.ts";
import { int, isObj, type Obj, only, type Problems } from "../read.ts";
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
 *   With `moves` 2 beside `across`, left out for one, exactly two matches
 *   leave their places and lie in two others, all four places different, in
 *   any digits and signs; the = keeps its two, and no symbol comes or goes.
 *   The answer and what is not proved are as with one match, and there is no
 *   proof too when one match alone makes the text true. A text that is true
 *   already is refused.
 * - `largest-by-moving`: the largest number that `moves` matches moved at
 *   once, 1 or 2 and always given, make of a text of 2 to 4 digits, a
 *   number; with `least` true, the smallest. Exactly so many matches leave
 *   their places and lie in as many others, there stay as many digits, and
 *   a number with a 0 in front does not count. It takes no givens. There is
 *   no proof when no number is reached, or when fewer matches moved, or
 *   none, make a number as large — with `least`, as small. A sign or a space
 *   in the text and a 0 in front of it are refused.
 * - `fewest-taken`: the fewest matches to take away so that exactly so many
 *   whole squares are left as the givens say, `{"left": 2}`, 0 or more, a
 *   number. Squares of all sizes count, as count-squares counts them, and a
 *   match left that is a side of no square does not matter. It reads every
 *   match of a square grid of at most 24, and tries every set of 1, then of
 *   2, up to 5; when 5 are not enough there is no proof. An empty place in
 *   the picture is refused, and so is a `left` that is not fewer than the
 *   squares there are.
 * - `fewest-laid`: the fewest matches that lay so many small squares, each
 *   side one match, a number: 2 for each square, and the least whole number
 *   not under twice the square root of how many. The givens name how many,
 *   `{"squares": 9}`, 2 to 20, or, left out, they are as many as the picture
 *   has. It reads every match of a square grid, a figure of whole small
 *   squares joined by their sides. Refused are an empty place, a match that
 *   is a side of no small square, squares that hold together by a corner or
 *   not at all, and a figure of so many squares as are asked that has the
 *   fewest matches already, for it would show the answer.
 *
 * A coloured match or an empty place marked on a text is a fact no question
 * reads: the picture never shows which match moves.
 */
export type MatchsticksQuestion =
  | { ask: "how-many-matches" }
  | { ask: "count-squares" }
  | { ask: "fewest-taken" }
  | { ask: "move-one"; across?: boolean; moves?: 2 }
  | { ask: "largest-by-moving"; moves: 1 | 2; least?: boolean }
  | { ask: "fewest-laid" };

/** The givens of matches: the length of the longer row, the squares to be left, and those to be laid. */
export type MatchsticksGivens = { length?: number; left?: number; squares?: number };

const members = {
  "how-many-matches": [],
  "count-squares": [],
  "move-one": ["across", "moves"],
  "fewest-taken": [],
  "largest-by-moving": ["moves", "least"],
  "fewest-laid": [],
} as const;

/** The givens each question may take. */
const givensOf: Record<keyof typeof members, readonly string[]> = {
  "how-many-matches": ["length"],
  "count-squares": [],
  "move-one": [],
  "fewest-taken": ["left"],
  "largest-by-moving": [],
  "fewest-laid": ["squares"],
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

/**
 * madeBy lists every text that exactly so many matches moved at once make: so many leave their
 * places and as many lie in others, all the places different, whatever symbols they stand in. A
 * digit becomes a digit and a sign + or −, and the = keeps its two.
 */
function madeBy(symbols: readonly string[], moves: number): Set<string> {
  const out = new Set<string>();
  const become = (c: string) => {
    if (isDigit(c)) return Object.keys(shapes).filter(isDigit);
    return c === "+" || c === "-" ? ["+", "-"] : [c];
  };
  /** Each symbol's next forms, with the matches that leave its places and the ones that come. */
  const next = symbols.map((c) =>
    become(c).map((to) => {
      const [had, has] = [shapes[c] ?? [], shapes[to] ?? []];
      return {
        to,
        leave: had.filter((p) => !has.includes(p)).length,
        come: has.filter((p) => !had.includes(p)).length,
      };
    }),
  );
  const walk = (i: number, made: string, leave: number, come: number): void => {
    if (leave > moves || come > moves) return;
    if (i === symbols.length) {
      if (leave === moves && come === moves) out.add(plain(made));
      return;
    }
    for (const f of next[i]!) walk(i + 1, made + f.to, leave + f.leave, come + f.come);
  };
  walk(0, "", 0, 0);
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

/** fewestLaid is the fewest matches that lay n small squares, each side one match. */
const fewestLaid = (n: number) => 2 * n + Math.ceil(Math.sqrt(4 * n));

/** smallSquares lists the small squares whose four sides lie there, each as the matches of its sides. */
function smallSquares(sticks: readonly { at: Stick }[]): number[][] {
  const side = (x1: number, y1: number, x2: number, y2: number) =>
    sticks.findIndex(
      ({ at: [a, b, c, d] }) =>
        (a === x1 && b === y1 && c === x2 && d === y2) ||
        (a === x2 && b === y2 && c === x1 && d === y1),
    );
  return sticks
    .flatMap(({ at: [x1, y1, x2, y2] }) => {
      if (y1 !== y2) return [];
      const x = Math.min(x1, x2);
      return [
        [
          side(x, y1, x + 1, y1),
          side(x, y1 + 1, x + 1, y1 + 1),
          side(x, y1, x, y1 + 1),
          side(x + 1, y1, x + 1, y1 + 1),
        ],
      ];
    })
    .filter((s) => !s.includes(-1));
}

/** joined tells whether squares hold together side to side, all of them. */
function joined(squares: readonly number[][]): boolean {
  const reached = new Set([0]);
  for (const i of reached)
    squares.forEach((s, j) => {
      if (s.some((side) => squares[i]!.includes(side))) reached.add(j);
    });
  return reached.size === squares.length;
}

/** checkLaid holds fewest-laid to a joined figure of small squares with a match to spare. */
function checkLaid(scene: MatchsticksScene, given: unknown, problems: Problems): void {
  const sticks = sticksOf(scene);
  if (scene.text !== undefined || (scene.grid ?? "square") !== "square") {
    problems.push("question.ask: fewest-laid reads small squares of sticks on a square grid");
    return;
  }
  if (given !== undefined) int(given, "givens.squares", problems, 2, 20);
  for (const s of sticks)
    if (s.ghost) problems.push(`${s.path}: is an empty place; fewest-laid takes matches that lie`);
  if (problems.length > 0) return;
  const squares = smallSquares(sticks);
  const used = new Set(squares.flat());
  sticks.forEach((s, i) => {
    if (!used.has(i)) problems.push(`${s.path}: is a side of no small square; leave it out`);
  });
  if (problems.length > 0) return;
  if (!joined(squares))
    problems.push("sticks: the small squares do not all hold together side to side; join them");
  const n = squares.length;
  if (given === undefined && (n < 2 || n > 20))
    problems.push(`givens.squares: the picture has ${n}; say how many to lay, from 2 to 20`);
  else if ((given ?? n) === n && sticks.length === fewestLaid(n))
    problems.push(
      `sticks: the ${n} squares take ${sticks.length} matches, the fewest already, so the picture shows the answer; lay them in a longer figure`,
    );
}

/** checkMoved holds largest-by-moving to 1 or 2 matches moved in a number of 2 to 4 digits. */
function checkMoved(scene: MatchsticksScene, q: Obj, problems: Problems): void {
  int(q.moves, "question.moves", problems, 1, 2);
  flagOf(q.least, "question.least", problems);
  if (scene.text === undefined)
    problems.push("question.ask: largest-by-moving moves the matches of a text of digits");
  else if (!/^[1-9][0-9]{1,3}$/.test(scene.text))
    problems.push(
      "text: largest-by-moving reads a number of 2 to 4 digits, no sign or space in it and no 0 in front",
    );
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

/** checkMoves holds the two matches of move-one to a move across the signs of a sum not true yet. */
function checkMoves(scene: MatchsticksScene, q: Obj, problems: Problems): void {
  if (q.moves !== 2) problems.push("question.moves: must be 2, or left out for one match moved");
  if (q.across !== true)
    problems.push("question.moves: two matches move from any symbol to any; give across true too");
  if (trueSum(scene.text ?? "")) problems.push("text: is true before a match is moved");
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
  if (ask === "fewest-laid") {
    checkLaid(scene, g.squares, problems);
    return problems;
  }
  if (ask === "largest-by-moving") {
    checkMoved(scene, read.q, problems);
    return problems;
  }
  if (grid) problems.push("question.ask: move-one moves a match of a text of digits");
  else {
    checkOptions(offered, symbolsOf(scene).includes("="), problems);
    if (read.q.across === true) checkAcross(scene, offered, problems);
    if (read.q.moves !== undefined) checkMoves(scene, read.q, problems);
  }
  return problems;
}

/** solveSum picks the one option that so many matches moved across the signs make, and that is true. */
function solveSum(symbols: readonly string[], offered: Offered | undefined, moves: 1 | 2): Proof {
  const reads = ["text"];
  const count = moves === 1 ? "one match" : "two matches";
  const isTrue = (made: Set<string>) => [...made].filter((t) => trueSum(t));
  const made = isTrue(madeBy(symbols, moves));
  const options = (offered?.options ?? []).filter((o): o is Value => !("undecided" in o));
  const hits = options.filter((o) => made.includes(said(o)));
  if (hits.length !== 1)
    return unsolved(
      hits.length === 0
        ? `no option offered is reached by moving ${count} to a true sum`
        : `more than one option offered is reached by moving ${count}`,
      reads,
      hits,
    );
  const other = made.find((t) => t !== said(hits[0]!));
  if (other)
    return unsolved(
      `${count} moved also ${moves === 1 ? "makes" : "make"} ${other}, which is no option`,
      reads,
    );
  const sooner = moves === 2 ? isTrue(madeBy(symbols, 1))[0] : undefined;
  if (sooner) return unsolved(`one match moved alone makes ${sooner}, which is true`, reads);
  return solved(hits[0]!, reads);
}

/** solveMoved finds the largest number, or the smallest, that so many matches moved make. */
function solveMoved(text: string, moves: number, least: boolean): Proof {
  const reads = ["text"];
  const best = (k: number): number | undefined => {
    const made = [...madeBy([...text], k)].filter((t) => !t.startsWith("0")).map(Number);
    if (made.length === 0) return undefined;
    return least ? Math.min(...made) : Math.max(...made);
  };
  const found = best(moves);
  if (found === undefined)
    return unsolved(`no number of as many digits is made by moving ${moves}`, reads);
  for (let k = 0; k < moves; k++) {
    const fewer = best(k);
    if (fewer !== undefined && (least ? fewer <= found : fewer >= found))
      return unsolved(
        k === 0
          ? `the number as it stands is as ${least ? "small" : "large"} as any ${moves} moved make`
          : `one match moved alone makes ${fewer}, and two make ${found} at best`,
        reads,
      );
  }
  return solved({ number: found }, reads);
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
  if (question.ask === "fewest-laid")
    return solved(
      { number: fewestLaid(givens.squares ?? smallSquares(sticks).length) },
      sticks.map((s) => s.path),
    );
  const symbols = symbolsOf(scene);
  if (question.ask === "largest-by-moving")
    return solveMoved(symbols.join(""), question.moves, question.least === true);
  if (question.across === true) return solveSum(symbols, offered, question.moves ?? 1);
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
