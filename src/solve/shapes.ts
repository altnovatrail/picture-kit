import { type Item, type Op, type Piece, type ShapesScene, sideValue } from "../kinds/shapes.ts";
import { largestNumber, type Problems } from "../read.ts";
import { check as checkScene } from "../render.ts";
import { colors } from "../style.ts";
import { noScene, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions about rows of shapes that stand for numbers, "▲ + ▲ = 8":
 * the same shape in the same colour always stands for the same number.
 * One row asks, its place {"ask": true} alone on one side of its "=".
 *
 * - `value`: the number of the shape of the asked row, "▲ = ?", a number.
 * - `row-value`: the total of the asked row, "● + ▲ = ?" — shapes and whole
 *   numbers joined by +, two or more, a shape among them —, a number.
 *
 * Every other row is an equation or a comparison of shapes and whole
 * numbers, joined by + − ×, with one =, < or >; it holds as the kind's check
 * of facts works it out, × before + and −. The solver tries every whole
 * number from 1 to 20 — or to the largest number the rows show, when that is
 * larger, at most 10 000 — for each kind of shape, or, where an equation has
 * one kind left and never times itself, the one number it gives, and keeps
 * the numbers under which every row holds, each row tried by the kind's own
 * check as soon as its shapes have their numbers; the search stops after
 * 200000 tries, and a proof holds within that range. It proves the answer when the
 * rows leave every shape one number; when they leave the asked row two
 * numbers or more, those are the candidates, so "it cannot be told"; when
 * they leave it one, but another shape two, the proof has no candidates: a
 * row says what the task does not need. It reads every row, never facts, and
 * takes no givens.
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
const nameOf = (p: Piece) => `${colors[p.color].word} ${p.shape}`;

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

function check(question: unknown, givens: unknown, scene: ShapesScene | undefined): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  if (!scene) {
    sceneless(read.ask, "a scene of shapes", problems);
    return problems;
  }
  const { ask } = read;
  if (!scene.rows) {
    problems.push(`question.ask: ${ask} reads rows of shapes, and the scene is a table`);
    return problems;
  }
  const asks = asksOf(scene);
  if (asks.length !== 1)
    problems.push(
      `rows: ${ask} needs exactly one {"ask": true}, the place it asks; the rows hold ${asks.length}`,
    );
  scene.rows.forEach((row, i) => {
    const before = problems.length;
    row.items.forEach((item, j) => {
      const at = `rows[${i}].items[${j}]`;
      if ("tower" in item || "pile" in item)
        problems.push(`${at}: ${ask} reads shapes, numbers and + − × = < >, not a tower or a pile`);
      else if (isPiece(item) && item.label !== undefined)
        problems.push(`${at}: a shape marked ${item.label} shows a number; the rows tell it`);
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
        !(side && side.length >= 3 && sideOk(side, ["+"]) && side.some(isPiece))
      )
        problems.push(
          `rows[${i}]: row-value asks the total of shapes joined by +, as "circle + triangle = ?"`,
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
  });
  return problems;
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
      if (out.stopped) break;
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

function solve(scene: ShapesScene | undefined, question: ShapesQuestion): Proof {
  if (!scene) return noScene;
  const rows = scene.rows!;
  const reads = rows.map((_, i) => `rows[${i}]`);
  const asked = asksOf(scene)[0]![0];
  const kinds: Piece[] = [];
  for (const row of rows)
    for (const item of row.items)
      if (isPiece(item) && !kinds.some((k) => keyOf(k) === keyOf(item))) kinds.push(item);
  const at = (p: Piece) => kinds.findIndex((k) => keyOf(k) === keyOf(p));
  const side = askedSide(rows[asked]!.items)!;
  const answerOf = (values: number[]) =>
    side.reduce(
      (sum, item) =>
        sum + (isPiece(item) ? values[at(item)]! : "number" in item ? Number(item.number) : 0),
      0,
    );
  const all = search(scene, kinds, asked, answerOf);
  if (all.stopped) return unsolved(`the search stopped after ${tries} tries`, reads);
  const told = [...all.answers].sort((a, b) => a - b);
  if (told.length === 0)
    return unsolved("no whole numbers for the shapes make every row hold", reads);
  if (told.length > 1)
    return unsolved(
      `the rows allow each of ${told.join(", ")} for ${question.ask === "value" ? "the shape" : "the row"} asked`,
      reads,
      told.map((number) => ({ number })),
    );
  const loose = all.seen.findIndex((s) => s.size > 1);
  if (loose >= 0)
    return unsolved(`the rows leave the ${nameOf(kinds[loose]!)} more than one number`, reads);
  return solved({ number: told[0]! }, reads);
}

/** The facts of a scene of shapes are its rows, or its table. */
function facts(scene: ShapesScene): string[] {
  return scene.rows ? scene.rows.map((_, i) => `rows[${i}]`) : ["table"];
}

/** shapesSolver finds the numbers shapes stand for: the questions of ShapesQuestion. */
export const shapesSolver: Solver<ShapesScene, ShapesQuestion, Record<string, never>> = {
  name: "shapes",
  kinds: ["shapes"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
