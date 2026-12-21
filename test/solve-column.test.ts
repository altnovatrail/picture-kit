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
    "question.ask: hidden-sum reads no letters",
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
  const product = gallery.find(
    (s) => (s as { partials?: unknown }).partials !== undefined,
  ) as object;
  assert.deepEqual(refused(product, { ask: "fillings" }).slice(0, 2), [
    "operator: the solver reads a sum or a difference, not a product",
    "partials: the solver reads no partials",
  ]);
  assert.deepEqual(refused(sum(["ABCD", "EFG"], "_"), { ask: "fillings" }), [
    "scene: holds 8 letters and hidden cells, more than 6",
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
