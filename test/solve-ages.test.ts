import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { agesSolver } from "../src/solve/ages.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { turns } from "./uses.ts";

const answer = (question: unknown, givens: unknown) => {
  const proof = prove("ages", undefined, question, givens);
  return proof.proved ? proof.answer : proof.why;
};
const refused = (question: unknown, givens: unknown, scene?: unknown) => {
  try {
    prove("ages", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const age = (who: string, years: number, when: object = {}) => ({ who, age: years, ...when });
const given = (people: string[], ...clues: object[]) => ({ people, clues });

test("the topic's five examples prove their keys, read from no scene", () => {
  assert.deepEqual(
    prove("ages", undefined, { ask: "age", who: "Mila", in: 5 }, given(["Mila"], age("Mila", 8))),
    { proved: true, answer: { number: 13 }, reads: [] },
  );
  assert.deepEqual(
    answer(
      { ask: "age-gap", a: "Noor", b: "Kai", in: 10 },
      given(["Kai", "Noor"], age("Kai", 7), age("Noor", 11)),
    ),
    { number: 4 },
  );
  assert.deepEqual(
    answer(
      { ask: "age", who: "Dad", ago: 5 },
      given(["Lena", "Dad"], { who: "Dad", older: "Lena", by: 28 }, age("Lena", 9)),
    ),
    { number: 32 },
  );
  assert.deepEqual(
    answer(
      { ask: "sum-of-ages", of: ["Ana", "Teo"], in: 4 },
      given(["Ana", "Teo"], age("Ana", 6), age("Teo", 9)),
    ),
    { number: 23 },
  );
  assert.deepEqual(
    answer(
      { ask: "years-until", sum: ["Gran", "Omar"], is: 90 },
      given(["Omar", "Gran"], age("Gran", 64), age("Omar", 8)),
    ),
    { number: 9 },
  );
  assert.deepEqual(agesSolver.facts(undefined), []);
});

test("every kind of clue and time is kept, the ages found one from another", () => {
  // In 3 years Ola will be as old as Ben is now; Ben is 10.
  assert.deepEqual(
    answer(
      { ask: "age", who: "Ola" },
      given(["Ola", "Ben"], { who: "Ola", "as-old-as": "Ben", in: 3 }, age("Ben", 10)),
    ),
    { number: 7 },
  );
  // 2 years ago Ola was as old as Ben is now; Ola is 9, found from Ben's side of the clue.
  assert.deepEqual(
    answer(
      { ask: "age", who: "Ben" },
      given(["Ben", "Ola"], age("Ola", 9), { who: "Ola", "as-old-as": "Ben", ago: 2 }),
    ),
    { number: 7 },
  );
  // 5 years ago Ana was as old as Ben is now: Ben is 3, the clue's time being Ana's, not Ben's.
  assert.deepEqual(
    answer(
      { ask: "age", who: "Ben" },
      given(["Ana", "Ben"], age("Ana", 8), { who: "Ana", "as-old-as": "Ben", ago: 5 }),
    ),
    { number: 3 },
  );
  // Twins whose ages added up to 12 three years ago.
  assert.deepEqual(
    answer(
      { ask: "age", who: "Ana" },
      given(
        ["Ana", "Teo"],
        { who: "Ana", older: "Teo", by: 0 },
        { sum: ["Ana", "Teo"], is: 12, ago: 3 },
      ),
    ),
    { number: 9 },
  );
  // Teo is older by 3, found from Ana: the older one's age comes from the younger's.
  assert.deepEqual(
    answer(
      { ask: "age", who: "Ana", in: 2 },
      given(["Teo", "Ana"], age("Teo", 10, { ago: 1 }), { who: "Teo", older: "Ana", by: 3 }),
    ),
    { number: 10 },
  );
  assert.deepEqual(
    answer({ ask: "years-until", who: "Mila", age: 20 }, given(["Mila"], age("Mila", 8))),
    { number: 12 },
  );
  assert.deepEqual(
    answer({ ask: "years-ago", who: "Mila", age: 5 }, given(["Mila"], age("Mila", 8))),
    { number: 3 },
  );
  assert.deepEqual(
    answer(
      { ask: "years-ago", sum: ["Ana", "Teo"], is: 11 },
      given(["Ana", "Teo"], age("Ana", 6), age("Teo", 9)),
    ),
    { number: 2 },
  );
});

test("a question the worlds answer two ways, or none, proves nothing", () => {
  const p = prove(
    "ages",
    undefined,
    { ask: "age", who: "Kai" },
    given(["Kai", "Noor"], { sum: ["Kai", "Noor"], is: 20 }),
  );
  assert.ok(!p.proved && p.candidates.length >= 2);
  assert.ok(!p.proved && p.why.endsWith("and more"));
  assert.equal(
    answer(
      { ask: "age-gap", a: "Kai", b: "Noor" },
      given(["Kai", "Noor"], age("Kai", 7), age("Noor", 11)),
    ),
    "Kai is no older than Noor",
  );
  assert.equal(
    answer(
      { ask: "sum-of-ages", of: ["Ana", "Teo"], in: 40 },
      given(["Ana", "Teo"], age("Ana", 30), age("Teo", 9)),
    ),
    "the ages add up to 119, more than 100",
  );
  assert.equal(
    answer({ ask: "years-until", who: "Mila", age: 5 }, given(["Mila"], age("Mila", 8))),
    "the age is not reached in whole years from now",
  );
  assert.equal(
    answer(
      { ask: "years-until", sum: ["Ana", "Teo"], is: 16 },
      given(["Ana", "Teo"], age("Ana", 6), age("Teo", 9)),
    ),
    "the sum is not reached in whole years from now",
  );
  assert.equal(
    answer(
      { ask: "years-ago", sum: ["Ana", "Teo"], is: 3 },
      given(["Ana", "Teo"], age("Ana", 2), age("Teo", 7)),
    ),
    "someone it names was not yet 1 year old then",
  );
  assert.equal(
    answer({ ask: "age", who: "Mila", ago: 9 }, given(["Mila"], age("Mila", 8))),
    "someone it names is not yet 1 year old at the time asked",
  );
  assert.equal(
    answer(
      { ask: "age", who: "Ana" },
      given(["Ana", "Teo"], age("Ana", 6), { who: "Teo", older: "Ana", by: 3 }, age("Teo", 4)),
    ),
    "no ages keep every clue",
  );
});

test("a full task of five options proves its key under every order of the options", () => {
  const task = {
    solver: "ages",
    question: { ask: "years-until", sum: ["Gran", "Omar"], is: 90 },
    givens: given(["Omar", "Gran"], age("Gran", 64), age("Omar", 8)),
    options: [9, 18, 26, 10, 4].map((number) => ({ number })),
    key: 0,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
});

test("each wrong question, givens or scene is refused with its path", () => {
  assert.deepEqual(refused({ ask: "age", who: "Mila" }, undefined), [
    'givens: must be an object with people and clues, as {"people": ["Mila"], …}',
  ]);
  assert.deepEqual(
    refused({ ask: "age", who: "Mila" }, given(["Mila"], age("Mila", 8)), {
      kind: "machine",
      chains: [{ ops: ["+5"], values: [8, "?"] }],
    }),
    ["scene.kind: the solver ages reads no scene"],
  );
  assert.deepEqual(
    refused(
      { ask: "age", who: "Ola", in: 3, ago: 2 },
      { people: ["Ola", "Ola"], clues: [age("Ola", 0), "old"], when: 1 },
    ),
    [
      "givens.when: not a member of the givens of ages",
      "givens.people[1]: is named twice",
      "givens.clues[0].age: must be from 1 to 100",
      'givens.clues[1]: must be a clue, as {"who": "Mila", "age": 8}',
      "question.ago: a time is in some years or some years ago, not both",
    ],
  );
  assert.deepEqual(
    refused(
      { ask: "age-gap", a: "Ana", b: "Ana" },
      given(
        ["Ana", "Teo"],
        { who: "Ana", older: "Ana", by: 2 },
        { sum: ["Teo", "Teo"], is: 1, in: 60 },
        { who: "Teo", "as-old-as": "Teo" },
      ),
    ),
    [
      "givens.clues[0].older: is the same person as who",
      "givens.clues[1].sum[1]: is named twice",
      "givens.clues[1].is: must be from 2 to 400",
      "givens.clues[1].in: must be from 1 to 50",
      "givens.clues[2].as-old-as: is the same person as who",
      "givens.clues[2].in: as-old-as compares a time with now; give in or ago",
      "question.b: is the same person as question.a",
    ],
  );
  assert.deepEqual(
    refused({ ask: "years-until", who: "Ana", is: 20 }, given(["Ana"], age("Ana", 6))),
    ["question: years-until takes who and age, or sum and is"],
  );
  assert.deepEqual(
    refused({ ask: "years-ago", sum: ["Ana", "Bo"], is: 200 }, given(["Ana"], age("Ana", 6))),
    ["question.sum[1]: must be one of givens.people", "question.is: must be from 2 to 100"],
  );
  assert.deepEqual(
    refused({ ask: "years-ago", who: "Ana", age: 0 }, given(["Ana"], age("Ana", 6))),
    ["question.age: must be from 1 to 100"],
  );
  assert.deepEqual(
    refused(
      { ask: "sum-of-ages", of: ["Ana"] },
      given(["Ana", "Teo"], age("Ana", 6), age("Teo", 9)),
    ),
    ["question.of: must hold at least 2"],
  );
  assert.deepEqual(refused({ ask: "age", who: "Ana" }, given(["Ana", "Teo"], age("Ana", 6))), [
    "givens.people[1]: no clue and not the question names Teo",
  ]);
  assert.deepEqual(
    refused({ ask: "age", who: "Ana" }, given(["Ana", "Teo"], age("Ana", 6), age("Teo", 9))),
    ["givens.clues[1]: the answer holds without it; the task does not need it"],
  );
});

test("a search that grows too long stops and proves nothing", () => {
  const p = prove(
    "ages",
    undefined,
    { ask: "age", who: "A" },
    given(["A", "B", "C", "D"], { sum: ["A", "B", "C", "D"], is: 200 }),
  );
  assert.ok(!p.proved && p.why.startsWith("the search stopped"));
});
