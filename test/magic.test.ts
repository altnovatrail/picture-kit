import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { type MagicScene, magic, magicLines } from "../src/kinds/magic.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { colorNames } from "../src/style.ts";
import { drawnWords, latin } from "./uses.ts";

function checked(scene: Obj): string[] {
  const problems: string[] = [];
  magic.check(scene, problems);
  return problems;
}

function drawn(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(checked(scene), []);
  const pen = new Pen();
  const size = magic.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

function parts(svg: string, name: string): number {
  return svg.split(`class="${name}"`).length - 1;
}

function count(svg: string, piece: string): number {
  return svg.split(piece).length - 1;
}

/** centres lists the centres of the slots in the order they are drawn, which is the order of slots. */
function centres(svg: string): { x: number; y: number }[] {
  return [...svg.matchAll(/<(circle|rect) class="slot"([^>]*)>/g)].map((m) => {
    const a = Object.fromEntries(
      [...m[2]!.matchAll(/([\w-]+)="([^"]*)"/g)].map((v) => [v[1]!, Number(v[2])]),
    );
    return m[1] === "circle"
      ? { x: a.cx!, y: a.cy! }
      : { x: a.x! + a.width! / 2, y: a.y! + a.height! / 2 };
  });
}

/** Every figure with its number of slots, of lines and of lines drawn as edges. */
const figures: [Obj, number, number, number][] = [
  [{ shape: "triangle" }, 6, 3, 3],
  [{ shape: "triangle", perSide: 4 }, 9, 3, 3],
  [{ shape: "triangle", perSide: 5 }, 12, 3, 3],
  [{ shape: "triangle", centre: true }, 7, 6, 6],
  [{ shape: "triangle", perSide: 5, centre: true }, 13, 6, 6],
  [{ shape: "square" }, 8, 4, 4],
  [{ shape: "square", perSide: 4 }, 12, 4, 4],
  [{ shape: "square", perSide: 5 }, 16, 4, 4],
  [{ shape: "star" }, 10, 5, 5],
  [{ shape: "star", points: 6 }, 12, 6, 6],
  [{ shape: "wheel", lines: 2 }, 5, 2, 2],
  [{ shape: "wheel" }, 7, 3, 3],
  [{ shape: "wheel", lines: 4 }, 9, 4, 4],
  [{ shape: "wheel", lines: 4, perArm: 2 }, 17, 4, 4],
  [{ shape: "cross" }, 5, 2, 0],
  [{ shape: "cross", arm: 3 }, 13, 2, 0],
  [{ shape: "grid" }, 9, 6, 0],
  [{ shape: "grid", rows: 2, columns: 5 }, 10, 7, 0],
  [{ shape: "grid", rows: 5, columns: 5, diagonals: true }, 25, 12, 0],
];

const cells = (shape: unknown) => shape === "cross" || shape === "grid";

/** full gives a figure every member: an ask in the first slot, numbers, a tag on every line but the first, twelve cards. */
function full(figure: Obj, slots: number, lines: number, slot?: string): Obj {
  return {
    kind: "magic",
    ...figure,
    ...(slot ? { slot } : {}),
    slots: Array.from({ length: slots }, (_, i) => (i === 0 ? { ask: true } : i)),
    ...(figure.shape === "star"
      ? {}
      : { sums: Array.from({ length: lines }, (_, i) => (i === 0 ? null : 100 + i)) }),
    pool: Array.from({ length: 12 }, (_, i) => 20 + i),
  };
}

test("every slot, line, tag and card is drawn once, and the picture keeps to its width", () => {
  for (const [figure, slots, lines, edges] of figures)
    for (const slot of cells(figure.shape) ? [undefined] : ["circle", "box"]) {
      const scene = full(figure, slots, lines, slot);
      const name = `${JSON.stringify(figure)} ${slot ?? ""}`;
      const { svg, width, height } = drawn(scene);
      assert.equal(parts(svg, "slot"), slots, name);
      assert.equal(magicLines(scene as unknown as MagicScene).length, lines, name);
      assert.equal(parts(svg, "tag"), figure.shape === "star" ? 0 : lines - 1, name);
      assert.equal(parts(svg, "card"), 12, name);
      assert.equal(count(svg, 'stroke-width="3"'), edges, name);
      // the asked slot is dashed with a bare "?" in it; a cell holds the dashed circle with "?"
      assert.equal(count(svg, 'stroke-dasharray="6 5"'), cells(figure.shape) ? 0 : 1, name);
      assert.equal(count(svg, 'stroke-dasharray="5 4"'), cells(figure.shape) ? 1 : 0, name);
      assert.equal(count(svg, ">?<"), 1, name);
      assert.ok(width <= 640 && height <= 640, `${name}: ${width} × ${height}`);
    }
});

test("each line runs straight through its slots, and frames share their corners", () => {
  for (const [figure, slots, lines] of figures) {
    const scene = full(figure, slots, lines);
    const at = centres(drawn(scene).svg);
    const all = magicLines(scene as unknown as MagicScene);
    for (const line of all) {
      assert.equal(new Set(line).size, line.length);
      const a = at[line[0]!]!;
      const b = at[line[line.length - 1]!]!;
      const long = Math.hypot(b.x - a.x, b.y - a.y);
      for (const j of line) {
        const p = at[j]!;
        const off = Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / long;
        assert.ok(off < 0.5, `${JSON.stringify(figure)}: slot ${j} is ${off} off its line`);
      }
    }
    const on = Array.from({ length: slots }, (_, i) => all.filter((l) => l.includes(i)).length);
    if (figure.shape === "star") assert.ok(on.every((k) => k === 2));
    if (figure.shape === "wheel") assert.deepEqual(on, [lines, ...Array(slots - 1).fill(1)]);
    if (figure.shape === "square" || (figure.shape === "triangle" && !figure.centre)) {
      const side = (figure.perSide as number | undefined) ?? 3;
      const corners = on.filter((k, i) => k === 2 && i % (side - 1) === 0).length;
      assert.equal(corners, figure.shape === "square" ? 4 : 3);
      assert.equal(on.filter((k) => k === 1).length, slots - corners);
    }
  }
  // A triangle's medians run from each corner through the centre to the middle of the side across.
  assert.deepEqual(
    magicLines({ kind: "magic", shape: "triangle", centre: true, slots: [] } as MagicScene).slice(
      3,
    ),
    [
      [0, 6, 3],
      [2, 6, 5],
      [4, 6, 1],
    ],
  );
  assert.deepEqual(
    magicLines({ kind: "magic", shape: "star", slots: [] } as MagicScene)[0],
    [0, 1, 3, 4],
  );
});

test("numbers, letters, things, fills and asked sums stand where the scene puts them", () => {
  const { svg } = drawn({
    kind: "magic",
    shape: "wheel",
    slot: "box",
    slots: [
      { value: 5, fill: "orange" },
      "A",
      { thing: "fruit.pear" },
      { fill: "green" },
      { thing: { shape: "star", color: "red" } },
      null,
      { ask: true },
    ],
    sums: [{ ask: true }, null, 12],
    pool: ["B", 7],
  });
  assert.equal(count(svg, 'href="#e1f350"'), 1);
  assert.equal(parts(svg, "tag"), 2);
  assert.equal(count(svg, ">?<"), 2);
  assert.match(svg, />A</);
  assert.match(svg, />B</);
  assert.match(svg, />12</);
});

const triangle = { kind: "magic", shape: "triangle", slots: [1, null, 2, null, 3, null] };
const grid = { kind: "magic", shape: "grid", slots: Array(9).fill(null) };

test("each limit refuses with its path and what to write instead", () => {
  const cases: [Obj, string[]][] = [
    [{ ...triangle, size: 3 }, ["scene.size: not a member of this kind"]],
    [
      { ...triangle, shape: "circle" },
      ["shape: must be one of triangle, square, star, wheel, cross, grid"],
    ],
    [{ ...triangle, points: 5 }, ["points: is for a star, not a triangle"]],
    [{ ...grid, perSide: 3 }, ["perSide: is for a triangle or a square, not a grid"]],
    [
      { ...triangle, shape: "square", centre: true, slots: Array(8).fill(null) },
      ["centre: is for a triangle, not a square"],
    ],
    [{ ...triangle, lines: 3 }, ["lines: is for a wheel, not a triangle"]],
    [{ ...grid, perArm: 2 }, ["perArm: is for a wheel, not a grid"]],
    [{ ...grid, arm: 2 }, ["arm: is for a cross, not a grid"]],
    [{ ...triangle, rows: 3 }, ["rows: is for a grid, not a triangle"]],
    [
      { ...grid, slot: "box" },
      ["slot: is for a triangle, a square, a star or a wheel, not a grid"],
    ],
    [
      { kind: "magic", shape: "star", slots: Array(10).fill(null), sums: Array(5).fill(9) },
      ["sums: is for a triangle, a square, a wheel, a cross or a grid, not a star"],
    ],
    [{ ...triangle, centre: "yes" }, ["centre: must be true or false"]],
    [{ ...triangle, perSide: 6 }, ["perSide: must be from 3 to 5"]],
    [{ ...triangle, perSide: 3.5 }, ["perSide: must be a whole number"]],
    [{ ...triangle, shape: "star", points: 7 }, ["points: must be from 5 to 6"]],
    [{ ...triangle, shape: "wheel", lines: 5 }, ["lines: must be from 2 to 4"]],
    [{ ...triangle, shape: "wheel", perArm: 3 }, ["perArm: must be from 1 to 2"]],
    [{ ...triangle, shape: "cross", arm: 4 }, ["arm: must be from 1 to 3"]],
    [{ ...grid, rows: 6 }, ["rows: must be from 2 to 5"]],
    [{ ...grid, columns: 1 }, ["columns: must be from 2 to 5"]],
    [{ ...triangle, slot: "star" }, ["slot: must be one of circle, box"]],
    [
      { ...triangle, perSide: 4, centre: true },
      [
        "centre: needs an odd perSide, 3 or 5, so that each line from a corner ends in the middle slot of the side across",
      ],
    ],
    [
      { ...grid, rows: 3, columns: 4, diagonals: true },
      ["diagonals: only a square grid, as many rows as columns, has diagonals"],
    ],
    [
      { ...triangle, slots: [1, 2, 3] },
      [
        "slots: must hold 6 entries, one for each place, clockwise from the top corner, the middle last",
      ],
    ],
    [
      { ...grid, slots: 9 },
      [
        "slots: must hold 9 entries, one for each place, row by row from the top, each row from the left",
      ],
    ],
    [
      { ...triangle, slots: [1, "?", 2, null, 3, null] },
      ['slots[1]: write {"ask": true} for the place the question asks'],
    ],
    [{ ...triangle, slots: [1, 10001, 2, null, 3, null] }, ["slots[1]: must be from 0 to 10000"]],
    [{ ...triangle, slots: [1, "ABCDEF", 2, null, 3, null] }, ["slots[1]: at most 5 characters"]],
    [
      { ...triangle, slots: [1, " A", 2, null, 3, null] },
      ["slots[1]: no spaces before or after the text"],
    ],
    [
      { ...triangle, slots: [1, true, 2, null, 3, null] },
      [
        'slots[1]: must be a whole number from 0 to 10000, a text of at most 5 characters, null for an empty place, {"ask": true}, or an object with a fill and one of value, thing and ask',
      ],
    ],
    [
      { ...triangle, slots: [1, { value: 4, ask: true }, 2, null, 3, null] },
      ["slots[1]: holds one of value, thing and ask, not value and ask"],
    ],
    [
      { ...triangle, slots: [1, { size: 2 }, 2, null, 3, null] },
      ["slots[1].size: not a member of this kind"],
    ],
    [
      { ...triangle, slots: [1, { thing: "fruit.durian" }, 2, null, 3, null] },
      ['slots[1].thing: "fruit.durian" is not an object of the list'],
    ],
    [
      { ...triangle, slots: [1, { thing: { card: "A" } }, 2, null, 3, null] },
      ["slots[1].thing: must be an object id, a ball or a shape"],
    ],
    [{ ...triangle, slots: [1, { ask: false }, 2, null, 3, null] }, ["slots[1].ask: must be true"]],
    [
      { ...triangle, slots: [1, { fill: "teal" }, 2, null, 3, null] },
      [`slots[1].fill: must be a colour: ${colorNames.join(", ")}`],
    ],
    [
      { ...triangle, sums: [9, 9] },
      [
        "sums: must hold 3, one for each line: the right side, the bottom side, the left side; null where no tag is shown",
      ],
    ],
    [
      { ...triangle, sums: [9, { ask: true, value: 9 }, 9] },
      ['sums[1]: must be a whole number, null or {"ask": true}'],
    ],
    [{ ...triangle, sums: [9, 100000, 9] }, ["sums[1]: must be from 0 to 99999"]],
    [{ ...triangle, pool: [] }, ["pool: must hold at least 1"]],
    [{ ...triangle, pool: Array(13).fill(1) }, ["pool: must hold at most 12"]],
    [{ ...triangle, pool: [10001] }, ["pool[0]: must be from 0 to 10000"]],
    [{ ...triangle, pool: ["?"] }, ["pool[0]: must be a whole number or a short text"]],
    [{ ...triangle, pool: ["ABCDEF"] }, ["pool[0]: at most 5 characters"]],
  ];
  for (const [scene, want] of cases) assert.deepEqual(checked(scene), want, JSON.stringify(scene));
});

test("the facts prove the shown numbers, the sums, the equal lines and the cards", () => {
  const base = { ...triangle, sums: [9, 9, 9], pool: [4, 5, 6] };
  assert.deepEqual(checked({ ...base, facts: { values: [1, 6, 2, 4, 3, 5] } }), []);
  const cases: [Obj, string[]][] = [
    [{ ...base, facts: 5 }, ["facts: must hold values, a number for each slot"]],
    [{ ...base, facts: { values: [1, 6, 2, 4, 3] } }, ["facts.values: must hold at least 6"]],
    [
      { ...base, facts: { values: [1, 6, 2, 4, 3, 5], sums: 9 } },
      ["facts.sums: not a member of this kind"],
    ],
    [
      { ...base, facts: { values: [1, 6, 2, 4, 3, -5] } },
      ["facts.values[5]: must be from 0 to 99999"],
    ],
    [
      { ...triangle, sums: [9, 9, 9], facts: { values: [1, 5, 3, 3, 3, 5] } },
      ["facts.values[2]: slots[2] shows 2, not 3"],
    ],
    [
      { ...base, sums: [9, 9, 10], facts: { values: [1, 6, 2, 4, 3, 5] } },
      ["sums[2]: the left side adds up to 9 by facts.values, not 10"],
    ],
    [
      { ...triangle, facts: { values: [1, 6, 2, 4, 3, 6] } },
      [
        "facts.values: the left side adds up to 10, the right side to 9; with no sums, every line has one sum",
      ],
    ],
    [
      { ...base, pool: [4, 5, 7], facts: { values: [1, 6, 2, 4, 3, 5] } },
      ["facts.values[1]: 6 goes in an open slot, but no card of the pool is left with it"],
    ],
  ];
  for (const [scene, want] of cases) assert.deepEqual(checked(scene), want, JSON.stringify(scene));
  // An asked sum is free; a null sum shows no tag and is not checked.
  assert.deepEqual(
    checked({ ...base, sums: [9, { ask: true }, null], facts: { values: [1, 6, 2, 4, 3, 5] } }),
    [],
  );
});

const examples = JSON.parse(
  readFileSync(resolve(import.meta.dirname, "../examples/scenes/magic.json"), "utf8"),
) as Obj[];

test("the words say every slot, tag and card in order, and work out nothing", () => {
  assert.equal(
    magic.describe(examples[0]!),
    "A triangle of 6 circles, 3 on each side; each corner circle is on two sides. The right side, from the top corner: 1, empty, 2. The bottom side, from the bottom-right corner: 2, empty, 3. The left side, from the bottom-left corner: 3, empty, 1. Tags at the ends of the lines show numbers: 9 at the right side, 9 at the bottom side and 9 at the left side. Below are number cards: 4, 5 and 6.",
  );
  assert.equal(
    magic.describe(examples[8]!),
    "A five-pointed star of 10 circles: 5 at its points and 5 where its lines cross. Clockwise round the star from the top point, a point and then a crossing in turn, they hold: 1, 3, 5, empty, 12, 2, empty, 4, ?, empty. Each of its 5 straight lines runs through 4 of them: 1st, 2nd, 4th and 5th; 3rd, 4th, 6th and 7th; 5th, 6th, 8th and 9th; 7th, 8th, 10th and 1st; 9th, 10th, 2nd and 3rd. Below are number cards: 6, 8, 9 and 10.",
  );
  const wheel = magic.describe(examples[3]!);
  assert.match(wheel, /^A wheel of 7 circles: 1 in the middle and 3 straight lines through it/);
  assert.match(wheel, /The middle circle, on every line, holds \?\./);
  assert.match(
    wheel,
    /The line from the top end, through the middle to the bottom end: 1, \?, empty\./,
  );
  const square = magic.describe(examples[4]!);
  assert.match(square, /The top side, from the top-left corner: 1 on green, empty, 3 on green\./);
  assert.match(magic.describe(examples[7]!), /\? at row 3, 16 at column 1/);
  assert.match(
    magic.describe(examples[1]!),
    /^A cross of 5 cells: a row of 3 and a column of 3 that share the middle cell\./,
  );
  for (const [i, scene] of examples.entries()) {
    const { facts: _, ...shown } = scene;
    assert.equal(magic.describe(scene), magic.describe(shown), `example ${i + 1}`);
  }
});

test("every example passes, keeps to its width and draws the same bytes twice", () => {
  const grades = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/grades/magic.json"), "utf8"),
  ) as { grade: number; why: string }[];
  assert.ok(examples.length >= 11);
  assert.equal(grades.length, examples.length);
  for (const [i, scene] of examples.entries()) {
    const a = drawn(scene);
    assert.ok(a.width <= 640, `example ${i + 1}: ${a.width} wide`);
    assert.equal(a.svg, drawn(structuredClone(scene)).svg, `example ${i + 1}`);
    assert.ok(magic.describe(scene).length > 40, `example ${i + 1}`);
    const g = grades[i]!;
    assert.ok(Number.isInteger(g.grade) && g.grade >= 1 && g.grade <= 6, `example ${i + 1}`);
    assert.ok(g.why.split(" ").length <= 12, `example ${i + 1}: ${g.why}`);
  }
});

test("the words of a magic figure in Russian name its places, its lines, its tags and its cards", () => {
  const ru = new Tongue("ru");
  const [first] = examples;
  assert.equal(
    magic.describe(first!, ru),
    "Треугольник: 6 кружков, по 3 на каждой стороне; каждый угловой кружок стоит на двух сторонах. Правая сторона, от верхнего угла: 1, пусто, 2. Нижняя сторона, от правого нижнего угла: 2, пусто, 3. Левая сторона, от левого нижнего угла: 3, пусто, 1. Числа на ярлычках у концов линий: правая сторона — 9, нижняя сторона — 9 и левая сторона — 9. Внизу карточки с числами: 4, 5 и 6.",
  );
  assert.equal(
    magic.describe(examples[5]!, ru),
    "Колесо: 9 окошек, 1 в середине и 4 прямые линии через него, на каждой линии по 1 окошку с каждой стороны от середины. Среднее окошко стоит на всех линиях, в нём: 5 на оранжевом фоне. Линия от верхнего конца, через середину к нижнему концу: 9, 5 на оранжевом фоне, ?. Линия от правого верхнего конца, через середину к левому нижнему концу: пусто, 5 на оранжевом фоне, пусто. Линия от правого конца, через середину к левому концу: 7, 5 на оранжевом фоне, 3. Линия от правого нижнего конца, через середину к левому верхнему концу: пусто, 5 на оранжевом фоне, пусто.",
  );
  assert.equal(
    magic.describe(examples[27]!, ru),
    "Треугольник: 7 кружков, по 3 на каждой стороне, каждый угловой кружок стоит на двух сторонах, и ещё 1 в середине, на трёх линиях, которые соединяют каждый угол с серединой противоположной стороны. Правая сторона, от верхнего угла: пусто, пусто, пусто. Нижняя сторона, от правого нижнего угла: пусто, пусто, пусто. Левая сторона, от левого нижнего угла: пусто, пусто, пусто. Линия от верхнего угла, через середину к середине нижней стороны: пусто, ?, пусто. Линия от правого нижнего угла, через середину к середине левой стороны: пусто, ?, пусто. Линия от левого нижнего угла, через середину к середине правой стороны: пусто, ?, пусто. Числа на ярлычках у концов линий: правая сторона — 13, нижняя сторона — 8, левая сторона — 14, линия от верхнего угла — 15, линия от правого нижнего угла — 15 и линия от левого нижнего угла — 8. Внизу карточки с числами: 1, 2, 3, 4, 5, 6 и 7.",
  );
  assert.equal(
    magic.describe(
      { kind: "magic", shape: "star", slot: "box", slots: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
      ru,
    ),
    "Пятиконечная звезда: 10 окошек, 5 на её вершинах и 5 там, где пересекаются её линии. По часовой стрелке от верхней вершины, вершина и пересечение по очереди, в них: 1, 2, 3, 4, 5, 6, 7, 8, 9, 10. Каждая из её 5 прямых линий проходит через 4 из них: 1-е, 2-е, 4-е и 5-е; 3-е, 4-е, 6-е и 7-е; 5-е, 6-е, 8-е и 9-е; 7-е, 8-е, 10-е и 1-е; 9-е, 10-е, 2-е и 3-е.",
  );
  assert.equal(
    magic.describe(
      {
        kind: "magic",
        shape: "grid",
        diagonals: true,
        slots: Array(9).fill(null),
        sums: [null, null, null, null, null, null, 15, { ask: true }],
      },
      ru,
    ),
    "Сетка: 3 ряда по 3 клетки. Ряд 1, слева направо: пусто, пусто, пусто. Ряд 2, слева направо: пусто, пусто, пусто. Ряд 3, слева направо: пусто, пусто, пусто. Числа на ярлычках у концов линий: диагональ от левого верхнего угла — 15 и диагональ от правого верхнего угла — ?.",
  );
  assert.equal(
    magic.describe(
      {
        kind: "magic",
        shape: "grid",
        rows: 2,
        columns: 2,
        slots: [{ thing: "fruit.pear", fill: "yellow" }, { fill: "blue" }, "A", { ask: true }],
      },
      ru,
    ),
    "Сетка: 2 ряда по 2 клетки. Ряд 1, слева направо: груша на жёлтом фоне, пусто на синем фоне. Ряд 2, слева направо: «A», ?.",
  );
});

test("every example of magic figures has its words in Russian, in the picture and in its text", () => {
  for (const [i, scene] of examples.entries()) {
    const ru = render(scene, noto, { lang: "ru" });
    assert.deepEqual(latin(ru.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(ru.svg).join(" ")), [], `example ${i + 1}`);
  }
});

const ring = { kind: "magic", shape: "square", rule: "neighbours", slots: Array(8).fill(null) };

test("a ring of neighbours draws its corners as circles and its middles as boxes, whatever slot says", () => {
  for (const [shape, sides] of [
    ["triangle", 3],
    ["square", 4],
  ] as const)
    for (const more of [{}, { slot: "circle" }, { slot: "box", perSide: 3, centre: undefined }]) {
      const slots = Array.from({ length: 2 * sides }, (_, i) => (i === 1 ? 1000 : null));
      const { svg } = drawn({ ...ring, shape, slots, ...more });
      assert.equal(count(svg, '<circle class="slot"'), sides);
      assert.equal(count(svg, '<rect class="slot"'), sides);
      assert.match(svg, />1000</);
      const order = [...svg.matchAll(/<(circle|rect) class="slot"/g)].map((m) => m[1]);
      assert.deepEqual(
        order,
        order.map((_, i) => (i % 2 ? "rect" : "circle")),
      );
    }
  const square = { ...ring, slots: [null, 130, null, 90, null, 110, null, { ask: true }] };
  assert.equal(
    magic.describe(square),
    "A square of 4 circles at its corners and 4 boxes in the middles of its sides; each box is the sum of the two circles beside it. The top side, from the top-left corner: empty, 130, empty. The right side, from the top-right corner: empty, 90, empty. The bottom side, from the bottom-right corner: empty, 110, empty. The left side, from the bottom-left corner: empty, ?, empty.",
  );
  assert.equal(
    magic.describe(
      { ...ring, shape: "triangle", slots: [35, 80, null, 105, null, { ask: true }] },
      new Tongue("ru"),
    ),
    "Треугольник: 3 кружка в углах и 3 окошка в серединах сторон; число в каждом окошке — сумма чисел в двух кружках рядом с ним. Правая сторона, от верхнего угла: 35, 80, пусто. Нижняя сторона, от правого нижнего угла: пусто, 105, пусто. Левая сторона, от левого нижнего угла: пусто, ?, 35.",
  );
});

test("a ring of neighbours refuses sums, cards, a middle place and other figures, and its facts keep the rule", () => {
  const cases: [Obj, string[]][] = [
    [{ ...ring, rule: "sums" }, ["rule: must be one of neighbours, product"]],
    [
      { ...ring, shape: "star", slots: Array(10).fill(null) },
      ["rule: is for a triangle or a square, not a star"],
    ],
    [
      { ...ring, perSide: 4, sums: [1, 2, 3, 4], pool: [1] },
      [
        "perSide: a figure of the rule neighbours has 3 on each side",
        "sums: a figure of the rule neighbours has no line sums; each box is the sum of its two circles",
        "pool: a figure of the rule neighbours takes no cards",
      ],
    ],
    [
      { ...ring, shape: "triangle", centre: true, slots: Array(7).fill(null) },
      ["centre: a figure of the rule neighbours has no middle place"],
    ],
    [
      { ...ring, slots: [null, 10001, ...Array(6).fill(null)] },
      ["slots[1]: must be from 0 to 10000"],
    ],
    [
      {
        ...ring,
        slots: [2, 5, ...Array(6).fill(null)],
        facts: { values: [2, 5, 3, 4, 1, 3, 3, 4] },
      },
      [
        "facts.values[5]: the box holds 3, and the two circles beside it make 4",
        "facts.values[7]: the box holds 4, and the two circles beside it make 5",
      ],
    ],
    [
      {
        ...ring,
        slots: [1, 5, ...Array(6).fill(null)],
        facts: { values: [2, 5, 3, 4, 1, 4, 3, 5] },
      },
      ["facts.values[0]: slots[0] shows 1, not 2"],
    ],
  ];
  for (const [scene, want] of cases) assert.deepEqual(checked(scene), want, JSON.stringify(scene));
  assert.deepEqual(checked({ ...ring, facts: { values: [2, 5, 3, 4, 1, 4, 3, 5] } }), []);
});
