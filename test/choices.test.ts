import assert from "node:assert/strict";
import { test } from "node:test";
import { kinds } from "../src/kinds/index.ts";
import { drawPieces } from "../src/kinds/pieces.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { unitOf } from "../src/unit.ts";

const choices = kinds.find((k) => k.kind === "choices")!;

const strip = (k: number): Obj => ({
  kind: "commands",
  walker: "animal.cat",
  commands: Array(k).fill("right"),
});

const program = (commands: unknown[]): Obj => ({ kind: "commands", commands });

const piece = (cells: [number, number][]): Obj => ({
  kind: "pieces",
  pieces: [{ cells, color: "yellow" }],
});

/** problems lists what choices finds wrong with a scene. */
function problems(scene: Obj): string[] {
  const found: string[] = [];
  choices.check(scene, found);
  return found;
}

/** drawn checks a scene of choices, draws it and gives its markup and size. */
function drawn(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(problems(scene), []);
  const pen = new Pen();
  const size = choices.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** placed reads where each option's scene is put and at what scale, in order. */
function placed(svg: string): { x: number; y: number; scale: number }[] {
  return [
    ...svg.matchAll(/<g transform="translate\(([\d.-]+) ([\d.-]+)\)(?: scale\(([\d.]+)\))?">/g),
  ].map((m) => ({ x: Number(m[1]), y: Number(m[2]), scale: m[3] ? Number(m[3]) : 1 }));
}

/** letters reads where each option's letter stands, in order. */
function letters(svg: string): { x: number; y: number }[] {
  return [...svg.matchAll(/<text x="([\d.]+)" y="([\d.]+)"[^>]*>\([A-F]\)</g)].map((m) => ({
    x: Number(m[1]),
    y: Number(m[2]),
  }));
}

test("the scenes of one choice are drawn at one scale, so a short strip looks short", () => {
  const { svg, width } = drawn({ kind: "choices", options: [strip(2), strip(9), strip(5)] });
  const at = placed(svg);
  assert.equal(at.length, 3);
  assert.equal(new Set(at.map((p) => p.scale)).size, 1, "one scale");
  // Too long for a row of small cells: one strip a line, each from the same edge, the letter
  // on its left.
  assert.ok(at[0]!.scale >= 0.75);
  assert.equal(new Set(at.map((p) => p.x)).size, 1);
  assert.ok(at[0]!.y < at[1]!.y && at[1]!.y < at[2]!.y);
  for (const [i, l] of letters(svg).entries()) assert.ok(l.x < at[i]!.x);
  assert.ok(width <= 640, `${width} wide`);
});

test("strips of commands stand two to a row where that keeps their tiles whole", () => {
  const five = program(["up", "up", "right", "right", "right"]);
  const six = program(["up", "up", "up", "right", "right", "right"]);
  const { svg, width } = drawn({ kind: "choices", options: [five, five, five, five, six] });
  const at = placed(svg);
  assert.equal(new Set(at.map((p) => p.scale)).size, 1, "one scale");
  assert.ok(at[0]!.scale >= 0.9, `scale ${at[0]!.scale}`);
  // Two columns, three rows, the letter above each.
  assert.equal(new Set(at.map((p) => p.y)).size, 3);
  assert.equal(at[0]!.y, at[1]!.y);
  assert.ok(at[1]!.x > at[0]!.x);
  for (const [i, l] of letters(svg).entries()) assert.ok(l.y < at[i]!.y);
  assert.ok(width <= 640, `${width} wide`);
});

test("a repeat's count, asked or not, is never drawn smaller than the letters of the options", () => {
  const options = [
    program([{ repeat: { ask: true }, do: ["left", "up"] }]),
    program(["up", { repeat: 3, do: ["up", "left"] }]),
    program(["left", "left", "left", "up", "up", "up", "up"]),
    program(["up", { repeat: 2, do: ["left", "up"] }]),
    program(["up", { repeat: 3, do: ["left", "up"] }]),
  ];
  const { svg, width } = drawn({ kind: "choices", options });
  const at = placed(svg);
  // A count is the text of a strip that is neither an option's letter: every one, at the strip's
  // scale, as large as a letter. The scale is written to four places, so it may fall short of a
  // letter's 18 by that rounding.
  const counts = [...svg.matchAll(/<text [^>]*font-size="([\d.]+)"[^>]*>([^<(]+)</g)];
  assert.deepEqual(
    counts.map((m) => m[2]),
    ["?", "3", "2", "3"],
  );
  for (const m of counts)
    for (const p of at) assert.ok(Number(m[1]) * p.scale >= 18 - 0.01, `${m[2]} at ${p.scale}`);
  assert.equal(new Set(at.map((p) => p.x)).size, 1, "one a line");
  assert.ok(width <= 640, `${width} wide`);
});

test("things and small scenes keep one row of small cells", () => {
  const { svg, width, height } = drawn({
    kind: "choices",
    options: ["fruit.apple", { ball: "red" }, piece([[0, 0]])],
  });
  assert.equal(width, 12 * 2 + 3 * 160 - 10);
  assert.equal(height, 12 * 2 + 30 + 120);
  assert.deepEqual(
    placed(svg).map((p) => p.scale),
    [1],
  );
});

/** sidesOf gives the side of each square of the pieces a picture draws. */
const sidesOf = (svg: string) =>
  [...svg.matchAll(/<path class="square" d="M([\d.]+) [\d.]+L([\d.]+) /g)].map(
    (m) => Number(m[2]) - Number(m[1]),
  );

test("pieces at a unit stand in one row, at the unit or the largest smaller one that fits", () => {
  const options = [
    piece([
      [0, 0],
      [1, 0],
      [2, 0],
      [2, 1],
    ]),
    piece([
      [0, 1],
      [0, 2],
      [1, 0],
      [1, 1],
    ]),
    piece([
      [0, 0],
      [0, 1],
      [0, 2],
      [1, 1],
    ]),
  ];
  const { svg, width } = drawn({ kind: "choices", options, unit: 86 });
  assert.deepEqual(
    placed(svg).map((p) => p.scale),
    [1, 1, 1],
    "drawn at the unit, not scaled to it",
  );
  assert.equal(sidesOf(svg).length, 12);
  // Seven squares and two gaps in 616 px: 65 for a side, where the task's own square is 86.
  assert.deepEqual(new Set(sidesOf(svg)), new Set([65]));
  assert.equal(new Set(letters(svg).map((l) => l.y)).size, 1, "one row");
  assert.ok(width <= 640, `${width} wide`);
  const low = drawn({ kind: "choices", options, unit: 40 });
  assert.deepEqual(new Set(sidesOf(low.svg)), new Set([40]), "a row that fits keeps the unit");
});

test("pieces whose row would have squares too small to count stand in rows, at the unit", () => {
  const long = piece(Array.from({ length: 6 }, (_, i) => [0, i] as [number, number]));
  const { svg, width } = drawn({ kind: "choices", options: [long, long, long, long], unit: 40 });
  assert.deepEqual(new Set(sidesOf(svg)), new Set([40]));
  assert.ok(new Set(letters(svg).map((l) => l.y)).size > 1, "rows");
  assert.ok(width <= 640, `${width} wide`);
});

test("pieces too wide at their unit are all drawn at the unit that fits 640 px", () => {
  const short = piece([
    [0, 0],
    [0, 1],
  ]);
  // A board of twelve columns is 1080 px wide at a unit of 90.
  const board = { ...short, board: { rows: 2, cols: 12 } };
  // With five more pieces a row's squares would be too small to count, so there are rows.
  const options = [board, ...Array.from({ length: 5 }, () => short)];
  const { svg, width } = drawn({ kind: "choices", options, unit: 90 });
  assert.ok(width <= 640, `${width} wide`);
  const sides = new Set(sidesOf(svg));
  assert.equal(sides.size, 1, "one side for every piece");
  const [side] = sides;
  // A pixel more, and the board would not fit the 616 px between the picture's margins.
  assert.ok(side! < 90);
  assert.ok(drawPieces(board, new Pen(), side! + 1).width > 616, `side ${side}: smaller than fits`);
});

test("a unit is refused unless every option is pieces, and out of its range", () => {
  const two = [piece([[0, 0]]), piece([[0, 0]])];
  assert.deepEqual(problems({ kind: "choices", options: two, unit: 40 }), []);
  assert.deepEqual(problems({ kind: "choices", options: two, unit: 8 }), [
    "unit: must be the side of a square in pixels, 12 to 90",
  ]);
  assert.deepEqual(problems({ kind: "choices", options: two, unit: "big" }), [
    "unit: must be the side of a square in pixels, 12 to 90",
  ]);
  assert.deepEqual(problems({ kind: "choices", options: [two[0]!, "fruit.apple"], unit: 40 }), [
    "unit: only options that are all scenes of pieces take a unit",
  ]);
  assert.deepEqual(problems({ kind: "choices", options: [two[0]!, strip(2)], unit: 40 }), [
    "unit: only options that are all scenes of pieces take a unit",
  ]);
});

test("unitOf gives the side of a square of a picture of square tiles or of a board", () => {
  const wall = (columns: number, layout = "grid") => ({
    kind: "tiles",
    shape: "square",
    layout,
    ...(layout === "grid" ? { columns } : {}),
    tiles: Array.from({ length: columns }, () => ({ fill: "blue" })),
  });
  assert.equal(unitOf(wall(3)), 86);
  assert.equal(unitOf(wall(4, "row")), 90);
  assert.equal(unitOf(wall(8, "row")), 75);
  assert.equal(unitOf({ ...piece([[0, 0]]), board: { rows: 2, cols: 2 } }), 36);
  assert.equal(unitOf(piece([[0, 0]])), undefined);
  assert.equal(unitOf({ ...wall(3), shape: "hexagon" }), undefined);
  assert.equal(unitOf({ kind: "tiles" }), undefined);
  assert.equal(unitOf(strip(2)), undefined);
  assert.equal(unitOf("tiles"), undefined);
});
