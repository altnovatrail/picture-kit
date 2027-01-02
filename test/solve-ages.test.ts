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

const times = (who: string, n: number, of: string, when: object = {}) => ({
  who,
  times: n,
  of,
  ...when,
});

test("a clue of times as old holds at its time, found from either person", () => {
  // Dad is 4 times as old as Nia, and 27 years older: 36 and 9.
  const older = { who: "Dad", older: "Nia", by: 27 };
  assert.deepEqual(
    answer({ ask: "age", who: "Nia" }, given(["Dad", "Nia"], times("Dad", 4, "Nia"), older)),
    { number: 9 },
  );
  assert.deepEqual(
    answer(
      { ask: "age", who: "Dad" },
      given(["Nia", "Dad"], age("Nia", 7), times("Dad", 4, "Nia", { in: 2 })),
    ),
    { number: 34 },
  );
  assert.deepEqual(
    answer(
      { ask: "age", who: "Nia" },
      given(["Nia", "Dad"], age("Dad", 34), times("Dad", 5, "Nia", { ago: 4 })),
    ),
    { number: 10 },
  );
  // 35 is no whole number of times 4, so no whole age of Nia keeps the clue.
  assert.equal(
    answer(
      { ask: "age", who: "Nia" },
      given(["Nia", "Dad"], age("Dad", 35), times("Dad", 4, "Nia")),
    ),
    "no ages keep every clue",
  );
  // Both 3 years ago: Nia, 3 now, was not yet 1 year old then.
  assert.equal(
    answer(
      { ask: "age", who: "Dad" },
      given(["Nia", "Dad"], age("Nia", 3), times("Dad", 4, "Nia", { ago: 3 })),
    ),
    "no ages keep every clue",
  );
  const open = prove(
    "ages",
    undefined,
    { ask: "age", who: "Dad" },
    given(["Dad", "Nia"], times("Dad", 4, "Nia")),
  );
  assert.ok(!open.proved && open.candidates.length === 25);
});

test("years until, and since, one is so many times as old as another", () => {
  const family = (dad: number, nia: number) =>
    given(["Dad", "Nia"], age("Dad", dad), age("Nia", nia));
  const until = (n: number) => ({ ask: "years-until", ...times("Dad", n, "Nia") });
  const ago = (n: number) => ({ ask: "years-ago", ...times("Dad", n, "Nia") });
  assert.deepEqual(answer(until(4), family(33, 3)), { number: 7 });
  assert.deepEqual(answer(ago(4), family(40, 13)), { number: 4 });
  assert.equal(
    answer(until(4), family(34, 3)),
    "Dad is not 4 times as old as Nia a whole number of years from now",
  );
  // 4 times as old now, so neither from now nor before now.
  assert.equal(
    answer(until(4), family(32, 8)),
    "Dad is not 4 times as old as Nia a whole number of years from now",
  );
  assert.equal(
    answer(ago(4), family(32, 8)),
    "Dad is not 4 times as old as Nia a whole number of years before now",
  );
  // Twins, or a younger one, would have been so 0 or fewer years after a birth.
  assert.equal(answer(ago(2), family(8, 8)), "someone it names was not yet 1 year old then");
  assert.equal(answer(until(2), family(90, 30)), "Dad would be 120 then, more than 100");
  const task = {
    solver: "ages",
    question: until(4),
    givens: family(33, 3),
    options: [7, 9, 10, 21, 30].map((number) => ({ number })),
    key: 0,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
});

test("the years of times as old agree with trying every year", () => {
  for (let who = 1; who <= 60; who += 1)
    for (let of = 1; of <= 20; of += 3)
      for (const n of [2, 3, 5, 9])
        for (const [q, way] of [
          ["years-until", 1],
          ["years-ago", -1],
        ] as const) {
          const years: number[] = [];
          for (let y = 1; y <= 100; y++) {
            const [a, b] = [who + way * y, of + way * y];
            if (a >= 1 && b >= 1 && a <= 100 && a === n * b) years.push(y);
          }
          const got = answer(
            { ask: q, ...times("Dad", n, "Nia") },
            given(["Dad", "Nia"], age("Dad", who), age("Nia", of)),
          );
          if (years.length === 1) assert.deepEqual(got, { number: years[0] });
          else assert.equal(typeof got, "string");
          assert.ok(years.length < 2);
        }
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
    ["question: years-until takes who and age, or sum and is, or who, times and of"],
  );
  assert.deepEqual(
    refused(
      { ask: "years-until", who: "Ana", age: 9, times: 2, of: "Bo" },
      given(["Ana"], age("Ana", 6)),
    ),
    ["question: years-until takes who and age, or sum and is, or who, times and of"],
  );
  assert.deepEqual(
    refused(
      { ask: "years-until", who: "Ana", times: 10, of: "Ana" },
      given(["Ana"], { who: "Ana", times: 1, of: "Bo", by: 2, in: 0 }),
    ),
    [
      "givens.clues[0].by: not a member of a clue of times as old",
      "givens.clues[0].times: must be from 2 to 9",
      "givens.clues[0].of: must be one of givens.people",
      "givens.clues[0].in: must be from 1 to 50",
      "question.times: must be from 2 to 9",
      "question.of: is the same person as who",
    ],
  );
  assert.deepEqual(
    refused({ ask: "years-ago", who: "Ana", times: 2 }, given(["Ana"], age("Ana", 6))),
    ["question.of: must be one of givens.people"],
  );
  assert.deepEqual(
    refused({ ask: "years-ago", sum: ["Ana", "Bo"], is: 401 }, given(["Ana"], age("Ana", 6))),
    ["question.sum[1]: must be one of givens.people", "question.is: must be from 2 to 400"],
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

test("four ages told by what they add up to alone are proved by their sum, whatever it is", () => {
  const all = ["A", "B", "C", "D"];
  const four = (is: number, when: object = {}) => given(all, { sum: all, is, ...when });
  for (const is of [20, 90, 200, 380]) {
    assert.deepEqual(answer({ ask: "sum-of-ages", of: all, in: 3 }, four(is)), { number: is + 12 });
    assert.deepEqual(answer({ ask: "years-until", sum: all, is: is + 20 }, four(is)), {
      number: 5,
    });
  }
  assert.equal(
    answer({ ask: "sum-of-ages", of: all, in: 10 }, four(380)),
    "A would be 105 then, more than 100",
  );
  assert.equal(
    answer({ ask: "age", who: "A" }, four(200)),
    "the ages that keep every clue answer 1, 2, 3 and more",
  );
  // Two named apart from the other two, whose ages only add up.
  assert.equal(answer({ ask: "age-gap", a: "A", b: "B" }, four(200)), "A is no older than B");
  const two = given(all, { sum: all, is: 130 }, { who: "A", age: 40 }, { who: "B", age: 38 });
  assert.deepEqual(answer({ ask: "sum-of-ages", of: ["C", "D"] }, two), { number: 52 });
});

test("how many years ago is told by one sum alone, some ages it allows being too young then", () => {
  const ago = (is: number, now: number) =>
    answer(
      { ask: "years-ago", sum: ["A", "B", "C"], is },
      given(["A", "B", "C"], { sum: ["A", "B", "C"], is: now }),
    );
  assert.deepEqual(ago(75, 90), { number: 5 });
  assert.equal(ago(2, 17), "someone it names was not yet 1 year old then");
  assert.equal(ago(74, 90), "the sum is not reached in whole years before now");
});

test("a family's ages add up to more than 100, but nobody in it is older than that", () => {
  const family = given(["A", "B", "C"], { sum: ["A", "B", "C"], is: 98 });
  assert.deepEqual(answer({ ask: "years-until", sum: ["A", "B", "C"], is: 113 }, family), {
    number: 5,
  });
  const three = given(["A", "B", "C"], age("A", 40), age("B", 38), age("C", 20));
  const sum = (years: number) =>
    answer({ ask: "sum-of-ages", of: ["A", "B", "C"], in: years }, three);
  assert.deepEqual(sum(5), { number: 113 });
  const two = given(["A", "B"], age("A", 60), age("B", 60));
  assert.deepEqual(answer({ ask: "sum-of-ages", of: ["A", "B"], in: 40 }, two), { number: 200 });
  assert.equal(
    answer({ ask: "sum-of-ages", of: ["A", "B"], in: 41 }, two),
    "A would be 101 then, more than 100",
  );
  assert.deepEqual(answer({ ask: "years-until", sum: ["A", "B"], is: 200 }, two), { number: 40 });
  assert.equal(
    answer({ ask: "years-until", sum: ["A", "B"], is: 202 }, two),
    "A would be 101 then, more than 100",
  );
  const old = given(["A", "B"], age("A", 100), age("B", 99));
  assert.deepEqual(answer({ ask: "years-ago", sum: ["A", "B"], is: 101 }, old), { number: 49 });
});

test("an answer that only the limit of 100 years singles out is not proved", () => {
  // Nia may be 1 to 51 now. Only at 1 is Dad no more than 100 in 50 years, but the statement tells
  // of no such limit.
  const people = ["Dad", "Nia"];
  const older = given(people, { who: "Dad", older: "Nia", by: 49 });
  const proof = prove("ages", undefined, { ask: "sum-of-ages", of: people, in: 50 }, older);
  assert.ok(!proof.proved);
  assert.equal(proof.candidates.length, 51);
  assert.deepEqual(proof.candidates.slice(0, 2), [{ number: 151 }, { number: 153 }]);
  // Where everyone who would be too old gives the same answer, the limit decides nothing.
  const sum = given(people, { sum: people, is: 110 });
  assert.deepEqual(answer({ ask: "sum-of-ages", of: people, in: 10 }, sum), { number: 130 });
});

test("a sum of ages long ago tells who was not born yet", () => {
  const four = ["Mum", "Dad", "Ada", "Max"];
  const sum = (people: string[], is: number, ago?: number, ...unborn: string[]) => ({
    sum: people,
    is,
    ...(ago === undefined ? {} : { ago }),
    ...(unborn.length > 0 ? { unborn } : {}),
  });
  const older = { who: "Max", older: "Ada", by: 4 };
  assert.deepEqual(
    answer(
      { ask: "age", who: "Ada" },
      given(four, sum(four, 95), sum(four, 53, 12, "Ada", "Max"), older),
    ),
    { number: 7 },
  );
  const three = ["Mum", "Dad", "Lea"];
  assert.deepEqual(
    answer({ ask: "age", who: "Lea" }, given(three, sum(three, 63), sum(three, 45, 8, "Lea"))),
    { number: 2 },
  );
  // Two times in the past: 88 now tells nothing more of Mum.
  const family = ["Mum", "Dad", "Tim", "Lea"];
  const dad = (by: number) => ({ who: "Dad", older: "Mum", by });
  const past = [sum(family, 70, 5, "Tim", "Lea"), sum(family, 51, 12, "Tim", "Lea"), dad(3)];
  assert.deepEqual(answer({ ask: "age", who: "Mum" }, given(family, ...past)), { number: 36 });
  assert.deepEqual(refused({ ask: "age", who: "Mum" }, given(family, sum(family, 88), ...past)), [
    "givens.clues[0]: the answer holds without it; the task does not need it",
  ]);
  // Four clues, each needed.
  assert.deepEqual(
    answer(
      { ask: "age", who: "Mum" },
      given(
        family,
        sum(family, 90),
        sum(family, 56, 9, "Tim", "Lea"),
        { who: "Tim", times: 2, of: "Lea" },
        dad(1),
      ),
    ),
    { number: 34 },
  );
  // One child of 3 and the other of 5 or more fit, and two of 4 do too.
  const open = prove(
    "ages",
    undefined,
    { ask: "age", who: "Lea" },
    given(family, sum(family, 78), sum(family, 60, 5, "Tim", "Lea")),
  );
  assert.ok(!open.proved);
  assert.ok(open.candidates.length > 2);
  // Born just then, Lea adds nothing: 30 and 32 now, 27 and 29 then, and Lea 3.
  const just = given(
    three,
    age("Mum", 30),
    age("Dad", 32),
    sum(three, 65),
    sum(three, 56, 3, "Lea"),
  );
  assert.deepEqual(refused({ ask: "age", who: "Lea" }, just), [
    "givens.clues[3]: the answer holds without it; the task does not need it",
  ]);
  // Without unborn everyone was there, so nobody's ages fit.
  assert.equal(
    answer({ ask: "age", who: "Lea" }, given(three, sum(three, 63), sum(three, 45, 8))),
    "no ages keep every clue",
  );
});

test("a sum with someone unborn is proved as every set of ages tried one by one has it", () => {
  const people = ["Mum", "Dad", "Lea"];
  let proved = 0;
  let open = 0;
  for (let ago = 2; ago <= 9; ago++)
    for (let gap = 0; gap <= 3 * ago + 1; gap++)
      for (const unborn of [["Lea"], ["Dad", "Lea"]]) {
        const now = 31;
        const then = now - gap;
        const found = new Set<number>();
        const part = (name: string, years: number) =>
          unborn.includes(name) ? Math.max(0, years - ago) : years - ago;
        for (let mum = ago + 1; mum < now; mum++)
          for (let dad = unborn.includes("Dad") ? 1 : ago + 1; dad < now - mum; dad++) {
            const lea = now - mum - dad;
            if (part("Mum", mum) + part("Dad", dad) + part("Lea", lea) === then) found.add(lea);
          }
        if (found.size === 0) continue;
        const proof = prove(
          "ages",
          undefined,
          { ask: "age", who: "Lea" },
          given(people, { sum: people, is: now }, { sum: people, is: then, ago, unborn }),
        );
        const got = proof.proved ? [proof.answer] : proof.candidates;
        assert.deepEqual(
          got,
          [...found].sort((a, b) => a - b).map((number) => ({ number })),
          `${ago} ${gap} ${unborn}`,
        );
        if (proof.proved) proved++;
        else open++;
      }
  assert.ok(proved > 10 && open > 10, `${proved} ${open}`);
});

test("who may not have been born is one or two people of a sum long ago, never all", () => {
  const people = ["Mum", "Lea", "Tim"];
  const then = (more: object) =>
    refused(
      { ask: "age", who: "Lea" },
      given(people, { sum: people, is: 50 }, { sum: ["Mum", "Lea"], is: 30, ago: 9, ...more }),
    );
  assert.deepEqual(then({ unborn: ["Tim"] }), [
    "givens.clues[1].unborn[0]: must be one of givens.clues[1].sum",
  ]);
  assert.deepEqual(then({ unborn: ["Mum", "Lea"] }), [
    "givens.clues[1].unborn: names all of the sum; one of them at least was there",
  ]);
  assert.deepEqual(then({ unborn: [] }), ["givens.clues[1].unborn: must hold at least 1"]);
  assert.deepEqual(then({ unborn: ["Lea", "Lea"] }), [
    "givens.clues[1].unborn[1]: is named twice",
    "givens.clues[1].unborn: names all of the sum; one of them at least was there",
  ]);
  assert.deepEqual(then({ ago: undefined, unborn: ["Lea"] }), [
    "givens.clues[1].unborn: everyone is born by now; it goes with ago",
  ]);
  assert.deepEqual(then({ unborn: ["Lea"], is: 0 }), ["givens.clues[1].is: must be from 1 to 400"]);
});
