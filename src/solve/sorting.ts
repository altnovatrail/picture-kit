// The tests that sort a shape or a number into a set of a diagram, down a tree, or into the
// numbers a count keeps: each read the same way, and worded the same way as a set's label and as a
// question box of a tree say it.

import { int, isObj, oneOf, only, type Problems, wholeOf } from "../read.ts";
import { type ColorName, colorNames, colors } from "../style.ts";
import { type ShapeName, shapeNames, type Thing } from "../things.ts";
import { article, capital } from "../words.ts";

/**
 * A test of a shape — its colour, or what shape it is — or of a whole
 * number: more than or less than a number from 0 to 1 000 000, that number itself
 * not included, ends in a digit, has a digit, is even or odd, or shared
 * equally by `by`, 2 to 10 000, leaves `left` over, 0 to one less than `by`:
 * with `left` 0 it can be shared by `by`. A set of a diagram and a box of a
 * tree take `leaves` with `left` 0 alone.
 */
export type SortTest =
  | { color: ColorName }
  | { shape: ShapeName }
  | { "more-than": number }
  | { "less-than": number }
  | { "ends-in": number }
  | { "has-digit": number }
  | { parity: Parity }
  | { leaves: { by: number; left: number } };

/** Whether a whole number is even or odd. */
export type Parity = "even" | "odd";

/** What a test reads: a shape of the list, with its colour, or a whole number. */
export type Sortable = { shape: ShapeName; color: ColorName } | number;

const numberTests = ["more-than", "less-than", "ends-in", "has-digit", "parity", "leaves"] as const;
const sharersMost = 10_000;
const boundMost = 1_000_000;
const shapeTests = ["color", "shape"] as const;
const testKeys = [...shapeTests, ...numberTests] as const;

/** checkLeaves reads what is shared equally by how many, and what is left over. */
function checkLeaves(value: unknown, path: string, problems: Problems): void {
  if (!isObj(value)) {
    problems.push(`${path}: must be a sharing, as {"by": 3, "left": 0}`);
    return;
  }
  only(value, ["by", "left"], path, problems, "leaves");
  const before = problems.length;
  const by = int(value.by, `${path}.by`, problems, 2, sharersMost);
  const most = problems.length > before ? sharersMost : by;
  int(value.left, `${path}.left`, problems, 0, most - 1);
}

/**
 * checkTest records what is wrong with a test at a path; more names what else may stand there,
 * which the caller reads itself.
 */
export function checkTest(
  value: unknown,
  path: string,
  problems: Problems,
  more: readonly string[] = [],
): boolean {
  const keys = isObj(value) ? Object.keys(value) : [];
  if (!isObj(value) || keys.length !== 1 || !testKeys.includes(keys[0] as never)) {
    problems.push(
      `${path}: must be a test, one of ${[...testKeys, ...more].map((k) => `{"${k}"}`).join(", ")}`,
    );
    return false;
  }
  const before = problems.length;
  const key = keys[0]!;
  const v = value[key];
  if (key === "color") oneOf(v, colorNames, `${path}.color`, problems);
  else if (key === "shape") oneOf(v, shapeNames, `${path}.shape`, problems);
  else if (key === "more-than" || key === "less-than")
    int(v, `${path}.${key}`, problems, 0, boundMost);
  else if (key === "parity") oneOf(v, ["even", "odd"], `${path}.parity`, problems);
  else if (key === "leaves") checkLeaves(v, `${path}.leaves`, problems);
  else int(v, `${path}.${key}`, problems, 0, 9);
  return problems.length === before;
}

/** checkNumberTest records what is wrong with a test of a whole number, a test of a shape among it. */
export function checkNumberTest(
  value: unknown,
  path: string,
  problems: Problems,
  more: readonly string[] = [],
): void {
  if (checkTest(value, path, problems, more) && onShapes(value as SortTest))
    problems.push(`${path}: a number is kept by a test of a number`);
}

/**
 * checkSaidTest records what is wrong with a test that a set or a box says in words: a leftover
 * above 0 has none.
 */
export function checkSaidTest(value: unknown, path: string, problems: Problems): boolean {
  if (!checkTest(value, path, problems)) return false;
  const test = value as SortTest;
  if (!("leaves" in test) || test.leaves.left === 0) return true;
  problems.push(`${path}.leaves.left: must be 0, for "shared by" says that nothing is left`);
  return false;
}

/** onShapes tells whether a test reads a shape rather than a number. */
export function onShapes(test: SortTest): boolean {
  return "color" in test || "shape" in test;
}

/** plural is a shape's name as a set of them is called: "circles", "crosses". */
function plural(shape: ShapeName): string {
  return shape === "cross" ? "crosses" : `${shape}s`;
}

/**
 * testWords is a test as a set's label says it: "red", "circles", "more than 50", "has a 4",
 * "even", "shared by 3" when nothing is left.
 */
export function testWords(test: SortTest): string {
  if ("color" in test) return colors[test.color].word;
  if ("shape" in test) return plural(test.shape);
  if ("more-than" in test) return `more than ${test["more-than"]}`;
  if ("less-than" in test) return `less than ${test["less-than"]}`;
  if ("ends-in" in test) return `ends in ${test["ends-in"]}`;
  if ("parity" in test) return test.parity;
  if ("leaves" in test) return `shared by ${test.leaves.by}`;
  return `has ${article(String(test["has-digit"]))}`;
}

/** testQuestion is a test as a box of a tree asks it: "Red?", "A circle?", "More than 50?". */
export function testQuestion(test: SortTest): string {
  if ("shape" in test) return `${capital(article(test.shape))}?`;
  return `${capital(testWords(test))}?`;
}

/**
 * sortableOf reads what a test can read of a thing or a text — a shape, a number card or a text
 * of digits —, or undefined: an object of the list has signs no program reads.
 */
export function sortableOf(value: Thing | string): Sortable | undefined {
  if (typeof value === "string") return wholeOf(value);
  if ("shape" in value) return { shape: value.shape, color: value.color };
  if ("card" in value) return wholeOf(value.card);
  return undefined;
}

/** fits tells whether a test can read a value: a test of a shape a shape, of a number a number. */
export function fits(test: SortTest, value: Sortable): boolean {
  return onShapes(test) === (typeof value !== "number");
}

/** passes tells whether a value passes a test it fits. */
export function passes(test: SortTest, value: Sortable): boolean {
  if (typeof value !== "number") {
    if ("color" in test) return value.color === test.color;
    return "shape" in test && value.shape === test.shape;
  }
  if ("more-than" in test) return value > test["more-than"];
  if ("less-than" in test) return value < test["less-than"];
  if ("ends-in" in test) return value % 10 === test["ends-in"];
  if ("leaves" in test) return value % test.leaves.by === test.leaves.left;
  if ("parity" in test) return value % 2 === (test.parity === "even" ? 0 : 1);
  return "has-digit" in test && String(value).includes(String(test["has-digit"]));
}
