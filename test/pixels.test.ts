import assert from "node:assert/strict";
import { test } from "node:test";
import {
  change,
  changes,
  codeOf,
  type Grid,
  gridOf,
  join,
  type PixelsScene,
  pixels,
  resultOf,
} from "../src/kinds/pixels.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { examples } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  pixels.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = pixels.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** drawn counts the elements of a class: cells of each show, cards, arrows, the "?", rule squares, keys. */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;

const r2 = ["01", "10"];
const one = (card: Obj, more: Obj = {}) => ({ kind: "pixels", cards: [card], ...more });

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  const scenes = examples("pixels") as Obj[];
  assert.ok(scenes.length >= 9);
  for (const [i, scene] of scenes.entries()) {
    const a = paint(scene);
    assert.ok(a.width <= 640, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(scene)).svg, `example ${i}`);
  }
});

test("each change and each rule works cell by cell, and the codes say a row", () => {
  const g: Grid = gridOf(["100", "110"]);
  const after = (op: (typeof changes)[number]) => change(op, g).map((r) => r.join(""));
  assert.deepEqual(after("delete-even-rows"), ["100"]);
  assert.deepEqual(after("delete-even-columns"), ["10", "10"]);
  assert.deepEqual(after("turn-right"), ["11", "10", "00"]);
  assert.deepEqual(after("turn-left"), ["00", "01", "11"]);
  assert.deepEqual(after("half-turn"), ["011", "001"]);
  assert.deepEqual(after("mirror"), ["001", "011"]);
  assert.deepEqual(after("flip"), ["110", "100"]);
  assert.deepEqual(after("swap"), ["011", "001"]);
  // Four quarter turns, two mirrors and two swaps each give the card back.
  for (const op of ["turn-right", "turn-left", "half-turn", "mirror", "flip", "swap"] as const) {
    const times = op.startsWith("turn") ? 4 : 2;
    let h = g;
    for (let k = 0; k < times; k++) h = change(op, h);
    assert.deepEqual(h, g, op);
  }
  const a = gridOf(["0011"]);
  const b = gridOf(["0101"]);
  assert.deepEqual(join("both", a, b), [[0, 0, 0, 1]]);
  assert.deepEqual(join("either", a, b), [[0, 1, 1, 1]]);
  assert.deepEqual(join("one", a, b), [[0, 1, 1, 0]]);
  assert.equal(codeOf("runs", [0, 0, 1, 1, 1, 0]), "2 3 1");
  assert.equal(codeOf("runs", [1, 1, 0]), "0 2 1");
  assert.equal(codeOf("runs", [0, 0, 0]), "3");
  assert.equal(codeOf("binary", [1, 0, 1, 1]), "11");
  assert.equal(codeOf("binary", [0, 0]), "0");
  const turned = { kind: "pixels", cards: [{ rows: ["100", "110"] }], ops: ["mirror", "swap"] };
  assert.deepEqual(resultOf(turned as PixelsScene), [
    [1, 1, 0],
    [1, 0, 0],
  ]);
  assert.equal(resultOf({ kind: "pixels", cards: [{ rows: r2 }] }), undefined);
});

test("every cell, card, arrow, rule square and key is drawn once", () => {
  const blank = paint(one({ rows: ["0110", "1001", "0000"], show: "blank", code: "runs" })).svg;
  assert.equal(drawn(blank, "cell blank"), 12);
  assert.equal(drawn(blank, "cell"), 0);
  assert.equal(drawn(blank, "card"), 1);
  assert.equal(drawn(blank, "arrow"), 0);
  for (const code of ["1 2 1", "0 1 2 1", "4"]) assert.ok(blank.includes(`>${code}</text>`), code);
  const hidden = paint(one({ rows: ["0110", "1001"], code: "binary", hide: [2] })).svg;
  assert.equal(drawn(hidden, "cell"), 8);
  assert.ok(hidden.includes(">6</text>") && !hidden.includes(">9</text>"));
  assert.ok(hidden.includes(">?</text>"));
  const steps = paint(
    one({ rows: ["012", "210"] }, { palette: ["white", "red", "blue"], ops: ["mirror", "flip"] }),
  ).svg;
  assert.equal(drawn(steps, "cell"), 6);
  assert.equal(drawn(steps, "arrow"), 1);
  assert.equal(drawn(steps, "ask"), 1);
  for (const line of ["mirror left to right", "then flip upside down"])
    assert.ok(steps.includes(`>${line}</text>`), line);
  const digits = paint(
    one({ rows: ["012", "210"], show: "digits" }, { palette: ["white", "red", "blue"] }),
  ).svg;
  assert.equal(drawn(digits, "cell digits"), 6);
  assert.equal(drawn(digits, "key"), 3);
  for (const word of ["white", "red", "blue"]) assert.ok(digits.includes(`>${word}</text>`), word);
  const laid = paint({
    kind: "pixels",
    cards: [
      { rows: r2, label: "A" },
      { rows: ["11", "00"], label: "B" },
    ],
    join: "either",
  }).svg;
  assert.equal(drawn(laid, "cell"), 8);
  assert.equal(drawn(laid, "card"), 2);
  assert.equal(drawn(laid, "rule"), 12);
  assert.equal(drawn(laid, "ask"), 1);
  for (const label of ["A", "B"]) assert.ok(laid.includes(`>${label}</text>`), label);
});

test("the cells shrink to fit, and the least cell refuses what would not fit", () => {
  const small = paint(one({ rows: r2 }));
  const wide = Array.from({ length: 12 }, () => "010101010101");
  const big = paint(one({ rows: wide, code: "binary" }, { ops: ["mirror", "swap"] }));
  assert.ok(small.width < big.width);
  assert.ok(big.width <= 640, `${big.width}`);
  const two = paint({
    kind: "pixels",
    cards: [{ rows: wide }, { rows: wide }],
    join: "both",
  });
  assert.ok(two.width <= 640, `${two.width}`);
});

test("the words name each card's cells row by row, its code, the changes and the rule", () => {
  assert.equal(
    pixels.describe({
      kind: "pixels",
      cards: [{ rows: ["0110", "1000"], code: "runs", hide: [2] }],
      ops: ["delete-even-columns", "half-turn"],
    }),
    "The card is a grid 4 cells across and 2 down, each cell white or black. Row 1: white, black, black, white. Row 2: black, white, white, white. Beside each row is its code, the lengths of its runs of one colour, the first run white, 0 when the row starts black: row 1: 1 2 1; row 2: a question mark. The card is changed, as written over an arrow: first every even column — the 2nd, the 4th and so on — is deleted and the columns left close up; then it is turned a half turn. A question mark in a dashed box stands for the card that comes out.",
  );
  assert.equal(
    pixels.describe({
      kind: "pixels",
      palette: ["yellow", "blue"],
      cards: [{ rows: ["01", "11"], show: "blank", code: "binary" }],
    }),
    "The card is blank: a grid 2 cells across and 2 down, its colours not shown, with a question mark on it. Beside each row is its code, the row read as a number in binary, blue for 1 and yellow for 0: row 1: 1; row 2: 3.",
  );
  assert.equal(
    pixels.describe({
      kind: "pixels",
      palette: ["white", "red", "blue"],
      cards: [{ rows: ["01", "20"], show: "digits" }],
      ops: ["turn-left"],
    }),
    "The card is a grid 2 cells across and 2 down, a digit in each cell. Row 1: 0 1. Row 2: 2 0. A key below says the colour of each digit: 0 for white, 1 for red and 2 for blue. The card is changed, as written over an arrow: it is turned a quarter turn anticlockwise. A question mark in a dashed box stands for the card that comes out.",
  );
  assert.equal(
    pixels.describe({ kind: "pixels", cards: [{ rows: r2 }, { rows: r2 }], join: "both" }),
    "The first card is a grid 2 cells across and 2 down, each cell white or black. Row 1: white, black. Row 2: black, white. The second card is a grid 2 cells across and 2 down, each cell white or black. Row 1: white, black. Row 2: black, white. The first card and the second card are laid together cell by cell into a new card, each of its cells black where the cells of both cards are black, and white elsewhere, as a table over an arrow shows. A question mark in a dashed box stands for the new card.",
  );
  for (const op of changes)
    assert.match(
      pixels.describe(one({ rows: r2 }, { ops: [op, "mirror"] })),
      /written over an arrow: first [a-z]/,
      op,
    );
  assert.match(
    pixels.describe({
      kind: "pixels",
      cards: [
        { rows: r2, label: "P" },
        { rows: r2, label: "Q" },
      ],
      join: "either",
    }),
    /^Card P is .* Card P and Card Q are laid together .* black where the cell of either card is black, and white where both are white, /,
  );
  assert.match(
    pixels.describe({ kind: "pixels", cards: [{ rows: r2 }, { rows: r2 }], join: "one" }),
    /black where exactly one of the two cells is black, and white where they are alike/,
  );
});

test("every limit refuses with its path", () => {
  const two = (a: Obj, b: Obj, more: Obj = {}) => ({ kind: "pixels", cards: [a, b], ...more });
  const three = ["white", "black", "red"];
  const cases: [Obj, string[]][] = [
    [{ ...one({ rows: r2 }), colour: 1 }, ["scene.colour: not a member of this kind"]],
    [one({ rows: r2 }, { palette: ["white"] }), ["palette: must hold at least 2"]],
    [one({ rows: r2 }, { palette: ["white", "teal"] }), ["palette[1]: must be a colour"]],
    [
      one({ rows: r2 }, { palette: ["white", "white"] }),
      ["palette[1]: white is palette[0] already"],
    ],
    [
      one({ rows: r2 }, { palette: ["white", "black", "red", "blue", "green"] }),
      ["palette: must hold at most 4"],
    ],
    [{ kind: "pixels", cards: [] }, ["cards: must hold at least 1"]],
    [
      { kind: "pixels", cards: [{ rows: r2 }, { rows: r2 }, { rows: r2 }] },
      ["cards: must hold at most 2"],
    ],
    [{ kind: "pixels", cards: ["x"] }, ['cards[0]: must be a card, as {"rows": ["0110", "1001"]}']],
    [one({ rows: r2, size: 2 }), ["cards[0].size: not a member of a card"]],
    [one({ rows: ["01"] }), ["cards[0].rows: must hold at least 2"]],
    [one({ rows: ["01", "1"] }), ["cards[0].rows[1]: has 1 cells, and the first row 2"]],
    [
      one({ rows: ["01", "ab"] }),
      ['cards[0].rows[1]: must be a text of digits, one for each cell, as "0110"'],
    ],
    [
      one({ rows: ["0", "1"] }),
      ["cards[0].rows[0]: must have 2 to 12 cells", "cards[0].rows[1]: must have 2 to 12 cells"],
    ],
    [
      one({ rows: ["0120", "0000"] }),
      ["cards[0].rows[0]: a digit must be the index of a colour of the palette, 0 to 1"],
    ],
    [
      one({ rows: Array.from({ length: 13 }, () => "01") }),
      ["cards[0].rows: must hold at most 12"],
    ],
    [one({ rows: r2, show: "hidden" }), ["cards[0].show: must be one of picture, digits, blank"]],
    [one({ rows: r2, code: "morse" }), ["cards[0].code: must be one of runs, binary"]],
    [
      one({ rows: ["01", "12"], code: "runs" }, { palette: three }),
      ["cards[0].code: a code says rows of two colours, and the palette has 3"],
    ],
    [
      one({ rows: r2, show: "digits", code: "runs" }),
      ["cards[0].code: the digits are the card's code already"],
    ],
    [
      one({ rows: r2, show: "blank" }),
      ["cards[0].code: a blank card needs its code beside it, to tell its picture"],
    ],
    [one({ rows: r2, hide: [1] }), ["cards[0].hide: only a line of a code can be hidden"]],
    [
      one({ rows: r2, show: "blank", code: "runs", hide: [1] }),
      ["cards[0].hide: a blank card's code tells its picture; hide no line of it"],
    ],
    [one({ rows: r2, code: "runs", hide: [3] }), ["cards[0].hide[0]: must be from 1 to 2"]],
    [one({ rows: r2, code: "runs", hide: [1, 1] }), ["cards[0].hide[1]: row 1 is hidden already"]],
    [one({ rows: r2, label: "ABCD" }), ["cards[0].label: at most 3 characters"]],
    [
      two({ rows: r2, label: "A" }, { rows: r2, label: "A" }, { join: "one" }),
      ['cards[1].label: "A" names cards[0] too'],
    ],
    [
      two({ rows: r2 }, { rows: r2 }),
      ["join: two cards are laid together by a rule: both, either or one"],
    ],
    [two({ rows: r2 }, { rows: r2 }, { join: "and" }), ["join: must be one of both, either, one"]],
    [
      two({ rows: r2 }, { rows: r2 }, { join: "one", ops: ["mirror"] }),
      ["ops: two cards are laid together, not changed"],
    ],
    [
      two({ rows: r2 }, { rows: ["011", "100"] }, { join: "one" }),
      ["cards[1].rows: two cards laid together are of one size"],
    ],
    [one({ rows: r2 }, { join: "one" }), ["join: one card has nothing to be laid on"]],
    [one({ rows: r2 }, { ops: [] }), ["ops: must hold at least 1"]],
    [
      one({ rows: r2 }, { ops: ["mirror", "flip", "swap", "mirror"] }),
      ["ops: must hold at most 3"],
    ],
    [one({ rows: r2 }, { ops: ["spin"] }), [`ops[0]: must be one of ${changes.join(", ")}`]],
    [
      one({ rows: ["01", "12"] }, { palette: three, ops: ["swap"] }),
      ["ops: only cards of two colours are laid together or swapped"],
    ],
    [
      two({ rows: ["01", "12"] }, { rows: ["01", "12"] }, { palette: three, join: "one" }),
      ["join: only cards of two colours are laid together or swapped"],
    ],
    [
      one(
        { rows: Array.from({ length: 12 }, () => "010101010101"), code: "runs" },
        { ops: ["delete-even-rows", "delete-even-columns", "turn-right"] },
      ),
      ["cards: too wide to draw side by side; give fewer cells, changes or lines of code"],
    ],
  ];
  for (const [scene, problems] of cases)
    assert.deepEqual(refuse(scene), problems, JSON.stringify(scene));
});
