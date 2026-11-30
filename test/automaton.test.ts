import assert from "node:assert/strict";
import { test } from "node:test";
import { automaton, generation, step } from "../src/kinds/automaton.ts";
import { filledIn, keyOf, runsOf, sameState, stateOf } from "../src/kinds/automaton-parts.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { examples } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  automaton.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = automaton.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** drawn counts the elements of a class: the card, cells filled and empty, arrows, generations. */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;

const gallery = examples("automaton") as Obj[];

/** A row of five, a cell filled when exactly one cell beside it was, two generations and a "?". */
const row: Obj = {
  kind: "automaton",
  start: ["..#.."],
  rule: { row: ["#..", "..#"] },
  show: 2,
  ask: 4,
};

/** A grid of three by three where a cell fills from one filled side, and a filled one stays alone. */
const grid: Obj = {
  kind: "automaton",
  start: ["...", ".#.", "..."],
  rule: { near: "sides", born: [1], stays: [0] },
};

type Draft = { start: string[]; [member: string]: unknown };

function variant(change: (s: Draft) => void, from: Obj = row): Obj {
  const s = structuredClone(from) as Draft;
  change(s);
  return s;
}

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  assert.ok(gallery.length >= 9);
  for (const [i, scene] of gallery.entries()) {
    const a = paint(scene);
    assert.ok(a.width <= 640, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(scene)).svg, `example ${i}`);
  }
});

test("the card, every cell of every generation drawn, and the question mark", () => {
  const a = paint(row).svg;
  assert.equal(drawn(a, "card"), 1);
  // The card: two neighbourhoods of three cells, each one filled, a filled cell below each, and
  // the empty cell of every other one; then two generations of five cells, two of them filled.
  assert.equal(drawn(a, "filled"), 2 + 2 + 1 + 2);
  assert.equal(drawn(a, "empty"), 4 + 1 + 4 + 3);
  assert.equal(drawn(a, "generation"), 2);
  assert.equal(drawn(a, "asked"), 1);
  for (const k of ["0", "1", "4"]) assert.ok(a.includes(`>${k}</text>`));
  const b = paint(grid).svg;
  // A tile for one filled side and one for a filled cell with none, each a cross of five and a
  // filled cell after it, two filled in all; the other tile; and the cell filled in generation 0.
  assert.equal(drawn(b, "arrow"), 3);
  assert.equal(drawn(b, "filled"), 2 + 2 + 1);
  assert.ok(b.includes(">1 filled</text>") && b.includes(">0 filled</text>"));
  // With no rule, the cells alone.
  const plain = paint({ kind: "automaton", start: ["#.#", ".#."] }).svg;
  assert.equal(drawn(plain, "card"), 0);
  assert.equal(drawn(plain, "filled"), 3);
  const spread = paint(gallery[2]!).svg;
  assert.ok(spread.includes(">1 or more</text>") && spread.includes(">always</text>"));
  assert.ok(paint(gallery[3]!).svg.includes(">2 or 3</text>"));
  // A ring's first row has an arc over it that joins its ends, and a row with no ring none.
  const round = paint(gallery[1]!);
  assert.equal(drawn(round.svg, "ring"), 1);
  assert.ok(round.svg.includes(">next to each other</text>"));
  assert.equal(drawn(paint(gallery[0]!).svg, "ring"), 0);
  const short = paint({ kind: "automaton", start: ["#.."], ring: true });
  assert.ok(short.width >= 40 + 96 / 2 + 60, `${short.width} wide`);
  const wide = paint({ ...grid, start: Array(8).fill("........"), show: 4, ask: 9 });
  assert.ok(wide.width <= 640);
});

test("a step changes every cell at once, by its neighbourhood or by counting", () => {
  const s = stateOf(["..#.."]);
  assert.equal(keyOf(step(s, { row: ["#..", "..#"] })), ".#.#.");
  assert.equal(keyOf(generation(s, { row: ["#..", "..#"] }, 2)), "#...#");
  // Beyond the edge is empty, but round a ring the ends are next to each other.
  const shift = { row: ["#..", "#.#", "##.", "###"] };
  assert.equal(keyOf(step(stateOf(["...#"]), shift)), "....");
  assert.equal(keyOf(step(stateOf(["...#"]), shift, true)), "#...");
  const life = { near: "around" as const, born: [3], stays: [2, 3] };
  const blinker = stateOf([".....", "..#..", "..#..", "..#..", "....."]);
  assert.equal(keyOf(step(blinker, life)), "...../...../.###./...../.....");
  assert.ok(sameState(generation(blinker, life, 2), blinker));
  assert.equal(
    keyOf(step(stateOf(["#..", "..."]), { near: "sides", born: [1], stays: [1] })),
    ".#./#..",
  );
  assert.equal(keyOf(step(stateOf([".#."]), { near: "row", born: [1], stays: [] })), "#.#");
  assert.equal(filledIn(stateOf(["#.#", "##."])), 4);
  assert.ok(!sameState(stateOf(["#."]), stateOf([".#"])));
  assert.deepEqual(runsOf([3, 0, 1, 4, 6]), [
    [0, 1],
    [3, 4],
    [6, 6],
  ]);
});

test("the words say the cells, the rule, the edge, each generation drawn and the one asked", () => {
  assert.equal(
    automaton.describe(row),
    "A row of 5 cells, counted from the left; a filled cell is blue. The rule card: a cell is filled in the next generation when it and the cells beside it were, from left to right, filled, empty and empty; or empty, empty and filled; any other cell is empty. Beyond the edge every cell counts as empty. Generation 0: filled cell 3. Generation 1: filled cells 2 and 4. Generation 4 is a question mark.",
  );
  assert.equal(
    automaton.describe(grid),
    "A grid of 3 rows and 3 columns, rows counted from the top and columns from the left; a filled cell is blue. The rule card counts the four cells that share a side with it: a cell is filled in the next generation when it is empty and 1 of them is filled, or when it is filled and none of them is; any other cell is empty. Beyond the edge every cell counts as empty. Generation 0: filled in row 2, column 2.",
  );
  assert.ok(
    automaton
      .describe(gallery[1]!)
      .includes("The row is a ring: its first and last cells are next to each other."),
  );
  assert.ok(
    automaton
      .describe(gallery[2]!)
      .includes(
        "when it is empty and 1 or more of them are filled, or when it is filled and any number of them are",
      ),
  );
  assert.ok(automaton.describe(gallery[5]!).includes("a filled cell is red"));
  assert.ok(
    automaton
      .describe({
        ...row,
        rule: { near: "row", born: [0], stays: [0, 1] },
        show: 3,
        ask: undefined,
      })
      .includes(
        "when it is empty and none of them is filled, or when it is filled and 1 or fewer of them are",
      ),
  );
  assert.ok(
    automaton
      .describe({ ...grid, rule: { near: "around", born: [2, 3, 4], stays: [1, 5] } })
      .includes(
        "when it is empty and 2 to 4 of them are filled, or when it is filled and 1 or 5 of them are",
      ),
  );
  assert.ok(
    automaton
      .describe({ kind: "automaton", start: ["..."] })
      .endsWith("Generation 0: every cell empty."),
  );
  assert.ok(
    automaton
      .describe({ kind: "automaton", start: ["..", ".."] })
      .endsWith("Generation 0: every cell empty."),
  );
  // The words of the generation asked never come: only that it is a question mark.
  assert.ok(!automaton.describe(gallery[0]!).includes("Generation 6:"));
});

test("every limit refuses with its path", () => {
  const cases: [Obj, string][] = [
    [variant((s) => Object.assign(s, { size: 1 })), "scene.size: not a member of this kind"],
    [variant((s) => Object.assign(s, { start: "..#" })), "start: must be a list"],
    [
      variant((s) => Object.assign(s, { start: Array(9).fill("...") })),
      "start: must hold at most 8",
    ],
    [
      variant((s) => Object.assign(s, { start: ["..x.."] })),
      'start[0]: must be a row of cells, "#" filled and "." empty, as "..##."',
    ],
    [
      variant((s) => Object.assign(s, { start: [".#"] })),
      "start[0]: a row holds from 3 to 15 cells",
    ],
    [
      variant((s) => Object.assign(s, { start: [".".repeat(16)] })),
      "start[0]: a row holds from 3 to 15 cells",
    ],
    [
      variant((s) => Object.assign(s, { start: [".".repeat(9), ".".repeat(9)] }), grid),
      "start[0]: a row of a grid holds from 2 to 8 cells",
    ],
    [
      variant((s) => Object.assign(s, { start: ["...", "..", "..."] }), grid),
      "start[1]: holds 2 cells, and start[0] 3; a grid's rows are as long",
    ],
    [variant((s) => Object.assign(s, { color: "teal" })), "color: must be a colour"],
    [variant((s) => Object.assign(s, { color: "white" })), "color: a filled cell is not white"],
    [variant((s) => Object.assign(s, { ring: 1 })), "ring: must be true, or left out"],
    [variant((s) => Object.assign(s, { ring: true }), grid), "ring: only a single row is a ring"],
    [
      variant((s) => Object.assign(s, { rule: 3 })),
      'rule: must be a rule, as {"row": ["#..", ".#."]} or {"near": "sides", "born": [1], "stays": [0, 1]}',
    ],
    [
      variant((s) => Object.assign(s, { rule: { row: ["#.."], near: "row" } })),
      "rule.near: not a member of a rule of a row",
    ],
    [
      variant((s) => Object.assign(s, { rule: { row: ["#.."] } }), grid),
      "rule.row: a rule of a row is for a single row; a grid counts",
    ],
    [
      variant((s) => Object.assign(s, { rule: { row: ["#."] } })),
      'rule.row[0]: must be three cells, left, self and right, as "#.#"',
    ],
    [
      variant((s) => Object.assign(s, { rule: { row: ["#..", "#.."] } })),
      "rule.row[1]: #.. is there already",
    ],
    [
      variant((s) =>
        Object.assign(s, {
          rule: { row: ["...", "..#", ".#.", ".##", "#..", "#.#", "##.", "###"] },
        }),
      ),
      "rule.row: must hold at most 7",
    ],
    [
      variant((s) => Object.assign(s, { rule: { near: "corners", born: [1], stays: [] } })),
      "rule.near: must be one of row, sides, around",
    ],
    [
      variant((s) => Object.assign(s, { rule: { near: "row", born: [1], stays: [] } }), grid),
      'rule.near: "row" counts the two cells beside one in a single row',
    ],
    [
      variant((s) => Object.assign(s, { rule: { near: "sides", born: [1], stays: [] } })),
      'rule.near: a single row counts its "row" neighbours',
    ],
    [
      variant((s) => Object.assign(s, { rule: { near: "sides", born: [5], stays: [] } }), grid),
      "rule.born[0]: must be from 0 to 4",
    ],
    [
      variant((s) => Object.assign(s, { rule: { near: "sides", born: [1, 1], stays: [] } }), grid),
      "rule.born[1]: 1 is there already",
    ],
    [
      variant(
        (s) => Object.assign(s, { rule: { near: "sides", born: [1], stays: [], size: 2 } }),
        grid,
      ),
      "rule.size: not a member of a rule by counting",
    ],
    [
      variant((s) => Object.assign(s, { rule: { near: "sides", born: [], stays: [] } }), grid),
      "rule: a cell is never filled; give born or stays a count",
    ],
    [
      variant(
        (s) => Object.assign(s, { rule: { near: "around", born: [1, 3, 5], stays: [0, 2] } }),
        grid,
      ),
      "rule: 5 tiles of counts that follow on; at most 4, so that the card stays readable",
    ],
    [variant((s) => Object.assign(s, { show: 9 })), "show: must be from 1 to 8"],
    [variant((s) => Object.assign(s, { show: 5 }), grid), "show: must be from 1 to 4"],
    [variant((s) => Object.assign(s, { ask: 1 })), "ask: must be from 2 to 99"],
    [variant((s) => Object.assign(s, { ask: 100 })), "ask: must be from 2 to 99"],
    [
      variant((s) => Object.assign(s, { rule: undefined })),
      "rule: generations after 0 need the rule that makes them",
    ],
  ];
  for (const [scene, problem] of cases) {
    const problems = refuse(JSON.parse(JSON.stringify(scene)));
    assert.ok(
      problems.some((p) => p.startsWith(problem)),
      `expected "${problem}", got ${JSON.stringify(problems)}`,
    );
  }
});
