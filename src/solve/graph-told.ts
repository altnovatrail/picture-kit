// Points and lines a statement tells and no picture draws: how many lines meet at each point. It
// answers how many lines there are, and which company of points can be.

import { int, isObj, largestNumber, list, type Obj, only, type Problems } from "../read.ts";
import { among, checkNumbers, numbersOf } from "./among.ts";
import { type Offered, type Proof, solved, unsolved } from "./proof.ts";
import { flagOf } from "./question.ts";

/**
 * What the statement of a task with no scene tells; which a question takes is in GraphQuestion:
 * `count-edges` lines-at, or points and each, and twice; `can-be-degrees` one of each, lines-at
 * and points alone.
 */
export type DegreeGivens = {
  /** How many lines meet at each point, one number for each. */
  "lines-at"?: number[];
  /** How many points there are. */
  points?: number;
  /** How many lines meet at every point, the same at all. */
  each?: number;
  /** Two points may be joined by several lines. */
  twice?: boolean;
};

export type ToldAsk = "count-edges" | "can-be-degrees";

/** isToldAsk tells whether a question can be asked with no scene, of what the statement tells. */
export const isToldAsk = (ask: string): ask is ToldAsk =>
  ask === "count-edges" || ask === "can-be-degrees";

const linesMost = 99;
const pointsMost = 100;
/** The bounds of can-be-degrees: a company offered by its size, its points told, and its lists. */
const company = { size: 1000, each: 20, told: 12 };

// --- the check --------------------------------------------------------------------------------

function checkLinesAt(value: unknown, most: number, problems: Problems): void {
  list(value, "givens.lines-at", problems, 2, most).forEach((d, i) => {
    int(d, `givens.lines-at[${i}]`, problems, 0, linesMost);
  });
}

function checkCount(givens: unknown, problems: Problems): void {
  if (!isObj(givens)) {
    problems.push(
      'givens: count-edges with no scene needs the lines at the points, as {"lines-at": [2, 1, 1]} or {"points": 10, "each": 3}',
    );
    return;
  }
  flagOf(givens.twice, "givens.twice", problems);
  if (givens["lines-at"] !== undefined) {
    only(givens, ["lines-at", "twice"], "givens", problems, "the givens that lines-at tells");
    checkLinesAt(givens["lines-at"], pointsMost, problems);
    return;
  }
  only(givens, ["points", "each", "twice"], "givens", problems, "the givens of count-edges");
  int(givens.points, "givens.points", problems, 2, pointsMost);
  int(givens.each, "givens.each", problems, 1, linesMost);
}

const forms = ["each", "lines-at", "points"] as const;

/** listIn reads an option of texts as the lines at the points, "4, 3, 3, 2, 2". */
const listIn = (text: string): number[] | undefined =>
  /^\d{1,2}(?:, \d{1,2})*$/.test(text) ? text.split(", ").map(Number) : undefined;

const textsOf = (offered: Offered): string[] => [
  ...new Set(offered.options.flatMap((o) => ("text" in o ? [o.text] : []))),
];

/** checkLists reads the options of a company told by its points: each a text, a list of as many numbers. */
function checkLists(points: number, offered: Offered, problems: Problems): void {
  offered.options.forEach((o, i) => {
    const told = "text" in o ? listIn(o.text) : undefined;
    if (!told)
      problems.push(
        `options[${i}]: must be a text, the lines at each point with a comma and a space between, as "2, 1, 1"`,
      );
    else if (told.length !== points)
      problems.push(`options[${i}].text: tells ${told.length} points, and there are ${points}`);
  });
  if (textsOf(offered).length < 2)
    problems.push("options: can-be-degrees answers among the lists offered; offer two or more");
}

function checkSizes(least: number, most: number, offered: Offered, problems: Problems): void {
  offered.options.forEach((o, i) => {
    if (!("number" in o))
      problems.push(`options[${i}]: must be a number; can-be-degrees reads every option`);
  });
  checkNumbers("can-be-degrees", offered, least, most, problems);
}

function checkCompany(q: Obj, givens: unknown, offered: Offered, problems: Problems): void {
  flagOf(q.not, "question.not", problems);
  const g = isObj(givens) ? givens : {};
  const told = forms.filter((f) => g[f] !== undefined);
  if (told.length !== 1) {
    problems.push(
      'givens: must be an object with one of each, lines-at and points, as {"each": 5}, {"lines-at": [3, 2, 2]} or {"points": 5}',
    );
    return;
  }
  const form = told[0]!;
  only(g, [form], "givens", problems, `the givens that ${form} tells`);
  if (form === "each") {
    int(g.each, "givens.each", problems, 1, company.each);
    checkSizes(1, company.size, offered, problems);
  } else if (form === "lines-at") {
    checkLinesAt(g["lines-at"], company.told, problems);
    checkSizes(0, largestNumber, offered, problems);
  } else {
    const before = problems.length;
    const points = int(g.points, "givens.points", problems, 3, company.told);
    if (problems.length === before) checkLists(points, offered, problems);
  }
}

/** checkTold checks a question asked with no scene: its givens and, of can-be-degrees, the options. */
export function checkTold(
  ask: ToldAsk,
  q: Obj,
  givens: unknown,
  offered: Offered,
  problems: Problems,
): void {
  if (ask === "count-edges") checkCount(givens, problems);
  else checkCompany(q, givens, offered, problems);
}

// --- the answers ------------------------------------------------------------------------------

const sumOf = (ns: readonly number[]) => ns.reduce((s, k) => s + k, 0);

/**
 * canJoin tells whether lines can join points so that so many meet at each, two points by one line
 * at most: the sum is even, and, for every k, the k points with the most lines have no more than
 * the lines among themselves, k - 1 at each, and those the others can send them, k each at most
 * (Erdős and Gallai).
 */
export function canJoin(lines: readonly number[]): boolean {
  if (sumOf(lines) % 2 === 1) return false;
  const most = lines.toSorted((a, b) => b - a);
  let first = 0;
  return most.every((d, i) => {
    const k = i + 1;
    first += d;
    const sent = most.slice(k).reduce((s, other) => s + Math.min(other, k), 0);
    return first <= k * i + sent;
  });
}

/** canJoinTwice tells it where several lines may join two points: no point has more than all the others. */
export function canJoinTwice(lines: readonly number[]): boolean {
  const sum = sumOf(lines);
  return sum % 2 === 0 && 2 * Math.max(...lines) <= sum;
}

function countProof(g: DegreeGivens): Proof {
  const lines = g["lines-at"] ?? Array.from({ length: g.points! }, () => g.each!);
  const sum = sumOf(lines);
  if (sum % 2 === 1)
    return unsolved(`the lines at the points add up to ${sum}, and each has two ends`, []);
  if (!(g.twice ? canJoinTwice : canJoin)(lines))
    return unsolved("no lines join the points so that so many meet at each", []);
  return solved({ number: sum / 2 }, []);
}

function companyProof(g: DegreeGivens, not: boolean, offered: Offered): Proof {
  if (g.points !== undefined)
    return among(textsOf(offered), (t) => canJoin(listIn(t)!), not, [], "list");
  const at = g["lines-at"];
  const can = (n: number) => canJoin(at ? [...at, n] : Array.from({ length: n }, () => g.each!));
  return among(numbersOf(offered), can, not, []);
}

/** solveTold answers a question checkTold passed. */
export const solveTold = (ask: ToldAsk, not: boolean, g: DegreeGivens, offered: Offered): Proof =>
  ask === "count-edges" ? countProof(g) : companyProof(g, not, offered);
