import assert from "node:assert/strict";
import { test } from "node:test";
import { type MixedColour, neverSure } from "../src/solve/balance-colours.ts";
import { can, settled } from "../src/solve/balance-either.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { refusals, told } from "./uses.ts";

type Way = MixedColour["odd"];
const names = ["red", "blue", "white"] as const;
/** Colours told by their ways and counts, red, blue and white in turn. */
const colours = (...of: [Way, number][]) =>
  of.map(([odd, count], i) => ({ color: names[i]!, odd, count }));
const pan = (...counts: number[]) => counts.map((count, i) => ({ color: names[i]!, count }));
const balls = (...counts: number[]) =>
  counts.flatMap((k, i) => Array.from({ length: k }, () => ({ ball: names[i]! })));
const weighing = (left: object[], right: object[], tilt: string) => ({
  kind: "balance",
  scales: [{ left, right, tilt }],
});
const suspects = { ask: "suspects" };
const fewest = { ask: "fewest-weighings", find: "thing" };
const mix = { ask: "first-mix" };
const find = { ask: "can-find" };

test("suspects of two colours are those each pan could hide", () => {
  const two = { colours: colours(["lighter", 6], ["heavier", 3]) };
  for (const tilt of ["left", "right", "level"])
    assert.equal(told("balance", suspects, two, weighing(balls(2, 1), balls(2, 1), tilt)), 3, tilt);
  const uneven = weighing(balls(3, 0), balls(1, 2), "left");
  // The lower pan holds no blue one, and the higher pan one red one.
  assert.equal(told("balance", suspects, two, uneven), 1);
  const turned = weighing(balls(3, 0), balls(1, 2), "right");
  assert.equal(told("balance", suspects, two, turned), 5);
  const three = { colours: colours(["either", 4], ["never", 4]) };
  assert.equal(told("balance", suspects, three, weighing(balls(3), balls(0, 3), "left")), 3);
  assert.equal(told("balance", suspects, three, weighing(balls(3), balls(0, 3), "level")), 1);
  const all = weighing(balls(3, 1), balls(3, 1), "level");
  const gone = { colours: colours(["lighter", 6], ["heavier", 2]) };
  const proof = prove("balance", all, suspects, gone);
  assert.deepEqual(proof, {
    proved: false,
    candidates: [],
    why: "no single false thing explains the weighing",
    reads: ["scales[0]"],
  });
});

test("fewest-weighings of colours counts from the start or from the weighing drawn", () => {
  const even = { colours: colours(["lighter", 4], ["heavier", 4], ["either", 4]) };
  assert.equal(told("balance", fewest, even), 3);
  assert.equal(told("balance", { ask: "fewest-weighings" }, even), 3);
  assert.equal(told("balance", fewest, { colours: colours(["lighter", 9]) }), 2);
  assert.equal(told("balance", fewest, { colours: colours(["lighter", 10]) }), 3);
  assert.equal(told("balance", fewest, { colours: colours(["either", 12]) }), 3);
  const pair = colours(["lighter", 1], ["heavier", 1]);
  assert.equal(
    told("balance", fewest, { colours: pair }),
    "no number of weighings is sure to find it",
  );
  const level = weighing(balls(2, 1), balls(2, 1), "level");
  assert.equal(
    told("balance", fewest, { colours: colours(["lighter", 6], ["heavier", 3]) }, level),
    1,
  );
  assert.equal(
    told("balance", fewest, { colours: colours(["lighter", 9], ["heavier", 6]) }, level),
    2,
  );
});

test("first-mix gives the one share that makes the weighings sure", () => {
  const beads = { colours: colours(["lighter", 13], ["heavier", 14]), pan: pan(6), weighings: 3 };
  assert.equal(told("balance", mix, beads), 3);
  const three = colours(["lighter", 10], ["heavier", 9], ["either", 4]);
  assert.equal(told("balance", mix, { colours: three, pan: pan(3, 4), weighings: 3 }), 1);
  const few = { colours: colours(["lighter", 3], ["heavier", 1]), pan: pan(1), weighings: 2 };
  assert.equal(told("balance", mix, few), 0);
  assert.equal(
    told("balance", mix, { ...beads, weighings: 2 }),
    "no number of the last colour makes the weighings sure",
  );
  const open = { colours: colours(["lighter", 2], ["heavier", 4]), pan: pan(1), weighings: 2 };
  const proof = prove("balance", undefined, mix, open);
  assert.ok(!proof.proved);
  assert.deepEqual(proof.candidates, [{ number: 1 }, { number: 2 }]);
});

test("can-find is no for two things alone that differ in their ways", () => {
  const sure = (...of: [Way, number][]) => told("balance", find, { colours: colours(...of) });
  assert.equal(sure(["lighter", 1], ["heavier", 1]), false);
  assert.equal(sure(["lighter", 1], ["heavier", 1], ["never", 1]), true);
  assert.equal(sure(["lighter", 2]), true);
  assert.equal(sure(["either", 2]), false);
  assert.equal(sure(["either", 1], ["lighter", 1]), false);
  assert.equal(sure(["either", 3]), true);
});

// --- against every plan, things told apart ------------------------------------------------------

/** A world is which thing is false, and by how much: 1 heavier, -1 lighter. */
type World = readonly [number, 1 | -1];

/** sure tells whether some plan of so many weighings finds the thing, every pan of every size tried. */
function sure(things: number, worlds: readonly World[], weighings: number): boolean {
  if (new Set(worlds.map(([at]) => at)).size <= 1) return true;
  if (weighings === 0) return false;
  for (let code = 0; code < 3 ** things; code++) {
    const side = Array.from({ length: things }, (_, i) => (Math.floor(code / 3 ** i) % 3) - 1);
    if (side.reduce((sum, s) => sum + s, 0) !== 0 || side.every((s) => s === 0)) continue;
    const ways = [-1, 0, 1].map((tip) => worlds.filter(([at, by]) => side[at]! * by === tip));
    if (ways.some((left) => left.length === worlds.length)) continue;
    if (ways.every((left) => sure(things, left, weighings - 1))) return true;
  }
  return false;
}
const worldsOf = (of: readonly MixedColour[]): World[] => {
  const ways = of.flatMap(({ odd, count }) => Array.from({ length: count }, () => odd));
  return ways.flatMap((odd, i): World[] => [
    ...(odd === "heavier" || odd === "either" ? [[i, 1] as const] : []),
    ...(odd === "lighter" || odd === "either" ? [[i, -1] as const] : []),
  ]);
};

test("the fewest weighings are those of every plan over things told apart", () => {
  for (let light = 0; light <= 5; light++)
    for (let heavy = 0; light + heavy <= 5; heavy++)
      for (let either = 0; light + heavy + either <= 5; either++) {
        const all = light + heavy + either;
        if (all < 2) continue;
        const of = (
          [
            ["lighter", light],
            ["heavier", heavy],
            ["either", either],
          ] as [Way, number][]
        ).filter(([, count]) => count > 0);
        const given = colours(...of);
        const worlds = worldsOf(given);
        let least: number | undefined;
        for (let k = 1; k <= 3 && least === undefined; k++) if (sure(all, worlds, k)) least = k;
        const said = `${light} ${heavy} ${either}`;
        assert.equal(told("balance", find, { colours: given }), least !== undefined, said);
        const number = told("balance", fewest, { colours: given });
        if (least === undefined) assert.equal(typeof number, "string", said);
        else assert.equal(number, least, said);
      }
});

test("only two things alone that differ in their ways can never be told", () => {
  for (let all = 2; all <= 9; all++)
    for (let open = 0; open <= all; open++)
      for (let heavy = 0; open + heavy <= all; heavy++)
        for (let light = 0; open + heavy + light <= all; light++) {
          const left = { open, heavy, light, cleared: all - open - heavy - light };
          if (settled(left, "thing")) continue;
          assert.equal(can(left, 4, "thing"), !neverSure(left), JSON.stringify(left));
        }
});

test("the questions of colours refuse what they cannot read", () => {
  const good = { colours: colours(["lighter", 6], ["heavier", 3]) };
  const scene = weighing(balls(2, 1), balls(2, 1), "left");
  assert.deepEqual(refusals("balance", suspects, good), [
    "scene: suspects reads a scene of balances, and the task has none",
  ]);
  assert.deepEqual(refusals("balance", find, good, scene), [
    "scene: can-find is asked of the colours alone; it takes no scene",
  ]);
  assert.deepEqual(refusals("balance", mix), [
    'givens: must be an object, as {"colours": [{"color": "red", "odd": "lighter", "count": 5}]}',
  ]);
  assert.deepEqual(refusals("balance", { ...fewest, find: "both" }, { ...good, things: 9 }), [
    "givens.things: not a member of the givens of fewest-weighings with colours",
    'question.find: must be "thing" with givens.colours, or left out',
  ]);
  const wrong = [
    { color: "red", odd: "odd", count: 28 },
    5,
    { color: "red", odd: "never", count: 1 },
  ];
  assert.deepEqual(refusals("balance", find, { colours: wrong }), [
    "givens.colours[0].odd: must be one of lighter, heavier, either, never",
    "givens.colours[0].count: must be from 1 to 27",
    'givens.colours[1]: must be a colour, as {"color": "red", "odd": "lighter", "count": 5}',
    "givens.colours[2].color: red is named twice",
  ]);
  const pink = [{ color: "nacre", odd: "never", count: 1 }];
  assert.match(
    refusals("balance", find, { colours: pink })[0]!,
    /^givens\.colours\[0\]\.color: must/,
  );
  const many = colours(["never", 27], ["never", 14]);
  assert.deepEqual(refusals("balance", find, { colours: many }), [
    "givens.colours: 41 things in all; at most 40 are read",
    "givens.colours: every colour is never false, and one thing is",
  ]);
  const one = { colours: colours(["either", 1], ["never", 5]) };
  const alone = "givens.colours: one thing alone could be false, so there is nothing to find";
  assert.deepEqual(refusals("balance", find, one), [alone]);
  assert.deepEqual(refusals("balance", mix, { ...one, pan: pan(0), weighings: 1 }), [alone]);
});

test("first-mix refuses a pan that does not name every colour but one", () => {
  const given = { colours: colours(["lighter", 5], ["heavier", 4], ["either", 2]), weighings: 5 };
  assert.deepEqual(refusals("balance", mix, { ...given, pan: pan(2, 2) }), [
    "givens.weighings: must be from 1 to 4",
  ]);
  const at = (...pans: unknown[]) =>
    refusals("balance", mix, { ...given, weighings: 3, pan: pans });
  assert.deepEqual(at({ color: "red", count: 3 }), [
    "givens.pan: must hold at least 2",
    "givens.pan[0].count: must be from 0 to 2",
  ]);
  assert.deepEqual(at({ color: "red", count: 1 }, { color: "red", count: 1 }), [
    "givens.pan[1].color: red is named twice",
  ]);
  assert.deepEqual(at({ color: "green", count: 1 }, 7), [
    "givens.pan[0].color: givens.colours has no green",
    'givens.pan[1]: must be how many of a colour lie, as {"color": "red", "count": 6}',
  ]);
});

test("the weighing drawn is one, of plain things of the colours told", () => {
  const good = { colours: colours(["lighter", 2], ["heavier", 3]) };
  const at = (...scales: object[]) =>
    refusals("balance", suspects, good, { kind: "balance", scales });
  const level = (left: object[], right: object[]) => ({ left, right, tilt: "level" });
  const plain = "suspects of colours reads balls, or shapes of one sort, with no label";
  assert.deepEqual(at(level(balls(1), balls(0, 1)), level(balls(1), balls(0, 1))), [
    "scales: suspects of colours reads one weighing",
  ]);
  assert.deepEqual(at(level(balls(1, 1), balls(0, 1))), [
    "scales[0]: 2 things against 1; a weighing tells of one false thing only with as many on both pans",
  ]);
  const star = { shape: "star", color: "red" };
  assert.deepEqual(at(level([{ ball: "red", label: "A" }, ...balls(1)], [star, ...balls(1)])), [
    `scales[0].left[0]: ${plain}`,
    `scales[0].left[1]: ${plain}`,
    `scales[0].right[0]: ${plain}`,
    `scales[0].right[1]: ${plain}`,
  ]);
  assert.deepEqual(at(level(balls(1), [star])), [`scales[0].right[0]: ${plain}`]);
  assert.deepEqual(at(level(balls(1), balls(0, 0, 1))), [
    "scales[0].right[0]: givens.colours has no white, as white ball is",
  ]);
  assert.deepEqual(at(level(balls(2), balls(1, 1))), [
    "givens.colours[0].count: 2 is fewer than the 3 red things on the pans",
  ]);
  const left = weighing(balls(1, 0), balls(0, 1), "left");
  const few = { colours: colours(["either", 1], ["lighter", 1], ["never", 1]) };
  assert.equal(told("balance", fewest, few, left), 1);
  const told1 = { colours: colours(["heavier", 1], ["heavier", 1], ["never", 1]) };
  assert.deepEqual(refusals("balance", fewest, told1, left), [
    "question.ask: the weighing drawn leaves one thing; no more are needed",
  ]);
  const shapes = weighing([star], [{ shape: "star", color: "blue" }], "right");
  assert.equal(told("balance", suspects, good, shapes), 2);
});

test("the gate proves the keys of tasks of colours", () => {
  const numbers = (...all: number[]) => all.map((number) => ({ number }));
  const givens = { colours: colours(["lighter", 13], ["heavier", 14]), pan: pan(6), weighings: 3 };
  const beads = { solver: "balance", question: mix, givens, options: numbers(0, 3, 6, 7, 8) };
  assert.deepEqual(checkTask({ ...beads, key: 1 }), []);
  const drawn = {
    solver: "balance",
    scene: weighing(balls(2, 1), balls(2, 1), "left"),
    question: suspects,
    givens: { colours: colours(["lighter", 6], ["heavier", 3]) },
    options: numbers(2, 3, 4, 6, 9),
  };
  assert.deepEqual(checkTask({ ...drawn, key: 1 }), []);
});
