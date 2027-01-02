import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import type { BarsScene } from "../src/kinds/bars-parts.ts";
import { check, describe, render } from "../src/render.ts";
import { barsSolver } from "../src/solve/bars.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { type Option, type Proof, unread } from "../src/solve/proof.ts";
import { turns } from "./uses.ts";

type Part = Record<string, unknown>;

/** model is a bar model of rows of parts, each part with its value. */
const model = (rows: [Part, number][][], more: object = {}) => ({
  kind: "bars",
  bars: rows.map((row) => ({ parts: row.map(([part]) => part) })),
  facts: { values: rows.map((row) => row.map(([, value]) => value)) },
  ...more,
});
/** plain is a bar for each number, its number on it. */
const plain = (numbers: number[], more: object = {}) =>
  model(
    numbers.map((label): [Part, number][] => [[{ label }, label]]),
    more,
  );
const value = (scene: unknown) => {
  const proof = prove("bars", scene, { ask: "value" });
  assert.deepEqual(unread(barsSolver.facts(scene as BarsScene), proof.reads), []);
  return proof.proved && proof.answer;
};
const line = (svg: string) => / class="mean" d="([^"]+)"/.exec(svg)![1]!;

const four = plain([12, 24, 10, 18], { mean: { label: "?" } });
const unit: [Part, number] = [{ units: 1 }, 19];
const five = model(
  [[[{ label: 14 }, 14]], [[{ label: 26 }, 26]], [[{ label: 17 }, 17]], [unit]].concat([
    [unit, [{ label: 5 }, 5]],
  ]) as [Part, number][][],
  { braces: [{ from: [4, 0], to: [4, 2], label: "?" }], mean: { label: 20 } },
);

test("the mean of the bars answers its question mark, and finds a bar when it is told", () => {
  assert.deepEqual(value(four), { number: 16 });
  assert.deepEqual(value(five), { number: 24 });
  const more = [0, 2, 4, 6, 8].map((label): [Part, number][] => [
    [{ units: 1 }, 20],
    ...(label > 0 ? [[{ label }, label] as [Part, number]] : []),
  ]);
  const last = { from: [4, 0], to: [4, 2], label: "?" };
  assert.deepEqual(value(model(more, { braces: [last], mean: { label: 24 } })), { number: 28 });
  // With a total the mean tells how many bars share it.
  const bare = [6, 10].map((v): [Part, number][] => [[{}, v]]);
  const total = { bars: [0, 1], label: "?" };
  assert.deepEqual(value(model(bare, { total, mean: { label: 8 } })), { number: 16 });
  assert.deepEqual(barsSolver.facts(four as unknown as BarsScene).at(-1), "mean");
});

test("a dashed line stands at the mean, across every bar, and breaks off at a number it crosses", () => {
  const { svg, height, width } = render(four, noto);
  const place = (at: number) =>
    [...svg.matchAll(/class="part" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)"/g)].map((m) =>
      Number(m[at]),
    );
  const [x] = line(svg).slice(1).split(" ").map(Number);
  assert.equal(place(1).length, 4);
  assert.ok(Math.abs(x! - (place(1)[0]! + (place(3)[1]! * 16) / 24)) < 0.1);
  const [, top, foot] = /^M[\d.]+ ([\d.]+)V([\d.]+)$/.exec(line(svg))!.map(Number);
  assert.ok(top! < place(2)[0]! && foot! > place(2)[3]! + 36);
  // Without the line the picture is as it was, but for the room of its foot.
  const without = render(plain([12, 24, 10, 18], { total: { bars: [0, 1], label: 36 } }), noto);
  assert.equal(height - without.height, 30);
  assert.ok(width <= 640);
  const labels = (scene: unknown) =>
    [...render(scene, noto).svg.matchAll(/>([^<>]+)<\/text>/g)].map((m) => m[1]);
  assert.deepEqual(labels(four), ["12", "24", "10", "18", "?"]);
  assert.deepEqual(labels(plain([3, 5], { unit: "cm", mean: { label: 4 } })), [
    ...["3 cm", "5 cm", "4 cm"],
  ]);
  // The mean, 40, is the middle of the part of 60 from 10 to 70 and of the brace over it.
  const crossed = model(
    [
      [[{ label: 40 }, 40]],
      [
        [{ label: 10 }, 10],
        [{ label: 60 }, 60],
      ],
      [[{ label: 10 }, 10]],
    ],
    {
      braces: [{ from: [1, 1], to: [1, 2], label: 60 }],
      mean: { label: "?" },
    },
  );
  // It leaves out the first bar too, which ends at the mean, and the line would hide its edge.
  assert.equal(line(render(crossed, noto).svg).split("M").length, 5);
  const named = model([[[{ label: 8 }, 8]], [[{ label: 8 }, 8]]], { mean: { label: 8 } });
  (named.bars[0] as Part).points = ["A", "B"];
  assert.equal(line(render(named, noto).svg).split("M").length, 5);
});

test("the words say the line at the mean in both languages, and never what is asked", () => {
  const ends = (scene: unknown, words: string, lang: "en" | "ru") =>
    assert.ok(describe(scene, { lang }).endsWith(words), describe(scene, { lang }));
  ends(five, "A dashed line stands at the mean of the 5 bars and shows 20.", "en");
  ends(four, "A dashed line stands at the mean of the 4 bars and shows a question mark.", "en");
  ends(five, "Пунктирная линия отмечает среднее для 5 полосок и показывает 20.", "ru");
  ends(four, "Пунктирная линия отмечает среднее для 4 полосок и показывает знак вопроса.", "ru");
  assert.doesNotMatch(describe(four), /16/);
});

test("a mean is refused where it is not whole, or the bars are not whole bars side by side", () => {
  const mean = { label: "?" };
  const cases: [unknown, RegExp][] = [
    [
      plain([3, 4], { mean }),
      /^facts.values: the mean of the bars comes to 3.5, which is not whole$/,
    ],
    [plain([4], { mean }), /^mean: is of two bars or more$/],
    [plain([4, 6], { mean: 5 }), /^mean: must be the line at the mean of the bars/],
    [plain([4, 6], { mean: { label: 5, at: 0 } }), /^mean.at: not a member/],
    [plain([4, 6], { mean: { label: "5" } }), /^mean.label: must be a number or "\?"$/],
    [plain([4, 6], { mean: {} }), /^mean.label/],
    [plain([4, 6], { mean: { label: 6 } }), /^mean.label: the facts make it 5, not 6$/],
    [
      plain([4, 6], { mean, total: { bars: [0, 1], label: "?" } }),
      /^mean.label: a picture asks with one question mark; total holds one already$/,
    ],
    [
      model([[[{}, 4]], [[{ label: 6 }, 6]]], { mean }),
      /^mean.label: the numbers shown leave the question mark open/,
    ],
    [
      model(
        [
          [
            [{ label: 4 }, 4],
            [{ dashed: true }, 2],
          ],
          [[{ label: 6 }, 6]],
        ],
        { mean },
      ),
      /^bars\[0\].parts: none is dashed where the mean is drawn$/,
    ],
  ];
  for (const [scene, problem] of cases) assert.match(check(scene).join("\n"), problem);
  const shifted = plain([4, 6], { mean });
  (shifted.bars[1] as Part).offset = 2;
  assert.match(check(shifted)[0]!, /^bars\[1\].offset: every bar starts at the left/);
  const both = plain([4, 6], { mean });
  const named = both.bars.map((bar, i) => ({ label: "AB"[i], ...bar }));
  const after = { bars: named };
  const facts = { ...both.facts, after: both.facts.values };
  assert.deepEqual(check({ ...both, bars: named, after, facts }), [
    "mean: only a picture with no after has a line at its mean",
  ]);
});

const ratio = (scene: unknown, of: unknown, when?: string, options: Option[] = []): Proof =>
  prove("bars", scene, { ask: "ratio", of, ...(when ? { when } : {}) }, undefined, { options });
const text = (proof: Proof) => proof.proved && "text" in proof.answer && proof.answer.text;
const units = (...counts: number[]) =>
  model(counts.map((n): [Part, number][] => [[{ units: n }, 5 * n]]));

const grown = {
  kind: "bars",
  bars: [
    { label: "Red", parts: [{ units: 3 }] },
    { label: "Blue", parts: [{ units: 5 }] },
  ],
  total: { bars: [0, 1], label: 160 },
  moves: [
    { to: "Red", label: 20 },
    { to: "Blue", label: 20 },
  ],
  after: {
    bars: [
      { label: "Red", parts: [{}] },
      { label: "Blue", parts: [{}] },
    ],
  },
  facts: { values: [[60], [100]], moves: [20, 20], after: [[80], [120]] },
};

test("ratio gives two bars in the order asked in the fewest whole parts, before and after", () => {
  const three = units(8, 12, 15);
  assert.equal(text(ratio(three, [0, 2])), "8 : 15");
  assert.equal(text(ratio(three, [2, 0])), "15 : 8");
  assert.equal(text(ratio(three, [0, 1])), "2 : 3");
  assert.equal(text(ratio(grown, [0, 1])), "3 : 5");
  assert.equal(text(ratio(grown, ["Red", "Blue"], "after")), "2 : 3");
  const read = ratio(grown, [0, 1], "after").reads;
  assert.deepEqual(unread(barsSolver.facts(grown as unknown as BarsScene), read), []);
  const options = ["8 : 15", "15 : 8", "2 : 3", "4 : 5", "7 : 15"].map((t) => ({ text: t }));
  const task = { solver: "bars", scene: three, question: { ask: "ratio", of: [0, 2] }, options };
  for (const t of turns({ ...task, key: 0 })) assert.deepEqual(checkTask(t), []);
  assert.throws(
    () => ratio(three, [0, 1], undefined, [...options, { text: "4 : 6" }]),
    /options\[5\]: 4 : 6 is the same ratio as options\[2\], 2 : 3/,
  );
});

test("ratio agrees with the facts wherever the picture fixes it", () => {
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  for (let a = 1; a <= 6; a++)
    for (let b = 1; b <= 6; b++)
      for (const more of [0, 3, 10]) {
        // One unit is 5, and the second bar holds a number more.
        const row: [Part, number][] = [[{ units: b }, 5 * b]];
        if (more > 0) row.push([{ label: more }, more]);
        const brace = { from: [0, 0], to: [0, 1], label: 5 * a };
        const scene = model([[[{ units: a }, 5 * a]], row], more > 0 ? { braces: [brace] } : {});
        if (check(scene).length > 0) continue;
        const [x, y] = [5 * a, 5 * b + more];
        const by = gcd(x, y);
        assert.equal(text(ratio(scene, [0, 1])), `${x / by} : ${y / by}`);
      }
});

test("a ratio left open is told in candidates, and one of large numbers or of one bar is refused", () => {
  const open = ratio(plain([3, 4]).kind ? model([[[{}, 4]], [[{}, 6]]]) : undefined, [0, 1]);
  assert.ok(!open.proved && open.candidates.length >= 2);
  assert.match(open.proved ? "" : open.why, /^the picture leaves the ratio of the two bars open: /);
  // Alike, the parts left free break the total: the facts, moved, still give two ratios.
  const tight = model(
    [
      [
        [{ units: 4 }, 20],
        [{}, 12],
        [{ units: 1 }, 5],
      ],
      [[{ units: 4 }, 20]],
    ],
    { total: { bars: [0, 1], label: 57 } },
  );
  const left = ratio(tight, [0, 1]);
  assert.ok(!left.proved && left.candidates.length >= 2, JSON.stringify(left));
  // Here one ratio alone is found, and the reason says that there are others.
  const one = model(
    [
      [
        [{}, 1],
        [{ units: 2 }, 4],
      ],
      [
        [{ units: 4 }, 8],
        [{ units: 3 }, 6],
        [{}, 1],
      ],
    ],
    { braces: [{ from: [0, 1], to: [0, 2], label: 4 }], mean: { label: 10 } },
  );
  const lone = ratio(one, [0, 1]);
  assert.equal(
    lone.proved ? "" : lone.why,
    "the picture leaves the ratio of the two bars open: 1 : 3 fits, and is not the only one",
  );
  const refuses = (scene: unknown, of: unknown, problem: RegExp, when?: string) =>
    assert.throws(() => ratio(scene, of, when), problem);
  refuses(plain([100, 101]), [0, 1], /question.of: the two bars are 100 : 101; a ratio has no num/);
  assert.equal(text(ratio(plain([99, 100]), [0, 1])), "99 : 100");
  refuses(units(2, 3), [1, 1], /question.of: names one bar twice/);
  refuses(units(2, 3), [1], /question.of: must name two bars/);
  refuses(units(2, 3), [0, "Red"], /question.of\[1\]: none of bars is labelled Red/);
  refuses(units(2, 3), [0, 1], /question.when: the scene draws no picture after/, "after");
  refuses(four, [0, 1], /mean.label: shows a question mark/);
});
