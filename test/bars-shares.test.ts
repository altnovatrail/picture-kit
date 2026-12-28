import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { isAskShare, shareOf } from "../src/kinds/bars-parts.ts";
import { equation, rat, ratioBy, reduce, one as unit, zero } from "../src/kinds/exact.ts";
import { check, describe, render } from "../src/render.ts";
import { prove } from "../src/solve/index.ts";
import { drawnWords, texts } from "./uses.ts";

type Obj = Record<string, unknown>;
type Label = string | number | undefined;
const ru = { lang: "ru", texts } as const;
const bars = (values: number[][], rows: Obj[], more: Obj = {}, facts: Obj = {}) => ({
  kind: "bars",
  bars: rows,
  facts: { values, ...facts },
  ...more,
});
const partsOf = (labels: Label[]) => labels.map((label) => (label === undefined ? {} : { label }));
/** One bar of parts, each with its label, and a brace with a label over all of it. */
const one = (values: number[], labels: Label[], over?: Label, more: Obj = {}) =>
  bars([values], [{ parts: partsOf(labels) }], {
    ...(over === undefined
      ? {}
      : { braces: [{ from: [0, 0], to: [0, labels.length], label: over }] }),
    ...more,
  });
const proofOf = (scene: unknown, question: Obj = { ask: "value" }) =>
  prove("bars", scene, question);
const value = (scene: unknown) => {
  const proof = proofOf(scene);
  return proof.proved ? proof.answer : proof.why;
};

test("a label is read as a share only when it is a percent or a fraction", () => {
  assert.deepEqual(shareOf("20%"), shareOf("1/5"));
  assert.deepEqual(shareOf("12.5%"), shareOf("1/8"));
  for (const label of ["20", "%", "1/0", "red", "?", 20, undefined])
    assert.equal(shareOf(label), undefined, String(label));
  assert.ok(isAskShare("?%") && !isAskShare("?") && !isAskShare(undefined));
});

test("a share is of its own bar, of what 100% marks on it, or of the bar it names", () => {
  assert.deepEqual(value(one([40, 160], ["20%", 160], "?")), { number: 200 });
  assert.deepEqual(value(one([21, 7], ["3/4", "?"], 28)), { number: 7 });
  // 40 is 20% of what "100%" marks, and no 20% of the bar.
  const marked = bars([[200, 40]], [{ parts: [{}, { label: "20%" }] }], {
    braces: [
      { from: [0, 0], to: [0, 1], label: "100%", below: true },
      { from: [0, 0], to: [0, 2], label: 240 },
      { from: [0, 1], to: [0, 2], label: "?", below: true },
    ],
  });
  assert.deepEqual(value(marked), { number: 40 });
  assert.deepEqual(check(one([200, 40], ["?", "20%"], 240)), [
    'bars[0].parts[1].label: the facts make it 40 of a whole of 240, another share; a share is of its own bar, or of what "100%" marks on it, unless of names another bar',
  ]);
  const other = bars(
    [[50], [60]],
    [
      { label: "Ann", parts: [{ label: 50 }] },
      { label: "Ben", parts: [{ label: "120%", of: "Ann" }] },
    ],
    { total: { bars: [0, 1], label: "?" } },
  );
  assert.deepEqual(proofOf(other), {
    proved: true,
    answer: { number: 110 },
    reads: ["total", "bars[0].parts[0]", "bars[1].parts[0]"],
  });
});

test("?% asks how many percent of its whole a part, a brace or a move is", () => {
  assert.deepEqual(value(one([30, 10], [30, "?%"], 40)), { number: 25 });
  // Nothing tells how much either part is, and 2 of 5 equal units are 40% all the same.
  const units = bars([[20, 30]], [{ parts: [{ units: 2 }, { units: 3 }] }], {
    braces: [{ from: [0, 0], to: [0, 1], label: "?%" }],
  });
  assert.deepEqual(value(units), { number: 40 });
  assert.deepEqual(check(one([30, 10], [30, "?%"])), [
    "bars[0].parts[1].label: the numbers shown leave the question mark open; show another number or brace",
  ]);
});

/** Ann and Ben before and after a move, with what stands on Ann's bar after it. */
const moved = (move: Obj, amount: number, ann: Label, after: number[]) =>
  bars(
    [[50], [60]],
    [
      { label: "Ann", parts: [{ label: 50 }] },
      { label: "Ben", parts: [{ label: 60 }] },
    ],
    {
      moves: [move],
      after: {
        bars: [
          { label: "Ann", parts: partsOf([ann]) },
          { label: "Ben", parts: [{}] },
        ],
      },
    },
    { after: after.map((v) => [v]), moves: [amount] },
  );

test("a move's share is of the bar it leaves, or of the one it reaches when it comes from nowhere", () => {
  const given = moved({ from: "Ben", to: "Ann", label: "10%" }, 6, "?", [56, 54]);
  assert.deepEqual(value(given), { number: 56 });
  assert.deepEqual(value(moved({ to: "Ann", label: "10%" }, 5, "?", [55, 60])), { number: 55 });
  const asked = moved({ from: "Ben", to: "Ann", label: "?%" }, 6, 56, [56, 54]);
  assert.deepEqual(value(asked), { number: 10 });
});

test("each wrong share is refused with its path", () => {
  const form =
    'bars[0].parts[0].label: a share is a percent with at most 2 decimal places, as "20%", or a fraction, as "3/4", its bottom at most 100';
  for (const label of ["12.345%", "3/101", "0%", "1/0"])
    assert.deepEqual(check(one([30], [label])), [form], label);
  assert.deepEqual(check(one([30], ["1001%"])), [
    "bars[0].parts[0].label: a share is at most 1000% of its whole",
  ]);
  assert.deepEqual(check(one([30, 30], ["100%", "100%"], "?")), [
    'bars[0]: two labels "100%" mark a whole on it; keep one',
  ]);
  const ofBar = (label: Label, of: string) =>
    check(
      bars(
        [[30], [30]],
        [
          { label: "Ann", parts: [{ label, of }] },
          { label: "Ben", parts: [{ label: 30 }] },
        ],
      ),
    );
  assert.deepEqual(ofBar("100%", "Cal"), [
    "bars[0].parts[0].of: no bar of the picture is labelled Cal",
  ]);
  assert.deepEqual(ofBar("50%", "Ann"), [
    "bars[0].parts[0].of: is the bar the share is on; leave it out",
  ]);
  assert.deepEqual(ofBar(30, "Ben"), [
    'bars[0].parts[0].of: says which bar a share is of; give a label as "20%" or "3/4"',
  ]);
  const between = (label: Label, more: Obj) =>
    check(
      bars(
        [[50], [60]],
        [
          { label: "Ann", parts: [{ label: 50 }] },
          { label: "Ben", parts: [{ label: 60 }] },
        ],
        { braces: [{ from: [0, 1], to: [1, 1], label, ...more }] },
      ),
    );
  assert.deepEqual(between("20%", {}), [
    "braces[0].of: a share between two bars says which bar it is of, by its label",
  ]);
  assert.deepEqual(between("20%", { of: "Cal" }), [
    "braces[0].of: no bar of the picture is labelled Cal",
  ]);
  assert.deepEqual(between("20%", { of: "Ann" }), []);
});

test("a share is drawn and said in the picture's language, with the bar it is of", () => {
  const scene = bars(
    [[50], [60]],
    [
      { label: "Was", parts: [{ label: 50 }] },
      { label: "Now", parts: [{ label: 60 }] },
    ],
    {
      braces: [
        { from: [0, 1], to: [1, 1], label: "20%", of: "Was" },
        { from: [0, 0], to: [0, 1], label: "?%" },
      ],
    },
  );
  assert.ok(drawnWords(render(scene, noto).svg).includes("20% of Was"));
  assert.ok(drawnWords(render(scene, noto, ru).svg).includes("20 % от «Было»"));
  assert.match(describe(scene), / shows a question mark for a percent\./);
  assert.match(describe(scene, ru), / показывает знак вопроса вместо числа процентов\./);
  const half = one([12.5, 87.5], ["12.5%", "?%"]);
  assert.match(describe(half), /marked 12\.5% and a part with a question mark for a percent/);
  assert.match(
    describe(half, ru),
    /с подписью 12,5 % и часть со знаком вопроса вместо числа процентов\./,
  );
});

test("a ratio of sums is told where neither sum is, and not where the equations leave it open", () => {
  // a = 2b, and c is anything.
  const solved = reduce(
    [
      equation(
        [
          ["a", unit],
          ["b", rat(-2)],
        ],
        zero,
      ),
    ],
    ["a", "b", "c"],
  );
  assert.deepEqual(ratioBy(solved, [["a", unit]], [["b", unit]]), rat(2));
  assert.deepEqual(ratioBy(solved, [["b", unit]], [["a", unit]]), rat(1, 2));
  assert.equal(ratioBy(solved, [["a", unit]], [["c", unit]]), undefined);
  const nothing: [string, typeof unit][] = [
    ["a", unit],
    ["b", rat(-2)],
  ];
  assert.equal(ratioBy(solved, [["a", unit]], nothing), undefined);
  assert.deepEqual(ratioBy(solved, nothing, [["a", unit]]), zero);
  const fixed = reduce(
    [equation([["a", unit]], rat(3)), equation([["b", unit]], rat(4))],
    ["a", "b"],
  );
  assert.deepEqual(ratioBy(fixed, [["a", unit]], [["b", unit]]), rat(3, 4));
});
