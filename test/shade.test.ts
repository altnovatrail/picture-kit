import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { rat, zero } from "../src/kinds/exact.ts";
import {
  arcWords,
  arcWordsRu,
  sayFraction,
  sayFractionRu,
  shade,
  unitIn,
} from "../src/kinds/shade.ts";
import {
  amountOf,
  cosSin,
  fDiv,
  figureOf,
  fMul,
  fNumber,
  fOf,
  fSign,
  meetOf,
  numberWith,
  onSegment,
  pieceLength,
  ptOf,
  ratioOf,
  ratSqrt,
  readAmount,
  rotate,
  type ShadeScene,
  sayAmount,
  shortWay,
  sqrtF,
  turnOf,
} from "../src/kinds/shade-parts.ts";
import { english, Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { drawnWords, examples, latin } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  shade.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number; scene: Obj } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = shade.draw(scene, pen);
  return { svg: pen.markup(), ...size, scene };
}

const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;
const texts = (svg: string, t: string) => svg.split(`>${t}</text>`).length - 1;

function refuses(scene: Obj, problem: string): void {
  const found = refuse(scene);
  assert.ok(
    found.some((p) => p.startsWith(problem)),
    `expected "${problem}", got ${JSON.stringify(found)}`,
  );
}

const gallery = examples("shade") as Obj[];
const square = (more: Obj = {}): Obj => ({
  kind: "shade",
  frame: { square: 8 },
  regions: [{ path: ["A", "B", "C"] }],
  ...more,
});
const r = (n: number, d = 1) => rat(n, d);
const f = (a: number, b = 0, d = 1) => fOf(rat(a, d), rat(b, d));
const pt = (x: number, y: number) => ptOf(f(x), f(y));

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  assert.ok(gallery.length >= 17);
  for (const [i, s] of gallery.entries()) {
    const a = paint(s);
    assert.ok(a.width <= 640, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(s)).svg, `example ${i}`);
  }
});

test("each region's area is exact, π and roots kept", () => {
  const areas = gallery.map((s) =>
    figureOf(s as ShadeScene, [])!.regions.map((region) =>
      sayAmount(region.area, figureOf(s as ShadeScene, [])!.d),
    ),
  );
  assert.deepEqual(areas[0], ["32"]);
  assert.deepEqual(areas[3], ["81"]);
  assert.deepEqual(areas[9], ["4π"]);
  assert.deepEqual(areas[12], ["100 - 25π"]);
  assert.deepEqual(areas[13], ["32π - 64"]);
  assert.deepEqual(areas[14], ["36π - 72"]);
  assert.deepEqual(areas[15], ["16 - 4π", "16 - 4π"]);
  assert.deepEqual(areas[17], ["9√3/4"]);
  assert.deepEqual(areas[10], ["27√3"]);
  assert.deepEqual(areas[19], ["16 - 4π", "16 - 4π", "16 - 4π", "16 - 4π"]);
});

test("every region, curve, tick, dot and letter is drawn once", () => {
  const one = paint(gallery[0]!).svg;
  assert.equal(drawn(one, "region"), 1);
  assert.equal(drawn(one, "frame"), 1);
  assert.equal(drawn(one, "curve"), 1);
  for (const t of ["A", "B", "C", "D", "8 cm", "?"]) assert.equal(texts(one, t), 1, t);
  assert.equal(drawn(one, "dot"), 0, "a corner needs no dot");
  const mid = paint(gallery[1]!).svg;
  assert.equal(drawn(mid, "dot"), 1);
  assert.equal(texts(mid, "M"), 1);
  const ticks = paint(gallery[18]!).svg;
  assert.equal(drawn(ticks, "tick"), 5);
  const arcs = paint(gallery[13]!).svg;
  assert.equal(arcs.split(/A\d/).length - 1, 2, "two arcs");
  const ring = paint(gallery[14]!).svg;
  assert.match(ring, /fill-rule="evenodd"/);
  assert.equal(texts(ring, "O"), 1);
  const circle = paint(gallery[19]!).svg;
  assert.equal(drawn(circle, "region"), 4);
  assert.equal(texts(circle, "K"), 0, "no letters unless asked");
  const dashed = paint(
    square({ curves: [{ line: ["A", "C"], dashed: true }], regions: [{ path: ["A", "B", "C"] }] }),
  ).svg;
  assert.match(dashed, /stroke-dasharray="7 6"/);
  const some = paint(square({ letters: ["A", "O"], curves: [{ line: ["A", "C"] }] })).svg;
  assert.equal(texts(some, "A"), 1);
  assert.equal(texts(some, "B"), 0);
  assert.equal(texts(some, "O"), 1);
  const minus = paint(
    square({
      regions: [{ path: ["B", "C", "D", { arc: "A", to: "B" }], label: "64 - 16π" }],
      lengths: [{ from: "A", to: "B", label: 8 }],
    }),
  ).svg;
  assert.equal(texts(minus, "64 − 16π"), 1, "a true minus sign on the page");
});

test("the words say the frame, every point, line, arc, region and length, and never the area asked", () => {
  assert.equal(
    shade.describe(gallery[0]!),
    "A square ABCD: A at the top left, B at the top right, C at the bottom right and D at the bottom left. The figure is drawn to scale. A line joins A and C. A grey region with corners A, B and C, marked with a question mark. The line from A to B is marked 8 cm.",
  );
  assert.match(shade.describe(gallery[1]!), /A rectangle ABCD, wider than it is tall/);
  assert.match(shade.describe(gallery[1]!), /M is the midpoint of AB\./);
  assert.match(
    shade.describe(gallery[3]!),
    /E stands 7 across and 0 down from the top left corner/,
  );
  assert.match(
    shade.describe(gallery[3]!),
    /The picture writes no letters; they name the points here\./,
  );
  assert.match(shade.describe(gallery[4]!), /P is 3\/10 of the way from A to B\./);
  assert.match(shade.describe(gallery[5]!), /P is a third of the way from A to D\./);
  assert.match(shade.describe(gallery[6]!), /A white region with corners P, C and D\./);
  assert.match(
    shade.describe(gallery[9]!),
    /bounded from A straight to B, along a quarter circle centred at A, clockwise, to D and straight back to A/,
  );
  assert.match(shade.describe(gallery[10]!), /A regular hexagon ABCDEF/);
  assert.match(shade.describe(gallery[11]!), /Lines join P, Q, R and S, and back to P\./);
  assert.match(shade.describe(gallery[14]!), /^A circle, its centre O\./);
  assert.match(
    shade.describe(gallery[14]!),
    /P lies on the circle centred at O of radius 6, 45° anticlockwise/,
  );
  assert.match(
    shade.describe(gallery[14]!),
    /the inside of the circle centred at O through P, less a hole with corners P, Q, R and S/,
  );
  assert.match(
    shade.describe(gallery[15]!),
    /A semicircle centred at M runs anticlockwise from C to D\./,
  );
  assert.match(shade.describe(gallery[17]!), /^An equilateral triangle ABC/);
  assert.match(
    shade.describe(gallery[18]!),
    /A triangle ABC, its top straight above the middle of CB/,
  );
  assert.match(
    shade.describe(gallery[18]!),
    /The line from C to Q has 2 ticks\. .*Lines with as many ticks are as long\./,
  );
  assert.match(shade.describe(gallery[19]!), /A circle centred at O has radius 4\./);
  assert.match(
    shade.describe(gallery[20]!),
    /The line from P to Q is marked with a question mark\./,
  );
  const more = paint({
    kind: "shade",
    frame: { triangle: [6, 4], apex: "1/3" },
    points: [
      { name: "M", on: ["C", "B"] },
      { name: "N", on: ["A", "B"] },
      {
        name: "X",
        meet: [
          ["A", "M"],
          ["C", "N"],
        ],
      },
      { name: "P", around: "C", radius: 2, angle: 45 },
    ],
    curves: [
      { polygon: ["A", "M", "C"], dashed: true },
      { circle: "X", radius: "1/2" },
      { arc: "M", from: "C", to: "B", way: "clockwise", dashed: true },
    ],
    regions: [{ path: ["A", "N", "X"], label: "Q" }],
    lengths: [{ from: "C", to: "M", ticks: 1, label: 3 }],
  });
  const said = shade.describe(more.scene);
  assert.match(said, /its top above the point a third of the way from C to B/);
  assert.match(said, /M is the midpoint of CB\./);
  assert.match(said, /X is where the lines AM and CN cross\./);
  assert.match(
    said,
    /P lies on the circle centred at C of radius 2, 45° anticlockwise from the right of C\./,
  );
  assert.match(said, /Dashed lines join A, M and C, and back to A\./);
  assert.match(said, /A circle centred at X has radius 1\/2\./);
  assert.match(said, /A semicircle centred at M, dashed, runs clockwise from C to B\./);
  assert.match(said, /A grey region with corners A, N and X, named Q\./);
  assert.match(said, /The line from C to M is marked 3 and has 1 tick\./);
  const through = square({
    points: [{ name: "M", on: ["A", "B"] }],
    curves: [{ circle: "O", through: "M" }],
  });
  assert.match(shade.describe(paint(through).scene), /A circle centred at O passes through M\./);
  const frameWords = (frame: Obj) =>
    shade.describe(paint({ kind: "shade", frame, regions: [{ path: ["A", "B", "C"] }] }).scene);
  assert.match(frameWords({ triangle: [6, 4], apex: 0 }), /with a right angle at C/);
  assert.match(frameWords({ triangle: [6, 4], apex: "1/1" }), /with a right angle at B/);
  assert.match(frameWords({ rectangle: [4, 6] }), /taller than it is wide/);
  assert.match(frameWords({ rectangle: [4, 4] }), /as wide as it is tall/);
  assert.equal(sayFraction(r(2, 7)), "2/7");
  assert.equal(arcWords(60), "a sixth of a circle");
  assert.equal(arcWords(360), "a whole circle");
  assert.equal(arcWords(-150), "five twelfths of a circle");
  assert.equal(arcWords(180), "a semicircle");
  assert.equal(arcWords(135), "three eighths of a circle");
  assert.equal(arcWords(100), "5/18 of a circle");
});

test("the words say O is the centre whenever the scene uses O, letters written or not", () => {
  const centre = "O is its centre.";
  const count = (said: string) => said.split(centre).length - 1;
  const through = { regions: [{ path: ["A", "B", "O"] }, { path: ["O", "C", "D"] }] };
  const unlettered = shade.describe(paint(square(through)).scene);
  assert.equal(count(unlettered), 1);
  assert.match(unlettered, /The picture writes no letters; they name the points here\./);
  assert.match(unlettered, /A grey region with corners A, B and O\./);
  assert.equal(count(shade.describe(paint(square({ letters: ["A", "B"], ...through })).scene)), 1);
  assert.equal(count(shade.describe(paint(square({ letters: true, ...through })).scene)), 1);
  assert.equal(count(shade.describe(paint(square({ letters: ["A", "O"] })).scene)), 1);
  assert.equal(count(shade.describe(paint(square()).scene)), 0);
  assert.equal(count(shade.describe(paint(square({ letters: true })).scene)), 0);
  assert.equal(count(shade.describe(gallery[14]!)), 0, "a circle says its centre O once");
});

test("numbers a + b√d are exact, turns are proved, and amounts are written one way", () => {
  assert.equal(fSign(3, f(2, -1)), 1, "2 − √3 is above 0");
  assert.equal(fSign(3, f(1, -1)), -1, "1 − √3 is below 0");
  assert.equal(fSign(3, f(-2, 1)), -1);
  assert.equal(fSign(3, f(0, -1)), -1);
  assert.equal(fSign(3, f(0)), 0);
  assert.deepEqual(fMul(3, f(0, 1), f(0, 1)), f(3));
  assert.deepEqual(fDiv(3, f(1), f(0, 1)), f(0, 1, 3), "1/√3 is √3/3");
  assert.ok(Math.abs(fNumber(2, f(1, 1)) - (1 + Math.SQRT2)) < 1e-12);
  assert.deepEqual(meetOf(3, pt(0, 0), pt(2, 2), pt(0, 2), pt(2, 0)), pt(1, 1));
  assert.equal(meetOf(3, pt(0, 0), pt(1, 0), pt(0, 1), pt(1, 1)), undefined);
  assert.ok(onSegment(3, pt(0, 0), pt(4, 0), pt(1, 0)));
  assert.ok(!onSegment(3, pt(0, 0), pt(4, 0), pt(5, 0)));
  assert.ok(!onSegment(3, pt(0, 0), pt(4, 0), pt(1, 1)));
  assert.deepEqual(cosSin(3, 210), [f(0, -1, 2), f(-1, 0, 2)]);
  assert.deepEqual(cosSin(2, -45), [f(0, 1, 2), f(0, -1, 2)]);
  assert.deepEqual(rotate(3, pt(1, 0), 90), pt(0, 1), "a quarter turn clockwise on the page");
  assert.equal(turnOf(3, pt(0, 0), pt(1, 0), pt(0, 1), "clockwise"), 90);
  assert.equal(turnOf(3, pt(0, 0), pt(1, 0), pt(0, 1), "anticlockwise"), -270);
  assert.equal(turnOf(3, pt(0, 0), pt(1, 0), pt(1, 0), "clockwise"), 360);
  assert.equal(turnOf(3, pt(0, 0), pt(5, 0), pt(3, 4), "clockwise"), undefined, "53° is no step");
  assert.equal(shortWay(3, pt(0, 0), pt(1, 0), pt(0, -1)), "anticlockwise");
  assert.equal(shortWay(3, pt(0, 0), pt(1, 0), pt(-1, 0)), undefined);
  assert.deepEqual(ratSqrt(r(9, 4)), r(3, 2));
  assert.equal(ratSqrt(r(2)), undefined);
  assert.equal(ratSqrt(r(-4)), undefined);
  assert.deepEqual(ratSqrt(r(1)), r(1));
  assert.deepEqual(sqrtF(3, f(12)), f(0, 2));
  assert.equal(sqrtF(3, f(5)), undefined);
  assert.equal(sqrtF(3, f(1, 1)), undefined);
  assert.deepEqual(pieceLength(3, { from: pt(0, 0), to: pt(3, 4) }), amountOf(r(5)));
  assert.equal(pieceLength(3, { from: pt(0, 0), to: pt(1, 2) }), undefined);
  const arc = { from: pt(2, 0), to: pt(0, 2), arc: { o: pt(0, 0), r2: f(4), degrees: 90 } };
  assert.deepEqual(pieceLength(3, arc), amountOf(zero, zero, r(1)), "a quarter of 4π");
  assert.equal(pieceLength(3, { ...arc, arc: { ...arc.arc, r2: f(2) } }), undefined);
  for (const [amount, words] of [
    [amountOf(r(16), zero, r(-4)), "16 - 4π"],
    [amountOf(r(-8), zero, r(4)), "4π - 8"],
    [amountOf(zero, r(9, 4)), "9√3/4"],
    [amountOf(zero, r(1)), "√3"],
    [amountOf(zero, zero, r(1, 4)), "π/4"],
    [amountOf(r(5, 2), r(-1, 2)), "2.5 - √3/2"],
    [amountOf(r(1, 3)), "1/3"],
    [amountOf(r(-1)), "-1"],
    [amountOf(zero), "0"],
  ] as const)
    assert.equal(sayAmount(amount, 3), words);
  assert.equal(sayAmount(amountOf(r(1, 2)), 3, true), "1/2");
  assert.deepEqual(readAmount("16 − 4π", 3), amountOf(r(16), zero, r(-4)));
  assert.deepEqual(readAmount("9√3/4", 3), amountOf(zero, r(9, 4)));
  assert.deepEqual(readAmount("-π/4+2.5", 3), amountOf(r(5, 2), zero, r(-1, 4)));
  for (const bad of ["", "abc", "2√2", "√3π", "4 +", "π π", "/4"])
    assert.equal(readAmount(bad, 3), undefined, bad);
  assert.deepEqual(ratioOf(amountOf(r(8)), amountOf(r(16)), 3), amountOf(r(1, 2)));
  assert.deepEqual(ratioOf(amountOf(zero, r(3)), amountOf(zero, r(6)), 3), amountOf(r(1, 2)));
  assert.deepEqual(ratioOf(amountOf(r(3)), amountOf(zero, r(1)), 3), amountOf(zero, r(1)));
  assert.equal(ratioOf(amountOf(zero, zero, r(1)), amountOf(zero, r(1)), 3), undefined);
  assert.deepEqual(
    ratioOf(amountOf(zero, zero, r(1)), amountOf(zero, zero, r(4)), 3),
    amountOf(r(1, 4)),
  );
  assert.equal(ratioOf(amountOf(r(1)), amountOf(zero, zero, r(4)), 3), undefined);
  assert.deepEqual(numberWith(amountOf(r(1), zero, r(2)), r(3)), r(7));
  assert.equal(numberWith(amountOf(r(1), r(2)), r(3)), undefined);
});

test("every limit refuses with its path", () => {
  refuses({ kind: "shade" }, "frame: must be a frame");
  refuses(square({ size: 2 }), "scene.size: not a member");
  refuses(square({ frame: { square: 8, circle: 2 } }), "frame: must name one shape");
  refuses(square({ frame: { square: 8, apex: 2 } }), "frame.apex: not a member");
  refuses(square({ frame: { square: 0 } }), "frame.square: must be a number above 0");
  refuses(square({ frame: { square: 1.234 } }), "frame.square: at most 2 decimal places");
  refuses(square({ frame: { square: "8/0" } }), 'frame.square: a fraction is written "p/q"');
  refuses(square({ frame: { square: "20001/2" } }), "frame.square: must be above 0, at most 10000");
  refuses(square({ frame: { rectangle: 4 } }), "frame.rectangle: must be [width, height]");
  refuses(square({ frame: { triangle: [6, 4], apex: "3/2" } }), "frame.apex: must be from 0");
  const pts = (points: unknown[], more: Obj = {}) => square({ points, ...more });
  refuses(pts([3]), "points[0]: must be a point");
  refuses(pts([{ name: "m", on: ["A", "B"] }]), "points[0].name: must be a capital letter");
  refuses(pts([{ name: "A", on: ["A", "B"] }]), "points[0].name: A names a corner");
  refuses(pts([{ name: "O", on: ["A", "B"] }]), "points[0].name: O names a corner");
  refuses(pts([{ name: "M" }]), "points[0]: give one of xy, on, meet and around");
  refuses(pts([{ name: "M", on: ["A", "B"], size: 1 }]), "points[0].size: not a member");
  refuses(
    pts([{ name: "M", on: ["A", "Z"] }]),
    "points[0].on[1]: must name a corner or a point named before it",
  );
  refuses(pts([{ name: "M", on: ["A", "A"] }]), "points[0].on: names one point twice");
  refuses(pts([{ name: "M", on: "AB" }]), "points[0].on: must be two points");
  refuses(pts([{ name: "M", on: ["A", "B"], at: 1 }]), "points[0].at: must be below 1");
  refuses(pts([{ name: "M", xy: [1, 2], at: "1/2" }]), "points[0].at: goes with on");
  refuses(pts([{ name: "M", xy: [1] }]), "points[0].xy: must be [x, y]");
  refuses(pts([{ name: "M", meet: [["A", "B"]] }]), "points[0].meet: must be two lines");
  refuses(
    pts([
      {
        name: "M",
        meet: [
          ["A", "B"],
          ["D", "C"],
        ],
      },
    ]),
    "points[0].meet: the two lines never meet",
  );
  refuses(
    pts([{ name: "M", around: "A", radius: 2 }]),
    "points[0].angle: give the angle in degrees",
  );
  refuses(
    pts([{ name: "M", around: "A", radius: 2, through: "B", angle: 0 }]),
    "points[0]: give radius or through",
  );
  refuses(
    pts([{ name: "M", around: "A", radius: 2, angle: 20 }]),
    "points[0].angle: must be a multiple of 30° or of 45°",
  );
  refuses(
    pts([{ name: "M", around: "A", radius: 2, angle: 400 }]),
    "points[0].angle: must be a whole number of degrees",
  );
  refuses(
    pts([
      { name: "M", around: "A", radius: 2, angle: 30 },
      { name: "N", around: "A", radius: 2, angle: 45 },
    ]),
    "points: turns of 45° need √2",
  );
  refuses(
    pts([{ name: "M", around: "A", through: "A", angle: 0 }]),
    "points[0].through: is the centre itself",
  );
  refuses(
    pts([
      { name: "M", on: ["A", "C"] },
      { name: "N", around: "A", through: "M", angle: 0 },
    ]),
    "points[1]: a point at an angle needs a radius that is a number",
  );
  refuses(
    {
      kind: "shade",
      frame: { equilateral: 4 },
      points: [{ name: "M", around: "A", through: "O", angle: 0 }],
      regions: [{ path: ["A", "B", "C"] }],
    },
    "points[0]: a point at an angle needs a radius that is a number, not 2.31",
  );
  const slant = { name: "M", around: "A", radius: 2, angle: 330 };
  refuses(
    pts([slant, { name: "N", around: "B", through: "M", angle: 0 }]),
    "points[1].through: the radius squared must be a number with no root",
  );
  refuses(
    pts([slant], { curves: [{ arc: "B", from: "M", to: "M", way: "clockwise" }] }),
    "curves[0]: the radius squared must be a number with no root",
  );
  refuses(pts([{ name: "P", xy: [9, 4] }]), "points[0]: P lies beyond the frame");
  refuses(square({ curves: [{ circle: "A", radius: 20 }] }), "curves[0]: reaches beyond the frame");
  refuses(
    square({
      points: Array.from({ length: 17 }, (_, k) => ({ name: `P${k % 10}`, on: ["A", "B"] })),
    }),
    "points: must hold at most 16",
  );
  const curve = (c: unknown) => square({ curves: [c] });
  refuses(curve(3), "curves[0]: must be a curve");
  refuses(
    curve({ line: ["A", "C"], arc: "A" }),
    "curves[0]: give one of line, polygon, circle and arc",
  );
  refuses(curve({ line: ["A", "C"], radius: 2 }), "curves[0].radius: not a member");
  refuses(curve({ line: ["A", "C"], dashed: "yes" }), "curves[0].dashed: must be true or false");
  refuses(curve({ circle: "Z", radius: 2 }), "curves[0].circle: must name a corner");
  refuses(curve({ circle: "A" }), "curves[0]: give radius or through");
  refuses(
    curve({ circle: "A", through: "O" }),
    "curves[0]: a circle needs a radius that is a number",
  );
  refuses(curve({ arc: "A", from: "B", to: "Z" }), "curves[0].to: must name a corner");
  refuses(
    curve({ arc: "A", from: "B", to: "C" }),
    "curves[0]: its two ends are not the same distance from the centre",
  );
  refuses(curve({ arc: "A", from: "A", to: "A" }), "curves[0]: starts at its own centre");
  refuses(
    curve({ arc: "O", from: "A", to: "C" }),
    "curves[0].way: a half or a whole turn needs its way",
  );
  refuses(
    curve({ arc: "A", from: "B", to: "D", way: "left" }),
    "curves[0].way: must be clockwise or anticlockwise",
  );
  refuses(
    {
      kind: "shade",
      frame: { equilateral: 4 },
      curves: [{ arc: "B", from: "C", to: "O" }],
      regions: [{ path: ["A", "B", "C"] }],
    },
    "curves[0]: its two ends are not",
  );
  refuses(
    {
      kind: "shade",
      frame: { square: 8 },
      points: [
        { name: "P", xy: [4, 3] },
        { name: "Q", xy: [3, 4] },
      ],
      curves: [{ arc: "A", from: "P", to: "Q" }],
      regions: [{ path: ["A", "B", "C"] }],
    },
    "curves[0]: the arc must turn a whole number of 30° steps",
  );
  refuses(curve({ polygon: ["A"] }), "curves[0].polygon: must hold at least 2");
  refuses(square({ curves: Array(11).fill({ line: ["A", "C"] }) }), "curves: must hold at most 10");
  const region = (rg: unknown) => square({ regions: [rg] });
  refuses(square({ regions: [] }), "regions: must hold at least 1");
  refuses(region(3), "regions[0]: must be a region");
  refuses(region({ path: ["A", "B", "C"], size: 1 }), "regions[0].size: not a member");
  refuses(region({ path: ["A", "B", "C"], color: "teal" }), "regions[0].color: must be a colour");
  refuses(
    region({ path: ["A", "B", "B"] }),
    "regions[0].path[2]: is where the boundary already stands",
  );
  refuses(
    region({ path: ["A", "B"] }),
    "regions[0].path: a boundary goes round at least three points",
  );
  refuses(region({ path: ["A", 3] }), "regions[0].path[1]: must be a point, or an arc");
  refuses(
    region({ path: ["A", { arc: "A", to: "B", by: 1 }] }),
    "regions[0].path[1].by: not a member",
  );
  refuses(
    region({ path: ["A", "B", "C"], holes: [["A"]] }),
    "regions[0].holes[0]: must hold at least 2",
  );
  refuses(
    region({ path: ["A", "C", "B", "D"] }),
    "regions[0].path: the boundary crosses or touches itself",
  );
  refuses(
    square({ points: [{ name: "P", xy: [9, 4] }], regions: [{ path: ["A", "B", "P"] }] }),
    "regions[0].path: reaches outside the frame",
  );
  refuses(
    square({
      points: [
        { name: "P", xy: [1, 7] },
        { name: "Q", xy: [2, 7] },
        { name: "R", xy: [1, 6] },
      ],
      regions: [{ path: ["A", "B", "C"], holes: [["P", "Q", "R"]] }],
    }),
    "regions[0].holes[0]: must lie inside the region",
  );
  refuses(
    square({
      regions: [{ path: ["A", "B", "C"] }, { path: ["A", "C", "D"] }, { path: ["A", "B", "D"] }],
    }),
    "regions[2]: lies over regions[0]",
  );
  refuses(
    square({
      points: [
        { name: "P", on: ["A", "B"] },
        { name: "Q", on: ["A", "B"], at: "3/4" },
      ],
      regions: [{ path: ["A", "P", "Q"] }],
    }),
    "regions[0]: holds no area",
  );
  refuses(
    square({ regions: Array(11).fill({ path: ["A", "B", "C"] }) }),
    "regions: must hold at most 10",
  );
  const length = (l: unknown, more: Obj = {}) => square({ lengths: [l], ...more });
  refuses(length(3), "lengths[0]: must be a length");
  refuses(length({ from: "A", to: "B", label: 8, size: 1 }), "lengths[0].size: not a member");
  refuses(length({ from: "A", to: "B" }), "lengths[0]: give a label, ticks or both");
  refuses(length({ from: "A", to: "B", ticks: 4 }), "lengths[0].ticks: must be from 1 to 3");
  refuses(length({ from: "A", to: "B", label: 9 }), "lengths[0].label: the length is 8, not 9");
  refuses(
    length({ from: "A", to: "C", label: 8 }, { curves: [{ line: ["A", "C"] }] }),
    "lengths[0].label: the length from A to C is no whole number, fraction or multiple of √3",
  );
  refuses(
    length({ from: "B", to: "D", label: 8 }),
    "lengths[0]: no line of the figure runs from B to D",
  );
  refuses(length({ from: "A", to: "B", label: "8 cm" }), "lengths[0].label: write the length as 8");
  refuses(
    length({ from: "A", to: "B", label: {} }),
    "lengths[0].label: must be a number, the length written out",
  );
  refuses(
    square({ lengths: Array(9).fill({ from: "A", to: "B", label: 8 }) }),
    "lengths: must hold at most 8",
  );
  refuses(
    square({ regions: [{ path: ["A", "B", "C"], label: 31 }] }),
    "regions[0].label: the area is 32, not 31",
  );
  refuses(
    square({ regions: [{ path: ["B", "C", "D", { arc: "A", to: "B" }], label: 14 }] }),
    "regions[0].label: the area is 64 - 16π, not 14",
  );
  refuses(
    square({ regions: [{ path: ["B", "C", "D", { arc: "A", to: "B" }], label: "64-16π" }] }),
    "regions[0].label: write it as 64 - 16π",
  );
  refuses(
    square({ regions: [{ path: ["B", "C", "D", { arc: "A", to: "B" }], label: "16π - 64" }] }),
    "regions[0].label: the area is 64 - 16π, not 16π - 64",
  );
  refuses(
    square({ regions: [{ path: ["A", "B", "C"], label: "many" }] }),
    "regions[0].label: write the area as 32, or name the region",
  );
  refuses(
    square({
      regions: [{ path: ["A", "B", "C"], label: "?" }],
      lengths: [{ from: "A", to: "B", label: "?" }],
    }),
    "lengths[0].label: a figure asks with one question mark",
  );
  refuses(square({ letters: "all" }), "letters: must be true or a list of names");
  refuses(square({ letters: ["Z"] }), "letters[0]: names no point of the figure");
  refuses(square({ unit: "metres" }), "unit: at most 4 characters");
  refuses(square({ unit: "m2" }), "unit: must be a word");
});

test("a label the picture finds no room for is refused", () => {
  refuses(
    square({
      points: [{ name: "P", xy: ["1/4", 0] }],
      regions: [{ path: ["A", "P", "D"], label: "?" }],
    }),
    "regions[0].label: finds no room inside the region",
  );
  refuses(
    square({
      points: Array.from({ length: 9 }, (_, k) => ({
        name: `P${k}`,
        on: ["A", "B"],
        at: `${k + 1}/40`,
      })),
      letters: true,
    }),
    "letters: finds no room for P3 beside its point",
  );
  refuses(
    square({
      points: [{ name: "P", on: ["A", "B"], at: "1/20" }],
      lengths: [
        { from: "A", to: "P", label: "2/5" },
        { from: "P", to: "B", label: "38/5" },
      ],
      letters: true,
    }),
    "lengths[",
  );
});

const ru = new Tongue("ru");

test("the words of a shaded figure in Russian say the frame, every point, line, arc, region and length", () => {
  assert.equal(
    shade.describe(gallery[0]!, ru),
    "Квадрат: A вверху слева, B вверху справа, C внизу справа и D внизу слева. Фигура нарисована в масштабе. Линия соединяет A и C. Серая область с вершинами A, B и C, на ней знак вопроса. Отрезок от A до B подписан «8 см».",
  );
  const more = paint({
    kind: "shade",
    frame: { triangle: [6, 4], apex: "1/3" },
    points: [
      { name: "M", on: ["C", "B"] },
      { name: "N", on: ["A", "B"], at: "2/5" },
      {
        name: "X",
        meet: [
          ["A", "M"],
          ["C", "N"],
        ],
      },
      { name: "P", around: "C", radius: 2, angle: 45 },
    ],
    curves: [
      { polygon: ["A", "M", "C"], dashed: true },
      { circle: "X", radius: "1/2" },
      { arc: "M", from: "C", to: "B", way: "clockwise", dashed: true },
    ],
    regions: [{ path: ["A", "N", "X"], label: "Q" }],
    lengths: [{ from: "C", to: "M", ticks: 1, label: 3 }],
  });
  assert.equal(
    shade.describe(more.scene, ru),
    "Треугольник, вершина A над точкой отрезка от C до B, и от C до этой точки — треть отрезка: A вверху, B внизу справа и C внизу слева. Фигура нарисована в масштабе. M — середина отрезка от C до B. N лежит на отрезке от A до B, и от A до N — две пятых отрезка. X — точка, где пересекаются прямая через A и M и прямая через C и N. P лежит на окружности с центром C радиусом 2, на 45° против часовой стрелки от луча, идущего из C вправо. Буквы на картинке не написаны, здесь ими названы точки. Пунктирные линии соединяют A, M и C и возвращаются к A. Окружность с центром X имеет радиус 1/2. Полуокружность с центром M идёт пунктиром по часовой стрелке от C к B. Серая область с вершинами A, N и X, она обозначена буквой Q. Отрезок от C до M подписан «3», на нём 1 чёрточка. Отрезки с одинаковым числом чёрточек равны.",
  );
  const arcs = paint(
    square({
      unit: "cm",
      points: [{ name: "M", on: ["A", "B"] }],
      curves: [
        { line: ["A", "C"], dashed: true },
        { circle: "O", through: "M", dashed: true },
      ],
      regions: [{ path: ["B", "C", "D", { arc: "A", to: "B" }], label: "64 - 16π" }],
      lengths: [{ from: "A", to: "B", label: "?" }],
    }),
  );
  assert.equal(
    shade.describe(arcs.scene, ru),
    "Квадрат: A вверху слева, B вверху справа, C внизу справа и D внизу слева. Фигура нарисована в масштабе. O — её центр. M — середина отрезка от A до B. Буквы на картинке не написаны, здесь ими названы точки. Пунктирная линия соединяет A и C. Пунктирная окружность с центром O проходит через M. Серая область с границей, которая идёт от B прямо к C, прямо к D и по дуге с центром A (четверть окружности) против часовой стрелки обратно к B, на ней написано «64 − 16π». Отрезок от A до B подписан знаком вопроса.",
  );
  assert.match(
    shade.describe(gallery[9]!, ru),
    /Серая область с границей, которая идёт от A прямо к B, по дуге с центром A \(четверть окружности\) по часовой стрелке к D и прямо обратно к A, на ней знак вопроса\./,
  );
  assert.match(
    shade.describe(gallery[3]!, ru),
    /Точка E отстоит от верхнего левого угла рамки на 7 вправо и на 0 вниз\./,
  );
  assert.match(
    shade.describe(gallery[10]!, ru),
    /^Правильный шестиугольник с вершинами A, B, C, D, E и F, названными по часовой стрелке/,
  );
  assert.match(shade.describe(gallery[14]!, ru), /^Круг с центром O\./);
  assert.match(
    shade.describe(gallery[14]!, ru),
    /Серая область в виде круга с центром O, окружность которого проходит через P, с отверстием с вершинами P, Q, R и S, на ней знак вопроса\./,
  );
  assert.match(shade.describe(gallery[18]!, ru), /вершина A точно над серединой отрезка от C до B/);
  assert.match(shade.describe(gallery[18]!, ru), /На отрезке от C до Q 2 чёрточки\./);
  assert.match(shade.describe(gallery[19]!, ru), /Окружность с центром O имеет радиус 4\./);
  assert.match(shade.describe(gallery[17]!, ru), /^Равносторонний треугольник: A вверху/);
  const through = paint({
    kind: "shade",
    frame: { circle: 6 },
    points: [
      { name: "Q", around: "O", radius: 6, angle: 0 },
      { name: "P", around: "O", through: "Q", angle: 90 },
    ],
    regions: [{ path: ["Q", { arc: "O", to: "Q", way: "clockwise" }] }],
  });
  assert.match(
    shade.describe(through.scene, ru),
    /P лежит на окружности с центром O, проходящей через Q, на 90° против часовой стрелки/,
  );
  const frameWords = (frame: Obj) =>
    shade.describe(paint({ kind: "shade", frame, regions: [{ path: ["A", "B", "C"] }] }).scene, ru);
  assert.match(
    frameWords({ triangle: [6, 4], apex: 0 }),
    /^Треугольник с прямым углом при вершине C:/,
  );
  assert.match(
    frameWords({ triangle: [6, 4], apex: "1/1" }),
    /^Треугольник с прямым углом при вершине B:/,
  );
  assert.match(frameWords({ rectangle: [4, 6] }), /^Прямоугольник, высота больше ширины:/);
  assert.match(frameWords({ rectangle: [4, 4] }), /^Прямоугольник, ширина равна высоте:/);
  assert.match(frameWords({ rectangle: [6, 4] }), /^Прямоугольник, ширина больше высоты:/);
  assert.equal(sayFractionRu(r(1, 3)), "треть");
  assert.equal(sayFractionRu(r(2, 7)), "2/7");
  assert.equal(arcWordsRu(90), "четверть окружности");
  assert.equal(arcWordsRu(180), "полуокружность");
  assert.equal(arcWordsRu(-360), "целая окружность");
  assert.equal(arcWordsRu(60), "одна шестая окружности");
  assert.equal(arcWordsRu(100), "5/18 окружности");
});

test("a shaded figure writes its unit in Russian, and refuses a unit with no Russian words", () => {
  const svg = render(gallery[0]!, noto, { lang: "ru" }).svg;
  assert.match(svg, />8 см<\/text>/);
  assert.equal(unitIn("cm", ru), "см");
  assert.equal(unitIn("cm", english), "cm");
  assert.equal(unitIn(undefined, ru), undefined);
  assert.equal(unitIn("mm", ru), "мм");
  assert.equal(unitIn("in", new Tongue("ru", { in: "дюйм" })), "дюйм");
  assert.throws(() => unitIn("in", ru), /"in": no words in ru/);
  const inch = { ...(gallery[0] as Obj), unit: "in" };
  assert.match(
    render(inch, noto, { lang: "ru", texts: { in: "дюйм" } }).alt,
    /Отрезок от A до B подписан «8 дюйм»\.$/,
  );
});

test("every example of shaded figures has its words in Russian, in the picture and in its text", () => {
  for (const [i, scene] of gallery.entries()) {
    const said = render(scene, noto, { lang: "ru" });
    assert.deepEqual(latin(said.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(said.svg).join(" ")), [], `example ${i + 1}`);
  }
});
