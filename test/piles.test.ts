import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import {
  cellName,
  heapOf,
  lengthsOf,
  movesOf,
  type PilesScene,
  pileName,
  piles,
  positionsOf,
  ruleOf,
  startOf,
  wins,
} from "../src/kinds/piles.ts";
import { type Say, tongueOf } from "../src/lang.ts";
import { objects } from "../src/objects.ts";
import { Pen, textWidth } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { check, describe, render } from "../src/render.ts";
import { drawnWords, examples, latin, uses } from "./uses.ts";

function checked(scene: Obj): string[] {
  const problems: string[] = [];
  piles.check(scene, problems);
  return problems;
}

function drawn(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(checked(scene), []);
  const pen = new Pen();
  const size = piles.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

const parts = (svg: string, name: string) => svg.split(`class="${name}"`).length - 1;
const code = (id: string) => objects[id]!.code;
const texts = (svg: string, t: string) => svg.split(`>${t}</text>`).length - 1;
const gallery = examples("piles") as PilesScene[];
const scene = (more: Obj): Obj => ({ kind: "piles", ...more });

test("every counter, pile, cell, square, groove, the piece, the star and the rule are drawn once", () => {
  const heaps = drawn(
    scene({
      game: "piles",
      thing: "thing.coin",
      piles: [{ count: 7 }, { count: 1 }, { count: 12 }],
      take: [1, 2],
    }),
  ).svg;
  assert.equal(uses(heaps, code("thing.coin")), 20);
  assert.equal(parts(heaps, "pile"), 3);
  for (const name of ["pile A", "pile B", "pile C"]) assert.equal(texts(heaps, name), 1, name);
  assert.equal(parts(heaps, "rule"), 1);
  assert.equal(texts(heaps, "A move takes 1 or 2 coins from one pile."), 1);
  assert.equal(texts(heaps, "Whoever takes the last coin wins."), 1);
  assert.equal(texts(heaps, "Two players take turns."), 1);

  const one = drawn(scene({ game: "piles", piles: [{ count: 9 }] })).svg;
  assert.equal(uses(one, code("nature.rock")), 9, "a pile is of rocks unless told");
  assert.equal(parts(one, "pile"), 1);
  assert.equal(one.split("</text>").length - 1, 3, "a pile alone has no name under it");
  const named = drawn(scene({ game: "piles", piles: [{ count: 2, label: "Ann" }] })).svg;
  assert.equal(texts(named, "Ann"), 1);
  const balls = drawn(gallery[25] as unknown as Obj).svg;
  assert.equal(balls.split('fill="#3cae5c"').length - 1, 9);
  for (const name of ["X", "Y", "Z"]) assert.equal(texts(balls, name), 1, name);

  const strip = drawn(gallery[16] as unknown as Obj).svg;
  assert.equal(parts(strip, "cell"), 20);
  for (let c = 1; c <= 20; c++) assert.equal(texts(strip, String(c)), 1, `cell ${c}`);
  assert.equal(parts(strip, "counter"), 1);
  assert.equal(uses(strip, code("animal.snail")), 1);
  assert.equal(uses(strip, code("nature.star")), 1);
  assert.equal(texts(strip, "A move takes the snail 1, 2, 3 or 4 cells to the right."), 1);

  const bar = drawn(gallery[19] as unknown as Obj).svg;
  assert.equal(parts(bar, "bar"), 1);
  assert.equal(parts(bar, "square"), 35);
  assert.equal(parts(bar, "groove"), 4 + 6);
  assert.equal(texts(bar, "Ada and Ian take turns; Ada moves first."), 1);

  const board = drawn(gallery[15] as unknown as Obj).svg;
  assert.equal(parts(board, "cell"), 49);
  assert.equal(parts(board, "piece"), 1);
  assert.equal(uses(board, code("nature.star")), 1);
  for (const label of ["a", "b", "c", "d", "e", "f", "g", "1", "2", "3", "4", "5", "6", "7"])
    assert.equal(texts(board, label), 1, label);
  // The queen's crown has a ball on each of its four tips; a rook and a king have none.
  assert.equal(board.split("<circle").length - 1, 4);
  assert.equal(texts(board, "A move takes the queen any number of cells"), 1);
  assert.equal(texts(board, "left, down, or diagonally left and down."), 1);
  for (const at of [gallery[6], gallery[11]]) {
    const svg = drawn(at as unknown as Obj).svg;
    assert.equal(parts(svg, "piece"), 1);
    assert.equal(svg.split("<circle").length - 1, 0);
  }
});

test("the game's own working: positions, moves, who wins, how long it lasts and the heaps", () => {
  const take12 = gallery[0]!;
  assert.deepEqual(startOf(take12), [5]);
  assert.deepEqual(
    movesOf(take12, [5]).map((m) => m.to),
    [[4], [3]],
  );
  assert.ok(wins(take12, [5]));
  assert.ok(!wins(take12, [3]));
  assert.ok(!wins(take12, [0]), "with no counter left, the one to move has lost");
  const misere = gallery[13]!;
  assert.ok(wins(misere, [0]), "whoever took the last counter lost");
  assert.ok(!wins(misere, [1]));
  assert.ok(!wins(misere, [4]));
  const nim = gallery[12]!;
  assert.deepEqual(startOf(nim), [1, 2, 3]);
  assert.equal(positionsOf(nim), 24);
  assert.equal(movesOf(nim, [1, 2, 3]).length, 6);
  assert.ok(!wins(nim, [1, 2, 3]));
  assert.ok(wins(nim, [1, 2, 2]));
  // A strip counts the cells left to the star; a bar the breaks left; a board the rows and columns to a1.
  assert.deepEqual(startOf(gallery[1]!), [6]);
  assert.deepEqual(startOf(gallery[7]!), [11]);
  assert.deepEqual(movesOf(gallery[7]!, [11]), [{ to: [10], pile: 0, take: 1 }]);
  assert.deepEqual(lengthsOf(gallery[7]!, [11]), [11]);
  assert.deepEqual(lengthsOf(gallery[0]!, [5]), [3, 4, 5]);
  assert.deepEqual(startOf(gallery[6]!), [2, 3]);
  assert.deepEqual(
    movesOf(gallery[11]!, [4, 5]).map((m) => m.to),
    [
      [3, 5],
      [4, 4],
      [3, 4],
    ],
  );
  assert.equal(movesOf(gallery[14]!, [5, 7]).length, 12);
  assert.equal(movesOf(gallery[15]!, [6, 4]).length, 14);
  assert.ok(!wins(gallery[15]!, [2, 1]), "a queen's b3 loses for the one to move");
  assert.ok(!wins(gallery[15]!, [5, 3]));
  assert.ok(wins(gallery[15]!, [4, 4]));
  assert.ok(!wins(gallery[14]!, [3, 3]), "a rook on the diagonal loses for the one to move");
  assert.deepEqual(heapOf(1), [1]);
  assert.deepEqual(heapOf(5), [3, 2]);
  assert.deepEqual(heapOf(10), [4, 3, 2, 1]);
  assert.deepEqual(heapOf(23), [7, 6, 5, 4, 1]);
  assert.deepEqual(heapOf(36), [8, 7, 6, 5, 4, 3, 2, 1]);
  assert.equal(cellName(3, 2), "c2");
  assert.equal(cellName(8, 8), "h8");
  assert.equal(pileName(gallery[17]!, 3), "D");
  assert.equal(pileName(gallery[25]!, 0), "X");
  assert.deepEqual(ruleOf(gallery[3]!), [
    "A move breaks one piece along a groove into two.",
    "Whoever cannot move loses.",
    "Ann and Ben take turns; Ann moves first.",
  ]);
});

test("each limit refuses with its path", () => {
  const heap = { game: "piles", piles: [{ count: 5 }] };
  const strip = { game: "strip", strip: { cells: 10, at: 1 }, take: [1, 2] };
  const board = { game: "board", board: { rows: 5, columns: 5, piece: "rook", at: [4, 5] } };
  const cases: [Obj, string][] = [
    [scene({ ...heap, size: 3 }), "scene.size: not a member of this kind"],
    [scene({ game: "dice" }), "game: must be one of piles, strip, bar, board"],
    [scene({ ...heap, strip: strip.strip }), "strip: a game of piles has none"],
    [scene({ ...strip, last: "loses" }), "last: a game of strip has none"],
    [scene({ ...board, take: [1] }), "take: a game of board has none"],
    [scene({ ...board, thing: "animal.frog" }), "thing: a game of board draws its own piece"],
    [
      scene({ game: "bar", bar: { rows: 2, columns: 2 }, thing: "thing.coin" }),
      "thing: a game of bar draws its own chocolate",
    ],
    [scene({ ...heap, thing: "animal.dragonx" }), 'thing: "animal.dragonx" is not an object'],
    [scene({ ...heap, thing: "nature.star" }), "thing: must be a counter"],
    [scene({ ...strip, thing: { ask: true } }), "thing: must be a counter"],
    [scene({ ...heap, players: ["Ann"] }), "players: must hold at least 2"],
    [scene({ ...heap, players: ["Ann", "Annabel"] }), "players[1]: at most 6 characters"],
    [scene({ ...heap, players: ["Ann", "Ann"] }), "players[1]: is the same name as players[0]"],
    [scene({ game: "piles" }), "piles: give the piles"],
    [scene({ game: "piles", piles: [] }), "piles: must hold at least 1"],
    [
      scene({ game: "piles", piles: Array.from({ length: 5 }, () => ({ count: 1 })) }),
      "piles: must hold at most 4",
    ],
    [scene({ game: "piles", piles: [3] }), "piles[0]: must be a pile"],
    [scene({ game: "piles", piles: [{ count: 37 }] }), "piles[0].count: must be from 1 to 36"],
    [scene({ game: "piles", piles: [{ count: 0 }] }), "piles[0].count: must be from 1 to 36"],
    [scene({ game: "piles", piles: [{ count: 2, size: 1 }] }), "piles[0].size: not a member"],
    [
      scene({ game: "piles", piles: [{ count: 2, label: "A" }, { count: 3 }] }),
      "piles[1].label: label every pile or none",
    ],
    [
      scene({ game: "piles", piles: [{ count: 2, label: "Bigpile" }] }),
      "piles[0].label: at most 6 characters",
    ],
    [
      scene({
        game: "piles",
        piles: [
          { count: 2, label: "A" },
          { count: 3, label: "A" },
        ],
      }),
      "piles[1].label: A labels an earlier pile",
    ],
    [scene({ ...heap, take: [] }), "take: must hold at least 1"],
    [scene({ ...heap, take: [1, 2, 3, 4, 5] }), "take: must hold at most 4"],
    [scene({ ...heap, take: [2, 3] }), "take: must start at 1"],
    [scene({ ...heap, take: [1, 3, 3] }), "take: list the amounts from the smallest up"],
    [scene({ ...heap, take: [1, 40] }), "take[1]: must be from 1 to 36"],
    [scene({ ...heap, last: "draws" }), "last: must be one of wins, loses"],
    [scene({ game: "strip", take: [1] }), "strip: must be a strip"],
    [scene({ ...strip, strip: { cells: 21, at: 1 } }), "strip.cells: must be from 3 to 20"],
    [scene({ ...strip, strip: { cells: 10, at: 10 } }), "strip.at: must be from 1 to 9"],
    [scene({ ...strip, strip: { cells: 10, at: 1, star: 2 } }), "strip.star: not a member"],
    [scene({ ...strip, take: undefined }), "take: give the steps a move may take"],
    [scene({ ...strip, take: [1, 7] }), "take[1]: must be from 1 to 6"],
    [scene({ game: "bar" }), "bar: must be a bar"],
    [scene({ game: "bar", bar: { rows: 9, columns: 2 } }), "bar.rows: must be from 1 to 8"],
    [scene({ game: "bar", bar: { rows: 2, columns: 0 } }), "bar.columns: must be from 1 to 8"],
    [
      scene({ game: "bar", bar: { rows: 1, columns: 1 } }),
      "bar: a bar of one square has no groove",
    ],
    [scene({ game: "bar", bar: { rows: 2, columns: 2, cut: 1 } }), "bar.cut: not a member"],
    [scene({ game: "board" }), "board: must be a board"],
    [
      scene({ game: "board", board: { ...board.board, rows: 9 } }),
      "board.rows: must be from 2 to 8",
    ],
    [
      scene({ game: "board", board: { ...board.board, columns: 1 } }),
      "board.columns: must be from 2 to 8",
    ],
    [
      scene({ game: "board", board: { ...board.board, piece: "knight" } }),
      "board.piece: must be one of rook, king, queen",
    ],
    [scene({ game: "board", board: { ...board.board, at: [4] } }), "board.at: must be the piece's"],
    [
      scene({ game: "board", board: { ...board.board, at: [6, 1] } }),
      "board.at[0]: must be from 1 to 5",
    ],
    [
      scene({ game: "board", board: { ...board.board, at: [1, 6] } }),
      "board.at[1]: must be from 1 to 5",
    ],
    [
      scene({ game: "board", board: { ...board.board, at: [1, 1] } }),
      "board.at: the piece stands on the star",
    ],
    [
      scene({ game: "board", board: { ...board.board, colour: "red" } }),
      "board.colour: not a member",
    ],
    [
      scene({ game: "piles", piles: [{ count: 36 }, { count: 36 }, { count: 3 }] }),
      "piles: the game has 5476 positions, more than 4096 to work out",
    ],
    [
      scene({ game: "piles", piles: [{ count: 36 }, { count: 30 }, { count: 2 }] }),
      "piles: the picture would be 624 px wide, more than 616",
    ],
  ];
  for (const [s, problem] of cases) {
    const found = checked(s);
    assert.ok(
      found.some((p) => p.startsWith(problem)),
      `expected "${problem}", got ${JSON.stringify(found)}`,
    );
  }
});

test("the words give every pile and its count, the cells, the counter's cell, the bar's rows and columns, the board, the piece's cell and the rule, and never who wins, the move that wins or which positions lose", () => {
  assert.equal(
    piles.describe(gallery[0] as unknown as Obj),
    "A pile of 5 shells. A move takes 1 or 2 shells from the pile. Whoever takes the last shell wins. Mia and Tom take turns; Mia moves first.",
  );
  assert.equal(
    piles.describe(gallery[17] as unknown as Obj),
    "4 piles of coins, left to right: pile A has 4, pile B has 1, pile C has 5 and pile D has 2. A move takes any number of coins from one pile. Whoever takes the last coin wins. Two players take turns.",
  );
  assert.equal(
    piles.describe(gallery[25] as unknown as Obj),
    "3 piles of green balls, left to right: pile X has 2, pile Y has 3 and pile Z has 4. A move takes any number of green balls from one pile. Whoever takes the last green ball loses. Two players take turns.",
  );
  assert.equal(
    piles.describe(scene({ game: "piles", piles: [{ count: 1, label: "Heap" }], take: [1] })),
    "A pile of 1 rock, labelled Heap. A move takes 1 rock from the pile. Whoever takes the last rock wins. Two players take turns.",
  );
  assert.equal(
    piles.describe(gallery[10] as unknown as Obj),
    "A strip of 12 cells, numbered 1 to 12 from the left. A blue ball is on cell 1, and a star marks cell 12, the last. A move takes the blue ball 1 or 2 cells to the right. Whoever brings it to the star wins. Two players take turns.",
  );
  assert.equal(
    piles.describe(scene({ game: "strip", strip: { cells: 5, at: 2 }, take: [1] })),
    "A strip of 5 cells, numbered 1 to 5 from the left. A red ball is on cell 2, and a star marks cell 5, the last. A move takes the red ball 1 cell to the right. Whoever brings it to the star wins. Two players take turns.",
  );
  assert.equal(
    piles.describe(gallery[7] as unknown as Obj),
    "A whole bar of chocolate of 3 rows of 4 squares each, with grooves between the squares. A move breaks one piece along a groove into two. Whoever cannot move loses. Two players take turns.",
  );
  assert.match(
    piles.describe(scene({ game: "bar", bar: { rows: 1, columns: 6 } })),
    /^A whole bar of chocolate of one row of 6 squares, with grooves/,
  );
  assert.equal(
    piles.describe(gallery[11] as unknown as Obj),
    "A board of 6 rows and 6 columns: the columns a to f from the left, the rows 1 to 6 from the bottom. A king stands on f5, and a star marks a1, the bottom left corner. A move takes the king one cell left, down, or diagonally left and down. Whoever brings it to the star wins. Two players take turns.",
  );
  assert.match(
    piles.describe(gallery[6] as unknown as Obj),
    /A rook stands on d3, .* A move takes the rook any number of cells left or down\. Whoever brings it to the star wins\. Eva and Sam take turns; Eva moves first\.$/,
  );
  for (const [i, s] of gallery.entries()) {
    const words = piles.describe(s as unknown as Obj);
    assert.doesNotMatch(words, /\b(?:wins with|winning|lose[sd]? the game|should|must)\b/, `${i}`);
    if (s.players) assert.equal(words.split(s.players[1]).length - 1, 1, `example ${i}`);
  }
});

test("every example passes, keeps to its width and draws the same bytes twice", () => {
  const scenes = gallery as unknown as Obj[];
  const grades = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/grades/piles.json"), "utf8"),
  ) as { grade: number; why: string; skills?: string[] }[];
  assert.ok(scenes.length >= 24);
  assert.equal(grades.length, scenes.length);
  const least = { 4: 14, 5: 6, 6: 6 } as Record<number, number>;
  for (const [g, most] of Object.entries(least))
    assert.ok(grades.filter((x) => x.grade === Number(g)).length >= most, `grade ${g}`);
  for (const [i, s] of scenes.entries()) {
    const a = drawn(s);
    assert.ok(a.width <= 640, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, drawn(structuredClone(s)).svg, `example ${i}`);
    for (const m of a.svg.matchAll(/font-size="([\d.]+)"/g))
      assert.ok(Number(m[1]) >= 14, `example ${i}: text of ${m[1]} px`);
    const p = s as unknown as PilesScene;
    if (p.game === "piles" && typeof p.thing === "string")
      assert.equal(
        uses(a.svg, code(p.thing)),
        p.piles!.reduce((all, x) => all + x.count, 0),
        `example ${i}`,
      );
  }
});

// The Russian words and the narrow sheet.

const ru: Say = { lang: "ru", texts: { Ian: "Иан", Oli: "Оли", Heap: "Куча" } };
const narrow: Say = { sheet: "narrow" };

test("the Russian words give the game, its position and its rule, and the card says the rule too", () => {
  const words: [number, string][] = [
    [
      0,
      "Кучка, в ней 5 ракушек. Один ход: 1 или 2 ракушки из кучки. Кому достанется последняя ракушка, тот выигрывает. Мия и Том ходят по очереди; начинает Мия.",
    ],
    [
      25,
      "3 кучки, в них зелёные шарики; слева направо: в кучке X — 2, в кучке Y — 3 и в кучке Z — 4. Один ход: любое число зелёных шариков из одной кучки. Кому достанется последний зелёный шарик, тот проигрывает. Два игрока ходят по очереди.",
    ],
    [
      28,
      "Полоска из 12 клеток, пронумерованных слева направо от 1 до 12. На клетке 2 — кролик, а на последней клетке, 12, — звезда. Один ход: кролик сдвигается вправо на 1, 2 или 3 клетки. Выигрывает тот, кто попадёт на звезду. Кофи и Лена ходят по очереди; начинает Кофи.",
    ],
    [
      30,
      "Доска, 6 рядов и 6 столбцов: столбцы слева направо от a до f, ряды снизу вверх от 1 до 6. На f4 стоит ладья, а на a1, в левом нижнем углу, — звезда. Один ход: ладья идёт на любое число клеток влево или вниз. Выигрывает тот, кто попадёт на звезду. Ада и Хьюго ходят по очереди; начинает Ада.",
    ],
    [
      31,
      "Целая плитка шоколада: 3 ряда по 7 долек, между дольками бороздки. Один ход: разломить один кусок по бороздке на два. Кто не может сделать ход, тот проигрывает. Мила и Омар ходят по очереди; начинает Мила.",
    ],
  ];
  for (const [i, want] of words) assert.equal(describe(gallery[i], ru), want, `example ${i}`);
  assert.equal(
    describe(scene({ game: "piles", piles: [{ count: 1, label: "Heap" }], take: [1] }), ru).split(
      ".",
    )[1],
    " Один ход: 1 камень из кучки",
  );
  assert.match(describe(scene({ game: "bar", bar: { rows: 1, columns: 6 } }), ru), /6 долек/);
  for (const piece of ["king", "queen"])
    assert.match(
      describe(scene({ game: "board", board: { rows: 5, columns: 4, piece, at: [4, 5] } }), ru),
      piece === "king" ? /на d5 стоит король/i : /на d5 стоит ферзь/i,
    );
  const two = drawnWords(render(gallery[29], noto, ru).svg);
  for (const line of [
    "Один ход: любое число пуговиц из одной кучки.",
    "Кому достанется последняя пуговица, тот выигрывает.",
    "Амир и София ходят по очереди; начинает Амир.",
    "кучка A",
    "кучка B",
  ])
    assert.ok(two.includes(line), `${line}: ${JSON.stringify(two)}`);
});

test("every example speaks Russian on both sheets, with no word left in English", () => {
  for (const [i, s] of gallery.entries())
    for (const say of [ru, { ...ru, ...narrow }]) {
      assert.deepEqual(check(s, say), [], `example ${i}`);
      const r = render(s, noto, say);
      assert.deepEqual(latin(r.alt), [], `example ${i}`);
      assert.deepEqual(latin(drawnWords(r.svg).join(" ")), [], `example ${i}`);
    }
});

test("a pile's own label too long in Russian is refused with its path, and one just as long is not", () => {
  const labelled = scene({ game: "piles", piles: [{ count: 3, label: "Heap" }] });
  assert.deepEqual(check(labelled, { lang: "ru", texts: { Heap: "Кучкаа" } }), []);
  assert.deepEqual(check(labelled, { lang: "ru", texts: { Heap: "Кучищаа" } }), [
    'piles[0].label: "Кучищаа" has more than 6 characters in ru; give a shorter one',
  ]);
});

test("a narrow sheet holds every game within a phone, and the words tell of piles in several rows", () => {
  for (const [i, s] of gallery.entries())
    for (const say of [narrow, { ...ru, ...narrow }])
      assert.ok(render(s, noto, say).width <= 424, `example ${i}`);
  assert.match(
    describe(gallery[17], narrow),
    /^4 piles of coins, in 2 rows, read row by row, left to right: pile A has 4, pile B has 1,/,
  );
  assert.match(describe(gallery[17], { ...ru, ...narrow }), /2 ряда, в каждом слева направо/);
  // Two small piles stand side by side, and the words are those of a wide sheet.
  assert.equal(describe(gallery[8], narrow), describe(gallery[8]));
});

test("a strip of up to 20 cells keeps its numbers and its counter readable on a phone", () => {
  for (let cells = 3; cells <= 20; cells++) {
    const strip = scene({ game: "strip", strip: { cells, at: cells - 1 }, take: [1] });
    assert.deepEqual(check(strip, narrow), []);
    const pen = new Pen(new Set(), tongueOf(narrow));
    const { width } = piles.draw(strip, pen);
    assert.ok(width <= 424, `${cells} cells: ${width} wide`);
    const svg = pen.markup();
    const k = Math.min(1, 358 / width);
    assert.ok(pen.least * k >= 9, `${cells} cells: ${pen.least * k} px`);
    assert.equal(parts(svg, "cell"), cells);
    // The numbers stand a gap apart, every one of them.
    const at = [...svg.matchAll(/<text x="([\d.]+)"[^>]*font-size="([\d.]+)"[^>]*>(\d+)<\/text>/g)];
    assert.deepEqual(
      at.map((m) => Number(m[3])),
      Array.from({ length: cells }, (_, i) => i + 1),
    );
    for (let i = 1; i < at.length; i++) {
      const half = (m: RegExpMatchArray) => textWidth(m[3]!, Number(m[2])) / 2;
      const gap = Number(at[i]![1]) - Number(at[i - 1]![1]) - half(at[i]!) - half(at[i - 1]!);
      assert.ok(gap >= 3, `${cells} cells: ${gap} px before ${i + 1}`);
    }
  }
});

test("no line of the rule's card breaks a list of amounts", () => {
  const strip = scene({
    game: "strip",
    thing: "animal.frog",
    strip: { cells: 10, at: 1 },
    take: [1, 2, 3],
    players: ["Omar", "Tala"],
  });
  assert.deepEqual(check(strip, narrow), []);
  assert.deepEqual(drawnWords(render(strip, noto, narrow).svg).slice(0, 2), [
    "A move takes the frog",
    "1, 2 or 3 cells to the right.",
  ]);
});
