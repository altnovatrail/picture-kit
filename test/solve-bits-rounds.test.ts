import assert from "node:assert/strict";
import { test } from "node:test";
import { checkTask } from "../src/solve/index.ts";
import { refusals, told } from "./uses.ts";

const rounds = (givens: object) => told("bits", { ask: "fewest-rounds" }, givens);
const tests = (givens: object) => told("bits", { ask: "fewest-tests" }, givens);
const most = (givens: object) => told("bits", { ask: "most-told" }, givens);

test("fewest-rounds grows a count as fast as a round lets it", () => {
  assert.equal(rounds({ from: 1, to: 100, times: 2 }), 7);
  assert.equal(rounds({ from: 2, to: 60, times: 2 }), 5);
  assert.equal(rounds({ from: 1, to: 20, times: 2, most: 4 }), 6);
  assert.equal(rounds({ from: 1, to: 64, times: 2 }), 6);
  assert.equal(rounds({ from: 1, to: 65, times: 2 }), 7);
  assert.equal(rounds({ from: 1, to: 27, times: 3 }), 3);
  assert.equal(rounds({ from: 1, to: 10_000, times: 2, most: 1 }), 9999);
});

test("fewest-rounds is what trying every size of every round gives", () => {
  for (const times of [2, 3])
    for (const limit of [undefined, 1, 3, 5])
      for (let from = 1; from <= 4; from++)
        for (let to = from + 1; to <= 24; to++) {
          let counts = new Set([from]);
          let k = 0;
          while (![...counts].some((c) => c >= to)) {
            const next = new Set<number>();
            for (const c of counts)
              for (let more = 0; more <= c * (times - 1); more++)
                if (limit === undefined || more <= limit) next.add(c + more);
            counts = next;
            k++;
          }
          const givens = { from, to, times, ...(limit ? { most: limit } : {}) };
          assert.equal(rounds(givens), k, JSON.stringify(givens));
        }
});

test("fewest-tests gives each thing a set of answers of its own", () => {
  assert.equal(tests({ things: 20 }), 5);
  assert.equal(tests({ things: 16 }), 4);
  assert.equal(tests({ things: 16, none: false }), 4);
  assert.equal(tests({ things: 16, none: true }), 5);
  assert.equal(tests({ things: 16, "most-on": 2 }), 5);
  assert.equal(tests({ things: 17, "most-on": 2 }), 6);
  assert.equal(tests({ things: 16, nights: 3 }), 2);
  assert.equal(tests({ things: 17, nights: 3 }), 3);
  assert.equal(tests({ things: 10_000, "most-on": 1 }), 9999);
  assert.equal(tests({ things: 10_000, nights: 4 }), 6);
  assert.equal(most({ tests: 4 }), 16);
  assert.equal(most({ tests: 4, none: true }), 15);
  assert.equal(most({ tests: 5, "most-on": 2 }), 16);
  assert.equal(most({ tests: 2, "most-on": 5 }), 4);
  assert.equal(most({ tests: 2, nights: 3 }), 16);
});

test("most-told is the number of answers that can come, every one written out", () => {
  for (let count = 1; count <= 6; count++)
    for (const nights of [1, 2, 3])
      for (const on of [undefined, 1, 2, 3]) {
        if (nights > 1 && on !== undefined) continue;
        // A test answers on night 1 to nights, or 0, never.
        let answers: number[][] = [[]];
        for (let t = 0; t < count; t++)
          answers = answers.flatMap((a) =>
            Array.from({ length: nights + 1 }, (_, night) => [...a, night]),
          );
        const fit = answers.filter((a) => a.filter((n) => n > 0).length <= (on ?? count));
        const givens = {
          tests: count,
          ...(nights > 1 ? { nights } : {}),
          ...(on ? { "most-on": on } : {}),
        };
        assert.equal(most(givens), fit.length, JSON.stringify(givens));
        assert.equal(most({ ...givens, none: true }), fit.length - 1);
      }
});

test("the questions of rounds refuse what they cannot read", () => {
  const scene = { kind: "bits", look: "cards", places: [{ value: 1 }, { value: 2 }] };
  const ask = { ask: "fewest-rounds" };
  const good = { from: 1, to: 100, times: 2 };
  assert.deepEqual(refusals("bits", ask, good, scene), [
    "scene: fewest-rounds reads the givens alone; it takes no scene",
  ]);
  assert.deepEqual(refusals("bits", ask), [
    'givens: must be an object, as {"from": 1, "to": 100, "times": 2}',
  ]);
  assert.deepEqual(refusals("bits", ask, { from: 9, to: 9, times: 4, most: 0, by: 1 }), [
    "givens.by: not a member of the givens of fewest-rounds",
    "givens.to: must be more than from, 9",
    "givens.times: must be from 2 to 3",
    "givens.most: must be from 1 to 10000",
  ]);
  assert.deepEqual(refusals("bits", { ...ask, pans: "one" }, good), [
    "question.pans: not a member of a question fewest-rounds",
  ]);
  const tested = { ask: "fewest-tests" };
  assert.deepEqual(refusals("bits", tested, { things: 1, none: 1, "most-on": 2, nights: 5 }), [
    "givens.things: must be from 2 to 10000",
    "givens.none: must be true or false",
    "givens.nights: must be from 2 to 4",
    "givens.nights: does not stand beside most-on; give one of them",
  ]);
  assert.deepEqual(refusals("bits", tested, { tests: 4, things: 4, "most-on": 6 }), [
    "givens.tests: not a member of the givens of fewest-tests",
    "givens.most-on: must be from 1 to 5",
  ]);
  assert.deepEqual(refusals("bits", { ask: "most-told" }, { tests: 11 }), [
    "givens.tests: must be from 1 to 10",
  ]);
});

test("the gate proves the key of a task of tests", () => {
  const options = [4, 5, 9, 19, 20].map((number) => ({ number }));
  const task = { solver: "bits", question: { ask: "fewest-tests" }, givens: { things: 20 } };
  assert.deepEqual(checkTask({ ...task, options, key: 1 }), []);
  assert.deepEqual(checkTask({ ...task, options, key: 0 }), [
    "key: options[1] matches, not options[0]",
  ]);
});
