import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { spent, turns } from "./uses.ts";

const ask = (question: unknown, givens: unknown, scene?: unknown) =>
  prove("pigeonhole", scene, question, givens);
const answer = (question: unknown, givens: unknown, scene?: unknown) => {
  const proof = ask(question, givens, scene);
  return proof.proved ? Object.values(proof.answer)[0] : proof.why;
};
const refused = (question: unknown, givens: unknown, scene?: unknown) => {
  try {
    ask(question, givens, scene);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const refuses = (list: [unknown, unknown, unknown, string][]) => {
  for (const [question, givens, scene, problem] of list) {
    const found = refused(question, givens, scene);
    assert.ok(found.includes(problem), `${problem}: ${JSON.stringify(found)}`);
  }
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));

const promised = (want: string, which?: string) => ({
  ask: "from-promises",
  want,
  ...(which ? { which } : {}),
});
const of = (among: number, kind: string, least?: number) => ({
  among,
  of: kind,
  ...(least ? { least } : {}),
});
const two = { kinds: ["red", "white"], promises: [of(8, "red"), of(12, "white")] };
const apart = (want?: string) => ({ ask: "most-apart", ...(want ? { want } : {}) });
const votes = { ask: "sure-votes" };
const row = (want: string) => ({ ask: "pieces-of-row", want });
const cards = (...list: number[]) => ({
  kind: "line",
  style: "row",
  things: list.map((n) => ({ card: String(n) })),
});

test("the topic's examples prove their keys under every order of the options", () => {
  const tasks = [
    {
      question: promised("all", "most"),
      givens: two,
      options: numbers(11, 12, 18, 19, 20),
      key: 2,
    },
    {
      question: votes,
      givens: { votes: 60, places: 2, had: [14, 12, 8, 5] },
      options: numbers(2, 4, 5, 10, 11),
      key: 2,
    },
    {
      question: row("sure"),
      givens: { count: 12, by: 4 },
      options: numbers(3, 6, 12, 15, 78),
      key: 3,
    },
    {
      scene: cards(5, 8, 3, 7, 1, 4, 2),
      question: row("length"),
      givens: { by: 9 },
      options: numbers(2, 3, 4, 5, 7),
      key: 1,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "pigeonhole", ...task }))
      assert.deepEqual(checkTask(turned), []);
  assert.deepEqual(ask(row("how-many"), { by: 9 }, cards(5, 4, 3)).reads, [
    "things[0]",
    "things[1]",
    "things[2]",
  ]);
});

test("from-promises puts the bounds of all promises together", () => {
  const three = ["red", "blue", "white"];
  assert.equal(
    answer(promised("red"), {
      kinds: ["red", "blue"],
      all: 20,
      promises: [of(13, "red"), of(9, "blue")],
    }),
    8,
  );
  const each = { kinds: three, promises: [of(11, "red"), of(14, "blue"), of(16, "white")] };
  assert.equal(answer(promised("all", "most"), each), 19);
  const kinds = { kinds: three, promises: [{ among: 12, kinds: 3 }] };
  assert.equal(answer(promised("all", "most"), kinds), 16);
  const green = { kinds: ["green", "yellow"], promises: [of(10, "green", 3), of(12, "yellow")] };
  assert.equal(answer(promised("all", "most"), green), 18);
  assert.equal(answer(promised("yellow", "most"), green), 7);
  assert.equal(answer(promised("green", "least"), green), 3 + 2);
});

test("from-promises proves nothing where several numbers fit, none does or nothing bounds them", () => {
  const several = ask(promised("red"), two);
  assert.ok(!several.proved && several.candidates.length > 2);
  const clash = { kinds: ["red", "white"], all: 10, promises: [of(2, "red"), of(2, "white")] };
  const none = "no sharing with a thing of every kind keeps the promises";
  assert.equal(answer(promised("red"), clash), none);
  const open = { kinds: ["red", "white"], promises: [of(8, "red")] };
  assert.equal(
    answer(promised("all", "most"), open),
    "the promises do not bound the number below 100",
  );
  assert.equal(answer(promised("white", "most"), open), 7);
  // With a third kind that no promise names, it hangs on whether it is there at all.
  const more = { ...two, kinds: ["red", "white", "blue"] };
  const hangs = ask(promised("all", "most"), more);
  assert.ok(!hangs.proved);
  assert.deepEqual(hangs.candidates, numbers(18, 17));
});

test("from-promises is what taking every handful of every container gives", () => {
  const names = ["a", "b", "c"];
  /** hands lists every handful of so many things of a container. */
  const hands = (has: number[], k: number): number[][] =>
    has.length === 0
      ? k === 0
        ? [[]]
        : []
      : Array.from({ length: Math.min(has[0]!, k) + 1 }, (_, n) => n).flatMap((n) =>
          hands(has.slice(1), k - n).map((rest) => [n, ...rest]),
        );
  const cases = [
    { all: 9, promises: [of(4, "a"), of(6, "b", 2)] },
    { all: 8, promises: [{ among: 5, kinds: 2 }, of(7, "c")] },
    { all: 7, promises: [{ among: 6, kinds: 3 }] },
    { all: 7, promises: [of(5, "a", 2), of(6, "b", 2)] },
  ];
  for (const given of cases) {
    const fit: number[][] = [];
    for (let a = 1; a <= given.all; a++)
      for (let b = 1; a + b < given.all; b++) {
        const has = [a, b, given.all - a - b];
        const kept = (
          given.promises as { among: number; of?: string; least?: number; kinds?: number }[]
        ).every((p) =>
          hands(has, p.among).every((hand) =>
            p.of === undefined
              ? hand.filter((n) => n > 0).length >= p.kinds!
              : hand[names.indexOf(p.of)]! >= (p.least ?? 1),
          ),
        );
        if (kept) fit.push(has);
      }
    names.forEach((want, k) => {
      const found = fit.map((has) => has[k]!);
      for (const which of ["most", "least"]) {
        const proof = ask(promised(want, which), { kinds: names, ...given });
        const best = which === "most" ? Math.max(...found) : Math.min(...found);
        // Not proved only where a kind may be missing and the number then is another.
        if (proof.proved) assert.deepEqual(proof.answer, { number: best });
        else if (fit.length > 0) assert.deepEqual(proof.candidates[1], { number: best });
        else assert.equal(proof.candidates.length, 0);
      }
    });
  }
});

test("most-apart takes every other number of each chain", () => {
  const upTo = (to: number, ...never: object[]) => ({ from: 1, to, never });
  assert.equal(answer(apart(), upTo(12, { times: 2 })), 8);
  assert.equal(answer(apart("most"), upTo(30, { times: 2 })), 20);
  assert.equal(answer(apart("sure"), upTo(30, { times: 2 })), 21);
  assert.equal(answer(apart("sum"), upTo(20, { times: 2 })), 168);
  assert.equal(answer(apart(), upTo(20, { differ: 4 })), 12);
  assert.equal(answer(apart(), upTo(14, { differ: 3 }, { differ: 4 })), 6);
  assert.equal(answer(apart(), upTo(200, { differ: 1 })), 100);
});

test("most-apart is the best of every choice", () => {
  const rules = [
    [{ times: 2 }],
    [{ times: 3 }, { times: 2 }],
    [{ differ: 3 }],
    [{ differ: 1 }, { differ: 2 }],
    [{ differ: 3 }, { differ: 4 }],
    [{ differ: 5 }, { times: 2 }],
    [{ differ: 2 }, { differ: 3 }],
  ] as { times?: number; differ?: number }[][];
  for (const never of rules)
    for (const [from, to] of [
      [1, 7],
      [2, 14],
      [1, 14],
    ] as const) {
      const all = Array.from({ length: to - from + 1 }, (_, i) => from + i);
      const bad = (a: number, b: number) =>
        never.some((r) =>
          r.times ? a * r.times === b || b * r.times === a : Math.abs(a - b) === r.differ,
        );
      let [most, sum] = [0, 0];
      const go = (i: number, chosen: number[]) => {
        most = Math.max(most, chosen.length);
        sum = Math.max(
          sum,
          chosen.reduce((s, n) => s + n, 0),
        );
        for (let k = i; k < all.length; k++)
          if (!chosen.some((c) => bad(c, all[k]!))) go(k + 1, [...chosen, all[k]!]);
      };
      go(0, []);
      const name = JSON.stringify([from, to, never]);
      assert.equal(answer(apart(), { from, to, never }), most, name);
      assert.equal(answer(apart("sum"), { from, to, never }), sum, name);
    }
});

test("sure-votes: to come, counted already, and from the votes back to the people", () => {
  assert.equal(answer(votes, { votes: 30, places: 1, rivals: 2 }), 16);
  assert.equal(answer(votes, { votes: 50, places: 3, rivals: 6 }), 13);
  assert.equal(answer(votes, { votes: 50, places: 1, had: [14, 10, 6] }), 9);
  assert.equal(answer(votes, { votes: 40, places: 2, rivals: 5, each: 2 }), 27);
  assert.equal(answer(votes, { with: 12, places: 3, rivals: 6 }), 47);
  assert.equal(answer(votes, { votes: 60, places: 2, had: [14, 12, 8, 5] }), 5);
  // One who is out of reach needs none, and one who is too far behind is never sure.
  assert.equal(answer(votes, { votes: 20, places: 1, had: [14, 2, 1] }), 0);
  assert.equal(answer(votes, { votes: 30, places: 1, had: [2, 15, 0] }), "never");
  assert.equal(answer(votes, { votes: 40, places: 1, rivals: 5, each: 2 }), "never");
});

test("sure-votes is what every way to vote gives", () => {
  /** shares lists the ways to give so many votes to k others, each at most most. */
  const shares = (votesLeft: number, k: number, most: number): number[][] =>
    k === 0
      ? votesLeft === 0
        ? [[]]
        : []
      : Array.from({ length: Math.min(votesLeft, most) + 1 }, (_, n) => n).flatMap((n) =>
          shares(votesLeft - n, k - 1, most).map((rest) => [n, ...rest]),
        );
  const isSure = (own: number, others: number[][], places: number) =>
    others.every((s) => s.filter((n) => n >= own).length < places);
  for (const people of [2, 5, 9, 12])
    for (const places of [1, 2, 3])
      for (const rivals of [places, places + 1])
        for (const each of [1, 2, 3]) {
          if (each > rivals + 1) continue;
          let best: number | string = "never";
          for (let own = people; own >= 0; own--) {
            const left = people * each - own;
            const others = shares(left, rivals, people);
            if (others.length === 0) continue;
            if (!isSure(own, others, places)) break;
            best = own;
          }
          const givens = { votes: people, places, rivals, each };
          assert.equal(answer(votes, givens), best, JSON.stringify(givens));
        }
  for (const had of [
    [3, 2],
    [1, 3, 2],
    [0, 0, 0],
    [2, 2, 2, 1],
    [4, 1, 0],
  ])
    for (const places of [1, 2]) {
      if (had.length <= places) continue;
      const toCome = 7;
      const [mine, ...others] = had as [number, ...number[]];
      let best: number | string = "never";
      for (let more = toCome; more >= 0; more--) {
        const all = shares(toCome - more, others.length, toCome).map((s) =>
          s.map((n, i) => n + others[i]!),
        );
        if (!isSure(mine + more, all, places)) break;
        best = more;
      }
      const givens = { votes: had.reduce((s, n) => s + n, 0) + toCome, places, had };
      assert.equal(answer(votes, givens), best, JSON.stringify(givens));
    }
  // With so many votes one is sure when so many people vote, and not when one more does.
  for (const places of [1, 2, 3]) {
    const people = Number(answer(votes, { with: 4, places, rivals: 5 }));
    assert.equal(answer(votes, { votes: people, places, rivals: 5 }), 4);
    assert.equal(answer(votes, { votes: people + 1, places, rivals: 5 }), 5);
  }
});

test("pieces-of-row counts the pieces of a told row", () => {
  assert.equal(answer(row("length"), { row: [5, 8, 3, 7, 1, 4, 2], by: 9 }), 3);
  assert.equal(answer(row("how-many"), { row: [3, 5, 1, 4, 2, 6], by: 5 }), 4);
  assert.equal(answer(row("how-many"), { row: [1, 1, 1], by: 5 }), 0);
  assert.equal(answer(row("length"), { row: [1, 1, 1], by: 5 }), "5 goes into the sum of no piece");
  assert.equal(
    answer(row("length"), { row: [5, 5, 1], by: 5 }),
    "5 goes into the sums of 3 pieces",
  );
  assert.equal(answer(row("sure"), { count: 12, by: 4 }), 15);
  assert.equal(answer(row("sure"), { count: 12, by: 5 }), 11);
  assert.equal(answer(row("longest-row"), { by: 9 }), 8);
  assert.equal(answer(row("longest-row"), { by: 12, even: true }), 5);
  assert.equal(answer(row("longest-row"), { by: 9, even: true }), 8);
  assert.equal(answer(row("can-avoid"), { count: 8, by: 9 }), true);
  assert.equal(answer(row("can-avoid"), { count: 9, by: 9 }), false);
  assert.equal(answer(row("can-avoid"), { count: 12, all: 18, of: 4 }), false);
  assert.equal(answer(row("can-avoid"), { count: 10, all: 18, of: 4 }), true);
});

test("pieces-of-row is what every row gives", () => {
  const pieces = (list: number[], fits: (sum: number) => boolean) => {
    let count = 0;
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j <= list.length; j++)
        if (fits(list.slice(i, j).reduce((s, n) => s + n, 0))) count++;
    return count;
  };
  function* rowsOf(count: number, values: number[]): Generator<number[]> {
    if (count === 0) yield [];
    else for (const rest of rowsOf(count - 1, values)) for (const v of values) yield [...rest, v];
  }
  for (const by of [2, 3, 4, 5]) {
    const values = Array.from({ length: by }, (_, i) => i + 1);
    const even = values.map((v) => 2 * v);
    for (const count of [2, 3, 4, 5, 6]) {
      const fewest = (of: number[]) => {
        let best = Number.POSITIVE_INFINITY;
        for (const list of rowsOf(count, of))
          best = Math.min(
            best,
            pieces(list, (s) => s % by === 0),
          );
        return best;
      };
      const name = `${count} by ${by}`;
      assert.equal(answer(row("sure"), { count, by }), fewest(values), name);
      assert.equal(answer(row("can-avoid"), { count, by }), fewest(values) === 0, name);
      assert.equal(Number(answer(row("longest-row"), { by })) >= count, fewest(values) === 0, name);
      const long = Number(answer(row("longest-row"), { by, even: true }));
      assert.equal(long >= count, fewest(even) === 0, name);
    }
  }
  /** sums lists the rows of so many numbers, each 1 or more, that add up to all. */
  const sums = (count: number, all: number): number[][] =>
    count === 1
      ? [[all]]
      : Array.from({ length: all - count + 1 }, (_, i) => i + 1).flatMap((n) =>
          sums(count - 1, all - n).map((rest) => [n, ...rest]),
        );
  for (const all of [5, 8, 11])
    for (let count = 2; count <= all; count++)
      for (let sum = 1; sum <= all; sum++)
        assert.equal(
          answer(row("can-avoid"), { count, all, of: sum }),
          sums(count, all).some((list) => pieces(list, (s) => s === sum) === 0),
          `${count} numbers, ${all} in all, no ${sum}`,
        );
});

test("what the questions cannot read is refused with its path", () => {
  const jar = {
    kind: "groups",
    groups: [
      {
        holder: "jar",
        items: [
          { thing: { ball: "red" }, count: 3 },
          { thing: { ball: "blue" }, count: 3 },
        ],
      },
    ],
  };
  const most = promised("all", "most");
  const never = [{ times: 2 }];
  refuses([
    [most, two, jar, "scene: from-promises reads no scene; the statement tells the numbers"],
    [{ ...most, which: "both" }, two, undefined, "question.which: must be one of most, least"],
    [promised("green"), two, undefined, "question.want: must be one of red, white"],
    [
      most,
      { ...two, all: 20 },
      undefined,
      "question.want: givens.all tells how many there are in all",
    ],
    [most, { ...two, kinds: ["red", "red"] }, undefined, "givens.kinds[1]: is named twice"],
    [
      most,
      { ...two, kinds: ["red", "all"] },
      undefined,
      'givens.kinds[1]: "all" names every kind together',
    ],
    [most, { ...two, promises: [] }, undefined, "givens.promises: must hold at least 1"],
    [
      most,
      { ...two, promises: [{ among: 8 }] },
      undefined,
      'givens.promises[0]: must be {"among": 8, "of": "red"} or {"among": 8, "kinds": 2}',
    ],
    [
      most,
      { ...two, promises: [of(8, "green")] },
      undefined,
      "givens.promises[0].of: must be one of red, white",
    ],
    [
      most,
      { ...two, promises: [of(8, "red", 9)] },
      undefined,
      "givens.promises[0].least: must be from 1 to 8",
    ],
    [
      most,
      { ...two, promises: [{ among: 8, kinds: 3 }] },
      undefined,
      "givens.promises[0].kinds: must be from 2 to 2",
    ],
    [
      promised("red"),
      { ...two, all: 11 },
      undefined,
      "givens.promises[1].among: must be from 2 to 11",
    ],
    [
      apart("fewest"),
      { from: 1, to: 9, never },
      undefined,
      "question.want: must be one of most, sure, sum",
    ],
    [apart(), { from: 9, to: 9, never }, undefined, "givens.to: must be more than givens.from"],
    [apart(), { from: 1, to: 201, never }, undefined, "givens.to: must be from 1 to 200"],
    [
      apart(),
      { from: 1, to: 9, never: [{ times: 11 }] },
      undefined,
      "givens.never[0].times: must be from 2 to 10",
    ],
    [
      apart(),
      { from: 1, to: 9, never: [{ differ: 0 }] },
      undefined,
      "givens.never[0].differ: must be from 1 to 50",
    ],
    [
      apart(),
      { from: 1, to: 9, never: [{}] },
      undefined,
      'givens.never[0]: must be {"times": 2} or {"differ": 4}',
    ],
    [
      apart(),
      { from: 1, to: 9, never: [{ times: 2 }, { times: 2 }] },
      undefined,
      "givens.never[1]: is the same rule as givens.never[0]",
    ],
    [
      apart(),
      { from: 5, to: 9, never },
      undefined,
      "givens.never: no two of the numbers are so, and all can be chosen",
    ],
    [
      apart(),
      { from: 1, to: 31, never: [{ differ: 1 }, { differ: 2 }] },
      undefined,
      "givens.never: joins 31 numbers in one part, neither a chain nor a ring, and at most 30 are tried",
    ],
    [
      votes,
      { places: 1, rivals: 2 },
      undefined,
      "givens: must hold votes, or with in its place, and not both",
    ],
    [
      votes,
      { places: 1, votes: 9 },
      undefined,
      "givens: must hold rivals, or had in its place, and not both",
    ],
    [votes, { places: 6, votes: 9, rivals: 6 }, undefined, "givens.places: must be from 1 to 5"],
    [votes, { places: 2, votes: 9, rivals: 1 }, undefined, "givens.rivals: must be from 2 to 20"],
    [
      votes,
      { places: 1, votes: 9, rivals: 1, each: 3 },
      undefined,
      "givens.each: fewer than 3 stand",
    ],
    [
      votes,
      { places: 1, with: 9, rivals: 1, each: 2 },
      undefined,
      "givens.each: each person gives one name beside givens.had and givens.with",
    ],
    [
      votes,
      { places: 1, with: 9, had: [3, 2] },
      undefined,
      "givens.had: votes are counted only beside givens.votes",
    ],
    [
      votes,
      { places: 2, votes: 9, had: [3, 2] },
      undefined,
      "givens.had: 2 stand for 2 places, and each has one",
    ],
    [
      votes,
      { places: 1, votes: 5, had: [3, 2] },
      undefined,
      "givens.had: every vote is counted, and none is to come",
    ],
    [
      row("most"),
      { by: 4 },
      undefined,
      "question.want: must be one of how-many, length, sure, longest-row, can-avoid",
    ],
    [
      row("how-many"),
      { by: 4 },
      undefined,
      "scene: pieces-of-row reads a scene of line, a row of cards, or givens.row, and the task has none",
    ],
    [row("how-many"), { by: 51, row: [1, 2, 3] }, undefined, "givens.by: must be from 2 to 50"],
    [
      row("how-many"),
      { by: 4, row: [1, 2, 1001] },
      undefined,
      "givens.row[2]: must be from 1 to 1000",
    ],
    [
      row("how-many"),
      { by: 4, row: [1, 2, 3] },
      cards(1, 2, 3),
      "givens.row: the scene shows the numbers; leave the row out",
    ],
    [row("how-many"), { by: 4 }, cards(1, 2), "things: a row of at least 3 cards, not 2"],
    [
      row("how-many"),
      { by: 4 },
      cards(1, 0, 3),
      "things[1]: must be a card with a number from 1 to 1000",
    ],
    [
      row("how-many"),
      { by: 4 },
      { ...cards(1, 2, 3), things: [{ card: "1" }, "animal.cat", { card: "x" }] },
      "things[1]: must be a card with a number from 1 to 1000",
    ],
    [
      row("how-many"),
      { by: 4 },
      { ...cards(1, 2, 3), labels: ["A", "B", "C"] },
      "labels: pieces-of-row reads the cards of a row, and nothing else",
    ],
    [
      row("how-many"),
      { by: 4 },
      { kind: "line", style: "fence", count: 4 },
      "style: pieces-of-row reads a row of cards",
    ],
    [
      row("how-many"),
      { by: 4 },
      jar,
      "scene.kind: pieces-of-row reads a scene of line, a row of cards",
    ],
    [row("sure"), { by: 4, count: 101 }, undefined, "givens.count: must be from 2 to 100"],
    [
      row("sure"),
      { by: 4, count: 12 },
      cards(1, 2, 3),
      "scene: pieces-of-row with want sure reads no scene",
    ],
    [
      row("longest-row"),
      { by: 4, count: 12 },
      undefined,
      "givens.count: not a member of the givens of pieces-of-row, want longest-row",
    ],
    [row("longest-row"), { by: 4, even: 2 }, undefined, "givens.even: must be true or false"],
    [
      row("can-avoid"),
      { count: 12, all: 11, of: 4 },
      undefined,
      "givens.all: must be from 12 to 60",
    ],
    [
      row("can-avoid"),
      { count: 12, all: 18, of: 19 },
      undefined,
      "givens.of: must be from 1 to 18",
    ],
    [
      row("can-avoid"),
      { count: 12, all: 18, of: 4, by: 4 },
      undefined,
      "givens.by: not a member of the givens of pieces-of-row, want can-avoid",
    ],
    [
      { ask: "sure-k-of" },
      { k: 2 },
      cards(1, 2, 3),
      "scene.kind: sure-k-of reads a scene of groups",
    ],
  ]);
});

test("from-promises refuses a promise told twice", () => {
  const promises = [of(8, "red"), { least: 1, of: "red", among: 8 }, of(12, "white")];
  assert.deepEqual(refused(promised("all", "most"), { ...two, promises }), [
    "givens.promises[1]: tells what givens.promises[0] tells already",
  ]);
});

test("from-promises tries every sharing of four kinds in a moment", () => {
  const kinds = ["red", "white", "blue", "green"];
  const promises = [2, 3, 4].map((n) => ({ among: 20 * n, kinds: n }));
  const run = () => answer(promised("red", "most"), { kinds, promises });
  assert.equal(run(), 39);
  const time = spent(run);
  assert.ok(time < 2500, `${time} ms`);
});
