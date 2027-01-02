import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { check, describe, render } from "../src/render.ts";
import { drawnWords, examples, latin } from "./uses.ts";

const ru = { lang: "ru" } as const;
const own = (texts: Record<string, string>) => ({ lang: "ru", texts }) as const;
const said = (scene: unknown) => describe(scene, ru);

const near =
  "Соседние маленькие треугольники — те, у которых есть общая сторона. Клетка названа парой (ряд, место): ряды считаются сверху, места — слева, с 1.";
const nearHex =
  "Соседние шестиугольники — те, у которых есть общая сторона: в одном ряду или в рядах друг под другом. Клетка названа парой (ряд, место): ряды считаются сверху, места — слева, с 1.";

test("a board of triangles or hexagons is drawn and said in Russian on every sheet", () => {
  for (const [i, scene] of examples("trihex").entries())
    for (const sheet of ["wide", "narrow", "phone"] as const) {
      const drawn = render(scene, noto, { ...ru, sheet });
      assert.deepEqual(latin(drawn.alt), [], `scene ${i}`);
      assert.deepEqual(latin(drawnWords(drawn.svg).join(" ")), [], `scene ${i}`);
      // The picture itself is the same as in English: only the words in its title differ.
      const untitled = (svg: string) => svg.replace(/<title>.*?<\/title>/s, "");
      assert.equal(untitled(drawn.svg), untitled(render(scene, noto, { sheet }).svg), `scene ${i}`);
    }
});

test("the Russian words of triangles name the figure, its rows, the way they turn and the cells", () => {
  const scenes = examples("trihex");
  assert.equal(
    said(scenes[0]),
    `Большой треугольник со стороной 3, вершиной вверх, разрезан на 9 маленьких треугольников в 3 рядах, сверху вниз: 1, 3 и 5; в каждом ряду слева направо они смотрят вверх и вниз по очереди, первый — вверх. ${near} (1, 1) — красная; (2, 2) — красная; (2, 3) — синяя; (3, 1) — синяя; (3, 4) — красная; (3, 5) — жёлтая. Остальные клетки белые и пустые.`,
  );
  assert.equal(
    said(scenes[9]),
    `Шестиугольник со стороной 2 разрезан на 24 маленьких треугольника в 4 рядах, сверху вниз: 5, 7, 7 и 5; в каждом ряду слева направо они смотрят вверх и вниз по очереди, первый в рядах 1 и 2 — вверх, в остальных — вниз. ${near} Все клетки белые и пустые.`,
  );
  assert.match(
    said(scenes[8]),
    / Все клетки белые и пустые\. Толстые линии проведены между клетками: \(2, 1\) и \(3, 2\); .*; \(4, 4\) и \(4, 5\)\.$/,
  );
  const one = { kind: "trihex", lattice: "triangle", shape: { triangle: 1 } };
  assert.ok(
    said({ ...one, cells: [{ at: [1, 1], fill: "gray" }] }).endsWith(
      `на 1 маленький треугольник в 1 ряду, сверху вниз: 1; он смотрит вверх. ${near} (1, 1) — серая.`,
    ),
  );
  assert.match(
    said({
      ...one,
      shape: { hexagon: 1 },
      walls: [
        [
          [1, 1],
          [1, 2],
        ],
      ],
    }),
    /первый в ряду 1 — вверх, в остальных — вниз\. .* Толстая линия проведена между клетками \(1, 1\) и \(1, 2\)\.$/,
  );
});

test("the Russian words of hexagons tell a pyramid, a big hexagon and a honeycomb apart", () => {
  const scenes = examples("trihex");
  assert.equal(
    said(scenes[2]),
    `Пирамида из 6 шестиугольников, каждый вершиной вверх, в 3 рядах, сверху вниз: 1, 2 и 3. Каждый шестиугольник выше нижнего ряда опирается на два под ним. ${nearHex} (1, 1) — знак вопроса; (3, 1) — 4; (3, 2) — 2; (3, 3) — 5. Остальные клетки белые и пустые.`,
  );
  assert.equal(
    said(scenes[3]),
    `Соты из 12 шестиугольников, каждый вершиной вверх: 3 ряда по 4; ряд 2 сдвинут вправо на половину шестиугольника. ${nearHex} (1, 2) — пчела; (2, 4) — подсолнух; (3, 3) — пчела. Остальные клетки белые и пустые.`,
  );
  assert.ok(
    said(scenes[4]).startsWith(
      `Большой шестиугольник со стороной 3 из 19 шестиугольников, каждый вершиной вверх, в 5 рядах, сверху вниз: 3, 4, 5, 4 и 3. ${nearHex} (2, 2) — жёлтая; `,
    ),
  );
  assert.match(
    said(scenes[10]),
    /по 5; ряды 2 и 4 сдвинуты вправо .* Фон клеток с числами серый\.$/,
  );
  const row = { kind: "trihex", lattice: "hex", shape: { honeycomb: [1, 2] } };
  assert.match(said(row), /^Соты из 2 шестиугольников, каждый вершиной вверх: 1 ряд по 2\. /);
  const marked = {
    ...row,
    rule: "counts",
    cells: [
      { at: [1, 1], text: "1" },
      { at: [1, 2], mark: true },
    ],
  };
  assert.match(
    said(marked),
    / \(1, 1\) — 1; \(1, 2\) — чёрный шарик\. Фон клеток с числами серый\.$/,
  );
});

test("a cell's own text takes its words in Russian, and one too long for the cell is refused", () => {
  const board = (word: string) => ({
    kind: "trihex",
    lattice: "triangle",
    shape: { triangle: 2 },
    cells: [
      { at: [1, 1], fill: "red", text: word },
      { at: [2, 2], thing: "animal.bee", fill: "blue" },
    ],
  });
  const cat = own({ cat: "кот" });
  assert.match(
    describe(board("cat"), cat),
    / \(1, 1\) — красная, в ней кот; \(2, 2\) — синяя, в ней пчела\./,
  );
  assert.deepEqual(drawnWords(render(board("cat"), noto, cat).svg), ["кот"]);
  assert.deepEqual(check(board("cat")), []);
  assert.match(check(board("cat"), ru)[0]!, /^"cat": no words in ru/);
  assert.match(
    check(board("cat"), own({ cat: "котик" }))[0]!,
    /^cells\[0\]\.text: "котик" has more than 3 /,
  );
  // A number is written by the language, drawn and said alike.
  for (const [lang, written] of [
    ["en", "1.5"],
    ["ru", "1,5"],
  ] as const) {
    assert.deepEqual(drawnWords(render(board("1.5"), noto, { lang }).svg), [written]);
    assert.ok(describe(board("1.5"), { lang }).includes(written));
  }
  assert.deepEqual(drawnWords(render(board("-4"), noto).svg), ["−4"]);
});
