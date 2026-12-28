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
    'rows[2]: row-value asks the total of shapes joined by +, as "circle + triangle = ?", or of a number times a shape',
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

/** L is a row of letters and numbers as it reads, "3 × x + y = 62". */
const L = (row: string) =>
  row
    .split(" ")
    .map((word) => (/^[-+×=<>]$/.test(word) ? { op: word } : word === "?" ? asked : N(word)));
const lettered = (...all: string[]) => rows(...all.map(L));

test("a letter stands for a number, the same in every row", () => {
  assert.deepEqual(ask(lettered("3 × x + y = 62", "x + y = 28", "y = ?"), { ask: "value" }), {
    proved: true,
    answer: { number: 11 },
    reads: ["rows[0]", "rows[1]", "rows[2]"],
  });
  const ring = lettered("x + y = 30", "y + n = 50", "x + n = 40", "x + y + n = ?");
  assert.deepEqual(answer(ring, { ask: "row-value" }), { number: 60 });
  const four = lettered("x = 7", "y = 2 × x", "n - y = 5", "k = n × 3 - 1", "k + 2 × y = ?");
  assert.deepEqual(answer(four, { ask: "row-value" }), { number: 84 });
  assert.deepEqual(answer(lettered("x = 5000", "4 × x = y", "y = ?"), { ask: "value" }), {
    number: 20000,
  });
});

test("letters are proved by the equations alone, and the rows left open give candidates", () => {
  const open = ask(lettered("x + y = 5", "x = ?"), { ask: "value" });
  assert.deepEqual(!open.proved && open.candidates, numbers(1, 2, 3, 4));
  assert.equal(!open.proved && open.why, "the rows allow each of 1, 2, 3, 4 for the letter asked");
  // From 1 the two numbers are sure, but a child may try 0.
  assert.equal(
    answer(lettered("x + y = 2", "x = ?"), { ask: "value" }),
    "the equations alone do not fix every letter",
  );
  assert.equal(
    answer(lettered("2 × x = 8", "y + n = 7", "x = ?"), { ask: "value" }),
    "the rows leave the letter y more than one number",
  );
  assert.equal(
    answer(lettered("2 × x = 7", "x = ?"), { ask: "value" }),
    "no whole numbers for the letters make every row hold",
  );
  assert.equal(
    answer(lettered("x = 3", "y = 5", "x > y", "x + y = ?"), { ask: "row-value" }),
    "no whole numbers for the letters make every row hold",
  );
  assert.deepEqual(answer(lettered("x = 3", "y = 5", "x < y", "x + y = ?"), { ask: "row-value" }), {
    number: 8,
  });
});

test("another letter, a letter beside a shape and a letter times a letter are refused", () => {
  assert.deepEqual(refused(lettered("a + x = 5", "x = ?"), { ask: "value" }), [
    "rows[0].items[0]: a is no letter value reads; a number's letter is x, y, n or k",
  ]);
  const mixed = rows([triangle, plus, N("x"), eq, N(8)], [N("x"), eq, asked]);
  assert.deepEqual(refused(mixed, { ask: "value" }), [
    "rows[0].items[0]: a shape beside a letter; name every number by a shape, or every one by a letter",
  ]);
  assert.deepEqual(refused(lettered("x × y = 12", "x = ?"), { ask: "value" }), [
    "rows[0]: value reads no letter times a letter",
  ]);
  assert.deepEqual(refused(lettered("x + y = 12", "x × y = ?"), { ask: "row-value" }), [
    'rows[1]: row-value asks the total of shapes joined by +, as "circle + triangle = ?", or of a number times a shape',
  ]);
});

test("row-value is proved when the equations fix the row though a shape stays open", () => {
  const heart = P("heart", "pink");
  const chain = rows(
    [triangle, plus, circle, eq, N(30)],
    [circle, plus, square, eq, N(40)],
    [square, plus, heart, eq, N(50)],
    [triangle, plus, heart, eq, asked],
  );
  assert.deepEqual(answer(chain, { ask: "row-value" }), { number: 40 });
  const times = { op: "×" };
  const twice = rows(
    [triangle, plus, circle, eq, N(300)],
    [N(2), times, triangle, plus, N(2), times, circle, eq, asked],
  );
  assert.deepEqual(answer(twice, { ask: "row-value" }), { number: 600 });
  // The difference is known, but the triangle is over every number the rows show.
  const over = rows(
    [triangle, eq, circle, plus, N(100)],
    [circle, plus, square, eq, N(50)],
    [triangle, plus, square, eq, asked],
  );
  assert.deepEqual(answer(over, { ask: "row-value" }), { number: 150 });
  // The row is fixed, but no numbers from 1 make the others hold.
  const none = rows(
    [triangle, plus, circle, eq, N(1)],
    [triangle, plus, circle, plus, N(4), eq, asked],
  );
  assert.equal(
    answer(none, { ask: "row-value" }),
    "no whole numbers for the shapes make every row hold",
  );
  // A single shape is asked, and another stays open: a row says what the task does not need.
  const loose = rows([triangle, eq, N(8)], [circle, plus, square, eq, N(7)], [triangle, eq, asked]);
  assert.equal(
    answer(loose, { ask: "value" }),
    "the rows leave the blue circle more than one number",
  );
});

test("a total the equations fix is found in any order of the rows and the shapes, however large", () => {
  const times = { op: "×" };
  const parts = {
    five: [[N(5), times, triangle], [circle], [square]],
    two: [[N(2), times, triangle], [circle], [square]],
    asks: [[circle], [square]],
  };
  const orders = (ways: unknown[][]): unknown[][][] =>
    ways.length < 2
      ? [ways]
      : ways.flatMap((w, i) => orders(ways.filter((_, j) => j !== i)).map((o) => [w, ...o]));
  const sum = (ways: unknown[][]) => ways.flatMap((w, i) => (i === 0 ? w : [plus, ...w]));
  for (const five of orders(parts.five))
    for (const two of orders(parts.two))
      for (const asks of orders(parts.asks)) {
        const three = [
          [...sum(five), eq, N(231)],
          [...sum(two), eq, N(117)],
          [...sum(asks), eq, asked],
        ];
        for (const lines of [three, three.toReversed()])
          assert.deepEqual(answer(rows(...lines), { ask: "row-value" }), { number: 41 });
      }
  assert.deepEqual(
    answer(lettered("7 × x + y + n = 99999", "2 × x + y + n = 49999", "y + n = ?"), {
      ask: "row-value",
    }),
    { number: 29999 },
  );
  // Two rows that contradict each other, or an odd total of pairs, have no filling at all.
  const nothing = "no whole numbers for the letters make every row hold";
  assert.equal(
    answer(lettered("x + y = 50000", "x + y = 50001", "x + y + n = ?"), { ask: "row-value" }),
    nothing,
  );
  assert.equal(
    answer(lettered("2 × x + 2 × y = 90001", "x + y + 1 = ?"), { ask: "row-value" }),
    nothing,
  );
  // The comparisons leave the open letters no room, or just enough.
  const pinched = (row: string) =>
    answer(lettered("x + y = 5000", "x > 4998", row, "x + y + 1 = ?"), { ask: "row-value" });
  assert.equal(pinched("y > 1"), nothing);
  assert.deepEqual(pinched("y < 2"), { number: 5001 });
});

test("a proof of rows of sums is the one answer of every number tried", () => {
  let x = 3;
  const roll = (n: number) => {
    x = (x * 48271) % 2147483647;
    return x % n;
  };
  const seen = { proved: 0, open: 0, none: 0 };
  const names = ["x", "y", "n"];
  const top = 9;
  for (let k = 0; k < 150; k++) {
    const real = names.map(() => 1 + roll(5));
    const count = 1 + roll(3);
    const told = Array.from({ length: count }, () => {
      // Room for ten items: no more than one number of the row stands twice.
      const by = names.map(() => roll(2));
      by[roll(3)]! += roll(2);
      if (!by.some((b) => b > 0)) by[0] = 1;
      const total = by.reduce((sum, b, i) => sum + b * real[i]!, 0) + (roll(12) === 0 ? 1 : 0);
      return { by, total };
    });
    const want: number[] = [1, roll(2), roll(2)];
    const say = (by: number[]) =>
      by
        .flatMap((b, i) => (b === 0 ? [] : [b === 1 ? names[i]! : `${b} × ${names[i]}`]))
        .join(" + ");
    const single = want[1] === 0 && want[2] === 0;
    const scene = lettered(
      ...told.map(({ by, total }) => `${say(by)} = ${total}`),
      `${say(want)} = ?`,
    );
    const answers = new Set<number>();
    for (let a = 1; a <= top; a++)
      for (let b = 1; b <= top; b++)
        for (let c = 1; c <= top; c++) {
          const worth = (by: number[]) => by[0]! * a + by[1]! * b + by[2]! * c;
          if (told.every(({ by, total }) => worth(by) === total)) answers.add(worth(want));
        }
    const proof = ask(scene, { ask: single ? "value" : "row-value" });
    if (proof.proved) {
      seen.proved++;
      assert.deepEqual([...answers], [(proof.answer as { number: number }).number]);
    } else if (answers.size === 0) {
      seen.none++;
      assert.deepEqual(proof.candidates, []);
    } else {
      seen.open++;
      if (answers.size > 1) assert.ok(proof.candidates.length > 1, JSON.stringify(scene));
    }
  }
  assert.ok(seen.proved > 20 && seen.open > 20 && seen.none > 3, JSON.stringify(seen));
});
