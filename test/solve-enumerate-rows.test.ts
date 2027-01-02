import assert from "node:assert/strict";
import { test } from "node:test";
import { checkTask, prove } from "../src/solve/index.ts";
import { enumerated as found, rowOf, turns, unasked } from "./uses.ts";

const sum = (ns: readonly number[]) => ns.reduce((a, b) => a + b, 0);
/** every is every way to take one of each list, each way a list. */
const every = <T>(lists: readonly (readonly T[])[]): T[][] =>
  lists.reduce<T[][]>((ways, l) => ways.flatMap((w) => l.map((x) => [...w, x])), [[]]);
const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);
/** turn gives numbers that look random and are the same on every run. */
const turn = (seed: number) => {
  let at = seed;
  return (from: number, to: number) => {
    at = (at * 48_271) % 2_147_483_647;
    return from + (at % (to - from + 1));
  };
};
const proves = (
  scene: unknown,
  question: unknown,
  givens: unknown,
  right: object,
  wrong: object,
) => {
  const task = { solver: "enumerate", scene, question, givens, options: [wrong, right], key: 1 };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
};
const ball = (color: string) => ({ ball: color });
const group = (thing: unknown, count: number, holder = "none") => ({
  holder,
  items: [{ thing, count }],
});
const empty = (label: string, holder = "box") => ({ holder, items: [], label });
const groups = (...all: object[]) => ({ kind: "groups", groups: all });

// --- how-many-rows -------------------------------------------------------------

const rows = { ask: "how-many-rows" };
const kinds = (...all: (number | object)[]) => ({
  kinds: all.map((k) => (typeof k === "number" ? { count: k } : k)),
});

test("how-many-rows counts the rows of alike, different and parted things", () => {
  assert.equal(found(rows, kinds(3, 2)), 10);
  assert.equal(found(rows, kinds(2, 2, 2)), 90);
  assert.equal(found(rows, kinds(4, 2, 1)), 105);
  assert.equal(found(rows, { ...kinds(4, 3), last: 1 }), 20);
  assert.equal(found(rows, { ...kinds(2, 3), first: 2 }), 6);
  assert.equal(found(rows, kinds({ count: 4, apart: 1 }, 6)), 35);
  assert.equal(found(rows, kinds({ count: 4, different: true, apart: 1 }, 5)), 360);
  assert.equal(found(rows, kinds({ count: 3, different: true, apart: 2 }, 7)), 120);
  assert.equal(found(rows, { length: 7, runs: [1, 7] }), 34);
  assert.equal(found(rows, { length: 8, runs: [2, 2] }), 68);
  assert.equal(found(rows, kinds({ count: 3, apart: 1 }, 1)), "no row keeps what is told");
});

test("how-many-rows reads a group of one sort for each kind", () => {
  const cups = groups(group(ball("blue"), 3), group(ball("white"), 4));
  proves(cups, rows, undefined, { number: 35 }, { number: 21 });
  assert.equal(found(rows, { kinds: [{ apart: 1 }, {}] }, cups), 10);
  assert.equal(found(rows, { first: 1, last: 1 }, cups), 5);
});

test("how-many-rows agrees with every row written out", () => {
  const next = turn(29);
  for (let i = 0; i < 80; i++) {
    const told = range(1, next(2, 3)).map(() => ({
      count: next(1, 3),
      different: next(0, 2) === 0,
      apart: next(0, 2),
    }));
    const given = told.map(({ count, different, apart }) => ({
      count,
      different,
      ...(apart > 0 && count > 1 ? { apart } : {}),
    }));
    const ends = [{}, { first: 1 }, { last: 2 }, { first: 2, last: 1 }][next(0, 3)]!;
    const length = sum(given.map((k) => k.count));
    if (length > 6) continue;
    // Each thing has a name of its own, and the alike ones then lose it.
    const things = given.flatMap((k, j) => range(1, k.count).map((c) => `${j}${c}`));
    const seen = new Set<string>();
    for (const at of every(things.map(() => things.map((_, c) => c)))) {
      if (new Set(at).size < length) continue;
      const row = at.map((c) => things[c]!);
      const kind = row.map((t) => Number(t[0]));
      const near = (k: number, d: number) => kind.some((v, p) => v === k && kind[p + d] === k);
      if (given.some((g, k) => range(1, g.apart ?? 0).some((d) => near(k, d)))) continue;
      if ("first" in ends && kind[0] !== ends.first! - 1) continue;
      if ("last" in ends && kind.at(-1) !== ends.last! - 1) continue;
      seen.add(row.map((t) => (given[Number(t[0])]!.different ? t : t[0])).join());
    }
    const answer = found(rows, { kinds: given, ...ends });
    const asked = JSON.stringify([given, ends]);
    if (seen.size > 0) assert.equal(answer, seen.size, asked);
    else assert.equal(answer, "no row keeps what is told", asked);
  }
  for (const runs of [
    [1, 2],
    [3, 1, 2],
    [2, 2],
    [1, 1, 1, 6],
  ])
    for (const length of [2, 5, 6]) {
      const given = runs.map((r) => Math.min(r, length));
      const right = every(range(1, length).map(() => given.map((_, c) => c))).filter((row) =>
        given.every((most, c) => !row.join("").includes(String(c).repeat(most + 1))),
      );
      assert.equal(found(rows, { length, runs: given }), right.length);
    }
});

test("how-many-rows refuses what is no kind, too many rows and a mixed group", () => {
  const no = (givens: object, scene?: unknown) => unasked(rows, givens, scene);
  assert.deepEqual(no(kinds({ count: 1, apart: 1 }, 4)), [
    "givens.kinds[0].apart: one thing alone is apart from none",
  ]);
  assert.deepEqual(no(kinds(1)), ["givens.kinds: 1 in all; a row has 2 to 14 things"]);
  assert.deepEqual(no(kinds({ count: 11, different: true }, 1)), [
    "question.ask: more than 1000000 ways; give fewer",
  ]);
  assert.deepEqual(no({ ...kinds(3, 2), first: 3, runs: [1, 2], length: 4 }), [
    "givens.kinds: does not go with givens.length and givens.runs",
    "givens.first: does not go with givens.length and givens.runs",
  ]);
  assert.deepEqual(no({ length: 4, runs: [5, 1] }), ["givens.runs[0]: must be from 1 to 4"]);
  assert.deepEqual(no({ kinds: [4, { count: 3, apart: 4 }] }), [
    'givens.kinds[0]: must be a kind, as {"count": 4}',
    "givens.kinds[1].apart: must be from 1 to 3",
  ]);
  const mixed = groups(
    {
      holder: "none",
      items: [
        { thing: ball("red"), count: 1 },
        { thing: ball("blue"), count: 2 },
      ],
    },
    group(ball("green"), 13),
    group(ball("green"), 2),
  );
  assert.deepEqual(no({ kinds: [{ count: 2 }, {}, {}], last: 4 }, mixed), [
    "groups[0]: how-many-rows reads a group of one sort of thing, a kind",
    "groups[1].items[0].count: must be from 1 to 12",
    "groups[2]: shows green balls as groups[1]",
    "givens.kinds[0].count: the scene draws the things",
    "givens.last: must be from 1 to 2",
  ]);
  assert.deepEqual(no({ length: 4, runs: [1, 2] }, groups(group(ball("red"), 2))), [
    "scene: how-many-rows with length and runs reads no scene",
  ]);
});

// --- how-many-shares -----------------------------------------------------------

const shares = { ask: "how-many-shares" };

test("how-many-shares counts the ways to share alike things out", () => {
  assert.equal(found(shares, { things: 6, among: 3, least: 1 }), 10);
  assert.equal(found(shares, { things: 10, among: 4, least: 1 }), 84);
  assert.equal(found(shares, { things: 8, among: 3 }), 45);
  assert.equal(found(shares, { things: 12, among: 3, least: 2 }), 28);
  assert.equal(found(shares, { things: 15, among: 3, parity: "odd" }), 28);
  assert.equal(found(shares, { things: [5, 4], among: 3 }), 315);
  assert.equal(
    found(shares, { things: 14, among: 3, parity: "odd" }),
    "no way to share the things out fits",
  );
  const next = turn(31);
  for (let i = 0; i < 60; i++) {
    const [things, among] = [next(1, 9), next(2, 4)];
    const [least, most] = [next(0, 2), next(2, 9)];
    const parity = [undefined, "odd", "even"][next(0, 2)];
    const right = every(range(1, among).map(() => range(least, most))).filter(
      (w) => sum(w) === things && (!parity || w.every((n) => n % 2 === (parity === "odd" ? 1 : 0))),
    );
    const givens = { things, among, least, most, ...(parity ? { parity } : {}) };
    const answer = found(shares, givens);
    if (right.length > 0) assert.equal(answer, right.length, JSON.stringify(givens));
    else assert.equal(typeof answer, "string", JSON.stringify(givens));
  }
});

test("how-many-shares reads the things and the empty holders of a scene, all of them", () => {
  const star = { shape: "star", color: "yellow" };
  const boxes = groups(group(star, 8), empty("A"), empty("B"), empty("C"));
  proves(boxes, shares, undefined, { number: 45 }, { number: 36 });
  const proof = prove("enumerate", boxes, shares, { least: 1 });
  assert.deepEqual(proof, {
    proved: true,
    answer: { number: 21 },
    reads: ["groups[0].items[0]", "groups[1]", "groups[2]", "groups[3]"],
  });
  const two = {
    holder: "none",
    items: [
      { thing: star, count: 5 },
      { thing: ball("red"), count: 4 },
    ],
  };
  assert.equal(found(shares, {}, groups(two, empty("A"), empty("B"), empty("C"))), 315);
  assert.deepEqual(unasked(shares, { parity: "odd" }, groups(two, empty("A"), empty("B"))), [
    "givens.parity: tells what each gets of one sort, and there are more",
  ]);
  const reads =
    "groups: how-many-shares reads one group of things with no holder and two to six empty holders";
  for (const wrong of [
    groups(group(star, 8, "jar"), empty("A"), empty("B")),
    groups(group(star, 8), empty("A")),
    groups(group(star, 8), group(ball("red"), 2)),
  ])
    assert.deepEqual(unasked(shares, {}, wrong), [reads]);
  const twice = {
    holder: "none",
    items: [
      { thing: star, count: 2 },
      { thing: star, count: 1 },
    ],
  };
  assert.deepEqual(unasked(shares, {}, groups(twice, empty("A"), empty("B"))), [
    "groups[0].items[1]: yellow star stands in the group twice",
  ]);
  assert.deepEqual(unasked(shares, { things: 8, among: 3 }, boxes), [
    "givens.things: the scene draws it",
    "givens.among: the scene draws it",
  ]);
});

test("how-many-shares refuses what each gets of several sorts, and too many ways", () => {
  assert.deepEqual(unasked(shares, { things: [5, 4], among: 3, least: 1, most: 3 }), [
    "givens.least: tells what each gets of one sort, and there are more",
    "givens.most: tells what each gets of one sort, and there are more",
  ]);
  assert.deepEqual(unasked(shares, { things: 9, among: 3, least: 4, most: 3 }), [
    "givens.most: 3 is below givens.least, 4",
  ]);
  assert.deepEqual(unasked(shares, { things: 60, among: 6 }), [
    "question.ask: more than 1000000 ways; give fewer",
  ]);
  assert.deepEqual(unasked(shares, { things: [5, 61], among: 7, parity: "both" }), [
    "givens.things[1]: must be from 1 to 60",
    "givens.among: must be from 2 to 6",
    "givens.parity: must be one of odd, even",
  ]);
});

// --- ways-to-lay ---------------------------------------------------------------

const lay = { ask: "ways-to-lay" };
const pieces = (...lengths: (number | object)[]) =>
  lengths.map((p) => (typeof p === "number" ? { length: p } : p));

test("ways-to-lay counts the ways to fill a strip, the order counted", () => {
  assert.equal(found(lay, { length: 5, pieces: pieces(1, 2) }), 8);
  assert.equal(found(lay, { length: 9, pieces: pieces(1, 2), never: [5] }), 15);
  assert.equal(found(lay, { length: 12, pieces: pieces(2, 3) }), 12);
  assert.equal(found(lay, { length: 6, pieces: pieces({ length: 1, kinds: 2 }, 2) }), 169);
  assert.equal(found(lay, { length: 7, pieces: pieces(2, 4) }), 0);
  const next = turn(37);
  for (let i = 0; i < 40; i++) {
    const length = next(1, 9);
    const lengths = [...new Set([next(1, 3), next(1, 4)])];
    const never = length > 2 ? [next(1, length - 1)] : undefined;
    const count = (at: number): number => {
      if (at === length) return 1;
      if (at > length || never?.includes(at)) return 0;
      return sum(lengths.map((l) => count(at + l)));
    };
    const givens = { length, pieces: pieces(...lengths), ...(never ? { never } : {}) };
    assert.equal(found(lay, givens), count(0), JSON.stringify(givens));
  }
});

test("ways-to-lay reads the steps of stairs, and refuses what they show beside", () => {
  const stairs = (more = {}) => ({ kind: "line", style: "stairs", count: 9, ...more });
  const steps = { pieces: pieces(1, 2) };
  proves(stairs(), lay, steps, { number: 55 }, { number: 34 });
  const wet = stairs({
    labels: ["1", "2", "3", "4", "5", "6", "7", "8", "9"],
    marks: [
      { at: 0, thing: "animal.frog" },
      { at: 5, thing: ball("blue") },
    ],
  });
  proves(wet, lay, { ...steps, never: [5] }, { number: 15 }, { number: 55 });
  assert.deepEqual(unasked(lay, steps, wet), [
    "marks[1]: stands on step 5, which givens.never does not name; a mark is at the foot, at the top or there",
  ]);
  const odd = stairs({ labels: ["1", "", "4", "", "", "", "", "", ""] });
  assert.deepEqual(unasked(lay, { ...steps, length: 9 }, odd), [
    "givens.length: the scene draws the stairs",
    "labels[2]: must be the step's own number, 3, or none",
  ]);
  assert.deepEqual(unasked(lay, steps, rowOf("1", "2")), [
    "style: ways-to-lay reads stairs, a line of style stairs",
  ]);
});

test("ways-to-lay refuses a length twice, a place past the end and too many ways", () => {
  assert.deepEqual(unasked(lay, { length: 5, pieces: pieces(1, { length: 1, kinds: 6 }, 7) }), [
    "givens.pieces[1].length: 1 stands twice; kinds tells the colours of a length",
    "givens.pieces[1].kinds: must be from 1 to 5",
  ]);
  assert.deepEqual(unasked(lay, { length: 5, pieces: [3] }), [
    'givens.pieces[0]: must be a piece, as {"length": 2}',
  ]);
  assert.deepEqual(unasked(lay, { length: 5, pieces: pieces(1), never: [5, 2, 2] }), [
    "givens.never[0]: must be from 1 to 4",
    "givens.never[2]: 2 is named twice",
  ]);
  assert.deepEqual(unasked(lay, { length: 40, pieces: pieces(1, 2) }), [
    "question.ask: more than 1000000 ways; give fewer",
  ]);
});
