import assert from "node:assert/strict";
import { test } from "node:test";
import { numberlineSolver } from "../src/solve/numberline.ts";
import { unread } from "../src/solve/proof.ts";
import { asks, numbers } from "./asks.ts";
import { spent } from "./uses.ts";

const { ask, answer, open, refused } = asks("numberline");
const none = undefined;
const place = (of: string, tell?: string) => ({
  ask: "either-side",
  want: "place",
  of,
  ...(tell ? { tell } : {}),
});
const apart = (a: string, b: string, tell?: string) => ({
  ...place("", tell),
  want: "distance",
  of: [a, b],
});
const is = (a: string, b: string, n: number) => ({ of: [a, b], is: n });
const chain = [is("A", "P", 5), is("B", "A", 4), is("C", "B", 3), is("C", "Q", 6)];
const line = (...points: [string, number][]) => ({
  kind: "numberline",
  from: "-10",
  step: "1",
  ticks: 21,
  numbers: ["0", "5"],
  points: points.map(([label, at]) => ({ at: String(at), label })),
});

test("either-side tries both sides of every point", () => {
  assert.deepEqual(answer(none, place("B"), { facts: chain, at: { P: -4, Q: 6 } }), { number: -3 });
  const steps = { facts: [is("A", "O", 6), is("B", "A", 2)], at: { O: 0 } };
  assert.deepEqual(answer(none, place("B", "count"), steps), { number: 4 });
  assert.deepEqual(answer(none, place("B", "most"), steps), { number: 8 });
  assert.deepEqual(answer(none, place("B", "sum"), steps), { number: 0 });
  const gaps = { facts: [is("A", "B", 8), is("B", "C", 5), is("C", "D", 2)] };
  assert.deepEqual(answer(none, apart("A", "D", "count"), gaps), { number: 4 });
  assert.deepEqual(answer(none, apart("A", "D", "sum"), gaps), { number: 32 });
  const twice = { facts: [{ of: ["X", "P"], times: 2, as: ["X", "Q"] }], at: { P: -3, Q: 6 } };
  assert.deepEqual(open(none, place("X"), twice), numbers(3, 15));
  const both = {
    facts: [
      {
        sum: [
          ["X", "P"],
          ["X", "Q"],
        ],
        is: 14,
      },
    ],
    at: { P: -3, Q: 5 },
  };
  assert.deepEqual(open(none, place("X"), both), numbers(-6, 8));
});

test("either-side reads the points of a line, and those alone that the facts name", () => {
  const scene = line(["P", -4], ["Q", 6]);
  const proof = ask(scene, place("B"), { facts: chain });
  assert.ok(proof.proved);
  assert.deepEqual(proof.answer, { number: -3 });
  assert.deepEqual(unread(numberlineSolver.facts(scene as never), proof.reads), []);
  const more = line(["P", -4], ["Z", 0]);
  const read = ask(more, place("B"), { facts: chain, at: { Q: 6 } });
  assert.deepEqual(unread(numberlineSolver.facts(more as never), read.reads), ["points[1]"]);
  // How far a point is from one shown of which no fact tells.
  const far = ask(more, apart("B", "Z"), { facts: chain, at: { Q: 6 } });
  assert.deepEqual(far.proved && far.answer, { number: 3 });
  assert.deepEqual(unread(numberlineSolver.facts(more as never), far.reads), []);
  assert.deepEqual(answer(scene, apart("B", "Z"), { facts: chain, at: { Z: 10 } }), { number: 13 });
  assert.match(refused(scene, apart("B", "Z"), { facts: chain }), /no fact names Z/);
});

test("either-side agrees with trying every place", () => {
  const places = Array.from({ length: 41 }, (_, i) => i - 20);
  for (let k = 0; k < 30; k++) {
    const [a, b, c] = [(k * 7) % 9, 1 + ((k * 5) % 7), 2 + ((k * 3) % 11)];
    const facts = [
      { of: ["X", "P"], is: a },
      k % 2
        ? {
            sum: [
              ["Y", "X"],
              ["Y", "P"],
            ],
            is: c,
          }
        : is("Y", "X", b),
      { of: ["Y", "P"], times: 2, as: ["Z", "P"] },
    ];
    const found = new Set<number>();
    for (const x of places)
      for (const y of places)
        for (const z of places) {
          if (Math.abs(x - 1) !== a || Math.abs(y - 1) !== 2 * Math.abs(z - 1)) continue;
          const far = Math.abs(y - x);
          if (k % 2 ? far + Math.abs(y - 1) === c : far === b) found.add(z);
        }
    const givens = { facts, at: { P: 1 } };
    const sorted = [...found].sort((m, n) => m - n);
    if (sorted.length === 1)
      assert.deepEqual(answer(none, place("Z"), givens), numbers(sorted[0]!)[0]);
    else assert.deepEqual(open(none, place("Z"), givens), numbers(...sorted.slice(0, 10)));
  }
});

test("either-side keeps the points on the line, and gives up where there are too many placings", () => {
  const far = { facts: [is("A", "P", 1000)], at: { P: 1 } };
  assert.deepEqual(answer(none, place("A"), far), { number: -999 });
  assert.deepEqual(
    open(none, place("A"), { facts: [is("A", "P", 3), is("P", "A", 4)], at: { P: 0 } }),
    [],
  );
  const long = { facts: [is("A", "B", 1000), is("B", "C", 1000), is("C", "D", 1000)] };
  assert.deepEqual(answer(none, apart("A", "D"), long), { number: 1000 });
  const wide = (x: string) => ({
    sum: [
      [x, "P"],
      [x, "Q"],
    ],
    is: 1000,
  });
  const many = { facts: [wide("A"), wide("B"), is("A", "C", 1)], at: { P: 0, Q: 1000 } };
  assert.deepEqual(open(none, place("C"), many), []);
});

test("either-side refuses what it cannot place", () => {
  const givens = { facts: [is("A", "P", 5)], at: { P: 0 } };
  const no = (q: object, g: unknown = givens, scene?: object) => refused(scene, q, g as object);
  assert.match(no(place("P")), /give the answer already/);
  assert.match(no(place("Z")), /no fact names Z/);
  assert.match(no(place("A"), { facts: givens.facts }), /only distances can be asked/);
  assert.match(no(place("A"), { ...givens, at: { P: 0, Q: 1 } }), /at\.Q: no fact names Q/);
  assert.match(refused(none, place("A")), /must tell facts/);
  assert.match(no(place("A"), { ...givens, at: 5 }), /must tell where points stand/);
  const loose = { ...givens, facts: [...givens.facts, is("B", "C", 2)] };
  assert.match(no(place("A"), loose), /no fact ties B to points.*\n.*no fact ties C/);
  const facts = [
    4,
    { of: ["A", "A"], is: 3 },
    { of: ["A", "P"], times: 1, as: ["A", "B"] },
    { sum: [["A", "B"]], is: -1 },
  ];
  assert.match(
    no(place("A"), { facts, at: { P: 0 } }),
    /must be a fact.*\n.*names one point twice.*\n.*from 2 to 9.*\n.*at least 2.*\n.*from 0 to 1000/,
  );
  assert.match(no(apart("A", "A")), /names one point twice/);
  assert.match(no(place("A"), givens, line(["P", 0])), /the line shows where P stands/);
  const jumps = { ...line(["P", 0]), jumps: [{ from: "0", to: "2" }] };
  assert.match(no(place("A"), { facts: givens.facts }, jumps), /reads points alone/);
  const halves = {
    ...line(),
    from: "0",
    step: "0.5",
    points: [
      { at: "0.5", label: "P" },
      { at: "4", thing: "animal.mouse" },
      { at: "8", label: "Q", ask: true },
    ],
  };
  assert.match(
    no(place("A"), { facts: givens.facts }, halves),
    /points\[0\]\.at: must be a whole number.*\npoints\[1\]\.label.*\npoints\[2\]\.ask/,
  );
});

test("either-side works out where a point may stand, however long the chain", () => {
  const wide = (x: string, a: string, b: string) => ({
    sum: [
      [x, a],
      [x, b],
    ],
    is: 1000,
  });
  const twice = (x: string, a: string) => ({ of: [a, x], times: 2, as: [x, "P"] });
  const facts = [wide("A", "P", "Q"), ..."BCDEFG".split("").map((x, i) => twice(x, "ABCDEF"[i]!))];
  // So far from P stand A, then B, and so on: a third of the one before, or as far on the other side.
  let far = new Set(Array.from({ length: 1001 }, (_, i) => i));
  for (let step = 0; step < 6; step++)
    far = new Set(
      [...far].flatMap((a) => [a / 3, 0 - a]).filter((b) => Number.isInteger(b) && b >= -500),
    );
  const time = spent(() => {
    assert.deepEqual(answer(none, place("G", "count"), { facts, at: { P: -500, Q: 500 } }), {
      number: far.size,
    });
  });
  assert.ok(time < 1000, `${time} ms`);
});

test("either-side places a point by one distance of a sum or of a multiple", () => {
  const at = { P: 0, Q: 6 };
  const sum = {
    facts: [
      {
        sum: [
          ["P", "Q"],
          ["X", "Q"],
        ],
        is: 10,
      },
    ],
    at,
  };
  assert.deepEqual(open(none, place("X"), sum), numbers(2, 10));
  const long = { facts: [{ of: ["X", "P"], times: 3, as: ["P", "Q"] }], at };
  assert.deepEqual(open(none, place("X"), long), numbers(-18, 18));
  const short = { facts: [{ of: ["P", "Q"], times: 3, as: ["X", "P"] }], at };
  assert.deepEqual(open(none, place("X"), short), numbers(-2, 2));
  const same = { facts: [{ of: ["X", "P"], times: 3, as: ["X", "P"] }], at: { P: 4 } };
  assert.deepEqual(answer(none, place("X"), same), { number: 4 });
});

test("either-side refuses a fact told twice", () => {
  const facts = [is("A", "P", 5), is("A", "P", 5)];
  assert.match(
    refused(none, place("A"), { facts, at: { P: 0 } }),
    /facts\[1\]: tells what givens\.facts\[0\] tells already/,
  );
});
