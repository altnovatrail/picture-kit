import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { magicSolver } from "../src/solve/magic.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("magic");
const slot = { ask: "slot" };
const answer = (scene: unknown, givens?: unknown) => {
  const proof = prove("magic", scene, slot, givens);
  return proof.proved ? proof.answer : proof.why;
};
const refused = (scene: unknown, givens?: unknown, question: unknown = slot) => {
  try {
    prove("magic", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const asked = { ask: true };
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const triangle = (slots: unknown[], more: object = {}) => ({
  kind: "magic",
  shape: "triangle",
  slots,
  ...more,
});

test("slot fills a figure with the cards of its pool, and reads the places, the sums and the pool", () => {
  assert.deepEqual(prove("magic", gallery[1], slot), {
    proved: true,
    answer: { number: 3 },
    reads: [
      "slots[0]",
      "slots[1]",
      "slots[2]",
      "slots[3]",
      "slots[4]",
      "sums[0]",
      "sums[1]",
      "pool",
    ],
  });
  assert.deepEqual(answer(gallery[3]), { number: 4 });
  assert.deepEqual(answer(gallery[11]), { number: 4 });
  assert.deepEqual(answer(gallery[12]), { number: 1 });
});

test("with no sums, every line adds up to one sum, shown by a full line or found from the cards", () => {
  assert.deepEqual(answer(gallery[2]), { number: 1 });
  assert.deepEqual(answer(gallery[5]), { number: 1 });
  assert.deepEqual(answer(gallery[4]), { number: 5 });
  assert.deepEqual(answer(gallery[8]), { number: 6 });
  assert.deepEqual(answer(gallery[9]), { number: 8 });
  assert.deepEqual(answer(gallery[10]), { number: 9 });
});

test("the sum the statement gives stands for every line with no tag", () => {
  assert.deepEqual(answer(gallery[6], { sum: 15 }), { number: 3 });
  const nulls = triangle([7, asked, null, 5, 4, null], { sums: [null, null, null] });
  assert.deepEqual(answer(nulls, { sum: 12 }), { number: 2 });
  const some = triangle([7, asked, null, 5, 4, null], { sums: [12, null, 12] });
  assert.deepEqual(answer(some, { sum: 12 }), { number: 2 });
});

test("places with the same text hold the same number", () => {
  const tied = triangle(["a", 3, "a", asked, 2, null], { sums: [9, 10, 9] });
  assert.deepEqual(answer(tied), { number: 5 });
  const free = triangle(["a", 3, "b", asked, 2, null], { sums: [9, 10, 9] });
  assert.equal(prove("magic", free, slot).proved, false);
});

test("a figure that does not decide gives the candidates; one that cannot add up gives none", () => {
  const open = {
    kind: "magic",
    shape: "cross",
    slots: [asked, null, null, null, null],
    sums: [9, 9],
    pool: [1, 2, 3, 4, 5],
  };
  const proof = prove("magic", open, slot);
  assert.deepEqual(!proof.proved && proof.candidates, numbers(1, 2, 4, 5));
  assert.deepEqual(
    checkTask({
      solver: "magic",
      scene: open,
      question: slot,
      options: [{ undecided: true }, ...numbers(1, 3)],
      key: 0,
    }),
    [],
  );
  const wrong = triangle([1, null, 2, null, 3, asked], { sums: [20, 20, 20], pool: [4, 5, 6] });
  const none = prove("magic", wrong, slot);
  assert.deepEqual(!none.proved && none.candidates, []);
  assert.match(String(answer(wrong)), /no way to fill the open places makes every line add up/);
});

test("the search names its limit when it passes it", () => {
  const big = {
    kind: "magic",
    shape: "grid",
    slots: [asked, null, null, null, null, null, null, null, null],
    sums: [9999, 9999, 9999, 9999, 9999, 9999],
  };
  assert.match(String(answer(big)), /stopped after 1000000 tries/);
});

test("a figure slot cannot answer is refused with its path", () => {
  assert.deepEqual(refused(gallery[0]), [
    'slots: slot needs exactly one {"ask": true}, the place it asks; the figure has 0',
  ]);
  assert.deepEqual(refused(gallery[7]), [
    'slots: slot needs exactly one {"ask": true}, the place it asks; the figure has 0',
    "sums[2]: asks the sum of a line, and slot asks a place",
  ]);
  const nulls = triangle([7, asked, null, 5, 4, null], { sums: [null, 12, 12], pool: [1, 2, 3] });
  assert.deepEqual(refused(nulls), [
    "sums[0]: shows no sum; givens.sum gives the sum the statement names",
  ]);
  assert.deepEqual(refused(gallery[11], { sum: 10 }), ["givens.sum: every line shows its own sum"]);
  assert.deepEqual(
    refused({ ...(gallery[1] as object), pool: [1, 2, "A", 4, 5], facts: undefined }),
    ["pool[2]: A is no number to place"],
  );
  assert.deepEqual(refused(gallery[6]), [
    "slots[2]: lies on no line whose sum is known, and there is no pool; nothing bounds it",
    "slots[3]: lies on no line whose sum is known, and there is no pool; nothing bounds it",
    "slots[5]: lies on no line whose sum is known, and there is no pool; nothing bounds it",
    "slots[6]: lies on no line whose sum is known, and there is no pool; nothing bounds it",
    "slots[7]: lies on no line whose sum is known, and there is no pool; nothing bounds it",
    "slots[8]: lies on no line whose sum is known, and there is no pool; nothing bounds it",
  ]);
  assert.deepEqual(refused(gallery[1], 9), ["givens: must be an object"]);
  assert.deepEqual(refused(gallery[1], { sum: -1, sums: 2 }), [
    "givens.sums: not a member of the givens of a magic figure",
    "givens.sum: must be from 0 to 99999",
  ]);
  assert.deepEqual(refused(gallery[1], undefined, { ask: "sum" }), [
    "question.ask: must be one of slot",
  ]);
});

test("the facts of a magic figure are its numbers, its sums shown and its cards", () => {
  assert.deepEqual(magicSolver.facts(gallery[7] as never), [
    "sums[0]",
    "sums[1]",
    "sums[3]",
    "sums[4]",
    "sums[5]",
    ...Array.from({ length: 9 }, (_, i) => `pool[${i}]`),
  ]);
  assert.deepEqual(magicSolver.facts(gallery[2] as never), [
    "slots[0]",
    "slots[1]",
    "slots[2]",
    "slots[3]",
    "slots[4]",
  ]);
  assert.equal(magicSolver.solve(undefined, slot as never, {}).proved, false);
});

test("the figures of the topic number-puzzles prove their keys under every order of the options", () => {
  const tasks = [
    {
      scene: triangle([7, asked, null, 5, 4, null], {
        sums: [null, null, null],
        pool: [1, 2, 3],
        facts: { values: [7, 2, 3, 5, 4, 1] },
      }),
      givens: { sum: 12 },
      options: numbers(1, 2, 3, 5, 7),
      key: 1,
    },
    { scene: gallery[1], options: numbers(1, 2, 3, 4, 5), key: 2 },
    { scene: gallery[11], options: numbers(2, 4, 5, 6, 10), key: 1 },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "magic", question: slot, ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.scene));
});

const ring = (shape: string, slots: unknown[], more: object = {}) => ({
  kind: "magic",
  shape,
  rule: "neighbours",
  slots,
  ...more,
});

test("in a ring of neighbours slot finds a box or a circle, though the circles may take many numbers", () => {
  const boxes = ring("square", [null, 130, null, 90, null, 110, null, asked]);
  assert.deepEqual(prove("magic", boxes, slot), {
    proved: true,
    answer: { number: 150 },
    reads: Array.from({ length: 8 }, (_, i) => `slots[${i}]`),
  });
  assert.deepEqual(answer(ring("triangle", [35, 80, null, 105, null, asked])), { number: 95 });
  // Three boxes of a triangle give the circles too.
  assert.deepEqual(answer(ring("triangle", [asked, 80, null, 105, null, 95])), { number: 35 });
  assert.deepEqual(answer(ring("triangle", ["a", 10, "a", 12, asked, null])), { number: 7 });
  assert.deepEqual(answer(ring("square", [500, 1000, 500, asked, 1, null, 0, null])), {
    number: 501,
  });
  const circle = prove(
    "magic",
    ring("square", [asked, 130, null, 90, null, 110, null, null]),
    slot,
  );
  assert.ok(!circle.proved);
  assert.deepEqual(circle.candidates.slice(0, 2), numbers(40, 41));
  assert.equal(circle.candidates.length, 10);
  assert.match(circle.why, /^the figure allows for the place asked each of: 40, .* and 81 more$/);
  for (const turned of turns({
    solver: "magic",
    question: slot,
    scene: boxes,
    options: numbers(40, 70, 90, 150, 240),
    key: 3,
  }))
    assert.deepEqual(checkTask(turned), []);
});

test("a ring that no numbers fill, or only a box over 10000, has no answer", () => {
  const none = "no numbers in the circles make every box the sum of its two";
  // The three boxes make an odd sum, and every circle is in two of them.
  assert.equal(answer(ring("triangle", [asked, 80, null, 105, null, 96])), none);
  assert.equal(answer(ring("triangle", [90, 80, null, 105, null, asked])), none);
  assert.equal(answer(ring("triangle", [1, 3, 1, 4, 3, asked])), none);
  assert.equal(
    answer(ring("triangle", [6000, asked, 5000, null, 0, null])),
    "every way to fill the figure puts more than 10000 in a box",
  );
  // Neither does one where many numbers fit the place asked, each beside a box over 10000.
  assert.equal(
    answer(ring("square", [10000, null, 1, 6, null, 6, asked, null])),
    "every way to fill the figure puts more than 10000 in a box",
  );
  // Two circles are free, and the box between them takes many numbers.
  const wide = ring("square", [null, 1000, null, null, null, 1000, null, asked]);
  const proof = prove("magic", wide, slot);
  assert.deepEqual(!proof.proved && proof.candidates.slice(0, 2), numbers(0, 1));
});

test("slot refuses a ring it cannot bound, or a sum", () => {
  assert.deepEqual(refused(ring("triangle", [null, 80, null, null, null, asked])), [
    "slots[4]: a circle with no number, beside no box that shows one; nothing bounds it",
  ]);
  assert.deepEqual(refused(ring("triangle", [1, asked, 2, asked, 3, null]), { sum: 9 }), [
    'slots: slot needs exactly one {"ask": true}, the place it asks; the figure has 2',
    "givens.sum: a figure of the rule neighbours has no line sums",
  ]);
  assert.deepEqual(magicSolver.facts(ring("triangle", [35, 80, null, 105, null, asked]) as never), [
    "slots[0]",
    "slots[1]",
    "slots[3]",
  ]);
});

test("a ring proves what trying every number in every circle proves", () => {
  let seed = 7;
  const random = (most: number) => {
    seed = (seed * 48271) % 2147483647;
    return seed % most;
  };
  let proved = 0;
  let open = 0;
  let empty = 0;
  for (let round = 0; round < 400; round++) {
    const k = 3 + random(2);
    const circles = Array.from({ length: k }, () => random(7));
    const full = circles.flatMap((c, i) => [c, c + circles[(i + 1) % k]!]);
    if (random(6) === 0) full[1]! += 1;
    const slots = full.map((v, i): unknown => (random(10) < (i % 2 ? 7 : 2) ? v : null));
    const place = random(2 * k);
    slots[place] = asked;
    const bounded = circles.every(
      (_, i) =>
        typeof slots[2 * i] === "number" ||
        typeof slots[2 * i + 1] === "number" ||
        typeof slots[(2 * i + 2 * k - 1) % (2 * k)] === "number",
    );
    if (!bounded) continue;
    const want = new Set<number>();
    const most = 14;
    for (let code = 0; code < most ** k; code++) {
      const c = Array.from({ length: k }, (_, i) => Math.floor(code / most ** i) % most);
      const filled = c.flatMap((v, i) => [v, v + c[(i + 1) % k]!]);
      if (slots.every((s, i) => typeof s !== "number" || s === filled[i])) want.add(filled[place]!);
    }
    const proof = prove("magic", ring(k === 3 ? "triangle" : "square", slots), slot);
    const got = proof.proved ? [proof.answer] : proof.candidates;
    const all = [...want].sort((a, b) => a - b);
    assert.deepEqual(got, numbers(...all.slice(0, 10)), JSON.stringify(slots));
    if (proof.proved) proved++;
    else if (all.length > 0) open++;
    else empty++;
  }
  assert.ok(proved > 50 && open > 50 && empty > 5, `${proved}, ${open}, ${empty}`);
});
