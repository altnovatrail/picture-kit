import {
  add,
  type Equation,
  equation,
  fixedBy,
  mul,
  neg,
  one,
  type Rat,
  rat,
  reduce,
  sub,
  zero,
} from "../kinds/exact.ts";
import { type Item, type Op, type Piece, type ShapesScene, sideValue } from "../kinds/shapes.ts";
import { largestNumber, type Problems } from "../read.ts";
import { check as checkScene } from "../render.ts";
import { colors } from "../style.ts";
import { noScene, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";
import { type Row, someWhole } from "./whole.ts";

/**
 * The questions about rows of shapes that stand for numbers, "▲ + ▲ = 8":
 * the same shape in the same colour always stands for the same number.
 * One row asks, its place {"ask": true} alone on one side of its "=".
 *
 * - `value`: the number of the shape of the asked row, "▲ = ?", a number.
 * - `row-value`: the total of the asked row, "● + ▲ = ?" — shapes and whole
 *   numbers joined by +, two or more, a shape among them, and a shape may stand
 *   times a whole number, "2 × ▲ + ● = ?" —, a number.
 *
 * A letter may stand for a number in place of the shapes: a number item of one
 * small letter, {"number": "x"}, of x, y, n and k, the same number in every
 * row, so that "3 × x + y = 62", "x + y = 28" and "y = ?" give 11. Refused:
 * another letter, a letter and a shape in one scene, a letter times a letter.
 *
 * Every other row is an equation or a comparison of shapes, or letters, and
 * whole numbers, joined by + − ×, with one =, < or >; it holds as the kind's
 * check of facts works it out, × before + and −. Every shape and letter is a
 * whole number from 1.
 *
 * Where no row multiplies a kind by a kind, the equations are solved exactly,
 * with no largest number, and prove the answer once they fix it
 * and whole numbers from 1 make every row hold, the comparisons among them:
 * `value` when they fix every other kind too, `row-value` though they leave
 * single kinds open, as ▲ + ● = 30, ● + ■ = 40 and ■ + ♥ = 50 give
 * ▲ + ♥ = 40, and 5 × ▲ + ● + ■ = 231 and 2 × ▲ + ● + ■ = 117 give
 * ● + ■ = 41. The order of the rows and of the kinds changes nothing. That
 * such whole numbers there are is tried only among those the rows leave room
 * for, so 200000 tries, where this too stops, are nearly always enough.
 *
 * Any other scene is searched. The solver tries every whole number from 1 to 20 — or to the
 * largest number the rows show, when that is larger, at most 10 000 — for each kind, or, where an
 * equation has one kind left and never times itself, the one number it gives, and keeps the
 * numbers under which every row holds, each row tried by the kind's own check as soon as its kinds
 * have their numbers; the search stops after 200000 tries, and a proof of shapes holds within that
 * range. When the rows leave the asked row two numbers or more, those are the candidates, so "it
 * cannot be told". When they leave it one, but another kind two, the proof has no candidates: a
 * row says what the task does not need. Nor has it any when the search leaves a letter one number
 * that the equations alone do not fix: letters are proved by the equations only. The solver reads
 * every row, never facts, and takes no givens.
 */
export type ShapesQuestion = { ask: "value" | "row-value" };

const members = { value: [], "row-value": [] } as const;

/** A shape stands for a number from 1 to the largest number shown, at least least, at most most. */
const least = 20;
const most = largestNumber;
/** The search stops after so many tries. */
const tries = 200000;

const relations: readonly Op[] = ["=", "<", ">"];
const joins: readonly Op[] = ["+", "-", "×"];

const isPiece = (item: Item): item is Piece => "shape" in item;
const keyOf = (p: Piece) => `${p.color} ${p.shape}`;

/** The shape that stands for each letter, so that a scene of letters is read as one of shapes. */
const letters: Readonly<Record<string, Piece>> = {
  x: { shape: "circle", color: "red" },
  y: { shape: "square", color: "blue" },
  n: { shape: "triangle", color: "green" },
  k: { shape: "star", color: "yellow" },
};
const letterOf = (item: Item): Piece | undefined =>
  "number" in item && Object.hasOwn(letters, item.number) ? letters[item.number] : undefined;
const isLetter = (item: Item) => "number" in item && /^\p{L}$/u.test(item.number);

/** ofLetters tells whether a scene names its numbers by letters. */
const ofLetters = (scene: ShapesScene) =>
  scene.rows!.some((row) => row.items.some((item) => letterOf(item) !== undefined));

/** asShapes is a scene with a shape in the place of each letter. */
const asShapes = (scene: ShapesScene): ShapesScene => ({
  ...scene,
  rows: scene.rows!.map((row) => ({
    ...row,
    items: row.items.map((item) => letterOf(item) ?? item),
  })),
});

/** nameOf is how a kind is named: a shape by its colour, a letter by itself. */
function nameOf(p: Piece, lettered: boolean): string {
  const letter = Object.keys(letters).find((l) => keyOf(letters[l]!) === keyOf(p));
  return lettered ? `letter ${letter}` : `${colors[p.color].word} ${p.shape}`;
}

/** sideOk tells whether a side alternates terms — shapes and numbers — and ops of joins. */
function sideOk(items: readonly Item[], ops: readonly Op[]): boolean {
  if (items.length % 2 === 0) return false;
  return items.every((item, i) =>
    i % 2 === 0 ? isPiece(item) || "number" in item : "op" in item && ops.includes(item.op),
  );
}

/** asksOf gives the place of every {"ask": true} of the rows, as [row, item]. */
function asksOf(scene: ShapesScene): [number, number][] {
  return (scene.rows ?? []).flatMap((row, i) =>
    row.items.flatMap((item, j): [number, number][] => ("ask" in item ? [[i, j]] : [])),
  );
}

/** askedSide is the side of the asked row that is not the ask, if the row is "… = ?" or "? = …". */
function askedSide(items: readonly Item[]): Item[] | undefined {
  const at = items.findIndex((item) => "op" in item && relations.includes(item.op));
  if (at < 0 || items.some((item, k) => k !== at && "op" in item && relations.includes(item.op)))
    return undefined;
  const mark = items[at] as { op: Op };
  if (mark.op !== "=") return undefined;
  const left = items.slice(0, at);
  const right = items.slice(at + 1);
  const alone = (side: Item[]) => side.length === 1 && "ask" in side[0]!;
  if (alone(right)) return left;
  if (alone(left)) return right;
  return undefined;
}

/** kindTimesKind tells whether a side multiplies a kind by a kind. */
function kindTimesKind(items: readonly Item[]): boolean {
  let held = false;
  return items.some((item) => {
    if ("op" in item && item.op !== "×") held = false;
    if (!isPiece(item)) return false;
    const twice = held;
    held = true;
    return twice;
  });
}

function check(question: unknown, givens: unknown, drawn: ShapesScene | undefined): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  if (!drawn) {
    sceneless(read.ask, "a scene of shapes", problems);
    return problems;
  }
  const { ask } = read;
  if (!drawn.rows) {
    problems.push(`question.ask: ${ask} reads rows of shapes, and the scene is a table`);
    return problems;
  }
  const lettered = ofLetters(drawn);
  const shape = lettered ? firstShape(drawn) : undefined;
  if (shape)
    problems.push(
      `${shape}: a shape beside a letter; name every number by a shape, or every one by a letter`,
    );
  const scene = asShapes(drawn);
  const asks = asksOf(scene);
  if (asks.length !== 1)
    problems.push(
      `rows: ${ask} needs exactly one {"ask": true}, the place it asks; the rows hold ${asks.length}`,
    );
  scene.rows!.forEach((row, i) => {
    const before = problems.length;
    row.items.forEach((item, j) => {
      const at = `rows[${i}].items[${j}]`;
      if ("tower" in item || "pile" in item)
        problems.push(`${at}: ${ask} reads shapes, numbers and + − × = < >, not a tower or a pile`);
      else if (isPiece(item) && item.label !== undefined)
        problems.push(`${at}: a shape marked ${item.label} shows a number; the rows tell it`);
      else if (isLetter(item))
        problems.push(
          `${at}: ${(item as { number: string }).number} is no letter ${ask} reads; a number's letter is x, y, n or k`,
        );
      else if ("number" in item && !/^\d+$/.test(item.number))
        problems.push(`${at}: ${item.number} is not a whole number to read`);
    });
    if (problems.length > before || asks.length !== 1) return;
    if (i === asks[0]![0]) {
      const side = askedSide(row.items);
      if (ask === "value" && !(side?.length === 1 && isPiece(side[0]!)))
        problems.push(`rows[${i}]: value asks the number of one shape, as "triangle = ?"`);
      if (
        ask === "row-value" &&
        !(
          side &&
          side.length >= 3 &&
          sideOk(side, ["+", "×"]) &&
          side.some(isPiece) &&
          !kindTimesKind(side)
        )
      )
        problems.push(
          `rows[${i}]: row-value asks the total of shapes joined by +, as "circle + triangle = ?", or of a number times a shape`,
        );
      return;
    }
    const marks = row.items.flatMap((item, k) =>
      "op" in item && relations.includes(item.op) ? [k] : [],
    );
    const at = marks[0]!;
    if (
      marks.length !== 1 ||
      !sideOk(row.items.slice(0, at), joins) ||
      !sideOk(row.items.slice(at + 1), joins)
    )
      problems.push(
        `rows[${i}]: must be an equation or a comparison: shapes and whole numbers joined by + − ×, and one =, < or >`,
      );
    else if (lettered && kindTimesKind(row.items))
      problems.push(`rows[${i}]: ${ask} reads no letter times a letter`);
  });
  return problems;
}

/** firstShape is the path of the first shape of the rows. */
function firstShape(scene: ShapesScene): string | undefined {
  for (const [i, row] of scene.rows!.entries()) {
    const j = row.items.findIndex(isPiece);
    if (j >= 0) return `rows[${i}].items[${j}]`;
  }
  return undefined;
}

/** Linear is a sum of kinds, each so many times, and a number. */
type Linear = { terms: [string, Rat][]; value: Rat };

/** linearOf reads a side with no kind times a kind as a sum of its kinds and a number. */
function linearOf(items: readonly Item[]): Linear {
  const out: Linear = { terms: [], value: zero };
  let by = one;
  let kind: string | undefined;
  const put = () => {
    if (kind === undefined) out.value = add(out.value, by);
    else out.terms.push([kind, by]);
  };
  for (const item of items) {
    if ("op" in item && item.op !== "×") {
      put();
      by = item.op === "-" ? neg(one) : one;
      kind = undefined;
    } else if (isPiece(item)) kind = keyOf(item);
    else if ("number" in item) by = mul(by, rat(Number(item.number)));
  }
  put();
  return out;
}

const relationOf = (items: readonly Item[]) =>
  items.findIndex((item) => "op" in item && relations.includes(item.op));

const opOf = (items: readonly Item[]) => (items[relationOf(items)] as { op: Op }).op;

/** apart is an equation or a comparison with every kind on its left and the number on its right. */
function apart(items: readonly Item[]): Equation {
  const at = relationOf(items);
  const left = linearOf(items.slice(0, at));
  const right = linearOf(items.slice(at + 1));
  const minus = right.terms.map(([name, by]): [string, Rat] => [name, neg(by)]);
  return equation([...left.terms, ...minus], sub(right.value, left.value));
}

/** Exactly is what the equations alone say of the asked side: its number, and whether they leave a kind open. */
type Exactly = { answer: Rat; open: boolean };

/**
 * exact solves the equations of rows with no kind times a kind that do not contradict each other;
 * undefined when they leave the asked side open.
 */
function exact(
  others: readonly { items: Item[] }[],
  kinds: readonly Piece[],
  side: readonly Item[],
): Exactly | undefined {
  const equations = others.filter(({ items }) => opOf(items) === "=");
  const solved = reduce(
    equations.map(({ items }) => apart(items)),
    kinds.map(keyOf),
  );
  const { terms, value } = linearOf(side);
  const found = fixedBy(solved, terms);
  if (!found) return undefined;
  const open = kinds.some((p) => fixedBy(solved, [[keyOf(p), one]]) === undefined);
  return { answer: add(found, value), open };
}

/** filling tells whether whole numbers from 1 make every row hold, of rows with no kind times a kind. */
function filling(others: readonly { items: Item[] }[], kinds: readonly Piece[]) {
  const equations: Row[] = [];
  const bounds: Row[] = kinds.map((_, i) => ({
    by: kinds.map((_k, j) => (i === j ? 1n : 0n)),
    value: 1n,
  }));
  for (const { items } of others) {
    const { terms, value } = apart(items);
    const by = kinds.map((p) => (terms.get(keyOf(p)) ?? zero).n);
    const op = opOf(items);
    if (op === "=") equations.push({ by, value: value.n });
    else if (op === ">") bounds.push({ by, value: value.n + 1n });
    else bounds.push({ by: by.map((v) => -v), value: 1n - value.n });
  }
  return someWhole(equations, bounds, kinds.length, tries);
}

/** straight tells whether no product of a row holds the shape twice. */
function straight(items: readonly Item[], p: Piece): boolean {
  let held = false;
  return items.every((item) => {
    if ("op" in item) {
      if (item.op !== "×") held = false;
      return true;
    }
    if (!isPiece(item) || keyOf(item) !== keyOf(p)) return true;
    const again = held;
    held = true;
    return !again;
  });
}

type Search = { answers: Set<number>; seen: Set<number>[]; stopped: boolean };

/**
 * search tries the numbers of the kinds of shape, one kind after another,
 * and gives each answer the rows allow, and every number each kind takes.
 */
function search(
  scene: ShapesScene,
  kinds: Piece[],
  asked: number,
  answerOf: (v: number[]) => number,
): Search {
  const rows = scene.rows!;
  const numbers = rows.flatMap((r) =>
    r.items.flatMap((item) => ("number" in item ? [Number(item.number)] : [])),
  );
  const top = Math.min(most, Math.max(least, ...numbers));
  const index = new Map(kinds.map((p, i) => [keyOf(p), i]));
  // Each row is tried once the last of its kinds has a number: at that depth.
  const due: number[][] = kinds.map(() => []);
  rows.forEach((row, i) => {
    if (i === asked) return;
    const last = Math.max(0, ...row.items.filter(isPiece).map((p) => index.get(keyOf(p))!));
    due[last]!.push(i);
  });
  const out: Search = { answers: new Set(), seen: kinds.map(() => new Set()), stopped: false };
  const values: number[] = [];
  let left = tries;
  const holds = (d: number) => {
    if (due[d]!.length === 0) return true;
    const facts = {
      values: kinds
        .slice(0, d + 1)
        .map((p, i) => ({ shape: p.shape, color: p.color, value: values[i]! })),
    };
    return checkScene({ kind: "shapes", rows: due[d]!.map((i) => rows[i]), facts }).length === 0;
  };
  /**
   * numbersFor are the numbers to try for the kind at depth d. An equation due there whose terms
   * hold the kind once each at most rises by the same amount with each one more of it, so two of
   * its values give the one number at which its sides meet.
   */
  const numbersFor = (d: number): number[] => {
    for (const i of due[d]!) {
      const { items } = rows[i]!;
      const at = items.findIndex((item) => "op" in item && item.op === "=");
      if (at < 0 || !straight(items, kinds[d]!)) continue;
      const apart = (v: number) => {
        const told = kinds.slice(0, d + 1).map((p, k) => ({
          shape: p.shape,
          color: p.color,
          value: k === d ? v : values[k]!,
        }));
        const side = (part: Item[]) => sideValue(part, told, () => {})!;
        return side(items.slice(0, at)) - side(items.slice(at + 1));
      };
      const none = apart(0);
      const step = apart(1) - none;
      if (step === 0) continue;
      const v = -none / step;
      return Number.isInteger(v) && v >= 1 && v <= top ? [v] : [];
    }
    return Array.from({ length: top }, (_, k) => k + 1);
  };
  const go = (d: number): void => {
    if (d === kinds.length) {
      out.answers.add(answerOf(values));
      for (const [i, v] of values.entries()) out.seen[i]!.add(v);
      return;
    }
    for (const v of numbersFor(d)) {
      if (out.stopped) return;
      if (--left < 0) {
        out.stopped = true;
        return;
      }
      values[d] = v;
      if (holds(d)) go(d + 1);
    }
    values.length = d;
  };
  go(0);
  return out;
}

function solve(drawn: ShapesScene | undefined, question: ShapesQuestion): Proof {
  if (!drawn) return noScene;
  const lettered = ofLetters(drawn);
  const scene = asShapes(drawn);
  const rows = scene.rows!;
  const reads = rows.map((_, i) => `rows[${i}]`);
  const asked = asksOf(scene)[0]![0];
  const kinds: Piece[] = [];
  for (const row of rows)
    for (const item of row.items)
      if (isPiece(item) && !kinds.some((k) => keyOf(k) === keyOf(item))) kinds.push(item);
  const side = askedSide(rows[asked]!.items)!;
  const linear = linearOf(side);
  const at = linear.terms.map(([name]) => kinds.findIndex((k) => keyOf(k) === name));
  const answerOf = (values: number[]) =>
    linear.terms.reduce(
      (sum, [, by], i) => sum + Number(by.n) * values[at[i]!]!,
      Number(linear.value.n),
    );
  const what = lettered ? "letters" : "shapes";
  const none = `no whole numbers for the ${what} make every row hold`;
  const stopped = unsolved(`the search stopped after ${tries} tries`, reads);
  const others = rows.filter((_, i) => i !== asked);
  const filled = others.some((row) => kindTimesKind(row.items))
    ? undefined
    : filling(others, kinds);
  if (filled === "none") return unsolved(none, reads);
  const fixed = filled && exact(others, kinds, side);
  // A total the equations fix though they leave a kind open needs only one filling that holds.
  if (fixed && (!fixed.open || question.ask === "row-value"))
    return filled === "some" ? solved({ number: Number(fixed.answer.n) }, reads) : stopped;
  const all = search(scene, kinds, asked, answerOf);
  if (all.stopped) return stopped;
  const told = [...all.answers].sort((a, b) => a - b);
  if (told.length === 0) return unsolved(none, reads);
  const wanted = question.ask === "row-value" ? "the row" : lettered ? "the letter" : "the shape";
  if (told.length > 1)
    return unsolved(
      `the rows allow each of ${told.join(", ")} for ${wanted} asked`,
      reads,
      told.map((number) => ({ number })),
    );
  const loose = all.seen.findIndex((s) => s.size > 1);
  if (loose >= 0)
    return unsolved(
      `the rows leave the ${nameOf(kinds[loose]!, lettered)} more than one number`,
      reads,
    );
  if (lettered) return unsolved("the equations alone do not fix every letter", reads);
  return solved({ number: told[0]! }, reads);
}

/** The facts of a scene of shapes are its rows, or its table. */
function facts(scene: ShapesScene): string[] {
  return scene.rows ? scene.rows.map((_, i) => `rows[${i}]`) : ["table"];
}

/** shapesSolver finds the numbers shapes, or letters, stand for: the questions of ShapesQuestion. */
export const shapesSolver: Solver<ShapesScene, ShapesQuestion, Record<string, never>> = {
  name: "shapes",
  kinds: ["shapes"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
