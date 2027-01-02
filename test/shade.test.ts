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
  settled,
  shortWay,
  sqrtF,
  sweepNumber,
  sweepOf,
  turnOf,
  wholeTurn,
} from "../src/kinds/shade-parts.ts";
import { untold } from "../src/kinds/shade-places.ts";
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
      region.area ? sayAmount(region.area, figureOf(s as ShadeScene, [])!.d) : "none",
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
  assert.deepEqual(areas[27], ["none", "none", "none", "none"], "arcs of no whole step");
  assert.deepEqual(areas[31], ["52"]);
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
    /The figure is drawn to scale\. E stands 7 across and 0 down from the top left corner of the frame\./,
  );
  // With letters on it, a statement may ask how far one is from another.
  assert.match(
    shade.describe({ ...gallery[3], letters: ["E", "F"] } as Obj),
    /The figure is drawn to scale\. From left to right the points stand in this order: A and D, one straight above the other; E and F, one straight above the other; B, G and C, straight above one another\. From top to bottom: A, E and B, level with one another; F and G, level with one another; D and C, level with one another\. E lies on AB\. G lies on BC\./,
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
    /P lies on a circle centred at O, 45° anticlockwise from the right of O\. Q lies on the circle centred at O through P, 135° anticlockwise/,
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
  assert.doesNotMatch(said, /\bP\b/, "nothing drawn goes through P, and it has no letter");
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
      points: Array.from({ length: 25 }, (_, k) => ({ name: `P${k % 10}`, on: ["A", "B"] })),
    }),
    "points: must hold at most 24",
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
    "Треугольник, вершина A над точкой отрезка от C до B, и от C до этой точки — треть отрезка: A вверху, B внизу справа и C внизу слева. Фигура нарисована в масштабе. M — середина отрезка от C до B. N лежит на отрезке от A до B, и от A до N — две пятых отрезка. X — точка, где пересекаются прямая через A и M и прямая через C и N. Буквы на картинке не написаны, здесь ими названы точки. Пунктирные линии соединяют A, M и C и возвращаются к A. Окружность с центром X имеет радиус 1/2. Полуокружность с центром M идёт пунктиром по часовой стрелке от C к B. Серая область с вершинами A, N и X, она обозначена буквой Q. Отрезок от C до M подписан «3», на нём 1 чёрточка. Отрезки с одинаковым числом чёрточек равны.",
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
    shade.describe({ ...gallery[3], letters: ["E", "F"] } as Obj, ru),
    /Слева направо точки стоят в таком порядке: A и D, одна точно над другой; E и F, одна точно над другой; B, G и C, точно друг над другом\. Сверху вниз: A, E и B, на одной высоте; F и G, на одной высоте; D и C, на одной высоте\. E лежит на отрезке от A до B\. G лежит на отрезке от B до C\./,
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
    letters: true,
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

/** A shape told by its corners, all of it one region, a length from a corner to a point inside. */
const shape = (polygon: unknown, more: Obj = {}): Obj => ({
  kind: "shade",
  frame: { polygon },
  regions: [{ path: ["A", "B", "C"] }],
  ...more,
});
const tilted = [
  [0, 6],
  [4, 0],
  [10, 4],
  [6, 10],
];
const bent = [
  [0, 0],
  [8, 0],
  [8, 3],
  [5, 3],
  [5, 7],
  [0, "9/2"],
];

test("a polygon as frame: its corners in order, its area, and a corner that bends in", () => {
  const whole = paint(
    shape(tilted, {
      points: [{ name: "O", xy: [4, 6] }],
      curves: [{ line: ["A", "O"] }],
      regions: [{ path: ["A", "B", "C", "D"], label: "?" }],
      lengths: [{ from: "A", to: "O", label: 4 }],
      letters: true,
    }),
  );
  const fig = figureOf(whole.scene as ShadeScene, [])!;
  assert.deepEqual(fig.frameArea, amountOf(r(52)));
  assert.deepEqual(fig.corners, ["A", "B", "C", "D"]);
  for (const letter of ["A", "B", "C", "D", "O"]) assert.equal(texts(whole.svg, letter), 1, letter);
  assert.equal(
    shade.describe(whole.scene),
    "A shape with four straight sides, ABCD. The figure is drawn to scale. From left to right the points stand in this order: A; B and O, one straight above the other; D; C. From top to bottom: B; C; A and O, level with one another; D. A line joins A and O. A grey region with corners A, B, C and D, marked with a question mark. The line from A to O is marked 4.",
  );
  // The corners may run the other way round, and the shape may bend in.
  assert.deepEqual(refuse(shape([...tilted].reverse())), []);
  const hook = shape(bent, {
    regions: [{ path: ["A", "B", "C", "D"] }, { path: ["A", "D", "E", "F"], color: "blue" }],
  });
  assert.deepEqual(refuse(hook), []);
  assert.match(
    shade.describe(hook, new Tongue("ru")),
    /^Фигура с шестью прямыми сторонами и вершинами A, B, C, D, E и F\. Фигура нарисована в масштабе\. Слева направо точки стоят в таком порядке: A и F, одна точно над другой; /,
  );
  refuses(
    shape(bent, { regions: [{ path: ["A", "C", "E"] }] }),
    "regions[0].path: reaches outside",
  );
  refuses(
    shape(bent, { regions: [{ path: ["B", "C", "E"] }] }),
    "regions[0].path: reaches outside",
  );
  // A line may leave the shape, as a side made longer does, but not the rectangle round it.
  assert.deepEqual(refuse(shape(bent, { curves: [{ line: ["C", "E"] }] })), []);
  const pair = (x: unknown, y: unknown) =>
    shape([
      [0, 0],
      [x, y],
      [0, 4],
    ]);
  assert.deepEqual(refuse(pair(4.5, 4)), []);
  refuses(pair(4, 0.125), "frame.polygon[1][1]: at most 2 decimal places");
  refuses(pair(10_001, 4), "frame.polygon[1][0]: must be a number above 0, at most 10000");
  refuses(pair(-1, 4), "frame.polygon[1][0]: must be a number above 0");
  refuses(pair(0, 2), "frame.polygon[1]: lies on one line with its neighbours");
  refuses(pair(0, 0), "frame.polygon[1]: stands on the corner before it");
  refuses(
    shape([
      [0, 0],
      [4, 0],
    ]),
    "frame.polygon: must hold at least 3",
  );
  refuses(shape(Array(9).fill([0, 0])), "frame.polygon: must hold at most 8");
  refuses(shape([[0, 0], 4, [0, 4]]), "frame.polygon[1]: must be a corner, as [4, 0]");
  refuses(
    shape([
      [1, 0],
      [4, 0],
      [1, 4],
    ]),
    "frame.polygon: the least x of the corners must be 0",
  );
  refuses(
    shape([
      [0, 1],
      [4, 1],
      [1, 4],
    ]),
    "frame.polygon: the least y of the corners must be 0",
  );
  refuses(
    shape([
      [0, 0],
      [4, 4],
      [4, 0],
      [0, 4],
    ]),
    "frame.polygon: two sides cross or touch",
  );
  refuses(shape(tilted, { sheet: true }), "sheet: a sheet of paper is a square or a rectangle");
});

test("a sheet of paper as frame is not drawn, names no corner, and the words say where O is", () => {
  const sheet = (more: Obj = {}): Obj => ({
    kind: "shade",
    frame: { rectangle: [9, 7] },
    sheet: true,
    points: [
      { name: "A", xy: [2, 2] },
      { name: "B", xy: [7, 2] },
    ],
    regions: [{ path: ["A", "B", "O"] }],
    ...more,
  });
  const plain = paint(sheet({ letters: true }));
  assert.equal(drawn(plain.svg, "frame"), 0);
  assert.equal(drawn(plain.svg, "dot"), 3, "A, B and O are points, no corners");
  for (const corner of ["C", "D"]) assert.equal(texts(plain.svg, corner), 0);
  assert.equal(
    shade.describe(plain.scene),
    "A drawing on a sheet of paper. The figure is drawn to scale. From left to right the points stand in this order: A; O; B. From top to bottom: A and B, level with one another; O. A grey region with corners A, B and O.",
  );
  const ru = shade.describe(plain.scene, new Tongue("ru"));
  assert.match(
    ru,
    /^Рисунок на листе бумаги\. Фигура нарисована в масштабе\. Слева направо точки стоят в таком порядке: A; O; B\. Сверху вниз: A и B, на одной высоте; O\./,
  );
  const hidden = sheet({ regions: [{ path: ["A", "B", "P"] }] });
  (hidden.points as Obj[]).push({ name: "P", xy: [4, 6] });
  assert.doesNotMatch(shade.describe(hidden), /\bO\b/, "nothing drawn goes through O");
  // Round a sheet less ground is left than round a frame, so the figure is larger on a phone.
  const free: Obj = {
    kind: "shade",
    frame: { square: 9 },
    points: [
      { name: "P", xy: [2, 2] },
      { name: "Q", xy: [7, 2] },
    ],
    regions: [{ path: ["P", "Q", "O"] }],
  };
  assert.ok(paint({ ...free, sheet: true }).width < paint(free).width);
  assert.equal(paint({ ...free, sheet: false }).svg, paint(free).svg);
  // A label near the edge of the sheet gets more room round it.
  const edge = sheet({
    points: [
      { name: "A", xy: [0, 0] },
      { name: "B", xy: [9, 0] },
    ],
    curves: [{ line: ["A", "B"] }],
    lengths: [{ from: "A", to: "B", label: 9 }],
  });
  assert.ok(paint(edge).height > paint(sheet()).height - 1);
  refuses(sheet({ sheet: 1 }), "sheet: must be true or false");
  refuses(sheet({ letters: ["C"] }), "letters[0]: names no point");
  const tiny = [
    { name: "A", xy: [2, 2] },
    { name: "B", xy: [2.25, 2] },
    { name: "P", xy: [2, 2.25] },
  ];
  refuses(
    sheet({ points: tiny, regions: [{ path: ["A", "B", "P"], label: "?" }] }),
    "regions[0].label: finds no room inside the region",
  );
});

/** A right triangle 6, 8, 10 with a half circle outwards on each short side, less the one on the longest. */
const moons = (more: Obj = {}): Obj => ({
  kind: "shade",
  frame: { rectangle: [13, 11] },
  sheet: true,
  points: [
    { name: "P", xy: [4, 10] },
    { name: "C", xy: [4, 4] },
    { name: "Q", xy: [12, 4] },
    { name: "M", xy: [8, 7] },
    { name: "K", xy: [4, 7] },
    { name: "L", xy: [8, 4] },
  ],
  regions: [
    {
      path: ["C", { arc: "L", to: "Q", way: "clockwise" }, { arc: "M", to: "C" }],
      color: "blue",
    },
    { path: ["P", { arc: "K", to: "C", way: "clockwise" }, { arc: "M", to: "P" }], color: "blue" },
  ],
  ...more,
});

/** measuredArea is the area of a region by many short sides, its arcs cut fine. */
function measuredArea(scene: ShadeScene, k: number): number {
  const { d, regions } = figureOf(scene, [])!;
  const points = regions[k]!.outer.flatMap((piece) => {
    const a = { x: fNumber(d, piece.from.x), y: fNumber(d, piece.from.y) };
    if (!piece.arc) return [a];
    const o = { x: fNumber(d, piece.arc.o.x), y: fNumber(d, piece.arc.o.y) };
    const start = Math.atan2(a.y - o.y, a.x - o.x);
    const radius = Math.hypot(a.x - o.x, a.y - o.y);
    const turn = (piece.arc.degrees * Math.PI) / 180;
    return Array.from({ length: 5000 }, (_, i) => {
      const t = start + (turn * i) / 5000;
      return { x: o.x + radius * Math.cos(t), y: o.y + radius * Math.sin(t) };
    });
  });
  return Math.abs(
    points.reduce((sum, p, i) => {
      const q = points[(i + 1) % points.length]!;
      return sum + (p.x * q.y - q.x * p.y) / 2;
    }, 0),
  );
}

test("an arc of any turn between two points as far from its centre: its area adds up with others", () => {
  const { d, regions } = figureOf(moons() as unknown as ShadeScene, [])!;
  assert.deepEqual(
    regions.map((region) => region.area),
    [undefined, undefined],
  );
  const both = sweepOf(regions.map((region) => [1, region.sweep]));
  assert.deepEqual(settled(d, both), amountOf(r(24)));
  assert.ok(Math.abs(sweepNumber(d, both) - 24) < 1e-9);
  for (const [k, region] of regions.entries()) {
    const near = measuredArea(moons() as unknown as ShadeScene, k);
    assert.ok(Math.abs(sweepNumber(d, region.sweep) - near) < 1e-3);
  }
  assert.equal(
    settled(
      d,
      sweepOf([
        [1, regions[0]!.sweep],
        [-1, regions[1]!.sweep],
      ]),
    ),
    undefined,
  );
  // Moons of every right triangle with whole sides are together as large as the triangle.
  for (const [a, b] of [
    [3, 4],
    [5, 12],
    [8, 15],
    [20, 21],
    [9, 12],
  ] as const) {
    const at = (name: string, x: number, y: number) => ({ name, xy: [x, y] });
    const fig = figureOf(
      {
        kind: "shade",
        frame: { square: 2 * (a + b) },
        sheet: true,
        points: [
          at("P", b, b + a),
          at("C", b, b),
          at("Q", 2 * b, b),
          at("M", b + b / 2, b + a / 2),
          at("K", b, b + a / 2),
          at("L", b + b / 2, b),
        ],
        regions: moons().regions,
      } as unknown as ShadeScene,
      [],
    )!;
    const sum = settled(fig.d, sweepOf(fig.regions.map((region) => [1, region.sweep])));
    assert.deepEqual(sum, amountOf(r(a * b, 2)), `${a}, ${b}`);
  }
});

test("a region with arcs of any turn is drawn, said, and carries no number", () => {
  const scene = moons({
    curves: [{ arc: "M", from: "P", to: "C", way: "anticlockwise" }],
    regions: [...(moons().regions as Obj[]), { path: ["P", "C", "Q"], color: "white" }],
  });
  // That arc is the long way round, out of the sheet.
  refuses(scene, "curves[0]: reaches beyond the frame");
  const shown = paint({
    ...scene,
    curves: [{ arc: "M", from: "P", to: "C", way: "clockwise", dashed: true }],
  });
  assert.equal(drawn(shown.svg, "region"), 3);
  const words = shade.describe(shown.scene);
  assert.match(words, /An arc centred at M, dashed, runs clockwise from P to C\./);
  assert.match(
    words,
    /A blue region bounded from C along a semicircle centred at L, clockwise, to Q and along an arc centred at M, anticlockwise, back to C\./,
  );
  const said = shade.describe(shown.scene, new Tongue("ru"));
  assert.match(said, /Дуга с центром M идёт пунктиром по часовой стрелке от P к C\./);
  assert.match(said, /по дуге с центром M против часовой стрелки обратно к C\./);
  const labelled = (label: unknown) =>
    moons({
      regions: [{ ...(moons().regions as Obj[])[0], label }, (moons().regions as Obj[])[1]],
    });
  assert.deepEqual(refuse(labelled("?")), []);
  assert.deepEqual(refuse(labelled("R")), []);
  for (const label of [12, "4π"])
    refuses(labelled(label), "regions[0].label: its arcs turn by no whole number of steps of 30°");
  // A region beside a part of an arc: the point where a third one begins lies exactly on it.
  const beside = {
    kind: "shade",
    frame: { square: 10 },
    points: [
      { name: "X", xy: [6, 2] },
      { name: "Y", xy: [8, 4] },
    ],
    regions: [
      { path: ["D", "A", { arc: "D", to: "C" }] },
      { path: ["A", "B", "X", { arc: "D", to: "A" }], color: "blue" },
      { path: ["X", "B", "Y", { arc: "D", to: "X" }], color: "red" },
      { path: ["Y", "B", "C", { arc: "D", to: "Y" }], color: "white" },
    ],
  };
  assert.deepEqual(refuse(beside), []);
  assert.equal(turnOf(3, pt(0, 0), pt(7, 1), pt(3, 4), "clockwise"), 45, "no root needed");
  assert.equal(wholeTurn(3, pt(1, 0), pt(1, 1), 45), 45, "45° with the root of 3 in the field");
  assert.equal(wholeTurn(3, pt(1, 0), pt(4, 3), 36.87), undefined);
});

/** A tray on a sheet, the length of its long wall asked. */
const tray = (more: Obj = {}): Obj => ({
  kind: "shade",
  frame: { rectangle: [94, 46] },
  sheet: true,
  points: [
    { name: "A", xy: [3, 3] },
    { name: "B", xy: [91, 3] },
    { name: "C", xy: [91, 43] },
    { name: "D", xy: [3, 43] },
  ],
  regions: [{ path: ["A", "B", "C", "D"] }],
  lengths: [
    { from: "A", to: "D", label: 40 },
    { from: "D", to: "C", label: "?" },
  ],
  letters: ["A", "D"],
  ...more,
});

test("the words tell no number the picture does not show", () => {
  for (const [lang, bare] of [
    ["en", /B and C have no letters in the picture\./],
    ["ru", /У точек B и C на картинке букв нет\./],
  ] as const) {
    const said = shade.describe(paint(tray()).scene, new Tongue(lang));
    assert.deepEqual(said.match(/\d+/g), ["40"], said);
    assert.match(said, bare);
    const one = shade.describe(paint(tray({ letters: ["A", "B", "C"] })).scene, new Tongue(lang));
    assert.match(one, lang === "en" ? /D has no letter in/ : /У точки D на картинке буквы нет\./);
  }
  // A point that only builds another, and one that only the question names, are not in the picture.
  const built = tray({
    points: [
      ...(tray().points as Obj[]),
      { name: "K", xy: [20, 3] },
      { name: "L", xy: [20, 43] },
      {
        name: "M",
        meet: [
          ["K", "L"],
          ["A", "C"],
        ],
      },
      { name: "N", on: ["K", "C"], at: "1/3" },
      { name: "P", on: ["D", "C"], at: "1/4" },
    ],
    curves: [{ line: ["A", "M"] }, { line: ["M", "N"] }, { line: ["P", "M"] }],
  });
  const words = shade.describe(paint(built).scene);
  assert.doesNotMatch(words, /\b[KL]\b/);
  assert.match(words, /P lies on DC, nearer to D\./, "a fraction of a line is a number too");
  assert.match(words, /order: A and D, one straight above the other; M; P; N; B and C,/);
  assert.match(
    shade.describe(paint(built).scene, new Tongue("ru")),
    /P лежит на отрезке от D до C, ближе к D\./,
  );
  assert.deepEqual(untold(built as ShadeScene, figureOf(built as ShadeScene, [])!), [
    "frame",
    ...["A", "B", "C", "D"].map((_, k) => `points[${k}].xy`),
    "points[4]",
    "points[5]",
    "points[6].meet",
    "points[7].on",
    "points[7].at",
    "points[8].at",
  ]);
});

test("a fraction that comes of lengths is told as the end it is nearer to, a plain one as it is", () => {
  const roof = (apex: string, at: string, more: Obj = {}) =>
    paint({
      kind: "shade",
      frame: { triangle: [40, 30], apex },
      points: [{ name: "P", on: ["C", "B"], at }],
      curves: [{ line: ["A", "P"] }],
      regions: [{ path: ["A", "B", "C"] }],
      ...more,
    }).scene;
  const asked = {
    lengths: [
      { from: "C", to: "B", label: "?" },
      { from: "A", to: "C", label: 34 },
    ],
  };
  const plain = shade.describe(roof("2/5", "3/7"));
  assert.match(plain, /its top above the point two fifths of the way from C to B/);
  assert.match(plain, /P is 3\/7 of the way from C to B\./);
  const scene = roof("7/20", "19/20", { letters: ["P"] });
  const near = shade.describe(scene);
  assert.match(near, /its top above CB, nearer to C: /);
  assert.match(near, /P lies on CB, nearer to B\./);
  assert.deepEqual(untold(scene as ShadeScene, figureOf(scene as ShadeScene, [])!), [
    "frame.apex",
    "points[0].at",
  ]);
  // Where neither a letter nor a "?" lets a length be asked, no fraction helps to find one.
  assert.match(shade.describe(roof("7/20", "19/20")), /P is 19\/20 of the way from C to B\./);
  assert.match(shade.describe(roof("2/5", "1/2", asked)), /P is the midpoint of CB\./);
  const half = shade.describe(roof("2/5", "12/25", asked));
  assert.match(half, /its top above CB, nearer to C: .* P lies on CB, about halfway\./);
  const ru = new Tongue("ru");
  assert.match(
    shade.describe(roof("2/5", "12/25", asked), ru),
    /вершина A над отрезком от C до B, ближе к C: .* P лежит на отрезке от C до B, примерно посередине\./,
  );
});

test("a radius is told where no length is asked, and else a point the circle passes through", () => {
  const rink = (asked: boolean, circle: Obj) =>
    paint(
      square({
        points: [{ name: "M", on: ["A", "B"] }],
        curves: [{ line: ["A", "M"] }, circle],
        lengths: [{ from: "A", to: "B", label: asked ? "?" : 8 }],
      }),
    ).scene;
  const ru = new Tongue("ru");
  const around = { circle: "O", radius: 4 };
  assert.match(shade.describe(rink(false, around)), /A circle centred at O has radius 4\./);
  assert.match(shade.describe(rink(true, around)), /A circle centred at O passes through M\./);
  assert.match(shade.describe(rink(true, around), ru), /Окружность с центром O проходит через M\./);
  const small = { circle: "O", radius: 1, dashed: true };
  const scene = rink(true, small);
  assert.match(shade.describe(scene), /A dashed circle centred at O is drawn\./);
  assert.match(shade.describe(scene, ru), /Нарисована пунктирная окружность с центром O\./);
  assert.deepEqual(untold(scene as ShadeScene, figureOf(scene as ShadeScene, [])!), [
    "frame.square",
    "curves[1].radius",
  ]);
  // Of a rectangle or a triangle the side asked alone is left out.
  const asks = (frame: Obj, from: string, to: string) => {
    const s = { kind: "shade", frame, regions: [{ path: ["A", "B", "C"] }] } as Obj;
    s.lengths = [{ from, to, label: "?" }];
    return untold(s as ShadeScene, figureOf(s as ShadeScene, [])!);
  };
  assert.deepEqual(asks({ rectangle: [6, 4] }, "B", "A"), ["frame.rectangle[0]"]);
  assert.deepEqual(asks({ rectangle: [6, 4] }, "B", "C"), ["frame.rectangle[1]"]);
  assert.deepEqual(asks({ triangle: [3, 4], apex: 0 }, "A", "B"), []);
  assert.deepEqual(asks({ rectangle: [3, 4] }, "A", "C"), []);
});

/** bend is how far the arcs of a path, as its numbers write them, leave a circle round a point of the page. */
function bend(d: string, o: { x: number; y: number }, radius: number): number {
  let from = [0, 0];
  let most = 0;
  for (const [, letter, rest] of d.matchAll(/([MLA])([^MLAZ]*)/g)) {
    const numbers = rest!.trim().split(" ").map(Number);
    const to = numbers.slice(-2);
    if (letter === "A") {
      const [half, r] = [Math.hypot(to[0]! - from[0]!, to[1]! - from[1]!) / 2, numbers[0]!];
      const [x, y] = [(from[0]! + to[0]!) / 2, (from[1]! + to[1]!) / 2];
      // The middle of the arc, out from the centre through the middle of its chord.
      const out = Math.hypot(x - o.x, y - o.y);
      const rise = r - Math.sqrt(Math.max(0, r * r - half * half));
      assert.ok(out > 1, "no arc of half a turn or more is written in one");
      most = Math.max(most, Math.abs(out + rise - radius));
      most = Math.max(most, Math.abs(Math.hypot(to[0]! - o.x, to[1]! - o.y) - radius));
    }
    from = to;
  }
  return most;
}

test("no arc is bent by a tenth of a pixel, whatever its turn and its size", () => {
  for (const radius of [7, 9.3, 11, 12.7, 13.13]) {
    const size = 2 * radius;
    const { svg, width } = paint({
      kind: "shade",
      frame: { square: size },
      regions: [{ path: ["A", "B", "C"] }],
      curves: [
        { circle: "O", radius },
        { arc: "A", from: "B", to: "D", way: "clockwise" },
      ],
    });
    const [whole, quarter] = [
      ...svg.matchAll(/class="curve" d="([^"]*)"|d="([^"]*)"[^>]*class="curve"/g),
    ].map((m) => m[1] ?? m[2]!);
    const at = width / 2;
    assert.equal(whole!.split("A").length - 1, 4);
    assert.ok(bend(whole!, { x: at, y: at }, 150) < 0.1, `${radius}`);
    assert.ok(bend(quarter!, { x: at - 150, y: at - 150 }, 300) < 0.1, `${radius}`);
  }
});

test("two arcs, or an arc and a side, may meet in a cusp; a boundary that crosses itself is refused", () => {
  // A quarter of a circle less two half circles on its straight sides: they touch its ends from inside.
  const fan = (path: unknown[]): Obj => ({
    kind: "shade",
    frame: { square: 20 },
    points: [
      { name: "E", on: ["D", "C"] },
      { name: "F", on: ["A", "D"] },
      { name: "X", xy: [10, 10] },
    ],
    regions: [{ path }],
  });
  const blue = [
    "A",
    { arc: "D", to: "C", way: "clockwise" },
    { arc: "E", to: "X", way: "anticlockwise" },
    { arc: "F", to: "A", way: "anticlockwise" },
  ];
  assert.deepEqual(refuse(fan(blue)), []);
  // The same way round, begun at the other cusp.
  assert.deepEqual(refuse(fan(["C", ...blue.slice(2), blue[1]])), []);
  // A side that touches a circle where it begins.
  assert.deepEqual(refuse(fan(["A", "B", "C", { arc: "D", to: "A", way: "anticlockwise" }])), []);
  // Back along the same circle there is no cusp: the way runs over itself.
  refuses(
    fan(["A", { arc: "D", to: "C" }, { arc: "D", to: "A" }]),
    "regions[0].path: the boundary crosses or touches itself",
  );
  refuses(fan(["A", "C", "B", "D"]), "regions[0].path: the boundary crosses or touches itself");
});

test("a side's length stands outside it, and with no unit where that alone finds room", () => {
  const places = (scene: Obj) => {
    const { svg } = render(scene, noto, { sheet: "phone" });
    return new Map(
      [...svg.matchAll(/<text x="([\d.]+)" y="([\d.]+)"[^>]*>([^<]*)/g)].map((m) => [
        m[3]!,
        { x: Number(m[1]), y: Number(m[2]) },
      ]),
    );
  };
  const sheet = (path: string[], points: Obj[], lengths: Obj[]) => ({
    kind: "shade",
    frame: { rectangle: [25, 17] },
    sheet: true,
    points,
    regions: [{ path, color: "blue" }],
    lengths,
    unit: "cm",
  });
  const corners = [
    { name: "F", xy: [0, 4] },
    { name: "G", xy: [25, 4] },
    { name: "H", xy: [25, 17] },
    { name: "I", xy: [0, 17] },
  ];
  const pond = places(
    sheet(["F", "G", "H", "I"], corners, [
      { from: "F", to: "G", label: 25 },
      { from: "I", to: "F", label: 13 },
    ]),
  );
  assert.ok(pond.get("13 cm")!.x < pond.get("25 cm")!.x - 190, "left of the left side");
  assert.ok(pond.get("25 cm")!.y < pond.get("13 cm")!.y - 90, "above the upper side");
  // The number alone fits between two lines where the number with its unit does not.
  const narrow = places({
    kind: "shade",
    frame: { square: 20 },
    points: [
      { name: "K", on: ["A", "B"], at: "9/20" },
      { name: "L", on: ["D", "C"], at: "9/20" },
      { name: "M", on: ["A", "B"], at: "11/20" },
      { name: "N", on: ["D", "C"], at: "11/20" },
      { name: "P", on: ["A", "B"] },
      { name: "Q", on: ["D", "C"] },
      { name: "R", on: ["A", "B"], at: "7/20" },
      { name: "S", on: ["D", "C"], at: "7/20" },
      { name: "T", on: ["A", "B"], at: "13/20" },
      { name: "U", on: ["D", "C"], at: "13/20" },
    ],
    curves: ["KL", "MN", "RS", "TU"].map((ends) => ({ line: ends.split("") })),
    regions: [{ path: ["A", "B", "C", "D"] }],
    lengths: [
      { from: "K", to: "L", label: 20 },
      { from: "D", to: "C", label: 20 },
    ],
    unit: "cm",
  });
  assert.ok(narrow.has("20") && narrow.has("20 cm"));
});

test("a square carries its whole mesh of 5 by 5, and a figure on the corners of its cells", () => {
  const names = [..."EFGHIJKLMNPQRSTU"];
  const along = [1, 2, 3, 4].map((v) => 2 * v);
  const places = [
    ...along.map((v) => [v, 10]),
    ...along.map((v) => [10, v]),
    ...along.map((v) => [v, 0]),
    ...along.map((v) => [0, v]),
  ];
  const scene = square({
    frame: { square: 10 },
    letters: false,
    points: [...places.map((xy, k) => ({ name: names[k], xy })), { name: "V", xy: [4, 6] }],
    curves: [0, 1, 2, 3].flatMap((k) => [
      { line: [names[k], names[k + 8]], dashed: true },
      { line: [names[k + 4], names[k + 12]], dashed: true },
    ]),
    regions: [{ path: ["V", "B", "C"], label: "?" }],
  });
  assert.equal(drawn(paint(scene).svg, "curve"), 8);
});

test("a fraction of the length asked is told where nothing in the picture measures a part of it", () => {
  const mountain = (more: Obj = {}, curves: Obj[] = [{ line: ["A", "H"] }]) =>
    shade.describe(
      paint({
        kind: "shade",
        frame: { triangle: [24, 9], apex: "1/3" },
        points: [{ name: "H", on: ["C", "B"], at: "1/3" }],
        curves,
        regions: [{ path: ["A", "B", "C"], label: 108 }],
        lengths: [
          { from: "A", to: "H", label: 9 },
          { from: "C", to: "B", label: "?" },
        ],
        ...more,
      }).scene,
    );
  const told = /its top above the point a third of .* H is a third of the way from C to B\./;
  const hidden = /H lies on CB, nearer to C\./;
  assert.match(mountain(), told);
  // A part of the side with a number, a region up to the point, or a slanted line from it gives the side away.
  const part = { from: "C", to: "H", label: 8 };
  assert.match(mountain({ lengths: [part, { from: "C", to: "B", label: "?" }] }), hidden);
  assert.match(mountain({ regions: [{ path: ["A", "H", "C"], label: 36 }] }), hidden);
  const on = [
    { name: "H", on: ["C", "B"], at: "1/3" },
    { name: "K", on: ["A", "B"], at: "1/2" },
  ];
  assert.match(mountain({ points: on }, [{ line: ["A", "H"] }, { line: ["H", "K"] }]), hidden);
  assert.match(mountain({ points: on }, [{ line: ["A", "H"] }, { line: ["C", "K"] }]), told);
  assert.match(
    mountain({
      lengths: [
        { from: "A", to: "H", label: "?" },
        { from: "C", to: "B", label: 24 },
      ],
    }),
    hidden,
  );
});
