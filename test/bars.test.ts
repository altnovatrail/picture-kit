import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { bars, shown } from "../src/kinds/bars.ts";
import { askedOf, type BarsScene } from "../src/kinds/bars-parts.ts";
import {
  add,
  decimal,
  div,
  equation,
  fixedBy,
  isZero,
  less,
  mul,
  neg,
  ofDecimal,
  rat,
  reduce,
  sayRat,
  sign,
  sub,
  toNumber,
  zero,
} from "../src/kinds/exact.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { prove } from "../src/solve/index.ts";
import { drawnWords, examples } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  bars.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = bars.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;
const texts = (svg: string, t: string) => svg.split(`>${t}</text>`).length - 1;
/** widths lists the widths of the rects of a class, in the order drawn. */
const widths = (svg: string, what: string) =>
  [...svg.matchAll(new RegExp(`class="${what}"[^>]* width="([\\d.]+)"`, "g"))].map((m) =>
    Number(m[1]),
  );

/** refuses holds a scene to a problem that starts with the words given. */
function refuses(scene: Obj, problem: string): void {
  const found = refuse(scene);
  assert.ok(
    found.some((p) => p.startsWith(problem)),
    `expected "${problem}", got ${JSON.stringify(found)}`,
  );
}

const gallery = examples("bars") as Obj[];
const scene = (more: Obj): Obj => ({ kind: "bars", ...more });
const two = (a: number, b: number, more: Obj = {}): Obj =>
  scene({
    bars: [
      { label: "Ann", parts: [{ label: a }] },
      { label: "Ben", parts: [{ label: b }] },
    ],
    facts: { values: [[a], [b]] },
    ...more,
  });

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  assert.ok(gallery.length >= 25);
  for (const [i, s] of gallery.entries()) {
    const a = paint(s);
    assert.ok(a.width <= 640, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(s)).svg, `example ${i}`);
  }
});

test("every part, unit, brace, guide, line, point and move is drawn once, to the scale of the facts", () => {
  const whole = paint(gallery[0]!).svg;
  assert.equal(drawn(whole, "part"), 2);
  assert.equal(drawn(whole, "brace"), 1);
  assert.equal(drawn(whole, "guide"), 0, "a brace over its own bar needs no guide");
  for (const t of ["Ribbon", "24 cm", "?", "60 cm"]) assert.equal(texts(whole, t), 1, t);
  const [ann, ben] = widths(paint(gallery[1]!).svg, "part");
  assert.ok(Math.abs(ann! / ben! - 45 / 28) < 0.01, "the bars stand in the ratio of the facts");
  assert.equal(drawn(paint(gallery[1]!).svg, "guide"), 1, "from the end of the bar above");
  const units = paint(gallery[5]!).svg;
  assert.equal(drawn(units, "unit"), 7);
  assert.equal(new Set(widths(units, "unit")).size, 1, "every unit is drawn the same width");
  assert.equal(drawn(units, "total"), 1);
  const dashed = paint(gallery[14]!).svg;
  assert.equal(dashed.split('stroke-dasharray="6 4"').length - 1, 1);
  assert.equal(drawn(dashed, "line"), 1);
  const road = paint(gallery[13]!).svg;
  assert.equal(drawn(road, "point"), 4);
  assert.equal(drawn(road, "brace"), 4);
  for (const t of ["A", "B", "C", "D", "14 km", "17 km", "25 km"])
    assert.equal(texts(road, t), 1, t);
  const moved = paint(gallery[9]!).svg;
  for (const t of ["Before", "After", "Jar A: −12", "Jar B: +8", "45", "27"])
    assert.equal(texts(moved, t), 1, t);
  assert.equal(drawn(moved, "arrow"), 1);
  assert.equal(drawn(moved, "part"), 4);
  const moneys = paint(gallery[22]!).svg;
  for (const t of ["£0.45", "£8.10"]) assert.ok(texts(moneys, t) >= 1, t);
  const shifted = widths(paint(gallery[11]!).svg, "part");
  assert.ok(Math.abs(shifted[0]! / shifted[1]! - 30 / 25) < 0.01);
});

test("a value is shown with the unit of the scene", () => {
  assert.equal(shown(12, undefined), "12");
  assert.equal(shown(12, "cm"), "12 cm");
  assert.equal(shown(2.5, "£"), "£2.50");
  assert.equal(shown(3, "£"), "£3");
  assert.equal(shown(35, "p"), "35p");
});

test("the words say every bar, part, number, brace and move, and never the number asked", () => {
  assert.equal(
    bars.describe(gallery[0]!),
    "A bar model of 1 bar, drawn to scale, lying across from the left. The bar Ribbon is blue; it holds a part marked 24 cm and a part with a question mark, in that order. A brace above spans all of the bar Ribbon and shows 60 cm.",
  );
  const moved = bars.describe(gallery[6]!);
  assert.match(moved, /^A bar model in two pictures, before and after, drawn to scale/);
  assert.match(moved, /Then 9 goes from Ann to Ben\. After: 2 bars\./);
  assert.match(
    moved,
    /A brace below the bars runs from the end of the bar Ben to the end of the bar Ann and shows a question mark\./,
  );
  assert.match(
    bars.describe(gallery[9]!),
    /Then 12 is taken away from Jar A and 8 is added to Jar B\./,
  );
  assert.match(bars.describe(gallery[1]!), /The bar Ann, beside a girl, is blue/);
  assert.match(bars.describe(gallery[2]!), /it is 1 unit with a question mark/);
  assert.match(
    bars.describe(gallery[10]!),
    /The bar Money holds 2 grey equal units and 3 blue equal units, in that order\./,
  );
  assert.match(
    bars.describe(gallery[14]!),
    /a dashed part marked 3, which the bar does not hold, in that order/,
  );
  assert.match(
    bars.describe(gallery[14]!),
    /A dashed line shows the end of the first part of the bar Ali, the end of the bar Bea and the end of the bar Cai in line/,
  );
  const road = bars.describe(gallery[21]!);
  assert.match(
    road,
    /The bar is grey; it holds 4 parts with no label\. Its points are marked A at its start, B after its first part/,
  );
  assert.match(road, /spans the second and third parts of the bar/);
  assert.match(road, /spans the first to the third parts of the bar/);
  assert.match(bars.describe(gallery[11]!), /across from the left unless it says otherwise/);
  assert.match(bars.describe(gallery[11]!), /it starts further right, not at the left edge/);
  assert.match(
    bars.describe(gallery[2]!),
    /A brace at the right spans the bar Tom and the bar Sam together and shows 48\./,
  );
  assert.match(bars.describe(gallery[16]!), /the end of the bar Ann to the end of the bar Cal/);
  assert.match(
    bars.describe(gallery[17]!),
    /A brace below spans the second and third parts of the bar Money and shows rest\./,
  );
  const three = bars.describe(
    scene({
      bars: [{ parts: [{ label: 2 }] }, { parts: [{ label: 3 }] }, { parts: [{ label: 4 }] }],
      facts: { values: [[2], [3], [4]] },
    }),
  );
  assert.match(three, /The first bar is blue.*The second bar is orange.*The third bar is green/);
  for (const [i, s] of gallery.entries()) {
    const words = bars.describe(s);
    const b = s as BarsScene;
    for (const bar of [...b.bars, ...(b.after?.bars ?? [])]) {
      if (bar.label) assert.match(words, new RegExp(`he bar ${bar.label}`), `scene ${i}`);
      for (const part of bar.parts)
        if (typeof part.label === "number")
          assert.ok(words.includes(shown(part.label, b.unit)), `scene ${i}`);
    }
    for (const brace of b.braces ?? [])
      if (typeof brace.label === "number")
        assert.ok(words.includes(shown(brace.label, b.unit)), `scene ${i}`);
    if (askedOf(b).length === 0) continue;
    const proof = prove("bars", s, { ask: "value" });
    assert.ok(proof.proved && "number" in proof.answer);
    const asked = shown(proof.answer.number, b.unit);
    assert.doesNotMatch(
      words,
      new RegExp(`(^|[^\\d.])${asked.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&")}(?![\\d.])`),
      `scene ${i}`,
    );
  }
});

test("exact fractions never round, and elimination tells a fixed sum from an open one", () => {
  assert.deepEqual(rat(6, -4), { n: -3n, d: 2n });
  assert.deepEqual(ofDecimal(2.25), rat(9, 4));
  assert.deepEqual(ofDecimal(-0.5), rat(-1, 2));
  assert.deepEqual(add(ofDecimal(0.1), ofDecimal(0.2)), ofDecimal(0.3));
  assert.deepEqual(div(rat(3), rat(4)), rat(3, 4));
  assert.deepEqual(mul(rat(2, 3), rat(3, 4)), rat(1, 2));
  assert.deepEqual(sub(rat(1), rat(1, 3)), rat(2, 3));
  assert.deepEqual(neg(rat(1, 3)), rat(-1, 3));
  assert.ok(isZero(sub(rat(1, 2), rat(2, 4))));
  assert.equal(sign(rat(-2)), -1);
  assert.equal(sign(zero), 0);
  assert.ok(less(rat(1, 3), rat(1, 2)));
  assert.equal(toNumber(rat(5, 4)), 1.25);
  assert.ok(decimal(rat(1, 4), 2));
  assert.ok(!decimal(rat(1, 3), 2));
  assert.equal(sayRat(rat(12)), "12");
  assert.equal(sayRat(rat(3, 4)), "3/4");
  // a + b = 10 and a − b = 4 fix a, b and a + 2b; a + c is open, c never named.
  const solved = reduce(
    [
      equation(
        [
          ["a", rat(1)],
          ["b", rat(1)],
        ],
        rat(10),
      ),
      equation(
        [
          ["a", rat(1)],
          ["b", rat(-1)],
        ],
        rat(4),
      ),
    ],
    ["a", "b"],
  );
  assert.equal(solved.clash, false);
  assert.deepEqual(fixedBy(solved, [["a", rat(1)]]), rat(7));
  assert.deepEqual(
    fixedBy(solved, [
      ["a", rat(1)],
      ["b", rat(2)],
    ]),
    rat(13),
  );
  assert.equal(
    fixedBy(solved, [
      ["a", rat(1)],
      ["c", rat(1)],
    ]),
    undefined,
  );
  // A name given twice adds up, and cancels when it comes to 0.
  assert.equal(
    equation(
      [
        ["a", rat(1)],
        ["a", rat(-1)],
      ],
      zero,
    ).terms.size,
    0,
  );
  const clash = reduce(
    [equation([["a", rat(1)]], rat(1)), equation([["a", rat(2)]], rat(3))],
    ["a"],
  );
  assert.equal(clash.clash, true);
});

test("every limit refuses with its path", () => {
  refuses(scene({}), "bars: must be a list");
  refuses(scene({ bars: [], facts: {} }), "bars: must hold at least 1");
  refuses(two(3, 4, { size: 2 }), "scene.size: not a member");
  const many = Array.from({ length: 6 }, () => ({ parts: [{ label: 1 }] }));
  refuses(scene({ bars: many, facts: { values: [] } }), "bars: must hold at most 5");
  refuses(scene({ bars: [3] }), "bars[0]: must be a bar");
  refuses(scene({ bars: [{ parts: [], width: 2 }] }), "bars[0].width: not a member");
  refuses(scene({ bars: [{ parts: [] }] }), "bars[0].parts: must hold at least 1");
  refuses(
    scene({ bars: [{ parts: Array.from({ length: 9 }, () => ({ units: 1 })) }] }),
    "bars[0].parts: must hold at most 8",
  );
  refuses(scene({ bars: [{ parts: [7] }] }), "bars[0].parts[0]: must be a part");
  refuses(scene({ bars: [{ parts: [{ size: 1 }] }] }), "bars[0].parts[0].size: not a member");
  refuses(
    scene({ bars: [{ parts: [{ units: 21 }] }] }),
    "bars[0].parts[0].units: must be from 1 to 20",
  );
  refuses(
    scene({ bars: [{ parts: [{ units: 12 }, { units: 9 }] }] }),
    "bars[0].parts: hold 21 units; at most 20",
  );
  refuses(
    scene({ bars: [{ parts: [{ units: 2, label: 6 }] }] }),
    "bars[0].parts[0].label: a part of 2 units shows its value on a brace",
  );
  refuses(
    scene({ bars: [{ parts: [{ label: 0 }] }] }),
    "bars[0].parts[0].label: a value is a number above 0",
  );
  refuses(
    scene({ bars: [{ parts: [{ label: 100001 }] }] }),
    "bars[0].parts[0].label: a value is a number above 0, at most 100000",
  );
  refuses(
    scene({ bars: [{ parts: [{ label: 1.234 }] }] }),
    "bars[0].parts[0].label: at most 2 decimal places",
  );
  refuses(
    scene({ bars: [{ parts: [{ label: "12 cm" }] }] }),
    "bars[0].parts[0].label: write a value as a number",
  );
  refuses(
    scene({ bars: [{ parts: [{ label: "" }] }] }),
    'bars[0].parts[0].label: must be a number, "?" or a name',
  );
  refuses(
    scene({ bars: [{ parts: [{ label: "elephants" }] }] }),
    "bars[0].parts[0].label: at most 8 characters",
  );
  refuses(
    scene({ bars: [{ parts: [{ label: 1, color: "teal" }] }] }),
    "bars[0].parts[0].color: must be a colour",
  );
  refuses(
    scene({ bars: [{ parts: [{ label: 1, dashed: 1 }] }] }),
    "bars[0].parts[0].dashed: must be true or false",
  );
  refuses(
    scene({ bars: [{ parts: [{ label: 1, dashed: true }] }] }),
    "bars[0].parts: at least one part must not be dashed",
  );
  refuses(
    scene({ bars: [{ label: "Elephant1", parts: [{ units: 1 }] }] }),
    "bars[0].label: at most 8 characters",
  );
  refuses(
    scene({ bars: [{ thing: 3, parts: [{ units: 1 }] }] }),
    "bars[0].thing: must be an object id",
  );
  refuses(
    scene({ bars: [{ thing: "fruit.plum", parts: [{ units: 1 }] }] }),
    'bars[0].thing: "fruit.plum" is not an object',
  );
  refuses(
    scene({ bars: [{ color: "teal", parts: [{ units: 1 }] }] }),
    "bars[0].color: must be a colour",
  );
  refuses(
    scene({ bars: [{ offset: "?", parts: [{ units: 1 }] }] }),
    "bars[0].offset: must be a number",
  );
  refuses(
    scene({ bars: [{ offset: "far", parts: [{ units: 1 }] }] }),
    'bars[0].offset: must be a number or "?"',
  );
  refuses(
    scene({ bars: [{ points: ["A"], parts: [{ units: 1 }] }] }),
    "bars[0].points: must hold at least 2",
  );
  refuses(
    scene({ bars: [{ points: ["A", "BCD"], parts: [{ units: 1 }] }] }),
    "bars[0].points[1]: at most 2 characters",
  );
  const brace = (b: unknown) => two(3, 4, { braces: [b] });
  refuses(brace(3), "braces[0]: must be a brace");
  refuses(
    brace({ from: [0, 0], to: [0, 1], label: 3, side: "up" }),
    "braces[0].side: not a member",
  );
  refuses(brace({ from: [0], to: [0, 1], label: 3 }), "braces[0].from: must be [bar, boundary]");
  refuses(brace({ from: [2, 0], to: [0, 1], label: 3 }), "braces[0].from[0]: must be from 0 to 1");
  refuses(brace({ from: [0, 0], to: [0, 2], label: 3 }), "braces[0].to[1]: must be from 0 to 1");
  refuses(
    brace({ from: [0, 0], to: [0, 1], label: 3, below: "yes" }),
    "braces[0].below: must be true or false",
  );
  refuses(
    two(3, 4, {
      braces: Array.from({ length: 7 }, () => ({ from: [0, 0], to: [0, 1], label: 3 })),
    }),
    "braces: must hold at most 6",
  );
  refuses(two(3, 4, { total: 7 }), 'total: must be {"bars": [0, 1], "label": 120}');
  refuses(two(3, 4, { total: { bars: [0], label: 7 } }), "total.bars: must hold at least 2");
  refuses(two(3, 4, { total: { bars: [0, 2], label: 7 } }), "total.bars[1]: must be from 0 to 1");
  refuses(
    scene({
      bars: [{ parts: [{ label: 1 }] }, { parts: [{ label: 1 }] }, { parts: [{ label: 1 }] }],
      total: { bars: [0, 2], label: 2 },
      facts: { values: [[1], [1], [1]] },
    }),
    "total.bars: must be bars next to each other",
  );
  refuses(
    two(3, 4, { total: { bars: [0, 1], label: "seven" } }),
    'total.label: must be a number or "?"',
  );
  refuses(two(3, 4, { lines: [[[0, 1]]] }), "lines[0]: must hold at least 2");
  refuses(
    two(3, 4, {
      lines: [
        [
          [0, 1],
          [0, 0],
        ],
      ],
    }),
    "lines[0]: each end must be on a bar of its own",
  );
  refuses(
    two(3, 4, {
      lines: Array.from({ length: 5 }, () => [
        [0, 1],
        [1, 1],
      ]),
    }),
    "lines: must hold at most 4",
  );
  refuses(two(3, 4, { unit: "centimetres" }), "unit: at most 8 characters");
  refuses(two(3, 4, { unit: "m2" }), "unit: must be a word or a sign");
  refuses(two(3, 4, { after: 5 }), "after: must be the picture after the moves");
  refuses(two(3, 4, { after: { bars: [], size: 1 } }), "after.size: not a member");
  refuses(two(3, 4, { after: { bars: [] } }), "after.bars: must hold at least 1");
  refuses(
    scene({
      bars: [
        { label: "A", parts: [{ label: 1 }] },
        { label: "A", parts: [{ label: 1 }] },
      ],
      facts: { values: [[1], [1]] },
    }),
    "bars[1].label: names another bar of the picture too",
  );
  const after = (more: Obj) =>
    two(30, 20, {
      after: {
        bars: [
          { label: "Ann", parts: [{}] },
          { label: "Ben", parts: [{}] },
        ],
      },
      facts: { values: [[30], [20]], after: [[25], [25]], moves: [5] },
      moves: [{ from: "Ann", to: "Ben", label: 5 }],
      ...more,
    });
  assert.deepEqual(refuse(after({})), []);
  refuses(
    after({
      after: { bars: [{ label: "Cal", parts: [{}] }] },
      facts: { values: [[30], [20]], after: [[25]], moves: [5] },
    }),
    "after.bars[0].label: must be the label of a bar before",
  );
  refuses(
    two(3, 4, { moves: [{ from: "Ann", label: 1 }] }),
    "moves: are what happens between two pictures",
  );
  refuses(after({ moves: [] }), "moves: must hold at least 1");
  refuses(after({ moves: [3] }), "moves[0]: must be a move");
  refuses(after({ moves: [{ label: 5 }] }), "moves[0]: give from, to or both");
  refuses(
    after({ moves: [{ from: "Cal", label: 5 }] }),
    "moves[0].from: no bar before is labelled Cal",
  );
  refuses(
    after({ moves: [{ from: "Ann", to: "Ann", label: 5 }] }),
    "moves[0].to: is the bar it comes from",
  );
  refuses(after({ moves: [{ from: "Ann", label: 5, by: 1 }] }), "moves[0].by: not a member");
  refuses(two(3, 4, { facts: 7 }), "facts: must hold the value of every part");
  refuses(two(3, 4, { facts: { values: [[3], [4]], more: 1 } }), "facts.more: not a member");
  refuses(two(3, 4, { facts: { values: [[3]] } }), "facts.values: must hold at least 2");
  refuses(two(3, 4, { facts: { values: [[3], [4, 5]] } }), "facts.values[1]: must hold at most 1");
  refuses(two(3, 4, { facts: { values: [[3], ["?"]] } }), "facts.values[1][0]: must be a number");
  refuses(
    two(3, 4, { facts: { values: [[3], [4]], after: [[1]] } }),
    "facts.after: there is no picture after",
  );
  refuses(
    two(3, 4, { facts: { values: [[3], [4]], moves: [1] } }),
    "facts.moves: there are no moves",
  );
  refuses(
    after({ facts: { values: [[30], [20]], after: [[25], [25]], moves: ["?"] } }),
    "facts.moves[0]: must be a number",
  );
});

test("the facts must agree with every number shown, and fix the question mark", () => {
  refuses(
    two(3, 4, { facts: { values: [[3], [5]] } }),
    "bars[1].parts[0].label: the facts make it 5, not 4",
  );
  refuses(
    scene({
      bars: [{ parts: [{ units: 2 }] }, { parts: [{ units: 3 }] }],
      facts: { values: [[10], [16]] },
    }),
    "facts.values[1][0]: 3 units are worth 15, as the first part of units makes one unit 5; not 16",
  );
  refuses(
    scene({ bars: [{ parts: [{ units: 3 }] }], facts: { values: [[10]] } }),
    "facts.values: one unit comes out 10/3",
  );
  refuses(
    two(3, 4, { braces: [{ from: [0, 1], to: [1, 1], label: 2 }] }),
    "braces[0].label: the facts make it 1, not 2",
  );
  refuses(
    two(4, 3, { braces: [{ from: [0, 1], to: [1, 1], label: "?" }] }),
    "braces[0].to: must stand to the right of from",
  );
  refuses(
    two(3, 4, {
      lines: [
        [
          [0, 1],
          [1, 1],
        ],
      ],
    }),
    "lines[0]: the facts do not put these ends in line",
  );
  refuses(
    two(3, 4, { total: { bars: [0, 1], label: 8 } }),
    "total.label: the facts make it 7, not 8",
  );
  refuses(
    two(30, 20, {
      after: {
        bars: [
          { label: "Ann", parts: [{}] },
          { label: "Ben", parts: [{}] },
        ],
      },
      facts: { values: [[30], [20]], after: [[24], [26]], moves: [5] },
      moves: [{ from: "Ann", to: "Ben", label: 5 }],
    }),
    "after.bars[0]: the facts make it 24, but the same bar before, less what it gives and with what it gets, is 25",
  );
  refuses(
    two(30, 20, {
      after: { bars: [{ label: "Ann", parts: [{}] }] },
      facts: { values: [[30], [20]], after: [[25]], moves: [5] },
      moves: [{ from: "Ann", label: 6 }],
    }),
    "moves[0].label: the facts make it 5, not 6",
  );
  refuses(
    scene({
      bars: [{ parts: [{ label: "?" }, { label: "?" }] }],
      braces: [{ from: [0, 0], to: [0, 2], label: 9 }],
      facts: { values: [[4, 5]] },
    }),
    "bars[0].parts[1].label: a picture asks with one question mark",
  );
  refuses(
    scene({
      bars: [{ parts: [{ label: "?" }, {}] }],
      braces: [{ from: [0, 0], to: [0, 2], label: 9 }],
      facts: { values: [[4, 5]] },
    }),
    "bars[0].parts[0].label: the numbers shown leave the question mark open",
  );
});

test("a picture the drawing cannot show well is refused, saying what to change", () => {
  refuses(
    scene({
      bars: [{ parts: [{ units: 12 }] }, { parts: [{ label: 1000 }] }],
      facts: { values: [[12], [1000]] },
    }),
    "bars[0].parts[0]: each unit comes out 1px wide",
  );
  refuses(
    scene({ bars: [{ parts: [{}, { label: 99 }] }], facts: { values: [[1, 99]] } }),
    "bars[0].parts[0]: comes out 5px wide, less than 16",
  );
  refuses(
    scene({ bars: [{ parts: [{ label: 5000 }, {}] }], facts: { values: [[5000, 95000]] } }),
    "bars[0].parts[0].label: needs 48px and the part is 26px wide",
  );
  refuses(
    scene({
      bars: [{ parts: [{}, {}, {}, {}] }],
      braces: [1, 2, 3, 4].map((k) => ({ from: [0, 0], to: [0, k], label: "ab" })),
      facts: { values: [[5, 5, 5, 5]] },
    }),
    "braces: 4 levels of braces above bars[0]; at most 3",
  );
  refuses(
    scene({
      bars: [
        { label: "Abcdefgh", parts: [{}] },
        { label: "Bcdefghi", parts: [{}] },
      ],
      moves: [1, 2, 3].map(() => ({ from: "Abcdefgh", to: "Bcdefghi", label: 10000 })),
      after: {
        bars: [
          { label: "Abcdefgh", parts: [{}] },
          { label: "Bcdefghi", parts: [{}] },
        ],
      },
      facts: {
        values: [[50000], [20000]],
        after: [[20000], [50000]],
        moves: [10000, 10000, 10000],
      },
    }),
    "moves: written in a row they need",
  );
});

test("a guide to a brace below starts under the names of the points", () => {
  const { svg } = paint({
    kind: "bars",
    bars: [{ points: ["F", "B", "L"], parts: [{ units: 1 }, { units: 3 }] }],
    braces: [
      { from: [0, 1], to: [0, 2], label: 240, below: true },
      { from: [0, 0], to: [0, 2], label: "?", below: true },
    ],
    facts: { values: [[80, 240]] },
  });
  const base = Number(/<text x="[\d.]+" y="([\d.]+)"[^>]*>F</.exec(svg)![1]);
  const guides = [...svg.matchAll(/class="guide" d="M[\d.]+ ([\d.]+)V/g)].map((m) => Number(m[1]));
  assert.equal(guides.length, 2);
  for (const from of guides) assert.ok(from > base + 1, `${from} under ${base}`);
});

test("a bar of more than one colour is told no colour of its own, and each of its parts tells its", () => {
  const ribbon = (parts: Obj[], more: Obj = {}): Obj => ({
    kind: "bars",
    bars: [{ parts, ...more }],
    facts: { bars: [parts.map(() => 5)] },
  });
  const ru = (s: Obj) => bars.describe(s, new Tongue("ru"));
  const cases: [Obj, RegExp, RegExp][] = [
    // Every part in the bar's own colour: the whole bar has it.
    [
      ribbon([{ label: 5 }, { label: 5, color: "blue" }]),
      /The bar is blue; it holds a part marked 5 and a blue part marked 5, in that order\.$/,
      /Полоска синяя, по порядку: часть с подписью 5 и синяя часть с подписью 5\.$/,
    ],
    // One part of another colour: the others tell theirs, but for a dashed one, which is drawn white.
    [
      ribbon([{}, {}, { color: "red" }, { color: "red" }, { dashed: true }]),
      /The bar holds 2 blue parts with no label, 2 red parts with no label and a dashed part with no label, which the bar does not hold, in that order\.$/,
      /В полоске по порядку: 2 синие части без подписи, 2 красные части без подписи и пунктирная часть без подписи \(в полоске её нет\)\.$/,
    ],
    // One part alone, of a colour the bar is not given.
    [
      ribbon([{ label: 5, color: "red" }], { thing: "person.girl", label: "Tara" }),
      /The bar Tara, beside a girl, is a red part marked 5\.$/,
      /В полоске «Тара» \(рядом девочка\): красная часть с подписью 5\.$/,
    ],
  ];
  for (const [s, en, russian] of cases) {
    assert.match(bars.describe(s), en);
    assert.match(ru(s), russian);
  }
  const two: Obj = {
    kind: "bars",
    bars: [
      { parts: [{ label: 9 }] },
      { offset: 4, parts: [{ label: 5, color: "green" }, { label: 3 }] },
    ],
    facts: { bars: [[9], [5, 3]] },
  };
  assert.match(
    bars.describe(two),
    /The second bar starts further right, not at the left edge, and holds a green part marked 5 and an orange part marked 3, in that order\.$/,
  );
  assert.match(
    ru(two),
    /Вторая полоска начинается правее левого края, в ней по порядку: зелёная часть с подписью 5 и оранжевая часть с подписью 3\.$/,
  );
  const flush = structuredClone(two) as { bars: Obj[] };
  delete flush.bars[1]!.offset;
  assert.match(ru(flush as unknown as Obj), /Во второй полоске по порядку: зелёная часть/);
});

test("a line of some of the bars alone reaches further past them, but not over a brace or a name", () => {
  const three = (more: Obj = {}, last: Obj = {}): Obj => ({
    kind: "bars",
    bars: [
      { parts: [{ units: 1 }] },
      { parts: [{ units: 4 }] },
      { parts: [{ units: 1 }, { label: 90 }], ...last },
    ],
    lines: [
      [
        [1, 1],
        [2, 2],
      ],
    ],
    facts: { values: [[30], [120], [30, 90]] },
    ...more,
  });
  const ends = (scene: Obj) => {
    const { svg } = paint(scene);
    const line = /class="line" d="M[\d.]+ ([\d.]+)V([\d.]+)"[^>]*stroke-dasharray="([^"]*)"/.exec(
      svg,
    )!;
    const tops = [...svg.matchAll(/class="(?:part|unit)" x="[\d.]+" y="([\d.]+)"/g)].map((m) =>
      Number(m[1]),
    );
    const top = [...new Set(tops)];
    return [top[1]! - Number(line[1]), Number(line[2]) - top[2]! - 36, line[3]];
  };
  assert.deepEqual(ends(three()), [11, 11, "4 3"]);
  const brace = { from: [2, 0], to: [2, 2], label: "?", below: true };
  assert.deepEqual(ends(three({ braces: [brace] })), [11, 6, "4 3"]);
  assert.deepEqual(ends(three({}, { points: ["A", "", "B"] })), [11, 6, "4 3"]);
  // A line of every bar needs to show nothing more.
  const every = three({
    bars: [
      { parts: [{ units: 4 }] },
      { parts: [{ units: 4 }] },
      { parts: [{ units: 1 }, { label: 90 }] },
    ],
    lines: [
      [
        [0, 1],
        [1, 1],
        [2, 2],
      ],
    ],
    facts: { values: [[120], [120], [30, 90]] },
  });
  const line = /class="line"[^>]*stroke-dasharray="([^"]*)"/.exec(paint(every).svg)!;
  assert.equal(line[1], "6 5");
});

const bulbs = (colorsOf?: unknown): Obj =>
  scene({
    bars: [
      { label: "red", parts: [{ units: 1, label: "x" }, { label: "2x + 5" }] },
      { label: "yellow", parts: [{ label: 12.5 }] },
    ],
    ...(colorsOf === undefined ? {} : { colorsOf }),
    unit: "litres",
    facts: { values: [[8, 21], [12.5]] },
  }) as Obj;

test("the colours that label the bars agree in Russian with what they are of", () => {
  const words = (of: unknown, lang: "en" | "ru") =>
    drawnWords(
      render(bulbs(of), noto, {
        lang,
        texts: { "12.5 litres": "12,5 литра", red: "красный", yellow: "жёлтый" },
      }).svg,
    );
  assert.ok(words(undefined, "ru").includes("красный"));
  assert.ok(words({ thing: "thing.bulb" }, "ru").includes("красная"));
  assert.ok(words({ thing: "thing.bulb", many: true }, "ru").includes("жёлтые"));
  assert.ok(words({ thing: "thing.bulb", many: true }, "ru").includes("12,5 литра"));
  const said = bars.describe(
    bulbs({ thing: "thing.bulb" }),
    new Tongue("ru", { "12.5 litres": "12,5 литра" }),
  );
  assert.match(said, /красная/);
  assert.deepEqual(words({ thing: "thing.bulb" }, "en"), words(undefined, "en"));
  assert.ok(words(undefined, "en").includes("2x + 5"));
  const less = two(4, 9, { bars: [{ parts: [{ label: "12 - 3b" }] }, { parts: [{ label: 9 }] }] });
  assert.ok(drawnWords(render(less, noto).svg).includes("12 − 3b"));
  assert.match(bars.describe(less), /12 − 3b/);
});

test("what the colours are of is an object, one or many", () => {
  refuses(
    bulbs("thing.bulb"),
    'colorsOf: must be what the colours are of, as {"thing": "thing.bulb"}',
  );
  refuses(bulbs({ thing: 3 }), 'colorsOf.thing: must be an object id, as "thing.bulb"');
  refuses(bulbs({ thing: "thing.nothing" }), "colorsOf.thing: ");
  refuses(bulbs({ thing: "thing.bulb", many: false }), "colorsOf.many: must be true, or left out");
  refuses(bulbs({ thing: "thing.bulb", one: true }), "colorsOf.one: not a member");
});
