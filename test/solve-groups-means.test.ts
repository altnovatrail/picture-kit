import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { examples } from "./uses.ts";

type Groups = Record<string, number | "?">;
type Fact = [string[], number];
const givensOf = (groups: Groups, ...facts: Fact[]) => ({
  groups,
  means: facts.map(([of, is]) => ({ of, is })),
});
const ask = (which: string, of: string[], groups: Groups, ...facts: Fact[]) =>
  prove("groups", undefined, { ask: which, of }, givensOf(groups, ...facts));
const answer = (which: string, of: string[], groups: Groups, ...facts: Fact[]) => {
  const proof = ask(which, of, groups, ...facts);
  return proof.proved ? proof.answer : proof.why;
};
const refused = (question: object, givens?: unknown, scene?: unknown) => {
  try {
    prove("groups", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};

const boats: Groups = { small: 5, large: 3 };
const games: Groups = { played: "?", good: 1, other: 1 };
const next: Fact[] = [
  [["good"], 24],
  [["other"], 6],
  [["played", "good"], 14],
  [["played", "other"], 11],
];
const towers: Groups = { first: 2, middle: 1, last: 2 };
const dance: Groups = { dancers: "?", teacher: 1 };

test("mean, number-from-mean and count-from-mean work with the sums that the means tell", () => {
  assert.deepEqual(ask("mean", ["small", "large"], boats, [["small"], 6], [["large"], 14]), {
    proved: true,
    answer: { number: 9 },
    reads: [],
  });
  assert.deepEqual(answer("mean", ["played"], games, ...next), { number: 12 });
  const pairs: Fact[] = [
    [["a", "b"], 10],
    [["b", "c"], 14],
    [["a", "c"], 12],
  ];
  assert.deepEqual(answer("mean", ["a", "b", "c"], { a: 1, b: 1, c: 1 }, ...pairs), { number: 12 });
  const threes: Fact[] = [
    [["first", "middle", "last"], 24],
    [["first", "middle"], 20],
    [["middle", "last"], 29],
  ];
  assert.deepEqual(answer("number-from-mean", ["middle"], towers, ...threes), { number: 27 });
  const left: Groups = { left: 9, gone: 1 };
  assert.deepEqual(
    answer("number-from-mean", ["gone"], left, [["left"], 30], [["left", "gone"], 32]),
    { number: 50 },
  );
  const dancers: Fact[] = [
    [["dancers"], 11],
    [["teacher"], 41],
    [["dancers", "teacher"], 13],
  ];
  assert.deepEqual(answer("count-from-mean", ["dancers"], dance, ...dancers), { number: 14 });
  const six: Fact[] = [
    [["a"], 8],
    [["b"], 13],
    [["a", "b"], 10],
  ];
  assert.deepEqual(answer("count-from-mean", ["b"], { a: 6, b: "?" }, ...six), { number: 4 });
  // One mean alone tells a sum, and an unknown count may drop out of the answer.
  assert.deepEqual(answer("number-from-mean", ["a"], { a: 4 }, [["a"], 7]), { number: 28 });
  const gone: Fact[] = [
    [["a", "b"], 10],
    [["b", "c"], 10],
    [["c"], 7],
  ];
  assert.deepEqual(answer("mean", ["a"], { a: 1, b: "?", c: 1 }, ...gone), { number: 7 });
  assert.deepEqual(
    checkTask({
      solver: "groups",
      question: { ask: "mean", of: ["played"] },
      givens: givensOf(games, ...next),
      options: [10, 12, 13, 14].map((number) => ({ number })),
      key: 1,
    }),
    [],
  );
});

test("an answer the means leave open, not whole, below 1 or of impossible groups is not proved", () => {
  const open = "the means leave the answer open";
  assert.equal(answer("mean", ["a"], { a: 1, b: 1 }, [["a", "b"], 10]), open);
  assert.equal(answer("mean", ["a", "b"], { a: 1, b: "?" }, [["a"], 4], [["b"], 7]), open);
  const none = "the means give no whole answer from 1 to 1000000";
  assert.equal(answer("mean", ["a", "b"], { a: 1, b: 1 }, [["a"], 4], [["b"], 7]), none);
  assert.equal(
    answer("number-from-mean", ["b"], { a: 3, b: 1 }, [["a"], 8], [["a", "b"], 6]),
    none,
  );
  assert.equal(answer("number-from-mean", ["a"], { a: 1000 }, [["a"], 1001]), none);
  const million = answer("number-from-mean", ["a"], { a: 1000 }, [["a"], 1000]);
  assert.deepEqual(million, { number: 1_000_000 });
  const count = 'the means give the group of "?" no whole count from 1';
  const third = (is: number): Fact[] => [
    [["dancers"], 11],
    [["teacher"], is],
    [["dancers", "teacher"], 13],
  ];
  assert.equal(answer("count-from-mean", ["dancers"], dance, ...third(40)), count);
  assert.equal(answer("count-from-mean", ["dancers"], dance, ...third(12)), count);
  // Numbers that make 60 with d, and 30 with c = 50: a and b would make 20 less than nothing.
  const below: Fact[] = [
    [["a", "b", "c"], 10],
    [["a", "b", "d"], 20],
    [["c"], 50],
  ];
  assert.equal(
    answer("number-from-mean", ["d"], { a: 1, b: 1, c: 1, d: 1 }, ...below),
    "the numbers of a group would make a sum below 0",
  );
  const half: Fact[] = [
    [["a", "b"], 10],
    [["b", "c"], 14],
    [["a", "c"], 13],
  ];
  assert.equal(answer("mean", ["a", "b", "c"], { a: 1, b: 1, c: 1 }, ...half), none);
});

test("a mean that contradicts, repeats or is not needed is refused, and so is anything else amiss", () => {
  const q = { ask: "mean", of: ["small", "large"] };
  assert.deepEqual(refused(q), [
    'givens: must be an object with groups and means, as {"groups": {"a": 2}, "means": [{"of": ["a"], "is": 7}]}',
  ]);
  assert.deepEqual(refused(q, {}), [
    'givens.groups: must say how many numbers each group holds, as {"small": 5, "large": 3}',
    "givens.means: must be a list",
    'question.of[0]: givens.groups has no "small"',
    'question.of[1]: givens.groups has no "large"',
  ]);
  assert.deepEqual(refused(q, { ...givensOf(boats, [["small"], 6], [["large"], 14]), sum: 1 }), [
    "givens.sum: not a member of the givens of mean",
  ]);
  assert.deepEqual(refused(q, givensOf(boats, [["small"], 6], [["small", "large"], 9])), [
    "givens.means[1]: tells the mean that the question asks",
  ]);
  assert.deepEqual(refused(q, givensOf({ ...boats, big: 2 }, [["small"], 6], [["large"], 14])), [
    'givens.groups: no mean tells of "big"',
  ]);
  const one = { ask: "number-from-mean", of: ["small"] };
  assert.deepEqual(refused(one, givensOf(boats, [["small"], 6], [["large"], 14])), [
    "givens.means[1]: the answer follows without it; leave it out",
  ]);
  assert.deepEqual(
    refused(one, givensOf(boats, [["small"], 6], [["large"], 14], [["small", "large"], 10])),
    ["givens.means: the means contradict each other"],
  );
  assert.deepEqual(
    refused(one, givensOf(boats, [["small", "large"], 6], [["large", "small"], 7])),
    ["givens.means[1]: is of the same groups as givens.means[0]"],
  );
  assert.deepEqual(
    refused(
      { ask: "mean", of: ["a", "a", 3] },
      {
        groups: { a: 0, b: "?", c: "?", d: 1001, " ": 1 },
        means: [{ of: ["e"], is: 0, more: 1 }, 5],
      },
    ),
    [
      "givens.groups: must hold 1 to 4 groups",
      "givens.groups.a: must be from 1 to 1000",
      "givens.groups.d: must be from 1 to 1000",
      "givens.groups: a name is a text of 1 to 20 characters",
      'givens.groups: at most one group holds "?" numbers',
      "givens.means[0].more: not a member of a mean",
      'givens.means[0].of[0]: givens.groups has no "e"',
      "givens.means[0].is: must be from 1 to 10000",
      'givens.means[1]: must be a mean, as {"of": ["small", "large"], "is": 9}',
      'question.of[1]: "a" is named twice',
      "question.of[2]: must be the name of a group",
    ],
  );
  const count = { ask: "count-from-mean", of: ["small"] };
  assert.deepEqual(refused(count, givensOf(boats, [["small"], 6], [["large"], 14])), [
    'givens.groups: count-from-mean asks how many numbers the group of "?" holds',
  ]);
  assert.deepEqual(refused({ ...count, of: ["teacher"] }, givensOf(dance, [["dancers"], 11])), [
    'question.of: must be ["dancers"], the group of "?"',
  ]);
  assert.deepEqual(
    refused(q, givensOf(boats, [["small"], 6], [["large"], 14]), examples("groups")[0]),
    ["scene: mean reads no scene; the statement tells the means"],
  );
});

test("a proved answer is the only one that whole numbers from 0 allow", () => {
  let seed = 11;
  const random = (most: number) => {
    seed = (seed * 48271) % 2147483647;
    return seed % most;
  };
  const names = ["a", "b", "c"];
  let proved = 0;
  for (let round = 0; round < 9000; round++) {
    const k = 2 + random(2);
    const used = names.slice(0, k);
    const open = random(2) === 0 ? random(k) : -1;
    const counts = used.map(() => 1 + random(3));
    const groups: Groups = Object.fromEntries(
      used.map((n, i) => [n, i === open ? "?" : counts[i]!]),
    );
    const some = () => {
      const of = used.filter(() => random(2) === 0);
      return of.length > 0 ? of : [used[random(k)]!];
    };
    const facts = Array.from({ length: 1 + random(4) }, (): Fact => [some(), 1 + random(5)]);
    const which = ["mean", "number-from-mean", "count-from-mean"][random(3)]!;
    const of = which === "count-from-mean" ? [used[Math.max(0, open)]!] : some();
    let proof: ReturnType<typeof ask>;
    try {
      proof = ask(which, of, groups, ...facts);
    } catch {
      continue;
    }
    if (!proof.proved) continue;
    proved++;
    const all = new Set<number>();
    for (let n = 1; n <= (open < 0 ? 1 : 16); n++) {
      const held = counts.map((c, i) => (i === open ? n : c));
      const at = (list: string[], from: number[]) =>
        list.reduce((sum, name) => sum + from[used.indexOf(name)]!, 0);
      const most = 6 * held.reduce((a, b) => a + b, 0);
      // A mean is weighed as soon as every group it tells of has its sum.
      const go = (sums: number[]): void => {
        const done = used.slice(0, sums.length);
        const told = facts.filter(([list]) => list.every((name) => done.includes(name)));
        if (!told.every(([list, is]) => at(list, sums) === is * at(list, held))) return;
        if (sums.length === k) {
          const total = at(of, sums);
          if (which === "count-from-mean") all.add(n);
          else all.add(which === "mean" ? total / at(of, held) : total);
          return;
        }
        const bound = facts
          .filter(([list]) => list.includes(used[sums.length]!))
          .map(([list, is]) => is * at(list, held));
        for (let s = 0; s <= Math.min(most, ...bound); s++) go([...sums, s]);
      };
      go([]);
    }
    assert.deepEqual(
      [...all],
      [(proof.answer as { number: number }).number],
      JSON.stringify([which, of, groups, facts]),
    );
  }
  assert.ok(proved > 100, `${proved}`);
});
