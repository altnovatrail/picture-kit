import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import {
  type CountersScene,
  counterCount,
  counters,
  nextRows,
  numberOf,
  rowOf,
  sayCells,
  thingsOf,
} from "../src/kinds/counters.ts";
import type { Say } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { check, describe, render } from "../src/render.ts";
import { drawnWords, examples, latin, uses } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  counters.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = counters.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** drawn counts the elements of a class: cells, counters and tiles. */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;

const F = "animal.frog";
const T = "animal.turtle";
const frogs: Obj = {
  kind: "counters",
  cells: [F, F, F, null, T, T],
  goal: [T, T, null, F, F, F],
  moves: ["slide", "jump"],
  ways: [
    { thing: F, way: "right" },
    { thing: T, way: "left" },
  ],
};
const coin = "thing.coin";
const piles: Obj = {
  kind: "counters",
  cells: [coin, null, [coin, coin], coin, coin, [coin, coin], null, coin],
  moves: ["pile"],
  over: 2,
};

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  const scenes = examples("counters") as Obj[];
  assert.ok(scenes.length >= 20);
  for (const [i, scene] of scenes.entries()) {
    const a = paint(scene);
    assert.ok(a.width <= 650, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(scene)).svg, `example ${i}`);
  }
});

test("every cell, counter and move is drawn once, a pile as its two counters", () => {
  const svg = paint(frogs).svg;
  assert.equal(drawn(svg, "cell"), 12);
  assert.equal(drawn(svg, "counter"), 10);
  // Three frogs and two turtles in each row, and one of each on the tiles of the ways.
  assert.equal(uses(svg, "1f438"), 6 + 1);
  assert.equal(uses(svg, "1f422"), 4 + 1);
  // slide, jump, and a way for each of the two.
  assert.equal(drawn(svg, "tile"), 4);
  for (const label of ["Start", "Goal", "slide", "jump over one", "only right", "only left"])
    assert.ok(svg.includes(`>${label}</text>`), label);
  const heap = paint(piles).svg;
  assert.equal(drawn(heap, "cell"), 8);
  assert.equal(drawn(heap, "counter"), 6);
  assert.equal(uses(heap, "1fa99"), 8);
  assert.ok(heap.includes(">over 2 onto one</text>"));
  assert.ok(!heap.includes(">Start</text>"));
  // A ring of eight cells and its goal stand side by side; each cell has its number.
  const ring = paint((examples("counters") as Obj[])[19]!);
  assert.equal(drawn(ring.svg, "cell"), 16);
  assert.equal(drawn(ring.svg, "counter"), 12);
  for (let k = 1; k <= 8; k++) assert.equal(ring.svg.split(`>${k}</text>`).length - 1, 2);
  assert.ok(ring.width < 640 && ring.width > ring.height);
  // A ring of twelve cells is still as wide as the picture allows, its goal below it.
  const twelve = paint({
    kind: "counters",
    cells: [...Array.from({ length: 11 }, () => ({ ball: "red" })), null],
    goal: [null, ...Array.from({ length: 11 }, () => ({ ball: "red" }))],
    moves: ["slide"],
    ring: true,
  });
  assert.ok(twelve.width <= 640, String(twelve.width));
  // Every kind of move has a tile of its own, put on more lines when one would be too wide.
  for (const moves of [["swap"], ["swap-any"], ["pair"], ["capture"]]) {
    const one = paint({ kind: "counters", cells: [F, T, null, null], moves }).svg;
    assert.equal(drawn(one, "tile"), 1, moves[0]);
  }
  const many = paint({
    kind: "counters",
    cells: [F, T, null, null, F, T, null, null, F, T, null, null],
    moves: ["slide", "jump", "swap", "swap-any", "pair"],
  });
  assert.equal(drawn(many.svg, "tile"), 5);
  assert.ok(many.width <= 640);
});

test("the moves lead where their rules say", () => {
  const scene = (more: object) => ({ kind: "counters", ...more }) as CountersScene;
  const rows = (s: CountersScene) =>
    nextRows(s, rowOf(s, s.cells)).map((m) => `${m.from}:${m.to.join("")}`);
  const r = { ball: "red" };
  const b = { ball: "blue" };
  // A frog may only go right, a turtle only left: each kind slides and jumps into the gap.
  const f = frogs as unknown as CountersScene;
  assert.deepEqual(thingsOf(f), [F, T]);
  assert.deepEqual(rows(f), ["1:202244", "2:220244", "4:222404", "5:222440"]);
  // Without ways a counter goes either way; one that would leave the row does not.
  assert.deepEqual(rows(scene({ cells: [r, null, b], moves: ["slide"] })), ["0:024", "2:240"]);
  // On a ring the last cell is next to the first: two jumps of one counter may land alike.
  assert.deepEqual(rows(scene({ cells: [r, b, b, null], moves: ["slide", "jump"], ring: true })), [
    "0:0442",
    "1:2044",
    "1:2044",
    "2:2404",
  ]);
  // Swaps change two counters of different kinds; a swap of a counter with its like changes nothing.
  assert.deepEqual(rows(scene({ cells: [r, b, b], moves: ["swap"] })), ["0:424"]);
  assert.deepEqual(rows(scene({ cells: [r, b, r, b], moves: ["swap"], ring: true })), [
    "0:4224",
    "1:2244",
    "2:2442",
    "3:4422",
  ]);
  assert.deepEqual(rows(scene({ cells: [r, r, b], moves: ["swap-any"] })), ["0:422", "1:242"]);
  // A pair moves together, in its order, into any two empty cells side by side.
  assert.deepEqual(rows(scene({ cells: [r, b, null, null, null], moves: ["pair"] })), [
    "0:00240",
    "0:00024",
  ]);
  // A capture takes off the counter jumped over.
  assert.deepEqual(rows(scene({ cells: [r, r, null, r], moves: ["capture"] })), ["0:0022"]);
  // A pile jumps over exactly so many counters, a pile counting two and empty cells none.
  const p = piles as unknown as CountersScene;
  assert.deepEqual(rowOf(p, p.cells), [2, 0, 3, 2, 2, 3, 0, 2]);
  assert.deepEqual(rows(p), ["0:00332302", "3:30302302", "4:20320303", "7:20323300"]);
  assert.equal(counterCount(rowOf(p, p.cells)), 8);
  assert.equal(numberOf({ card: "12" }), 12);
  assert.equal(numberOf({ ball: "red", label: "7" }), 7);
  assert.equal(numberOf({ ball: "red", label: "A" }), undefined);
  assert.equal(numberOf({ ball: "red" }), undefined);
  assert.equal(numberOf(F), undefined);
});

test("the words say every cell, the goal and the moves, never the moves to the goal", () => {
  assert.equal(
    counters.describe(frogs),
    "A row of 6 cells, numbered 1 to 6 from the left. Cells 1 to 3 hold a frog each, cell 4 is empty, and cells 5 and 6 hold a turtle each. The goal, drawn below: cells 1 and 2 hold a turtle each, cell 3 is empty, and cells 4 to 6 hold a frog each. A move: a counter may slide into an empty cell next to it, or jump over one counter next to it into the empty cell just beyond. Frogs move only to the right and turtles move only to the left.",
  );
  assert.equal(
    counters.describe(piles),
    "A row of 8 cells, numbered 1 to 8 from the left. Cell 1 holds a coin, cell 2 is empty, cell 3 holds a pile of 2 coins, cells 4 and 5 hold a coin each, cell 6 holds a pile of 2 coins, cell 7 is empty, and cell 8 holds a coin. A move: a single counter jumps, either way, over exactly 2 counters onto a single counter, making a pile of two; a pile counts as two counters, empty cells are passed over, and a pile moves no more.",
  );
  const ring = (examples("counters") as Obj[])[19]!;
  assert.match(
    counters.describe(ring),
    /^A ring of 8 cells, numbered 1 to 8 clockwise from the top; cell 8 is next to cell 1\. .* The goal, drawn on the right: /,
  );
  assert.equal(
    counters.describe({
      kind: "counters",
      cells: [{ card: "3" }, { card: "1" }, { card: "2" }],
      moves: ["swap", "swap-any"],
    }),
    'A row of 3 cells, numbered 1 to 3 from the left. Cell 1 holds a card "3", cell 2 holds a card "1" and cell 3 holds a card "2". A move: two counters next to each other may swap places. A move: any two counters may swap places.',
  );
  assert.match(
    counters.describe({ kind: "counters", cells: [F, T, null, null], moves: ["pair"] }),
    /may move together, in their order, into two empty cells next to each other\.$/,
  );
  assert.match(
    counters.describe({ kind: "counters", cells: [F, F, null], moves: ["capture"] }),
    /and the counter jumped over is taken off\.$/,
  );
  assert.equal(sayCells([null, null, null]), "cells 1 to 3 are empty");
});

test("every limit refuses with its path", () => {
  const row = { kind: "counters", cells: [F, null, T], moves: ["slide"] };
  const cases: [Obj, string][] = [
    [{ ...row, colour: "red" }, "scene.colour: not a member of this kind"],
    [{ ...row, moves: [] }, "moves: must hold at least 1"],
    [
      { ...row, moves: ["slide", "hop"] },
      "moves[1]: must be one of slide, jump, swap, swap-any, pair, pile, capture",
    ],
    [{ ...row, moves: ["slide", "slide"] }, "moves[1]: slide is listed already"],
    [
      { ...row, moves: ["slide", "capture"] },
      "moves: capture is a game of its own, the only move of its scene",
    ],
    [{ ...row, moves: ["pile"] }, "over: the move pile jumps over so many counters"],
    [{ ...row, moves: ["pile"], over: 4 }, "over: must be from 1 to 3"],
    [{ ...row, over: 2 }, "over: only the move pile jumps over counters"],
    [{ ...row, ring: "yes" }, "ring: must be true or false"],
    [{ ...row, cells: [F, null] }, "cells: must hold at least 3"],
    [{ ...row, ring: true }, "cells: must hold at least 4"],
    [{ ...row, cells: Array.from({ length: 13 }, () => null) }, "cells: must hold at most 12"],
    [{ ...row, cells: [F, null, "frog"] }, 'cells[2]: "frog" is not an object of the list'],
    [
      { ...row, cells: [F, null, { ask: true }] },
      "cells[2]: a counter is an object, a ball, a shape or a card; null for an empty cell",
    ],
    [
      { ...row, cells: [[F, F], null, T] },
      "cells[0]: a pile stands only in the game of piles, with the move pile",
    ],
    [
      { ...piles, cells: [[coin], null, coin] },
      'cells[0]: a pile is two counters alike, as ["thing.coin", "thing.coin"]',
    ],
    [{ ...piles, cells: [[coin, F], null, coin] }, "cells[0]: a pile is two counters alike"],
    [
      { ...piles, cells: [[coin, "x"], null, coin] },
      'cells[0][1]: "x" is not an object of the list',
    ],
    [{ ...row, cells: [null, null, null] }, "cells: at least one counter stands in the row"],
    [
      { ...row, cells: [F, T, F] },
      "cells: a counter moves into an empty cell, and the row has none",
    ],
    [
      { ...piles, ring: true, cells: [coin, coin, coin, coin] },
      "ring: the game of piles is played on a row",
    ],
    [
      { ...row, moves: ["swap"], ways: [{ thing: F, way: "right" }] },
      "ways: a way is for the moves slide and jump",
    ],
    [
      { ...row, moves: ["slide", "pair"], ways: [{ thing: F, way: "right" }] },
      "ways: a counter moves one way only when it may only slide and jump",
    ],
    [{ ...row, ways: [] }, "ways: must hold at least 1"],
    [
      { ...row, ways: ["right"] },
      'ways[0]: must be a counter and its way, as {"thing": "animal.frog", "way": "right"}',
    ],
    [{ ...row, ways: [{ thing: F, way: "up" }] }, "ways[0].way: must be one of right, left"],
    [
      { ...row, ring: true, cells: [F, null, T, null], ways: [{ thing: F, way: "right" }] },
      "ways[0].way: must be one of clockwise, anticlockwise",
    ],
    [
      { ...row, ways: [{ thing: F, way: "right", fast: 1 }] },
      "ways[0].fast: not a member of a way",
    ],
    [
      { ...row, ways: [{ thing: "fruit.apple", way: "right" }] },
      "ways[0].thing: no such counter stands in the row",
    ],
    [
      { ...row, ways: [{ thing: "frog", way: "right" }] },
      'ways[0].thing: "frog" is not an object of the list',
    ],
    [
      {
        ...row,
        ways: [
          { thing: F, way: "right" },
          { thing: F, way: "left" },
        ],
      },
      "ways[1].thing: has a way already",
    ],
    [{ ...row, goal: [F, T] }, "goal: must hold 3 cells, as the row does"],
    [{ ...row, goal: [F, null, T] }, "goal: is the row itself; the goal is another row"],
    [
      { ...row, goal: [F, null, F] },
      "goal: must hold the same counters as the row; a move keeps every counter",
    ],
    [{ ...row, goal: [null, null, "y"] }, 'goal[2]: "y" is not an object of the list'],
    [
      { kind: "counters", cells: [F, F, null], moves: ["capture"], goal: [T, null, null] },
      "goal: holds a counter the row has not; a capture only takes counters off",
    ],
  ];
  for (const [scene, problem] of cases)
    assert.ok(refuse(scene).includes(problem), `${problem}\n${refuse(scene).join("\n")}`);
  // A capture's goal may hold fewer counters; the game of piles may make piles in its goal.
  assert.deepEqual(
    refuse({ kind: "counters", cells: [F, F, null], moves: ["capture"], goal: [null, null, F] }),
    [],
  );
  assert.deepEqual(
    refuse({ ...piles, cells: [coin, coin, coin, coin], goal: [null, [coin, coin], coin, coin] }),
    [],
  );
  // Swaps need no empty cell.
  assert.deepEqual(refuse({ kind: "counters", cells: [F, T, F], moves: ["swap"] }), []);
});

// The Russian words and the narrow sheet.

const ru: Say = { lang: "ru" };
const narrow: Say = { sheet: "narrow" };
const gallery = examples("counters") as Obj[];

test("the Russian words give the row, the goal and the moves", () => {
  const words: [number, string][] = [
    [
      0,
      "Ряд из 5 клеток, пронумерованных слева направо от 1 до 5. В каждой из клеток 1 и 2 — лягушка; клетка 3 пустая; в каждой из клеток 4 и 5 — черепаха. Цель нарисована ниже: в каждой из клеток 1 и 2 — черепаха; клетка 3 пустая; в каждой из клеток 4 и 5 — лягушка. Ход: фишка может перейти на соседнюю пустую клетку или перепрыгнуть через одну соседнюю фишку на пустую клетку сразу за ней. Лягушки ходят только вправо, черепахи ходят только влево.",
    ],
    [
      5,
      "Ряд из 8 клеток, пронумерованных слева направо от 1 до 8. В каждой из клеток с 1 по 8 — монета. Ход: одиночная фишка прыгает влево или вправо ровно через 2 фишки на одиночную фишку, и получается стопка из двух; стопка считается за две фишки, пустые клетки не считаются, а стопка больше не ходит.",
    ],
    [
      20,
      "Ряд из 6 клеток, пронумерованных слева направо от 1 до 6. В каждой из клеток с 1 по 3 — красный шарик; в каждой из клеток с 4 по 6 — синий шарик. Цель нарисована ниже: в клетке 1 — красный шарик; в клетке 2 — синий шарик; в клетке 3 — красный шарик; в клетке 4 — синий шарик; в клетке 5 — красный шарик; в клетке 6 — синий шарик. Ход: две соседние фишки меняются местами.",
    ],
  ];
  for (const [i, want] of words) assert.equal(describe(gallery[i], ru), want, `example ${i}`);
  assert.match(
    describe(
      { kind: "counters", cells: [coin, null, [coin, coin], coin, coin], moves: ["pile"], over: 1 },
      ru,
    ),
    /клетка 2 пустая; в клетке 3 — стопка/,
  );
  assert.match(
    describe({ kind: "counters", cells: [F, T, F, null, null], moves: ["pair"] }, ru),
    /Ход: две соседние фишки/,
  );
  assert.match(
    describe({ kind: "counters", cells: [F, T, F], moves: ["swap", "swap-any"] }, ru),
    /любые две фишки/,
  );
});

test("every example speaks Russian on both sheets, and a narrow sheet holds it", () => {
  for (const [i, s] of gallery.entries()) {
    for (const say of [ru, { ...ru, ...narrow }]) {
      assert.deepEqual(check(s, say), [], `example ${i}`);
      const r = render(s, noto, say);
      assert.deepEqual(latin(r.alt), [], `example ${i}`);
      assert.deepEqual(latin(drawnWords(r.svg).join(" ")), [], `example ${i}`);
    }
    assert.ok(render(s, noto, narrow).width <= 424, `example ${i}`);
    assert.ok(render(s, noto, { ...ru, ...narrow }).width <= 424, `example ${i}`);
  }
});

test("on a narrow sheet the longest row and all its counters fit, and the goal of a ring stands below it", () => {
  const most = { kind: "counters", cells: Array(12).fill(coin), moves: ["pile"], over: 2 };
  const svg = render(most, noto, narrow);
  assert.ok(svg.width <= 424);
  assert.equal(uses(svg.svg, "1fa99") >= 12, true);
  const ring = gallery.find((s) => s.ring && s.goal)!;
  const wide = render(ring, noto);
  const small = render(ring, noto, narrow);
  assert.ok(small.width < wide.width && small.height > wide.height);
  assert.equal(drawn(small.svg, "cell"), drawn(wide.svg, "cell"));
  assert.match(small.alt, /below/);
});
