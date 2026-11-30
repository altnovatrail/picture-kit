import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { shapesSolver } from "../src/solve/shapes.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("shapes");
const ask = (scene: unknown, question: unknown) => prove("shapes", scene, question);
const answer = (scene: unknown, question: unknown) => {
  const proof = ask(scene, question);
  return proof.proved ? proof.answer : proof.why;
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("shapes", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};

const P = (shape: string, color: string) => ({ shape, color });
const plus = { op: "+" };
const eq = { op: "=" };
const asked = { ask: true };
const N = (n: number | string) => ({ number: String(n) });
const rows = (...items: unknown[][]) => ({
  kind: "shapes",
  rows: items.map((i) => ({ items: i })),
});
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const triangle = P("triangle", "red");
const circle = P("circle", "blue");
const square = P("square", "green");

test("value finds the number of the asked shape from every row, and reads each row", () => {
  assert.deepEqual(ask(gallery[1], { ask: "value" }), {
    proved: true,
    answer: { number: 3 },
    reads: ["rows[0]", "rows[1]", "rows[2]"],
  });
  assert.deepEqual(answer(gallery[19], { ask: "value" }), { number: 4 });
  // Chained doubles that reach 50: the numbers run to the largest number shown.
  assert.deepEqual(answer(gallery[13], { ask: "value" }), { number: 20 });
  assert.deepEqual(
    answer(rows([triangle, plus, triangle, eq, N(8)], [asked, eq, triangle]), { ask: "value" }),
    {
      number: 4,
    },
  );
});

test("row-value adds the asked row, whatever the ops of the other rows", () => {
  assert.deepEqual(answer(gallery[15], { ask: "row-value" }), { number: 20 });
  assert.deepEqual(answer(gallery[17], { ask: "row-value" }), { number: 11 });
  const scene = rows(
    [circle, plus, circle, eq, N(6)],
    [circle, plus, N(4), plus, circle, eq, asked],
  );
  assert.deepEqual(answer(scene, { ask: "row-value" }), { number: 10 });
});

test("rows that leave the asked row more than one number give the candidates: it cannot be told", () => {
  const scene = rows([triangle, plus, circle, eq, N(5)], [triangle, eq, asked]);
  const proof = ask(scene, { ask: "value" });
  assert.equal(proof.proved, false);
  assert.deepEqual(!proof.proved && proof.candidates, numbers(1, 2, 3, 4));
  assert.deepEqual(
    checkTask({
      solver: "shapes",
      scene,
      question: { ask: "value" },
      options: [{ undecided: true }, ...numbers(1, 2, 5)],
      key: 0,
    }),
    [],
  );
});

test("a shape the rows leave two numbers, or rows that cannot hold, give no candidates", () => {
  const loose = rows(
    [triangle, plus, triangle, eq, N(8)],
    [circle, plus, square, eq, N(7)],
    [triangle, eq, asked],
  );
  const proof = ask(loose, { ask: "value" });
  assert.equal(proof.proved, false);
  assert.deepEqual(!proof.proved && proof.candidates, []);
  assert.match(
    String(answer(loose, { ask: "value" })),
    /leave the blue circle more than one number/,
  );
  const odd = rows([triangle, plus, triangle, eq, N(7)], [triangle, eq, asked]);
  assert.match(
    String(answer(odd, { ask: "value" })),
    /no whole numbers for the shapes make every row hold/,
  );
});

test("the search names its limit when it passes it", () => {
  const star = P("star", "yellow");
  const heart = P("heart", "pink");
  // Three shapes the rows leave free, each from 1 to 999, the largest number shown.
  const wide = rows(
    [N(999), eq, circle],
    [circle, plus, square, plus, star, plus, heart, eq, asked],
  );
  const proof = ask(wide, { ask: "row-value" });
  assert.equal(proof.proved, false);
  assert.match(!proof.proved ? proof.why : "", /stopped after 200000 tries/);
});

test("a question the rows cannot answer is refused with its path", () => {
  assert.deepEqual(refused(gallery[5], { ask: "value" }), [
    "question.ask: value reads rows of shapes, and the scene is a table",
  ]);
  assert.deepEqual(refused(gallery[0], { ask: "value" }), [
    'rows: value needs exactly one {"ask": true}, the place it asks; the rows hold 0',
  ]);
  assert.deepEqual(refused(gallery[3], { ask: "row-value" }), [
    'rows: row-value needs exactly one {"ask": true}, the place it asks; the rows hold 0',
    "rows[0].items[0]: row-value reads shapes, numbers and + − × = < >, not a tower or a pile",
  ]);
  assert.deepEqual(refused(gallery[15], { ask: "value" }), [
    'rows[3]: value asks the number of one shape, as "triangle = ?"',
  ]);
  assert.deepEqual(refused(gallery[1], { ask: "row-value" }), [
    'rows[2]: row-value asks the total of shapes joined by +, as "circle + triangle = ?"',
  ]);
  const marked = rows(
    [{ ...triangle, label: "4" }, plus, triangle, eq, N(8)],
    [triangle, eq, asked],
  );
  assert.deepEqual(refused(marked, { ask: "value" }), [
    "rows[0].items[0]: a shape marked 4 shows a number; the rows tell it",
  ]);
  const unread = rows([triangle, plus, triangle, eq, N("?")], [triangle, eq, asked]);
  assert.deepEqual(refused(unread, { ask: "value" }), [
    "rows[0].items[4]: ? is not a whole number to read",
  ]);
  const loose = rows(
    [triangle, triangle, eq, N(8)],
    [triangle, { op: ">" }, asked],
    [triangle, eq, asked],
  );
  assert.deepEqual(refused(loose, { ask: "value" }), [
    'rows: value needs exactly one {"ask": true}, the place it asks; the rows hold 2',
  ]);
  assert.deepEqual(
    refused(rows([triangle, triangle, eq, N(8)], [triangle, eq, asked]), { ask: "value" }),
    [
      "rows[0]: must be an equation or a comparison: shapes and whole numbers joined by + − ×, and one =, < or >",
    ],
  );
  assert.deepEqual(
    refused(rows([triangle, plus, triangle, eq, N(8)], [triangle, { op: "<" }, asked]), {
      ask: "value",
    }),
    ['rows[1]: value asks the number of one shape, as "triangle = ?"'],
  );
  assert.deepEqual(refused(rows([triangle, plus, asked, eq, N(8)]), { ask: "value" }), [
    'rows[0]: value asks the number of one shape, as "triangle = ?"',
  ]);
  assert.deepEqual(refused(gallery[1], { ask: "value" }, { weights: [1] }), [
    "givens.weights: not a member of the givens of this solver, which takes none",
  ]);
  assert.deepEqual(refused(gallery[1], { ask: "worth" }), [
    "question.ask: must be one of value, row-value",
  ]);
});

test("the facts of shapes are their rows, or their table", () => {
  assert.deepEqual(shapesSolver.facts(gallery[1] as never), ["rows[0]", "rows[1]", "rows[2]"]);
  assert.deepEqual(shapesSolver.facts(gallery[5] as never), ["table"]);
  assert.equal(shapesSolver.solve(undefined, { ask: "value" }, {}).proved, false);
});

test("the examples of the topic shape-sums prove their keys under every order of the options", () => {
  const heart = P("heart", "pink");
  const star = P("star", "yellow");
  const orange = P("circle", "orange");
  const tasks = [
    {
      scene: {
        ...rows([triangle, plus, triangle, eq, N(8)], [triangle, eq, asked]),
        facts: { values: [{ ...triangle, value: 4 }] },
      },
      options: numbers(2, 4, 6, 8, 16),
      key: 1,
    },
    {
      scene: rows(
        [circle, plus, circle, eq, N(6)],
        [circle, plus, square, eq, N(8)],
        [square, eq, asked],
      ),
      options: numbers(2, 3, 5, 8, 14),
      key: 2,
    },
    {
      scene: rows(
        [heart, plus, heart, plus, heart, eq, N(9)],
        [heart, plus, heart, plus, star, eq, N(10)],
        [star, eq, asked],
      ),
      options: numbers(1, 3, 4, 7, 10),
      key: 2,
    },
    {
      scene: rows([orange, plus, orange, plus, N(3), eq, orange, plus, N(8)], [orange, eq, asked]),
      options: numbers(2, 3, 5, 8, 11),
      key: 2,
    },
    {
      scene: rows(
        [star, plus, star, eq, circle],
        [circle, plus, star, eq, N(9)],
        [circle, eq, asked],
      ),
      options: numbers(2, 3, 6, 9, 12),
      key: 2,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "shapes", question: { ask: "value" }, ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.scene));
  const gallerys = [
    { scene: gallery[1], question: { ask: "value" }, options: numbers(2, 3, 4, 7, 8), key: 1 },
    {
      scene: gallery[15],
      question: { ask: "row-value" },
      options: numbers(13, 15, 20, 25, 40),
      key: 2,
    },
  ];
  for (const task of gallerys)
    for (const turned of turns({ solver: "shapes", ...task }))
      assert.deepEqual(checkTask(turned), []);
});
