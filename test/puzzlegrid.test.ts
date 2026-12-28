import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/index.ts";
import {
  latinOf,
  marksOf,
  type PuzzlegridScene,
  puzzlegrid,
  tourOf,
} from "../src/kinds/puzzlegrid.ts";
import {
  budget,
  type MarksPuzzle,
  searchLatin,
  searchMarks,
  searchTour,
  seenOf,
} from "../src/kinds/puzzlegrid-parts.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { drawnWords, examples, latin as latinWords, uses } from "./uses.ts";

const gallery = examples("puzzlegrid") as Obj[];

function checked(scene: Obj): string[] {
  const problems: string[] = [];
  puzzlegrid.check(scene, problems);
  return problems;
}

function drawn(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(checked(scene), []);
  const pen = new Pen();
  const size = puzzlegrid.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

const parts = (svg: string, name: string) => svg.split(`class="${name}"`).length - 1;
const texts = (svg: string, words: string) => svg.split(`>${words}</text>`).length - 1;
const grid = (rows: number, cols: number) =>
  Array.from({ length: rows }, () => Array.from({ length: cols }, () => ""));
const latin = (more: Obj = {}): Obj => ({
  kind: "puzzlegrid",
  rule: "latin",
  cells: grid(3, 3),
  ...more,
});

test("every place, cage, sign, thing and number outside is drawn once", () => {
  const holes = drawn(gallery[18]!).svg;
  assert.equal(parts(holes, "place"), 32);
  assert.equal(parts(holes, "none"), 4);
  assert.equal(texts(holes, "12"), 1);
  assert.equal(texts(holes, "?"), 1);
  const cages = drawn(gallery[9]!).svg;
  assert.equal(parts(cages, "cage"), 12);
  assert.equal(parts(cages, "place"), 25);
  assert.equal(texts(cages, "9"), 3);
  const signs = drawn(gallery[15]!).svg;
  assert.equal(parts(signs, "sign"), 18);
  const animals = drawn(gallery[1]!).svg;
  assert.equal(uses(animals, "1f408"), 2);
  assert.equal(animals.split('href="#e').length - 1, 7);
  const towers = drawn(gallery[6]!);
  // 2, 3, 1, 2 above; 3 below; 2, 1, 2, 2 on the left; 4 on the right.
  assert.equal(texts(towers.svg, "2"), 5);
  assert.equal(texts(towers.svg, "3"), 2);
  assert.equal(texts(towers.svg, "1"), 2);
  assert.equal(texts(towers.svg, "4"), 1);
  const stars = drawn({
    kind: "puzzlegrid",
    rule: "marks",
    mark: "nature.star",
    cells: [
      ["1", { mark: true }, ""],
      ["", "", { mark: true }],
    ],
    rowCounts: [1, 1],
  }).svg;
  assert.equal(uses(stars, "2b50"), 2);
  assert.match(stars, /class="place"[^>]*fill="#eef1f6"/);
  const balls = drawn({
    kind: "puzzlegrid",
    rule: "marks",
    cells: [[{ mark: true }, "", ""], grid(1, 3)[0]!],
    noTouch: true,
  });
  assert.equal(uses(balls.svg, "2b50"), 0);
  assert.ok(balls.width <= 640 && balls.height < 200);
  const wide = drawn({ kind: "puzzlegrid", rule: "tour", cells: grid(2, 8) });
  assert.ok(wide.width <= 640, String(wide.width));
});

test("each limit is refused with its path", () => {
  const cases: [Obj, string[]][] = [
    [{ kind: "puzzlegrid" }, ["rule: must be one of latin, marks, tour, match"]],
    [
      { kind: "puzzlegrid", rule: "latin", cells: [["1"]], size: 3 },
      [
        "scene.size: not a member of this kind",
        "cells: must hold at least 2",
        "cells[0]: must hold at least 2",
      ],
    ],
    [latin({ cells: grid(2, 2) }), ["cells: a latin grid has 3 rows or more"]],
    [
      latin({ cells: grid(2, 3) }),
      ["cells: a latin grid is square, 2 by 2", "cells: a latin grid has 3 rows or more"],
    ],
    [
      latin({ cells: grid(2, 9) }),
      ["cells[0]: must hold at most 8", "cells[1]: must hold at most 8"],
    ],
    [
      latin({
        cells: [
          ["", "", ""],
          ["", ""],
          ["", "", ""],
        ],
      }),
      ["cells[1]: must hold 3 places, as cells[0] does"],
    ],
    [
      latin({
        cells: [
          ["123", "?", ""],
          [5, {}, { text: "1", ask: true }],
          [{ ask: 1 }, { mark: 2 }, { colour: 1 }],
        ],
      }),
      [
        "cells[0][0]: at most 2 characters",
        'cells[0][1]: write {"ask": true} for the place the question asks',
        "cells[1][0]: must be a text, null for no place, or an object with text, thing, mark, ask, tick or cross",
        "cells[1][1]: holds one of text, thing, mark, ask, tick and cross",
        "cells[1][2]: holds one of text, thing, mark, ask, tick and cross",
        "cells[2][0].ask: must be true",
        "cells[2][1].mark: must be true",
        "cells[2][2].colour: not a member of this kind",
        "cells[2][2]: holds one of text, thing, mark, ask, tick and cross",
      ],
    ],
    [
      latin({
        cells: [
          ["1", "1", "4"],
          [null, { mark: true }, "A"],
          ["", "", ""],
        ],
      }),
      [
        "cells[0][2]: is none of the symbols",
        "cells[1][0]: a latin grid has every place",
        "cells[1][1]: only a grid of rule marks holds marks",
        "cells[1][2]: is none of the symbols",
      ],
    ],
    [
      latin({
        cells: [
          ["1", "1", ""],
          ["", "", ""],
          ["3", "", "3"],
        ],
      }),
      ['cells[0][1]: "1" stands in row 1 twice', 'cells[2][2]: "3" stands in row 3 twice'],
    ],
    [
      latin({
        cells: [
          ["", { thing: "animal.cat" }, ""],
          [{ thing: "animal.cat" }, "", ""],
          ["", "", ""],
        ],
        symbols: ["animal.cat", "animal.dog", "animal.cow"],
        regions: ["AAB", "ABB", "CCC"],
      }),
      ['cells[1][0]: a cat stands in the region "A" twice'],
    ],
    [
      latin({ mark: "nature.star", moves: "king", noTouch: true }),
      [
        "mark: only a grid of rule marks has mark",
        "noTouch: only a grid of rule marks has noTouch",
        "moves: only a grid of rule tour has moves",
      ],
    ],
    [
      latin({ regions: ["AAB", "ABB", "CC"] }),
      ["regions[2]: must be a text of 3 letters, one for each place of row 3"],
    ],
    [
      latin({ regions: ["AAA", "BBB", "CCD"] }),
      [
        "regions: name 3 regions, one for each symbol; they name 4",
        'regions: the region "C" has 2 places, and each has 3',
        'regions: the region "D" has 1 place, and each has 3',
      ],
    ],
    [
      latin({ regions: ["ABA", "BAB", "CCC"] }),
      [
        'regions: the region "A" is in more than one piece',
        'regions: the region "B" is in more than one piece',
      ],
    ],
    [
      latin({ symbols: ["A", "A", ""] }),
      [
        "symbols[1]: is the same as symbols[0]",
        "symbols[2]: must be a text of 1 or 2 characters, or a thing",
      ],
    ],
    [latin({ symbols: ["A", "B"] }), ["symbols: must hold at least 3"]],
    [
      latin({ symbols: ["A", "B", { weight: "1 kg" }] }),
      ["symbols[2]: a symbol is a text, an object, a shape or a ball"],
    ],
    [
      latin({ symbols: ["A", "B", "thing.nope"] }),
      ["symbols[2]: must be a text of 1 or 2 characters, or a thing"],
    ],
    [
      latin({
        symbols: ["A", "B", "C"],
        cages: [{ cells: [[1, 1]], sum: 1 }],
        signs: [],
        seen: { top: [1, 1, 1] },
      }),
      [
        "cages: needs symbols that are whole numbers, as the digits 1 to 3",
        "signs: needs symbols that are whole numbers, as the digits 1 to 3",
        "seen: needs symbols that are whole numbers, as the digits 1 to 3",
      ],
    ],
    [
      latin({
        cells: [
          ["1", "2", ""],
          ["", "", ""],
          ["", "", ""],
        ],
        cages: [
          {
            cells: [
              [1, 1],
              [1, 2],
            ],
            sum: 2,
          },
          {
            cells: [
              [1, 2],
              [3, 3],
              [4, 1],
            ],
            sum: 100,
          },
          {
            cells: [
              [2, 1],
              [2, 1],
            ],
            sum: 3,
          },
          {
            cells: [
              [3, 1],
              [3, 2],
              [2, 3],
            ],
            sum: 3,
          },
          { cells: "x" },
          { cells: [[1, 3]], sum: 2, colour: 1 },
          7,
          { cells: [[3, 3], 4], sum: 2 },
        ],
      }),
      [
        "cages[1].cells[0]: row 1, column 2 is in cages[0]",
        "cages[1].cells[2][0]: must be from 1 to 3",
        "cages[1].sum: must be from 1 to 99",
        "cages[2].cells[1]: row 2, column 1 is in this cage already",
        "cages[3].cells: a cage's places join by their sides",
        "cages[4].cells: must be a list",
        "cages[4].sum: must be a whole number",
        "cages[5].colour: not a member of this kind",
        "cages[6]: must be a cage with cells and sum",
        "cages[7].cells[0]: row 3, column 3 is in cages[1]",
        "cages[7].cells[1]: must be [row, column], counted from 1 at the top left",
      ],
    ],
    [
      latin({
        cages: [
          {
            cells: [
              [1, 1],
              [1, 2],
            ],
            sum: 7,
          },
        ],
      }),
      ["cages[0].sum: 2 places hold from 2 to 6"],
    ],
    [
      latin({
        cells: [
          ["1", "3", ""],
          ["", "", ""],
          ["", "", ""],
        ],
        cages: [
          {
            cells: [
              [1, 1],
              [1, 2],
            ],
            sum: 5,
          },
        ],
      }),
      ["cages[0].sum: the digits given in the cage already make it 4"],
    ],
    [
      latin({
        cells: [
          ["3", "", ""],
          ["", "", ""],
          ["", "", ""],
        ],
        cages: [
          {
            cells: [
              [1, 1],
              [1, 2],
              [1, 3],
            ],
            sum: 4,
          },
        ],
      }),
      ["cages[0].sum: the digits given in the cage already make it more than 4"],
    ],
    [
      latin({
        cells: [
          ["1", "2", ""],
          ["", "", ""],
          ["", "", ""],
        ],
        signs: [
          {
            cells: [
              [1, 1],
              [1, 2],
            ],
            sign: ">",
          },
          {
            cells: [
              [1, 1],
              [2, 2],
            ],
            sign: "<",
          },
          {
            cells: [
              [1, 2],
              [1, 1],
            ],
            sign: "<",
          },
          { cells: [[2, 1]], sign: "=" },
          7,
        ],
      }),
      [
        "signs[1].cells: a sign stands between two places beside each other",
        "signs[2].cells: another sign stands between these places",
        "signs[3].sign: must be one of <, >",
        "signs[3].cells: must hold at least 2",
        "signs[4]: must be a sign with cells and sign",
      ],
    ],
    [
      latin({
        cells: [
          ["1", "2", ""],
          ["", "", ""],
          ["", "", ""],
        ],
        signs: [
          {
            cells: [
              [1, 1],
              [1, 2],
            ],
            sign: ">",
          },
        ],
      }),
      ["signs[0]: the digits given break the sign"],
    ],
    [
      latin({ seen: { top: [1, 2], left: [0, null, 4], up: [1] } }),
      [
        "seen.up: not a member of seen",
        "seen.top: must hold at least 3",
        "seen.left[0]: must be from 1 to 3",
        "seen.left[2]: must be from 1 to 3",
      ],
    ],
    [latin({ seen: {} }), ["seen: give top, bottom, left or right"]],
    [latin({ seen: 3 }), ["seen: must be an object with top, bottom, left or right"]],
    [
      { kind: "puzzlegrid", rule: "marks", cells: grid(2, 2) },
      ["rule: a grid of marks needs counts in places, rowCounts, colCounts, a window or noTouch"],
    ],
    [
      { kind: "puzzlegrid", rule: "marks", cells: grid(2, 2), mark: { ask: true }, noTouch: true },
      ["mark: a mark is a thing that can be seen, not ask or empty"],
    ],
    [
      {
        kind: "puzzlegrid",
        rule: "marks",
        cells: [
          ["9", "x", ""],
          ["4", { thing: "animal.cat" }, ""],
          ["", { mark: true }, "1"],
        ],
      },
      [
        "cells[0][0]: a number in a grid of marks counts the places round it, 0 to 8",
        "cells[0][1]: a number in a grid of marks counts the places round it, 0 to 8",
        "cells[1][0]: counts 4, and only 2 places round it can hold a mark",
        "cells[1][1]: a grid of marks holds counts and marks, not things",
      ],
    ],
    [
      {
        kind: "puzzlegrid",
        rule: "marks",
        cells: [
          ["2", { mark: true }, { mark: true }],
          [{ mark: true }, { mark: true }, ""],
        ],
      },
      ["cells[0][0]: counts 2, and 3 marks round it are given"],
    ],
    [
      {
        kind: "puzzlegrid",
        rule: "marks",
        cells: [
          ["", "1", ""],
          ["", "", ""],
        ],
        rowCounts: [3, null],
      },
      ["cells: a count asks for more marks than its places can hold"],
    ],
    [
      {
        kind: "puzzlegrid",
        rule: "marks",
        cells: [
          [{ mark: true }, { mark: true }, ""],
          ["", "", ""],
        ],
        window: { rows: 1, cols: 3, marks: 1, most: true },
      },
      ["cells: the marks given are more than a count, a window or noTouch allows"],
    ],
    [
      {
        kind: "puzzlegrid",
        rule: "marks",
        cells: grid(2, 3),
        rowCounts: [1, 4],
        colCounts: [1, 2],
        window: { rows: 1, cols: 1, marks: 2, most: "yes", shape: 1 },
        noTouch: "no",
      },
      [
        "rowCounts[1]: must be from 0 to 3",
        "colCounts: must hold at least 3",
        "window.shape: not a member of a window",
        "window.marks: must be from 0 to 1",
        "window.most: must be true or false",
        "window: a window holds two places or more",
        "noTouch: must be true or false",
      ],
    ],
    [
      { kind: "puzzlegrid", rule: "marks", cells: grid(2, 3), window: 3 },
      ["window: must be an object with rows, cols and marks"],
    ],
    [
      {
        kind: "puzzlegrid",
        rule: "tour",
        cells: [
          ["1", null],
          [null, ""],
        ],
      },
      ["cells: a tour visits 4 places or more"],
    ],
    [
      {
        kind: "puzzlegrid",
        rule: "tour",
        cells: [
          ["1", "", ""],
          ["0", "1", { mark: true }],
          ["a", { thing: "animal.cat" }, "12"],
        ],
        moves: "rook",
      },
      [
        "moves: must be one of side, king",
        "cells[1][0]: a tour numbers its 9 places from 1 to 9",
        "cells[1][1]: 1 stands in cells[0][0] too",
        "cells[1][2]: a tour holds numbers, not marks",
        "cells[2][0]: a tour numbers its 9 places from 1 to 9",
        "cells[2][1]: a tour holds numbers, not things",
        "cells[2][2]: a tour numbers its 9 places from 1 to 9",
      ],
    ],
    [
      {
        kind: "puzzlegrid",
        rule: "tour",
        cells: [
          ["1", "", "9"],
          ["", "", ""],
          ["", "", "3"],
        ],
      },
      ["cells[2][2]: 3 stands 4 steps from 1, more than 2"],
    ],
  ];
  for (const [scene, problems] of cases)
    assert.deepEqual(checked(scene), problems, JSON.stringify(scene));
  // A king steps across a corner, so 3 stands near enough 1.
  assert.deepEqual(
    checked({
      kind: "puzzlegrid",
      rule: "tour",
      moves: "king",
      cells: [
        ["1", "", "9"],
        ["", "", ""],
        ["", "", "3"],
      ],
    }),
    [],
  );
});

test("the words name every place, region, cage, sign and number outside", () => {
  assert.equal(
    puzzlegrid.describe(gallery[4]!),
    "A puzzle grid of 4 rows and 4 columns. Places are (row, column), counted from 1 at the top left. Row 1 from the left: empty, empty, empty, 3. Row 2 from the left: ?, empty, empty, empty. Row 3 from the left: 4, empty, empty, empty. Row 4 from the left: empty, empty, 2, empty. Signs between places beside each other, the point at the smaller: (1, 1) < (1, 2); (2, 3) > (2, 4); (3, 1) > (4, 1); (2, 2) < (3, 2); (3, 3) > (3, 4); (1, 3) < (2, 3).",
  );
  assert.match(
    puzzlegrid.describe(gallery[2]!),
    /Row 4 from the left: empty, \?, a blue square, empty\. Thick lines divide the grid into 4 regions: rows 1 to 2 and columns 1 to 2; rows 1 to 2 and columns 3 to 4; rows 3 to 4 and columns 1 to 2; rows 3 to 4 and columns 3 to 4\.$/,
  );
  assert.match(
    puzzlegrid.describe(gallery[5]!),
    /4 regions: \(1, 1\), \(1, 2\), \(1, 3\) and \(2, 2\); \(1, 4\), \(2, 3\), \(2, 4\) and \(3, 4\);/,
  );
  assert.match(
    puzzlegrid.describe(gallery[6]!),
    /Numbers outside the grid: above the columns, from the left, 2, 3, 1, 2; below the columns, from the left, none, none, 3, none; on the left of the rows, from the top, 2, 1, 2, 2; on the right of the rows, from the top, none, 4, none, none\.$/,
  );
  assert.match(puzzlegrid.describe(gallery[7]!), /The places with a number have a grey ground\.$/);
  assert.match(
    puzzlegrid.describe(gallery[16]!),
    /Every place is empty\. 8 dashed cages, each with its sum in its top left corner: 4 round row 1 and columns 1 to 2; .*7 round \(2, 4\), \(2, 5\) and \(3, 5\);/,
  );
  assert.match(
    puzzlegrid.describe(gallery[17]!),
    /On the right of the rows, from the top: 2, 0, 2, 1, 1\. Below the columns, from the left: 1, 2, 1, 0, 2\.$/,
  );
  assert.match(
    puzzlegrid.describe(gallery[18]!),
    /Row 2 from the left: empty, no place, 12, empty, no place, empty\..* Each square marked no place is grey: it is not a place of the grid\.$/,
  );
  assert.match(
    puzzlegrid.describe(latin({ cages: [{ cells: [[2, 2]], sum: 3 }] })),
    /A dashed cage, its sum in its top left corner: 3 round \(2, 2\)\.$/,
  );
  assert.match(
    puzzlegrid.describe({
      kind: "puzzlegrid",
      rule: "marks",
      cells: [
        ["1", { mark: true }, ""],
        ["", "", { ask: true }],
      ],
      noTouch: true,
    }),
    /Row 1 from the left: 1, a black ball, empty\. Row 2 from the left: empty, empty, \?\./,
  );
  assert.match(
    puzzlegrid.describe({
      kind: "puzzlegrid",
      rule: "marks",
      mark: "nature.star",
      cells: [
        [{ mark: true }, "", ""],
        ["", "", ""],
      ],
      noTouch: true,
    }),
    /Row 1 from the left: a star, empty, empty\./,
  );
});

test("the searches fill a grid every way its rule allows, and stop where they must", () => {
  assert.equal(seenOf([2, 1, 4, 3]), 2);
  assert.equal(seenOf([]), 0);
  // A 3 by 3 Latin square with A in its corner has 4 fillings; a visitor may stop the search.
  const corner = latinOf(
    latin({
      cells: [
        ["1", "", ""],
        ["", "", ""],
        ["", "", ""],
      ],
    }) as unknown as PuzzlegridScene,
  );
  let k = 0;
  assert.equal(
    searchLatin(corner, () => ++k > 0),
    true,
  );
  assert.equal(k, 4);
  assert.equal(
    searchLatin(corner, () => false),
    false,
  );
  // Givens that break a cage, a sign or a view leave no filling at all.
  for (const more of [
    {
      cages: [
        {
          cells: [
            [1, 1],
            [1, 2],
          ],
          sum: 3,
        },
      ],
      cells: [
        ["1", "1", ""],
        ["", "", ""],
        ["", "", ""],
      ],
    },
    {
      signs: [
        {
          cells: [
            [1, 1],
            [1, 2],
          ],
          sign: ">",
        },
      ],
      cells: [
        ["1", "", ""],
        ["", "", ""],
        ["", "", ""],
      ],
    },
    {
      seen: { left: [3, null, null] },
      cells: [
        ["2", "", ""],
        ["", "", ""],
        ["", "", ""],
      ],
    },
  ]) {
    let found = 0;
    const p = latinOf(latin(more) as unknown as PuzzlegridScene);
    assert.equal(
      searchLatin(p, () => ++found > 0),
      true,
    );
    assert.equal(found, 0, JSON.stringify(more));
  }
  // An empty square of 8 has far more fillings than the budget lets the search try.
  const big = latinOf(latin({ cells: grid(8, 8) }) as unknown as PuzzlegridScene);
  assert.equal(
    searchLatin(big, () => true),
    false,
  );
  // Marks: the most and the fewest, and a search the budget stops.
  const free = (size: number): MarksPuzzle => ({
    size,
    fixed: Array.from({ length: size }, () => undefined),
    groups: [{ cells: [0, 1], least: 1, most: 1 }],
  });
  const counts: number[] = [];
  assert.equal(
    searchMarks(free(4), (m) => counts.push(m.filter((v) => v).length) > 0, "most"),
    true,
  );
  assert.deepEqual(counts, [3]);
  counts.length = 0;
  assert.equal(
    searchMarks(free(4), (m) => counts.push(m.filter((v) => v).length) > 0, "fewest"),
    true,
  );
  assert.deepEqual(counts, [1]);
  assert.equal(
    searchMarks(free(30), () => true),
    false,
  );
  assert.ok(budget < 2 ** 29);
  // A mark given beyond a group's most leaves no filling.
  let none = 0;
  assert.equal(
    searchMarks(
      { size: 2, fixed: [true, true], groups: [{ cells: [0, 1], least: 0, most: 1 }] },
      () => ++none > 0,
    ),
    true,
  );
  assert.equal(none, 0);
  assert.equal(
    searchMarks(marksOf(gallery[11] as unknown as PuzzlegridScene), () => false),
    false,
  );
  // Tours: a board with no 1 given starts anywhere; a number given fixes where the next stands.
  const open = tourOf({
    kind: "puzzlegrid",
    rule: "tour",
    cells: [
      ["", ""],
      ["", ""],
    ],
  });
  let tours = 0;
  assert.equal(
    searchTour(open, () => ++tours > 0),
    true,
  );
  assert.equal(tours, 8);
  assert.equal(
    searchTour(open, () => false),
    false,
  );
  const far = tourOf({
    kind: "puzzlegrid",
    rule: "tour",
    cells: [
      ["", "", "2"],
      ["", "", ""],
    ],
  });
  let fars = 0;
  assert.equal(
    searchTour(far, () => ++fars > 0),
    true,
  );
  assert.equal(fars, 3);
  const apart = tourOf({
    kind: "puzzlegrid",
    rule: "tour",
    cells: [
      ["1", "", ""],
      ["", "", "2"],
    ],
  });
  assert.equal(
    searchTour(apart, () => assert.fail("1 and 2 stand apart")),
    true,
  );
  const huge = tourOf({ kind: "puzzlegrid", rule: "tour", moves: "king", cells: grid(8, 8) });
  assert.equal(
    searchTour(huge, () => true),
    false,
  );
});

test("every example passes its check and draws the same bytes twice", () => {
  assert.ok(gallery.length >= 20);
  for (const scene of gallery) {
    assert.deepEqual(checked(scene), [], JSON.stringify(scene));
    const a = render(scene, noto);
    assert.equal(a.svg, render(scene, noto).svg);
    assert.ok(a.width <= 640, String(a.width));
  }
});

const table = (more: object = {}): Obj => ({
  kind: "puzzlegrid",
  rule: "match",
  cells: [
    ["", "", ""],
    ["", "", ""],
    ["", "", ""],
  ],
  names: ["Ana", "Ben", "Kim"],
  items: ["animal.cat", "animal.dog", "animal.fish"],
  ...more,
});

test("a table of who has what draws its names and items once, and every place empty", () => {
  const { svg, width, height } = drawn(table());
  for (const name of ["Ana", "Ben", "Kim"]) assert.equal(texts(svg, name), 1, name);
  for (const code of ["1f408", "1f415", "1f41f"]) assert.equal(uses(svg, code), 1, code);
  assert.equal(parts(svg, "place"), 9);
  assert.ok(width <= 640 && height > 3 * 68);
  const words = drawn(table({ names: ["Zoe", "Max", "Ivy"], items: ["red", "blue", "green"] }));
  for (const word of ["Zoe", "red", "blue", "green"]) assert.equal(texts(words.svg, word), 1);
  assert.equal(
    puzzlegrid.describe(table()),
    "A table of 3 rows and 3 columns, every place empty. The rows are named on the left, from the top: Ana, Ben, Kim. Above the columns, from the left: a cat, a dog, a fish.",
  );
  assert.match(render(table(), noto).alt, /Above the columns, from the left: a cat/);
});

test("a solution's table of who has what draws and says its ticks and crosses", () => {
  const solved = table({
    cells: [
      [{ cross: true }, { tick: true }, { cross: true }],
      [{ tick: true }, { cross: true }, ""],
      ["", "", ""],
    ],
  });
  assert.deepEqual(checked(solved), []);
  const { svg } = drawn(solved);
  assert.equal(parts(svg, "tick"), 2);
  assert.equal(parts(svg, "cross"), 3);
  // An empty table keeps its words; a ticked one says each row.
  assert.equal(
    puzzlegrid.describe(solved),
    "A table of 3 rows and 3 columns. The rows are named on the left, from the top: Ana, Ben, Kim. Above the columns, from the left: a cat, a dog, a fish. Ana's row, from the left: a cross, a tick, a cross. Ben's row, from the left: a tick, a cross, empty. Kim's row, from the left: empty, empty, empty.",
  );
  assert.ok(
    puzzlegrid
      .describe(solved, new Tongue("ru"))
      .endsWith(
        "Ряд «Ана», слева направо: крестик, галочка, крестик. Ряд «Бен», слева направо: галочка, крестик, пусто. Ряд «Ким», слева направо: пусто, пусто, пусто.",
      ),
  );
  assert.ok(
    puzzlegrid.describe(solved, new Tongue("ru")).startsWith("Таблица: 3 ряда и 3 столбца. "),
  );
  const cases: [Obj, string][] = [
    [
      table({
        cells: [
          [{ tick: true }, { tick: true }, ""],
          ["", "", ""],
          ["", "", ""],
        ],
      }),
      "cells: row 1 holds two ticks; each child has one item",
    ],
    [
      table({
        cells: [
          [{ cross: true }, "", ""],
          [{ cross: true }, "", ""],
          [{ cross: true }, "", ""],
        ],
      }),
      "cells: column 1 has no place left for its tick; each child has one item",
    ],
    [
      // Kim's row is open only under the cat and the dog, both ticked already.
      table({
        cells: [
          [{ tick: true }, "", ""],
          ["", { tick: true }, ""],
          ["", "", { cross: true }],
        ],
      }),
      "cells: row 3 has no place left for its tick; each child has one item",
    ],
    [
      table({
        cells: [
          [{ tick: false }, "", ""],
          ["", "", ""],
          ["", "", ""],
        ],
      }),
      "cells[0][0].tick: must be true",
    ],
    [
      table({
        cells: [
          [{ tick: true, cross: true }, "", ""],
          ["", "", ""],
          ["", "", ""],
        ],
      }),
      "cells[0][0]: holds one of text, thing, mark, ask, tick and cross",
    ],
    [
      {
        kind: "puzzlegrid",
        rule: "tour",
        cells: [
          [{ cross: true }, ""],
          ["", ""],
        ],
      },
      "cells[0][0]: only a table of rule match holds ticks and crosses",
    ],
  ];
  for (const [scene, problem] of cases)
    assert.ok(checked(scene).includes(problem), `${problem}: ${checked(scene).join("; ")}`);
});

test("a table of who has what is refused where it does not fit its rule", () => {
  const cases: [object, string][] = [
    [
      {
        cells: [
          ["", "x"],
          ["", ""],
        ],
        names: ["Ana", "Ben"],
        items: ["red", "blue"],
      },
      'cells[0][1]: a place of a table of rule match is empty, "", or holds a tick or a cross',
    ],
    [
      {
        cells: [
          ["", "", ""],
          ["", "", ""],
        ],
      },
      "cells: a table of rule match is square, 2 to 5 a side, one row for each child and one column for each item",
    ],
    [{ names: ["Ana", "Ben"] }, "names: must hold at least 3"],
    [
      { names: ["Ana", "ben", "Ana"] },
      'names[1]: a name is one word that starts with a capital, as "Ana"',
    ],
    [{ names: ["Ana", "Ben", "Ana"] }, "names[2]: is names[0] again"],
    [{ names: ["Ana", "Ben", "Abcdefghi"] }, "names[2]: at most 8 characters"],
    [
      { items: ["animal.cat", "fruit.plum", "animal.fish"] },
      'items[1]: "fruit.plum" is no object of the list, nor a word of small letters, at most 8',
    ],
    [{ items: ["animal.cat", "animal.cat", "animal.fish"] }, "items[1]: is items[0] again"],
    [
      { items: ["animal.cat", { ask: true }, "animal.fish"] },
      "items[1]: an item is a thing that can be seen, not ask or empty",
    ],
    [{ items: ["animal.cat", { shape: "blob" }, "animal.fish"] }, "items[1].shape: must be one of"],
    [{ symbols: ["A", "B", "C"] }, "symbols: only a grid of rule latin has symbols"],
  ];
  for (const [more, problem] of cases)
    assert.ok(
      checked(table(more)).some((p) => p.startsWith(problem)),
      `${problem}: ${checked(table(more)).join("; ")}`,
    );
  const latin = {
    kind: "puzzlegrid",
    rule: "latin",
    cells: [
      ["", "", ""],
      ["", "", ""],
      ["", "", ""],
    ],
  };
  assert.deepEqual(checked({ ...latin, names: ["Ana", "Ben", "Kim"] }), [
    "names: only a grid of rule match has names",
  ]);
});

const ru = new Tongue("ru");

test("the words of a puzzle grid in Russian name every place, region, cage, sign and number outside", () => {
  assert.equal(
    puzzlegrid.describe(gallery[4]!, ru),
    "Головоломка на сетке: 4 строки и 4 столбца. Клетки обозначены (строка, столбец), счёт от 1 с верхнего левого угла. Строка 1 слева направо: пусто, пусто, пусто, 3. Строка 2 слева направо: знак вопроса, пусто, пусто, пусто. Строка 3 слева направо: 4, пусто, пусто, пусто. Строка 4 слева направо: пусто, пусто, 2, пусто. Знаки между соседними клетками, остриём к меньшему числу: (1, 1) < (1, 2); (2, 3) > (2, 4); (3, 1) > (4, 1); (2, 2) < (3, 2); (3, 3) > (3, 4); (1, 3) < (2, 3).",
  );
  assert.match(
    puzzlegrid.describe(gallery[2]!, ru),
    /Строка 4 слева направо: пусто, знак вопроса, синий квадрат, пусто\. Толстые линии делят сетку на 4 блока: строки с 1 по 2 и столбцы с 1 по 2; строки с 1 по 2 и столбцы с 3 по 4; строки с 3 по 4 и столбцы с 1 по 2; строки с 3 по 4 и столбцы с 3 по 4\.$/,
  );
  assert.match(
    puzzlegrid.describe(gallery[5]!, ru),
    /4 блока: \(1, 1\), \(1, 2\), \(1, 3\) и \(2, 2\); \(1, 4\), \(2, 3\), \(2, 4\) и \(3, 4\);/,
  );
  assert.match(
    puzzlegrid.describe(gallery[6]!, ru),
    /Числа вне сетки: над столбцами, слева направо, 2, 3, 1, 2; под столбцами, слева направо, нет, нет, 3, нет; слева от строк, сверху вниз, 2, 1, 2, 2; справа от строк, сверху вниз, нет, 4, нет, нет\.$/,
  );
  assert.match(puzzlegrid.describe(gallery[7]!, ru), /Клетки с числом закрашены серым\.$/);
  assert.match(
    puzzlegrid.describe(gallery[16]!, ru),
    /Все клетки пустые\. 8 пунктирных рамок, у каждой сумма в верхнем левом углу: сумма 4 — ряд 1 и столбцы с 1 по 2; .*сумма 7 — \(2, 4\), \(2, 5\) и \(3, 5\);/,
  );
  assert.match(
    puzzlegrid.describe(gallery[17]!, ru),
    /Справа от строк, сверху вниз: 2, 0, 2, 1, 1\. Под столбцами, слева направо: 1, 2, 1, 0, 2\.$/,
  );
  assert.match(
    puzzlegrid.describe(gallery[18]!, ru),
    /Строка 2 слева направо: пусто, нет клетки, 12, пусто, нет клетки, пусто\..* Квадраты «нет клетки» серые: они не входят в сетку\.$/,
  );
  assert.match(
    puzzlegrid.describe(latin({ cages: [{ cells: [[2, 2]], sum: 3 }] }), ru),
    /Пунктирная рамка с суммой в верхнем левом углу: сумма 3 — \(2, 2\)\.$/,
  );
  assert.match(
    puzzlegrid.describe(
      {
        kind: "puzzlegrid",
        rule: "marks",
        cells: [
          ["1", { mark: true }, ""],
          ["", "", { ask: true }],
        ],
        noTouch: true,
      },
      ru,
    ),
    /Строка 1 слева направо: 1, чёрный шарик, пусто\. Строка 2 слева направо: пусто, пусто, знак вопроса\./,
  );
});

test("a plain square and one table alone keep the Russian word of a row that released tasks have", () => {
  const plain = [latin(), latin({ cages: [{ cells: [[2, 2]], sum: 3 }] }), table()];
  for (const scene of plain) {
    const said = puzzlegrid.describe(scene, ru);
    assert.match(said, /ряд/);
    assert.doesNotMatch(said, /строк/i);
  }
  const signed = latin({
    signs: [
      {
        cells: [
          [1, 1],
          [1, 2],
        ],
        sign: "<",
      },
    ],
  });
  for (const scene of [signed, tables({ second: ["fruit.pear", "fruit.apple", "fruit.lemon"] })]) {
    const said = puzzlegrid.describe(scene, ru);
    assert.match(said, /строк/);
    // "рядом" is the word for the two tables side by side, not for a row.
    assert.doesNotMatch(said, /ряд(?!ом)/i);
  }
});

test("a table of who has what in Russian writes its names and words in Russian, small enough to fit", () => {
  assert.equal(
    puzzlegrid.describe(table(), ru),
    "Таблица: 3 ряда и 3 столбца, все клетки пустые. Ряды подписаны слева, сверху вниз: Ана, Бен, Ким. Над столбцами, слева направо: кошка, собака, рыбка.",
  );
  const words = table({ names: ["Zoe", "Max", "Ivy"], items: ["bicycle", "sled", "kite"] });
  const said = render(words, noto, {
    lang: "ru",
    texts: { bicycle: "велосипед", sled: "санки", kite: "змей" },
  });
  assert.match(
    said.alt,
    /Ряды подписаны слева, сверху вниз: Зоя, Макс, Айви\. Над столбцами, слева направо: велосипед, санки, змей\.$/,
  );
  // "велосипед" is wider than its column at the usual size, "санки" is not; English never shrinks.
  assert.match(said.svg, /font-size="12"[^>]*>велосипед<\/text>/);
  assert.match(said.svg, /font-size="16"[^>]*>санки<\/text>/);
  assert.match(said.svg, /text-anchor="end"[^>]*>Айви<\/text>/);
  assert.match(render(words, noto).svg, /font-size="16"[^>]*>bicycle<\/text>/);
  assert.throws(() => render(words, noto, { lang: "ru" }), /"bicycle": no words in ru/);
});

test("every example of puzzle grids has its words in Russian, in the picture and in its text", () => {
  const texts = {
    red: "красный",
    blue: "синий",
    green: "зелёный",
    yellow: "жёлтый",
    white: "белый",
    first: "первый",
    second: "второй",
    third: "третий",
    fourth: "четвёртый",
    chess: "шахматы",
    judo: "дзюдо",
    drama: "театр",
  };
  for (const [i, scene] of gallery.entries()) {
    const said = render(scene, noto, { lang: "ru", texts });
    assert.deepEqual(latinWords(said.alt), [], `example ${i + 1}`);
    assert.deepEqual(latinWords(drawnWords(said.svg).join(" ")), [], `example ${i + 1}`);
    assert.ok(said.width <= 640, `example ${i + 1}`);
  }
});

const empty = (rows: number, cols: number) =>
  Array.from({ length: rows }, () => Array.from({ length: cols }, () => ""));
const tables = (more: object = {}): Obj => ({
  kind: "puzzlegrid",
  rule: "match",
  cells: empty(3, 6),
  names: ["Ana", "Ben", "Kim"],
  items: ["animal.cat", "animal.dog", "animal.fish"],
  second: ["red", "blue", "green"],
  ...more,
});

test("a second list draws two tables side by side, the names once at the left", () => {
  const { svg, width, height } = drawn(tables());
  for (const word of ["Ana", "Ben", "Kim", "red", "blue", "green"])
    assert.equal(texts(svg, word), 1, word);
  for (const code of ["1f408", "1f415", "1f41f"]) assert.equal(uses(svg, code), 1, code);
  assert.equal(parts(svg, "place"), 18);
  assert.ok(width > 6 * 68 && width <= 640 && height > 3 * 68);
  // The places of a row stand edge to edge but for the gap between the tables.
  const xs = [...svg.matchAll(/class="place" x="([\d.]+)" y="0" width="([\d.]+)"/g)].map((m) => [
    Number(m[1]),
    Number(m[2]),
  ]);
  assert.equal(xs.length, 6);
  const gaps = xs.slice(1).map(([x], i) => x! - xs[i]![0]! - xs[i]![1]!);
  assert.deepEqual(gaps, [0, 0, 28, 0, 0]);
  assert.equal(
    puzzlegrid.describe(tables()),
    "Two tables side by side, each of 3 rows and 3 columns, every place empty. The rows of both are named on the left, from the top: Ana, Ben, Kim. Above the columns of the left table, from the left: a cat, a dog, a fish. Above the columns of the right table, from the left: red, blue, green.",
  );
  // Four children with the longest names and words still fit a picture's width, in Russian too.
  const wide = tables({
    cells: empty(4, 8),
    names: ["Beatrice", "Lou", "Ola", "Kai"],
    items: ["bicycle", "sled", "kite", "skates"],
    second: ["first", "second", "third", "fourth"],
  });
  assert.ok(drawn(wide).width <= 640);
  const said = render(wide, noto, {
    lang: "ru",
    texts: {
      Beatrice: "Беатриса",
      bicycle: "велосипед",
      sled: "санки",
      kite: "змей",
      skates: "коньки",
      first: "первый",
      second: "второй",
      third: "третий",
      fourth: "четвёртый",
    },
  });
  assert.ok(said.width <= 640);
  assert.deepEqual(latinWords(said.alt), []);
  assert.deepEqual(latinWords(drawnWords(said.svg).join(" ")), []);
  // A word wider than its column stays at its size: every other word stands on a line below.
  const heightOf = (word: string) =>
    new RegExp(`<text x="[^"]*" y="([^"]*)"[^>]*font-size="16"[^>]*>${word}<`).exec(said.svg)?.[1];
  assert.equal(heightOf("первый"), heightOf("третий"));
  assert.equal(heightOf("второй"), heightOf("четвёртый"));
  assert.equal(Math.round(Number(heightOf("второй")) - Number(heightOf("первый"))), 24);
});

test("two tables of a solution keep the rule of ticks in each half, and say each row in both", () => {
  const T = { tick: true };
  const X = { cross: true };
  const solved = tables({
    cells: [
      [X, T, X, T, X, X],
      [T, X, "", X, "", ""],
      ["", "", "", "", "", ""],
    ],
  });
  assert.deepEqual(checked(solved), []);
  const { svg } = drawn(solved);
  assert.equal(parts(svg, "tick"), 3);
  assert.equal(parts(svg, "cross"), 6);
  assert.equal(
    puzzlegrid.describe(solved),
    "Two tables side by side, each of 3 rows and 3 columns. The rows of both are named on the left, from the top: Ana, Ben, Kim. Above the columns of the left table, from the left: a cat, a dog, a fish. Above the columns of the right table, from the left: red, blue, green. Ana's row, from the left: in the left table a cross, a tick, a cross; in the right table a tick, a cross, a cross. Ben's row, from the left: in the left table a tick, a cross, empty; in the right table a cross, empty, empty. Kim's row, from the left: in the left table empty, empty, empty; in the right table empty, empty, empty.",
  );
  assert.equal(
    render(solved, noto, { lang: "ru", texts: { red: "красный", blue: "синий", green: "зелёный" } })
      .alt,
    "Две таблицы рядом, в каждой 3 строки и 3 столбца. Строки обеих таблиц подписаны слева, сверху вниз: Ана, Бен, Ким. Над столбцами левой таблицы, слева направо: кошка, собака, рыбка. Над столбцами правой таблицы, слева направо: красный, синий, зелёный. Строка «Ана», слева направо: в левой таблице крестик, галочка, крестик; в правой таблице галочка, крестик, крестик. Строка «Бен», слева направо: в левой таблице галочка, крестик, пусто; в правой таблице крестик, пусто, пусто. Строка «Ким», слева направо: в левой таблице пусто, пусто, пусто; в правой таблице пусто, пусто, пусто.",
  );
  const row = (...cells: unknown[]) => tables({ cells: [cells, ...empty(2, 6)] });
  const cases: [Obj, string[]][] = [
    [
      row(T, "", "", "", T, T),
      ["cells: row 1 of the right table holds two ticks; each child has one item"],
    ],
    [
      row(X, X, X, "", "", ""),
      ["cells: row 1 of the left table has no place left for its tick; each child has one item"],
    ],
  ];
  for (const [scene, problems] of cases) assert.deepEqual(checked(scene), problems);
});

test("a second list is refused where it does not fit the table", () => {
  const shape =
    "cells: a table of rule match with second has 3 to 5 rows, one for each child, and twice as many columns, the first half for items and the second half for second";
  const cases: [Obj, string[]][] = [
    [tables({ cells: empty(3, 3) }), [shape]],
    [
      tables({
        cells: empty(2, 4),
        names: ["Ana", "Ben"],
        items: ["animal.cat", "animal.dog"],
        second: ["red", "blue"],
      }),
      [shape],
    ],
    [tables({ second: ["red", "blue"] }), ["second: must hold at least 3"]],
    [tables({ second: ["red", "blue", "animal.dog"] }), ["second[2]: is items[1] again"]],
    [
      tables({
        items: ["animal.cat", "animal.dog", { shape: "circle", color: "red" }],
        second: ["red", "blue", { color: "red", shape: "circle" }],
      }),
      ["second[2]: is items[2] again"],
    ],
    [
      tables({
        second: ["red", { shape: "circle", color: "red" }, { color: "red", shape: "circle" }],
      }),
      ["second[2]: is second[1] again"],
    ],
    [tables({ second: ["red", "blue", "red"] }), ["second[2]: is second[0] again"]],
    [tables({ second: ["red", "blue", "cat"] }), ["second[2]: is items[0] again"]],
    [
      tables({ second: ["red", "Blue", "green"] }),
      ['second[1]: "Blue" is no object of the list, nor a word of small letters, at most 8'],
    ],
    [
      { kind: "puzzlegrid", rule: "latin", cells: empty(3, 3), second: ["red", "blue", "green"] },
      ["second: only a grid of rule match has second"],
    ],
  ];
  for (const [scene, problems] of cases) assert.deepEqual(checked(scene), problems);
});

const threeTables = (more: object = {}): Obj =>
  tables({ cells: empty(3, 9), third: ["first", "second", "third"], ...more });
const fourTables = (more: object = {}): Obj => ({
  ...threeTables({
    cells: empty(4, 12),
    names: ["Beatrice", "Ola", "Dev", "Kai"],
    items: ["animal.cat", "animal.dog", "animal.fish", "animal.duck"],
    second: ["shortest", "youngest", "painting", "scooters"],
    third: ["first", "second", "third", "fourth"],
  }),
  ...more,
});
/** Where each table of a picture starts: the corners of its first places, row by row. */
const corners = (svg: string, n_: number) =>
  [...svg.matchAll(/class="place" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)"/g)]
    .slice(0, 3 * n_)
    .filter((_, c) => c % n_ === 0)
    .map((m) => [Number(m[1]), Number(m[2]), Number(m[3])] as const);

test("a third list draws three tables, in one row where their places keep a size to read", () => {
  const wide = render(threeTables(), noto);
  assert.equal(parts(wide.svg, "place"), 27);
  for (const word of ["Ana", "Ben", "Kim", "red", "first", "third"])
    assert.equal(texts(wide.svg, word), 1, word);
  const inRow = corners(wide.svg, 3);
  assert.deepEqual(new Set(inRow.map(([, y]) => y)).size, 1);
  assert.ok(wide.width <= 640 && inRow[0]![2] >= 40);
  assert.equal(
    wide.alt,
    "Three tables, each of 3 rows and 3 columns, every place empty. The rows of each are named on the left, from the top: Ana, Ben, Kim. Above the columns of the first table, from the left: a cat, a dog, a fish. Above the columns of the second table, from the left: red, blue, green. Above the columns of the third table, from the left: first, second, third.",
  );
  // On a phone the third stands below the first, the names again beside it, and the words are the same.
  const narrow = render(threeTables(), noto, { sheet: "narrow" });
  const [a, b, c] = corners(narrow.svg, 3);
  assert.ok(a![1] === b![1] && c![1] > a![1] + 3 * a![2] && c![0] === a![0]);
  assert.equal(texts(narrow.svg, "Ana"), 2);
  assert.ok(narrow.width <= 424);
  assert.equal(narrow.alt, wide.alt);
});

test("three tables of four children stand under one another on a phone, their words whole", () => {
  assert.deepEqual(checked(fourTables()), []);
  const wide = render(fourTables(), noto);
  const [a, b, c] = corners(wide.svg, 4);
  assert.ok(wide.width <= 640 && a![1] === b![1] && c![1] > a![1]);
  const narrow = render(fourTables(), noto, { sheet: "narrow" });
  const under = corners(narrow.svg, 4);
  assert.equal(new Set(under.map(([x]) => x)).size, 1);
  assert.equal(texts(narrow.svg, "Beatrice"), 3);
  for (const { svg, width } of [wide, narrow])
    for (const word of ["shortest", "youngest", "painting", "scooters", "fourth"]) {
      const size = Number(new RegExp(`font-size="(\\d+)"[^>]*>${word}<`).exec(svg)?.[1]);
      assert.equal(size, 16, word);
      if (width < 424) assert.ok((size * 358) / width > 9);
    }
  // Words too long for narrow places send the tables under one another, not into small letters.
  const long = render(threeTables({ second: ["shortest", "medium", "tallest"] }), noto, {
    sheet: "narrow",
    lang: "ru",
    texts: {
      shortest: "самый низкий",
      medium: "средний",
      tallest: "самый высокий",
      first: "первый",
      second: "второй",
      third: "третий",
    },
  });
  assert.equal(new Set(corners(long.svg, 3).map(([x]) => x)).size, 1);
});

test("three tables of a solution keep the rule of ticks in each, and say each row in all", () => {
  const T = { tick: true };
  const X = { cross: true };
  const solved = threeTables({
    cells: [[X, T, X, T, X, X, "", "", X], ...empty(2, 9)],
  });
  assert.deepEqual(checked(solved), []);
  assert.equal(parts(drawn(solved).svg, "tick"), 2);
  assert.match(
    puzzlegrid.describe(solved),
    /^Three tables, each of 3 rows and 3 columns\. .* Ana's row, from the left: in the first table a cross, a tick, a cross; in the second table a tick, a cross, a cross; in the third table empty, empty, a cross\. /,
  );
  const said = render(solved, noto, {
    lang: "ru",
    texts: {
      red: "красный",
      blue: "синий",
      green: "зелёный",
      first: "первый",
      second: "второй",
      third: "третий",
    },
  }).alt;
  assert.equal(
    said.slice(0, said.indexOf(" Строка «Бен»")),
    "Три таблицы, в каждой 3 строки и 3 столбца. Строки каждой таблицы подписаны слева, сверху вниз: Ана, Бен, Ким. Над столбцами первой таблицы, слева направо: кошка, собака, рыбка. Над столбцами второй таблицы, слева направо: красный, синий, зелёный. Над столбцами третьей таблицы, слева направо: первый, второй, третий. Строка «Ана», слева направо: в первой таблице крестик, галочка, крестик; во второй таблице галочка, крестик, крестик; в третьей таблице пусто, пусто, крестик.",
  );
  assert.deepEqual(
    checked(threeTables({ cells: [["", "", "", "", "", "", T, "", T], ...empty(2, 9)] })),
    ["cells: row 1 of the third table holds two ticks; each child has one item"],
  );
});

test("a third list is refused where it does not fit the table", () => {
  const shape =
    "cells: a table of rule match with third has 3 or 4 rows, one for each child, and three times as many columns, a third for each of items, second and third";
  const cases: [Obj, string[]][] = [
    [
      threeTables({ second: undefined }),
      ["third: a third list stands beside a second one; give second"],
    ],
    [threeTables({ cells: empty(3, 6) }), [shape]],
    [
      threeTables({ cells: empty(4, 12) }),
      ["names", "items", "second", "third"].map((m) => `${m}: must hold at least 4`),
    ],
    [
      threeTables({ cells: empty(3, 13) }),
      [0, 1, 2].map((r) => `cells[${r}]: must hold at most 12`),
    ],
    [
      threeTables({ third: ["first", "blue", "cat"] }),
      ["third[1]: is second[1] again", "third[2]: is items[0] again"],
    ],
    [
      threeTables({ third: ["first", "second", "seventeen"] }),
      ['third[2]: "seventeen" is no object of the list, nor a word of small letters, at most 8'],
    ],
    [
      { kind: "puzzlegrid", rule: "latin", cells: empty(3, 3), third: ["red", "blue", "green"] },
      ["third: only a grid of rule match has third"],
    ],
  ];
  for (const [scene, problems] of cases) assert.deepEqual(checked(scene), problems);
});

test("words of 8 letters stand above one table and two, and read on a phone", () => {
  const items = ["shortest", "youngest", "painting", "scooters"];
  const names = ["Beatrice", "Ola", "Dev", "Kai"];
  const one: Obj = { kind: "puzzlegrid", rule: "match", cells: empty(4, 4), names, items };
  assert.deepEqual(checked(one), []);
  const { svg, width } = render(one, noto, { sheet: "narrow" });
  const size = Number(/font-size="(\d+)"[^>]*>shortest</.exec(svg)?.[1]);
  assert.ok((size * 358) / width > 9);
  const two = tables({
    cells: empty(4, 8),
    names,
    items,
    second: ["red", "blue", "green", "pink"],
  });
  assert.deepEqual(checked(two), []);
  assert.match(drawn(two).svg, /font-size="16"[^>]*>youngest</);
});

/** Four friends, their tents and their lamps, the table of lamps below that of tents. */
const stacked = (more: object = {}): Obj => ({
  kind: "puzzlegrid",
  rule: "match",
  stacked: true,
  cells: empty(4, 8),
  names: ["Lea", "Noor", "Otto", "Sami"],
  items: ["first", "second", "third", "fourth"],
  second: ["blue", "green", "red", "white"],
  ...more,
});
const five = (more: object = {}): Obj => ({
  kind: "puzzlegrid",
  rule: "match",
  cells: empty(5, 5),
  names: ["Ana", "Ben", "Cem", "Dot", "Eli"],
  items: ["shortest", "youngest", "painting", "scooters", "swimming"],
  ...more,
});
const sizeOfWord = (svg: string, word: string) =>
  Number(new RegExp(`font-size="(\\d+)"[^>]*>${word}<`).exec(svg)?.[1]);

test("a stacked table draws its second list below the first, each as large as one table alone", () => {
  assert.deepEqual(checked(stacked()), []);
  const alone = drawn(stacked({ stacked: undefined, second: undefined, cells: empty(4, 4) }));
  const beside = drawn(stacked({ stacked: undefined }));
  for (const sheet of ["wide", "narrow"] as const) {
    const { svg, width, alt } = render(stacked(), noto, { sheet });
    const [a, b] = corners(svg, 4);
    assert.ok(a![0] === b![0] && b![1] > a![1] + 4 * a![2]);
    assert.equal(a![2], 68);
    assert.equal(width, alone.width);
    assert.ok(width < beside.width * 0.6);
    assert.equal(parts(svg, "place"), 32);
    for (const [word, times] of [
      ["Lea", 2],
      ["Sami", 2],
      ["fourth", 1],
      ["white", 1],
    ] as const)
      assert.equal(texts(svg, word), times, word);
    assert.ok((sizeOfWord(svg, "fourth") * 358) / width > 12);
    assert.equal(
      alt,
      "Two tables, one below the other, each of 4 rows and 4 columns, every place empty. The rows of both are named on the left, from the top: Lea, Noor, Otto, Sami. Above the columns of the upper table, from the left: first, second, third, fourth. Above the columns of the lower table, from the left: blue, green, red, white.",
    );
  }
});

test("a stacked table of a solution says each row in both, in English and in Russian", () => {
  const [T, X] = [{ tick: true }, { cross: true }];
  const solved = stacked({ cells: [[T, X, X, X, X, X, T, X], ...empty(3, 8)] });
  assert.match(
    render(solved, noto).alt,
    / Lea's row, from the left: in the upper table a tick, a cross, a cross, a cross; in the lower table a cross, a cross, a tick, a cross\. /,
  );
  const ru = render(solved, noto, {
    lang: "ru",
    texts: {
      first: "первый",
      second: "второй",
      third: "третий",
      fourth: "четвёртый",
      blue: "синий",
      green: "зелёный",
      red: "красный",
      white: "белый",
    },
  }).alt;
  assert.equal(
    ru.slice(0, ru.indexOf(" Строка «Нура»")),
    "Две таблицы, одна под другой, в каждой 4 строки и 4 столбца. Строки обеих таблиц подписаны слева, сверху вниз: Леа, Нура, Отто, Сами. Над столбцами верхней таблицы, слева направо: первый, второй, третий, четвёртый. Над столбцами нижней таблицы, слева направо: синий, зелёный, красный, белый. Строка «Леа», слева направо: в верхней таблице галочка, крестик, крестик, крестик; в нижней таблице крестик, крестик, галочка, крестик.",
  );
  assert.deepEqual(checked(stacked({ cells: [["", "", "", "", T, T, "", ""], ...empty(3, 8)] })), [
    "cells: row 1 of the lower table holds two ticks; each child has one item",
  ]);
  assert.deepEqual(checked(stacked({ cells: [[X, X, X, X, "", "", "", ""], ...empty(3, 8)] })), [
    "cells: row 1 of the upper table has no place left for its tick; each child has one item",
  ]);
});

test("stacked is refused but as true on a table with a second list alone", () => {
  const third = ["one", "two", "three", "four"];
  const cases: [Obj, string[]][] = [
    [stacked({ stacked: false }), ["stacked: must be true, or left out"]],
    [
      stacked({ second: undefined, cells: empty(4, 4) }),
      ["stacked: puts the table of second below the first; give second"],
    ],
    [
      stacked({ third, cells: empty(4, 12) }),
      ["stacked: only a table with second alone is stacked; leave out stacked or third"],
    ],
    [
      { kind: "puzzlegrid", rule: "tour", cells: empty(3, 3), stacked: true },
      ["stacked: only a grid of rule match has stacked"],
    ],
  ];
  for (const [scene, problems] of cases) assert.deepEqual(checked(scene), problems);
});

test("a table takes five children, with one list or two, and no more", () => {
  assert.deepEqual(checked(five()), []);
  // Long words over five columns stay at their size, every other one lower, and read on a phone.
  for (const names of [five().names, ["Beatrice", "Ben", "Cem", "Dot", "Eli"]]) {
    const wide = render(five({ names }), noto);
    const narrow = render(five({ names }), noto, { sheet: "narrow" });
    assert.ok(narrow.width <= 424 && wide.width <= 640);
    for (const word of ["shortest", "youngest", "swimming"]) {
      assert.equal(sizeOfWord(wide.svg, word), 16);
      assert.ok((sizeOfWord(narrow.svg, word) * 358) / narrow.width > 12);
    }
    assert.equal(narrow.alt, wide.alt);
  }
  const second = ["blue", "green", "red", "white", "yellow"];
  const two = five({ second, cells: empty(5, 10) });
  assert.deepEqual(checked(two), []);
  const beside = render(two, noto);
  assert.ok(beside.width <= 640);
  assert.equal(parts(beside.svg, "place"), 50);
  // The lower line of words stands clear of the table's edge, however small the places are.
  const [edge] = corners(beside.svg, 5);
  assert.ok(edge![2] < 54);
  const lower = Number(/ y="(-?[\d.]+)"[^>]*>youngest</.exec(beside.svg)?.[1]);
  assert.ok(edge![1] - lower >= 8, `${edge![1]} ${lower}`);
  const under = render({ ...two, stacked: true }, noto, { sheet: "narrow" });
  assert.ok(under.width <= 424);
  assert.ok((sizeOfWord(under.svg, "youngest") * 358) / under.width > 12);
  // Six children, and five with a third list, are refused.
  assert.match(checked(five({ cells: empty(6, 6) }))[0]!, /is square, 2 to 5 a side/);
  assert.deepEqual(
    checked(five({ second, cells: empty(5, 11) })),
    [0, 1, 2, 3, 4].map((r) => `cells[${r}]: must hold at most 10`),
  );
  const third = ["one", "two", "three", "four", "five"];
  assert.match(
    checked(five({ second, third, cells: empty(5, 12) }))[0]!,
    /^cells: a table of rule match with third has 3 or 4 rows/,
  );
});
