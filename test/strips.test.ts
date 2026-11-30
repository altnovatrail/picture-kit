import assert from "node:assert/strict";
import { test } from "node:test";
import { finalOf, labelsOf, type StripsScene, strips, stripsOf } from "../src/kinds/strips.ts";
import { cellsIn, flat, foldAll, foldOnce, piecesAfter } from "../src/kinds/strips-parts.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { examples, uses } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  strips.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = strips.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** drawn counts the elements of a class: cells, sheets behind them, fold lines, arrows, holes, cuts. */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;
/** texts are the labels a picture writes, in the order it writes them. */
const texts = (svg: string) => [...svg.matchAll(/>([^<>]+)<\/text>/g)].map((m) => m[1]);

const gallery = examples("strips") as Obj[];
const typed = (s: Obj) => s as unknown as StripsScene;
/** order writes a strip as its stacks of labels, top first. */
const order = (scene: Obj, strip = finalOf(typed(scene))) =>
  strip.map((s) => s.map((c) => labelsOf(typed(scene))[c]).join(",")).join(" | ");

const thrice: Obj = { kind: "strips", cells: 8, folds: [{}, {}, {}], ask: true };
const letters: Obj = {
  kind: "strips",
  cells: ["A", "B", "C", "D", "E", "F"],
  color: "pink",
  folds: [{ fan: 3 }],
  holes: [1],
  cuts: [0],
};
const past: Obj = {
  kind: "strips",
  cells: 6,
  color: "purple",
  folds: [{ line: 2, move: "right" }, { way: "under" }],
};

function variant(base: Obj, change: (s: Obj) => void): Obj {
  const s = structuredClone(base);
  change(s);
  return s;
}

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  assert.equal(gallery.length, 14);
  for (const [i, s] of gallery.entries()) {
    const a = paint(s);
    assert.ok(a.width <= 640, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(s)).svg, `example ${i}`);
  }
});

test("every cell, fold line, arrow, hole and cut is drawn once, and labels only where shown", () => {
  const svg = paint(thrice).svg;
  // 8 cells flat, then 4, 2 and 1.
  assert.equal(drawn(svg, "cell"), 8 + 4 + 2 + 1);
  assert.equal(drawn(svg, "crease"), 3);
  assert.equal(drawn(svg, "fold-arrow"), 3);
  assert.equal(drawn(svg, "hole"), 0);
  assert.equal(drawn(svg, "cut"), 0);
  // The flat strip writes its numbers, the steps between none, and the end a question mark.
  assert.deepEqual(texts(svg), ["1", "2", "3", "4", "5", "6", "7", "8", "?"]);
  // Paper behind a stack: one sheet for two layers, two for more, never one a layer.
  assert.equal(drawn(svg, "sheet"), 4 + 2 * 2 + 2);
  const marked = paint(letters).svg;
  assert.equal(drawn(marked, "cell"), 6 + 2);
  assert.equal(drawn(marked, "crease"), 2);
  assert.equal(drawn(marked, "fold-arrow"), 2);
  assert.equal(drawn(marked, "hole"), 1);
  assert.equal(drawn(marked, "cut"), 1);
  assert.equal(uses(marked, "2702"), 1);
  // The cut column writes its label last, over the cut.
  assert.deepEqual(texts(marked), ["A", "B", "C", "D", "E", "F", "B", "A"]);
  const longer = paint(past).svg;
  assert.equal(drawn(longer, "cell"), 6 + 4 + 2);
  assert.equal(drawn(longer, "fold-arrow"), 2);
  assert.deepEqual(texts(longer).slice(6), ["4", "3"]);
});

test("the folds are done in turn: over, under, past the end and like a fan", () => {
  assert.equal(order(thrice), "7,2,3,6,5,4,1,8");
  assert.equal(order(thrice, stripsOf(typed(thrice))[1]), "4,5 | 3,6 | 2,7 | 1,8");
  assert.equal(order(past, stripsOf(typed(past))[1]), "6 | 5 | 4,1 | 3,2");
  assert.equal(order(past), "4,1,5 | 3,2,6");
  assert.equal(order(letters), "A,D,E | B,C,F");
  assert.equal(
    order({ kind: "strips", cells: 9, folds: [{ fan: 3, way: "over" }] }),
    "7,6,1 | 8,5,2 | 9,4,3",
  );
  // The right part folded under, then the next part over it: a fan made of half folds.
  assert.deepEqual(
    foldAll(9, [
      { line: 6, move: "right" },
      { line: 3, move: "right", way: "under" },
    ])[2],
    foldOnce(flat(9), { fan: 3 }),
  );
  assert.deepEqual(cellsIn(finalOf(typed(letters)), [1]), [1, 2, 5]);
  assert.equal(piecesAfter(finalOf(typed(thrice)), [0]), 9);
});

test("the words say the strip, every fold, what shows at the end, and never the order", () => {
  assert.equal(
    strips.describe(thrice),
    "A yellow strip of 8 square cells in a row, numbered 1 to 8 from left to right. It is folded 3 times, each fold drawn on the strip as folded so far, its line dashed and a curved arrow from the part that moves, above the strip for over and dashed below for under. Fold 1, in half along its middle, the left half folded over onto the right half; fold 2, the strip now 4 cells long, in half along its middle, the left half folded over onto the right half; fold 3, the strip now 2 cells long, in half along its middle, the left half folded over onto the right half. At the end the strip lies folded in layers, 1 cell long; a question mark stands for the cell on top.",
  );
  assert.equal(
    strips.describe(letters),
    "A pink strip of 6 square cells in a row, with the letters A, B, C, D, E and F from left to right. It is folded once, the fold drawn on the strip, its line dashed and a curved arrow from the part that moves, above the strip for over and dashed below for under. Fold 1, like a fan into 3 equal parts of 2 cells, each part folded back under the one before, so the first part stays on top. At the end the strip lies folded in layers, 2 cells long; the cells on top are, from left to right, A and B. A hole is punched through all its layers in its second cell from the left. It is cut straight across, through all its layers, along the middle of its first cell from the left.",
  );
  assert.equal(
    strips.describe(past),
    "A purple strip of 6 square cells in a row, numbered 1 to 6 from left to right. It is folded twice, each fold drawn on the strip as folded so far, its line dashed and a curved arrow from the part that moves, above the strip for over and dashed below for under. Fold 1, along the line after its second cell from the left, the right part, 4 cells, folded over onto the left part, 2 cells, reaching past its end; fold 2, the strip now 4 cells long, in half along its middle, the left half folded under the right half. At the end the strip lies folded in layers, 2 cells long; the cells on top are, from left to right, 4 and 3.",
  );
  assert.match(
    strips.describe(gallery[13]!),
    /^A blue strip of 6 square cells in a row, labelled Mo, Tu, We, Th, Fr and Sa from left to right\./,
  );
  assert.match(
    strips.describe(gallery[10]!),
    /like a fan into 3 equal parts of 3 cells, each part folded back over the one before, so the first part stays at the bottom/,
  );
  assert.match(
    strips.describe(gallery[3]!),
    /a question mark stands for the cell on top in each of its 2 places\.$/,
  );
  assert.match(
    strips.describe(gallery[3]!),
    /fold 2, the strip now 7 cells long, along the line after its fourth cell from the left, the right part, 3 cells, folded over onto the left part, 4 cells;/,
  );
  assert.match(strips.describe(gallery[12]!), /the cell on top is 7\. It is cut/);
  // The words never say the order in a stack, nor a cell under another, nor how many layers.
  for (const s of gallery)
    assert.doesNotMatch(strips.describe(s), /under it|below it|layers of|\d+ layers/);
});

test("every limit refuses with its path", () => {
  const cases: [Obj, string][] = [
    [{ ...thrice, colour: "red" }, "scene.colour: not a member of this kind"],
    [{ ...thrice, cells: 1 }, "cells: must be from 2 to 16"],
    [{ ...thrice, cells: 17 }, "cells: must be from 2 to 16"],
    [{ ...thrice, cells: 2.5 }, "cells: must be a whole number"],
    [
      { ...thrice, cells: "eight" },
      'cells: must be how many cells, as 8, or their labels, as ["A", "B", "C"]',
    ],
    [{ ...thrice, cells: ["A"] }, "cells: must hold at least 2"],
    [
      { ...thrice, cells: Array.from({ length: 17 }, (_, i) => String(i)) },
      "cells: must hold at most 16",
    ],
    [{ ...letters, cells: ["A", "BCD", "C", "D", "E", "F"] }, "cells[1]: at most 2 characters"],
    [{ ...letters, cells: ["A", "", "C", "D", "E", "F"] }, "cells[1]: must be a text"],
    [{ ...letters, cells: ["A", "B", "C", "D", "E", "A"] }, 'cells[5]: "A" names another cell too'],
    [
      { ...thrice, color: "teal" },
      "color: must be a colour: red, orange, yellow, green, blue, purple, pink, brown, gray, white, black",
    ],
    [{ ...thrice, ask: "yes" }, "ask: must be true or false"],
    [{ ...thrice, folds: undefined }, "folds: must be a list"],
    [{ ...thrice, folds: [] }, "folds: must hold at least 1"],
    [
      { ...thrice, cells: 16, folds: [{}, {}, {}, {}, { line: 1 }, { line: 1 }] },
      "folds: must hold at most 5",
    ],
    [
      { ...thrice, folds: ["half"] },
      'folds[0]: must be a fold, as {"line": 3, "move": "left", "way": "over"} or {"fan": 3}',
    ],
    [{ ...thrice, folds: [{ way: "up" }] }, "folds[0].way: must be one of over, under"],
    [{ ...thrice, folds: [{ fan: 1 }] }, "folds[0].fan: must be from 2 to 8"],
    [
      { ...thrice, folds: [{ fan: 3 }] },
      "folds[0].fan: the strip is 8 cells long now, which do not part into 3 equal parts",
    ],
    [{ ...thrice, folds: [{ fan: 2, move: "left" }] }, "folds[0].move: not a member of a fan fold"],
    [{ ...thrice, folds: [{ side: 1 }] }, "folds[0].side: not a member of a half fold"],
    [{ ...thrice, folds: [{ move: "up" }] }, "folds[0].move: must be one of left, right"],
    [{ ...thrice, folds: [{ line: 0 }] }, "folds[0].line: must be from 1 to 7"],
    [{ ...thrice, folds: [{}, { line: 4 }] }, "folds[1].line: must be from 1 to 3"],
    [
      { ...thrice, cells: 7, folds: [{}] },
      "folds[0].line: the strip is 7 cells long now and has no middle line; give the line, after so many cells",
    ],
    [
      { ...thrice, cells: 2, folds: [{}, {}] },
      "folds[1]: the strip is 1 cell long now; it does not fold again",
    ],
    [{ ...letters, holes: "x" }, "holes: must be a list"],
    [{ ...letters, holes: [] }, "holes: must hold at least 1"],
    [{ ...thrice, cells: 16, folds: [{}], holes: [0, 1, 2, 3] }, "holes: must hold at most 3"],
    [{ ...letters, holes: [2] }, "holes[0]: must be from 0 to 1"],
    [
      { ...letters, cuts: [0, 0] },
      "cuts[1]: cell 0 of the folded strip has a hole or a cut already; one mark a cell",
    ],
    [
      { ...letters, cuts: [1] },
      "cuts[0]: cell 1 of the folded strip has a hole or a cut already; one mark a cell",
    ],
  ];
  for (const [s, problem] of cases)
    assert.ok(refuse(s).includes(problem), `${problem}\n${refuse(s).join("\n")}`);
  // A fold that is refused stops the check: the folds after it are not read.
  assert.deepEqual(refuse(variant(thrice, (s) => ((s.folds as Obj[])[0] = { line: 9 }))), [
    "folds[0].line: must be from 1 to 7",
  ]);
});
