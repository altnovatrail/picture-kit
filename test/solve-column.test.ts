import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { columnSolver } from "../src/solve/column.ts";
import { prove } from "../src/solve/index.ts";
import { examples } from "./uses.ts";

const gallery = examples("column");
const answer = (scene: unknown, question: unknown) => {
  const proof = prove("column", scene, question);
  return proof.proved ? proof.answer : proof;
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("column", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const sum = (operands: (string | number)[], result: string | number, operator = "+") => ({
  kind: "column",
  operator,
  operands,
  result,
});

test("digit, letter and number find the hidden digits of a sum or a difference, reading every row", () => {
  assert.deepEqual(prove("column", gallery[28], { ask: "digit" }), {
    proved: true,
    answer: { number: 7 },
    reads: ["operands[0]", "operands[1]", "result"],
  });
  assert.deepEqual(answer(gallery[32], { ask: "digit" }), { number: 5 });
  assert.deepEqual(answer(gallery[33], { ask: "letter", letter: "A" }), { number: 5 });
  assert.deepEqual(answer(gallery[33], { ask: "letter", letter: "B" }), { number: 1 });
  assert.deepEqual(answer(gallery[34], { ask: "number", row: 0 }), { number: 21 });
  assert.deepEqual(answer(gallery[34], { ask: "number", row: "result" }), { number: 22 });
  assert.deepEqual(answer(gallery[36], { ask: "number", row: 1 }), { number: 36 });
  assert.deepEqual(answer(gallery[29], { ask: "number", row: "result" }), { number: 83 });
  // A letter may equal a digit shown, and a row of two cells never starts with 0.
  assert.deepEqual(answer(sum(["A", 1], "1A"), { ask: "letter", letter: "A" }), {
    proved: false,
    candidates: [],
    why: "no filling makes the column hold",
    reads: ["operands[0]", "operands[1]", "result"],
  });
  assert.deepEqual(answer(sum(["_9", 1], "60"), { ask: "number", row: 0 }), { number: 59 });
  assert.deepEqual(answer(sum([90, "_"], "?3", "-"), { ask: "digit" }), { number: 8 });
});

test("a difference takes several numbers away, borrowing more than one ten", () => {
  const scene = (top: string | number, result: string | number) => sum([top, 89, 95], result, "-");
  assert.deepEqual(answer(scene(348, "___"), { ask: "number", row: "result" }), { number: 164 });
  assert.deepEqual(answer(scene("3_8", 164), { ask: "number", row: 0 }), { number: 348 });
  // Two tens borrowed for the ones: 40 − 19 − 19 is 2, and 40 − 9 − 9 − 9 is 13.
  assert.deepEqual(answer(sum([40, 19, 19], "?", "-"), { ask: "digit" }), { number: 2 });
  assert.deepEqual(answer(sum([40, "_", "_", "_"], 13, "-"), { ask: "hidden-sum" }), {
    number: 27,
  });
  const many = answer(sum(["A0", "B", "B"], "1C", "-"), { ask: "fillings" }) as { number: number };
  let held = 0;
  for (let a = 1; a <= 9; a++)
    for (let b = 0; b <= 9; b++) {
      const left = 10 * a - 2 * b;
      if (a !== b && left >= 10 && left < 20 && ![a, b].includes(left % 10)) held++;
    }
  assert.deepEqual(many, { number: held });
});

test("hidden-sum adds the digits of the empty boxes and stars, and fillings counts what holds", () => {
  assert.deepEqual(answer(gallery[35], { ask: "hidden-sum" }), { number: 11 });
  assert.deepEqual(answer(sum(["*", "_"], 12), { ask: "fillings" }), { number: 7 });
  assert.deepEqual(answer(sum(["*", "_"], 12), { ask: "hidden-sum" }), { number: 12 });
});

test("a question two fillings answer differently is not proved, and names both", () => {
  const p = prove("column", sum(["_", "_"], 9), { ask: "number", row: 0 });
  assert.equal(p.proved, false);
  assert.deepEqual(p.proved ? [] : p.candidates.length, 10);
  const q = prove("column", sum(["?", "_"], 9), { ask: "digit" });
  assert.ok(!q.proved && q.why.startsWith('the fillings that hold make the "?" 0 or 1'));
});

test("each wrong question, scene or givens is refused with its path", () => {
  assert.deepEqual(refused(gallery[28], { ask: "digit" }, { carry: 1 }), [
    "givens.carry: not a member of the givens of this solver, which takes none",
  ]);
  assert.deepEqual(refused(gallery[28], { ask: "letter", letter: "A" }), [
    'question.ask: letter reads no "?"; draw the cells asked as "_" or letters',
    "question.letter: no row holds the letter A",
  ]);
  assert.deepEqual(refused(gallery[33], { ask: "letter", letter: 3 }), [
    'question.letter: must be a letter, as "A"',
  ]);
  assert.deepEqual(refused(gallery[33], { ask: "digit" }), [
    'question.ask: digit reads one "?", and the scene holds 0',
  ]);
  assert.deepEqual(refused(gallery[33], { ask: "hidden-sum" }), [
    'question.ask: hidden-sum adds the digits of "_" and "*", and the scene has none',
    "question.ask: hidden-sum reads no letters; name those to add in of",
  ]);
  assert.deepEqual(refused(gallery[34], { ask: "number", row: "top" }), [
    'question.row: must be "result" or the index of an operand',
  ]);
  assert.deepEqual(refused(gallery[34], { ask: "number", row: 2 }), [
    "question.row: must be from 0 to 1",
  ]);
  assert.deepEqual(refused(gallery[36], { ask: "number", row: 0 }), [
    "question.row: the row shows every digit; ask a row with a hidden cell or a letter",
  ]);
  assert.deepEqual(refused(sum(["AB", "BA"], "_"), { ask: "fillings" }), [
    "scene: no filling makes it hold, so there is nothing to count",
  ]);
  assert.deepEqual(refused(gallery[4], { ask: "digit" }), [
    "carries: the solver reads no carries; the carry is the step asked",
  ]);
  assert.deepEqual(refused(sum(["______", "______"], "______"), { ask: "fillings" }), [
    "scene: its letters and hidden cells take more than 2000000 digits to try; show more of them",
  ]);
  assert.deepEqual(refused(sum(["ABCDEF", "GHIJK"], "_"), { ask: "fillings" }), [
    "scene: 11 letters cannot be 10 different digits",
  ]);
  assert.deepEqual(refused(undefined, { ask: "digit" }), [
    "scene: digit reads a scene of a column, and the task has none",
  ]);
  assert.deepEqual(refused(gallery[28], { ask: "carry" }), [
    "question.ask: must be one of digit, letter, number, hidden-sum, fillings",
  ]);
});

test("the facts of a column are its rows, and a missing scene proves nothing", () => {
  assert.deepEqual(columnSolver.facts(gallery[33] as never), [
    "operands[0]",
    "operands[1]",
    "operands[2]",
    "result",
  ]);
  assert.equal(columnSolver.solve(undefined, { ask: "digit" }, undefined).proved, false);
});

test("hidden-sum of letters adds what each stands for, though no letter is sure", () => {
  const both = sum(["AB", "BA"], "CDC");
  assert.deepEqual(prove("column", both, { ask: "hidden-sum", of: ["A", "B"] }), {
    proved: true,
    answer: { number: 11 },
    reads: ["operands[0]", "operands[1]", "result"],
  });
  assert.deepEqual(answer(both, { ask: "fillings" }), { number: 6 });
  assert.deepEqual(answer(both, { ask: "hidden-sum", of: ["C", "D", "A", "B"] }), { number: 14 });
  const alone = prove("column", both, { ask: "hidden-sum", of: ["A"] });
  assert.ok(!alone.proved && alone.candidates.length === 6);
  assert.match(alone.why, /^the fillings that hold make the letter A 3 or 4/);
  const open = prove("column", sum(["A", "B"], "_C"), { ask: "hidden-sum", of: ["A", "B"] });
  assert.ok(
    !open.proved &&
      open.why.startsWith("the fillings that hold make the letters A and B add up to 1"),
  );
  // A star beside the letters is read and not added.
  const starred = sum(["AB", "BA"], "*D1");
  assert.deepEqual(answer(starred, { ask: "hidden-sum", of: ["A", "B", "D"] }), { number: 13 });
});

test("hidden-sum of letters refuses one no row holds, one named twice and a question mark", () => {
  const both = sum(["AB", "BA"], "CDC");
  const of = (...letters: unknown[]) => refused(both, { ask: "hidden-sum", of: letters });
  assert.deepEqual(of("A", "E"), ["question.of[1]: no row holds the letter E"]);
  assert.deepEqual(of("A", "A"), ["question.of[1]: A is named twice; each letter is added once"]);
  assert.deepEqual(of(3), ['question.of[0]: must be a letter, as "A"']);
  assert.deepEqual(of(), ["question.of: must hold at least 1"]);
  assert.deepEqual(refused(sum(["A?", "BA"], "CDC"), { ask: "hidden-sum", of: ["A"] }), [
    'question.ask: hidden-sum reads no "?"; draw the cells asked as "_" or letters',
  ]);
});
