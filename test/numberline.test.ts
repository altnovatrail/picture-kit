import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import {
  changeOf,
  numberedTicks,
  numberline,
  startOf,
  stepOf,
  tickOf,
  valueAt,
  writingOf,
} from "../src/kinds/numberline.ts";
import {
  compare,
  decimalOf,
  numText,
  piecesOf,
  places,
  readNum,
  sameNum,
  sayNum,
} from "../src/kinds/numberline-parts.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { drawnWords, examples, latin } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  numberline.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = numberline.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** drawn counts the elements of a class: ticks, jumps, points. */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;
/** texts are the words a picture writes, in order. */
const texts = (svg: string) => [...svg.matchAll(/>([^<>]+)<\/text>/g)].map((m) => m[1]);
/** numbersOf are the texts written under the ticks. */
const numbersOf = (svg: string) => texts(svg.split('<g class="numbers">')[1]!.split("</g>")[0]!);

const quarters: Obj = {
  kind: "numberline",
  from: "0",
  step: "1/4",
  ticks: 9,
  numbers: ["0", "1", "2"],
  long: "1",
  points: [
    { at: "3/4", label: "A" },
    { at: "1 1/2", label: "B", color: "blue" },
    { at: "1 3/4", ask: true },
  ],
  jumps: [
    { from: "0", to: "3/4" },
    { from: "3/4", to: "1/4", write: "ask" },
    { from: "1/2", to: "2", write: "none" },
  ],
};

const negatives: Obj = {
  kind: "numberline",
  from: "-3",
  step: "0.5",
  ticks: 13,
  write: "decimal",
  points: [{ at: "-1.5", thing: "animal.frog", label: "F" }],
  jumps: [{ from: "-1.5", to: "1", side: "above" }],
};

const scene = (s: Obj) => s as never;

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  const scenes = examples("numberline") as Obj[];
  assert.ok(scenes.length >= 14);
  for (const [i, one] of scenes.entries()) {
    const a = paint(one);
    assert.ok(a.width <= 640, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(one)).svg, `example ${i}`);
  }
});

test("every tick, number, point and jump is drawn once", () => {
  const svg = paint(quarters).svg;
  assert.equal(drawn(svg, "tick"), 9);
  assert.equal(drawn(svg, "jump"), 3);
  assert.equal(drawn(svg, "point"), 3);
  assert.deepEqual(numbersOf(svg), ["0", "1", "2"]);
  // The letters, the change of the first jump, and the question marks of a point and a jump.
  assert.ok(texts(svg).includes("A") && texts(svg).includes("B"));
  assert.equal(texts(svg).filter((t) => t === "?").length, 2);
  assert.ok(texts(svg).includes("+") && texts(svg).includes("3") && texts(svg).includes("4"));
  const minus = paint(negatives).svg;
  assert.equal(drawn(minus, "tick"), 13);
  assert.deepEqual(numbersOf(minus), [
    "−3",
    "−2.5",
    "−2",
    "−1.5",
    "−1",
    "−0.5",
    "0",
    "0.5",
    "1",
    "1.5",
    "2",
    "2.5",
    "3",
  ]);
  assert.ok(texts(minus).includes("+2.5"));
  assert.ok(minus.includes("#e1f438"), "the frog stands on its tick");
});

test("a jump that overlaps an earlier one on its side arcs higher", () => {
  const apart = paint({
    kind: "numberline",
    from: "0",
    step: "1",
    ticks: 9,
    jumps: [
      { from: "0", to: "3" },
      { from: "4", to: "7" },
    ],
  });
  const crossing = paint({
    kind: "numberline",
    from: "0",
    step: "1",
    ticks: 9,
    jumps: [
      { from: "0", to: "3" },
      { from: "2", to: "5" },
    ],
  });
  assert.ok(crossing.height >= apart.height + 26);
  const back = paint({
    kind: "numberline",
    from: "0",
    step: "1",
    ticks: 9,
    jumps: [
      { from: "3", to: "0" },
      { from: "0", to: "3" },
    ],
  });
  assert.ok(back.height > apart.height, "a jump back arcs below the line");
});

test("numbers are exact, as fractions, mixed numbers and decimals", () => {
  assert.deepEqual(readNum("-1 1/2"), { p: -3, q: 2 });
  assert.deepEqual(readNum("−3/4"), { p: -3, q: 4 });
  assert.deepEqual(readNum("2.25"), { p: 9, q: 4 });
  assert.deepEqual(readNum("6/8"), { p: 3, q: 4 });
  assert.deepEqual(readNum("17"), { p: 17, q: 1 });
  for (const bad of [
    "",
    "1/0",
    "1 3/2",
    "1 0/0",
    "1 0/4",
    "1.23456",
    "2,5",
    "1/",
    "200000",
    "1/200000",
  ])
    assert.equal(readNum(bad), undefined, bad);
  assert.equal(compare(readNum("1/3")!, readNum("0.3")!) > 0, true);
  assert.equal(sameNum(readNum("0.5")!, readNum("1/2")!), true);
  assert.equal(places(readNum("1/8")!), 3);
  assert.equal(places(readNum("1/3")!), undefined);
  assert.equal(decimalOf(readNum("-1/8")!), "-0.125");
  assert.equal(decimalOf(readNum("3/40")!), "0.075");
  assert.equal(decimalOf(readNum("1/32")!), undefined);
  assert.equal(decimalOf(readNum("1/3")!), undefined);
  assert.deepEqual(piecesOf(readNum("-7/4")!, "mixed"), {
    sign: "−",
    whole: "1",
    top: "3",
    bottom: "4",
  });
  assert.deepEqual(piecesOf(readNum("7/4")!, "fraction", true), {
    sign: "+",
    whole: "",
    top: "7",
    bottom: "4",
  });
  assert.deepEqual(piecesOf(readNum("1/3")!, "decimal"), {
    sign: "",
    whole: "",
    top: "1",
    bottom: "3",
  });
  assert.equal(sayNum(readNum("-7/4")!, "mixed"), "−1 3/4");
  assert.equal(numText(readNum("-7/4")!, "mixed"), "-1 3/4");
  assert.equal(sayNum(readNum("7/4")!, "decimal", true), "+1.75");
  assert.equal(sayNum(readNum("3/4")!, "mixed"), "3/4");
  const s = scene(quarters);
  assert.deepEqual(startOf(s), { p: 0, q: 1 });
  assert.deepEqual(stepOf(s), { p: 1, q: 4 });
  assert.deepEqual(valueAt(s, 6), { p: 3, q: 2 });
  assert.equal(tickOf(s, readNum("1 3/4")!), 7);
  assert.equal(tickOf(s, readNum("1/3")!), -1);
  assert.equal(tickOf(s, readNum("3")!), -1);
  assert.equal(writingOf(s), "mixed");
  assert.equal(writingOf(scene({ ...quarters, step: "0.25" })), "decimal");
  assert.equal(writingOf(scene({ ...quarters, write: "fraction" })), "fraction");
  // The point asked keeps its number unwritten.
  assert.deepEqual(
    numberedTicks(scene({ ...quarters, numbers: undefined })),
    [0, 1, 2, 3, 4, 5, 6, 8],
  );
  assert.deepEqual(changeOf({ from: "3/4", to: "1/4" }), { p: -1, q: 2 });
});

test("the words say every tick by its place, the numbers written, the points and the jumps", () => {
  assert.equal(
    numberline.describe(quarters),
    "A number line going on both ways, with 9 equally spaced ticks. Numbers stand under some ticks only: under the 1st tick 0, the 5th tick 1 and the 9th tick 2. The 1st, 5th and 9th ticks are longer than the rest. On the line: a red point A at the 4th tick, a blue point B at the 7th tick and a question mark under the 8th tick. 3 jump arrows go, in order, from the 1st tick to the 4th, above the line, marked +3/4; from the 4th tick to the 2nd, below the line, marked with a question mark; from the 3rd tick to the 9th, above the line, with no mark.",
  );
  assert.equal(
    numberline.describe(negatives),
    "A number line going on both ways, with 13 equally spaced ticks. Under the ticks, from the left, stand the numbers −3, −2.5, −2, −1.5, −1, −0.5, 0, 0.5, 1, 1.5, 2, 2.5 and 3. On the line: a frog marked F at the 4th tick. A jump arrow goes from the 4th tick to the 9th, above the line, marked +2.5.",
  );
  // The number asked is never said.
  const asked = numberline.describe(examples("numberline")[1] as Obj);
  assert.ok(!asked.includes("0.7"));
  assert.ok(asked.includes("a question mark under the 8th tick"));
  const one = numberline.describe({
    kind: "numberline",
    from: "1",
    step: "1",
    ticks: 5,
    long: "4",
    points: [{ at: "2", label: "P", ask: true }],
  });
  assert.ok(one.includes("The 4th tick is longer than the rest."), one);
  assert.ok(one.includes("a red point P at the 2nd tick with a question mark under it"), one);
});

test("every limit refuses with its path", () => {
  const many = (k: number, make: (i: number) => unknown) =>
    Array.from({ length: k }, (_, i) => make(i));
  const fine: Obj = { kind: "numberline", from: "0", step: "1", ticks: 31 };
  const cases: [Obj, string][] = [
    [{ ...quarters, size: 3 }, "scene.size: not a member of this kind"],
    [
      { ...quarters, from: "zero" },
      'from: must be the exact number at the first tick, as "0", "-3", "1/2" or "2.5"',
    ],
    [{ ...quarters, from: 0 }, "from: must be the exact number at the first tick"],
    [
      { ...quarters, step: "0" },
      'step: must be the exact gap between two ticks, more than 0, as "1", "1/4" or "0.1"',
    ],
    [{ ...quarters, step: "-1/4" }, "step: must be the exact gap between two ticks"],
    [{ ...quarters, ticks: 1 }, "ticks: must be from 2 to 31"],
    [{ ...quarters, ticks: 32 }, "ticks: must be from 2 to 31"],
    [{ ...quarters, write: "roman" }, "write: must be one of fraction, mixed, decimal"],
    [
      { ...quarters, long: "0" },
      'long: must be the exact gap between two long ticks, as "1" or "5"',
    ],
    [{ ...quarters, long: 1 }, "long: must be the exact gap between two long ticks"],
    [{ ...quarters, points: [] }, "points: must hold at least 1"],
    [
      { ...quarters, points: many(9, (i) => ({ at: String(i / 4), label: "ABCDEFGHI"[i] })) },
      "points: must hold at most 8",
    ],
    [{ ...quarters, points: ["A"] }, 'points[0]: must be a point, as {"at": "3/4", "label": "A"}'],
    [
      { ...quarters, points: [{ at: "1", label: "A", size: 2 }] },
      "points[0].size: not a member of a point",
    ],
    [
      { ...quarters, points: [{ at: "x", label: "A" }] },
      'points[0].at: must be an exact number, as "3", "-2", "0.25", "3/4" or "-1 1/2"',
    ],
    [
      { ...quarters, points: [{ at: "1/3", label: "A" }] },
      "points[0].at: 1/3 stands at no tick of the line",
    ],
    [
      { ...quarters, points: [{ at: "3", label: "A" }] },
      "points[0].at: 3 stands at no tick of the line",
    ],
    [
      {
        ...quarters,
        points: [
          { at: "1", label: "A" },
          { at: "4/4", label: "B" },
        ],
      },
      "points[1].at: another point stands at the same tick",
    ],
    [
      { ...quarters, points: [{ at: "1", label: "ABCD" }] },
      "points[0].label: at most 3 characters",
    ],
    [
      {
        ...quarters,
        points: [
          { at: "1", label: "A" },
          { at: "2", label: "A" },
        ],
      },
      "points[1].label: A names an earlier point",
    ],
    [
      { ...quarters, points: [{ at: "1", thing: "animal.yeti" }] },
      'points[0].thing: "animal.yeti" is not an object of the list',
    ],
    [
      { ...quarters, points: [{ at: "1", label: "A", color: "teal" }] },
      "points[0].color: must be a colour",
    ],
    [
      { ...quarters, points: [{ at: "1", label: "A", ask: false }] },
      'points[0].ask: must be true, for "?" under its tick',
    ],
    [{ ...quarters, points: [{ at: "1" }] }, 'points[0]: a point shows a letter, a thing or "?"'],
    [{ ...quarters, jumps: [] }, "jumps: must hold at least 1"],
    [
      { ...quarters, jumps: many(11, () => ({ from: "0", to: "1" })) },
      "jumps: must hold at most 10",
    ],
    [{ ...quarters, jumps: [3] }, 'jumps[0]: must be a jump, as {"from": "0", "to": "3/4"}'],
    [
      { ...quarters, jumps: [{ from: "0", to: "1", by: 1 }] },
      "jumps[0].by: not a member of a jump",
    ],
    [
      { ...quarters, jumps: [{ from: "1/3", to: "1" }] },
      "jumps[0].from: 1/3 stands at no tick of the line",
    ],
    [
      { ...quarters, jumps: [{ from: "0", to: "5" }] },
      "jumps[0].to: 5 stands at no tick of the line",
    ],
    [{ ...quarters, jumps: [{ from: "1", to: "1" }] }, "jumps[0].to: a jump goes to another tick"],
    [
      { ...quarters, jumps: [{ from: "0", to: "1", write: "both" }] },
      "jumps[0].write: must be one of change, ask, none",
    ],
    [
      { ...quarters, jumps: [{ from: "0", to: "1", side: "left" }] },
      "jumps[0].side: must be one of above, below",
    ],
    [
      {
        ...quarters,
        jumps: [
          { from: "0", to: "1" },
          { from: "1", to: "0", side: "above" },
        ],
      },
      "jumps[1]: goes between the same ticks as jumps[0] on the same side; draw it on the other side",
    ],
    [{ ...fine, from: "99990" }, "ticks: the line's last number is too large to write"],
    [{ ...fine, step: "1/1001", ticks: 2 }, "ticks: the line's last number is too large to write"],
    [{ ...quarters, numbers: ["0"] }, "numbers: must hold at least 2"],
    [{ ...fine, ticks: 2, numbers: ["0", "1", "2"] }, "numbers: must hold at most 2"],
    [{ ...quarters, numbers: ["0", "1/3"] }, "numbers[1]: 1/3 stands at no tick of the line"],
    [{ ...quarters, numbers: ["0", "1", "4/4"] }, "numbers[2]: 4/4 is listed twice"],
    [
      { ...quarters, numbers: ["0", "1", "1 3/4"] },
      'numbers: 1 3/4 is asked by "?" at its point; leave it out',
    ],
    [
      { kind: "numberline", from: "0", step: "1", ticks: 2, points: [{ at: "1", ask: true }] },
      "numbers: write the numbers of two ticks at least, so that the scale can be read",
    ],
    [
      { ...fine, ticks: 5, step: "1/3", write: "decimal" },
      "write: the number at tick 2 has no short decimal; write the line in fractions",
    ],
    [
      { ...fine, step: "1/7", write: "fraction" },
      "numbers: the numbers under ticks 1 and 2 from the left would touch; write fewer of them, or take fewer ticks",
    ],
    [
      {
        ...fine,
        numbers: ["0", "30"],
        points: [
          { at: "3", thing: "animal.frog" },
          { at: "4", thing: "animal.snail" },
        ],
      },
      "points[1]: stands too near points[0] to be told apart; move it, or take fewer ticks",
    ],
    [
      {
        ...fine,
        numbers: ["0", "30"],
        jumps: [
          { from: "0", to: "1" },
          { from: "1", to: "2" },
        ],
      },
      "jumps[1]: its mark would touch the mark of jumps[0]; draw one of them below the line",
    ],
  ];
  for (const [one, problem] of cases) {
    const got = refuse(one);
    assert.ok(
      got.some((p) => p.startsWith(problem)),
      `expected "${problem}", got ${JSON.stringify(got)}`,
    );
  }
});

const ru = new Tongue("ru");

test("the words in Russian say every number, point and jump of a line", () => {
  assert.equal(
    numberline.describe(
      {
        kind: "numberline",
        from: "-1",
        step: "0.5",
        ticks: 5,
        points: [
          { at: "0", label: "F", thing: "animal.frog" },
          { at: "0.5", label: "M", color: "blue" },
        ],
        jumps: [{ from: "0", to: "-0.5", write: "change" }],
      },
      ru,
    ),
    "Числовая прямая, которая продолжается в обе стороны; на ней 5 отметок на равных расстояниях. Под отметками слева направо стоят числа −1; −0,5; 0; 0,5 и 1. На прямой: лягушка с подписью F — на третьей отметке; синяя точка M — на четвёртой отметке. Прыжок показан стрелкой: от третьей отметки ко второй, под прямой, с подписью −0,5.",
  );
});

test('the words in Russian say a "?", the numbers that stand alone and the jumps in their order', () => {
  const line = {
    kind: "numberline",
    from: "0",
    step: "1/4",
    ticks: 9,
    numbers: ["0", "1"],
    points: [
      { at: "3/4", ask: true },
      { at: "1 1/2", label: "A", ask: true },
    ],
    jumps: [
      { from: "0", to: "1/2", write: "none" },
      { from: "1/2", to: "1", write: "ask", side: "below" },
    ],
  };
  assert.deepEqual(refuse(line), []);
  const words = numberline.describe(line, ru);
  for (const part of [
    "Числа стоят не под всеми отметками: под первой — 0; под пятой — 1.",
    "под четвёртой отметкой знак вопроса",
    "красная точка A — на седьмой отметке, под ней знак вопроса",
    "Прыжки по порядку показаны стрелками: от первой отметки к третьей, над прямой, без подписи; от третьей отметки к пятой, под прямой, с вопросительным знаком.",
  ])
    assert.ok(words.includes(part), `${part}\n${words}`);
});

test("every example is said and drawn in Russian with no Latin word, a decimal comma in its numbers", () => {
  for (const [i, scene] of examples("numberline").entries()) {
    const { svg, alt } = render(scene, noto, { lang: "ru" });
    assert.deepEqual(latin(alt), [], `example ${i + 1}`);
    assert.doesNotMatch(`${alt} ${drawnWords(svg).join(" ")}`, /\d\.\d|-\d/, `example ${i + 1}`);
  }
});

test("on a phone a line of many ticks is as narrow as the sheet, its numbers under those listed", () => {
  const line = (from: string, ticks: number, numbers?: string[]) => ({
    kind: "numberline",
    from,
    step: "1",
    ticks,
    ...(numbers ? { numbers } : {}),
    points: [{ at: from, label: "P" }],
  });
  for (const scene of [
    line("-10", 21, ["-10", "-5", "0", "5", "10"]),
    line("-5", 11),
    line("-4", 6),
  ])
    assert.ok(render(scene, noto, { sheet: "phone" }).width <= 424);
});

test("on a phone the letters of neighbouring points keep apart", () => {
  const line = (...labels: string[]) => ({
    kind: "numberline",
    from: "0",
    step: "1",
    ticks: 11,
    numbers: ["0", "10"],
    points: labels.map((label, i) => ({ at: String(i + 3), label })),
  });
  const width = (scene: unknown) => render(scene, noto, { sheet: "phone" }).width;
  assert.ok(width(line("ABC", "DEM", "MWM")) > width(line("A", "B", "C")));
});
