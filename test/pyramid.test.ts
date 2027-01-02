import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { pyramid } from "../src/kinds/pyramid.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { colorNames, colors } from "../src/style.ts";
import { drawnWords, latin } from "./uses.ts";

function checked(scene: Obj): string[] {
  const problems: string[] = [];
  pyramid.check(scene, problems);
  return problems;
}

function drawn(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(checked(scene), []);
  const pen = new Pen();
  const size = pyramid.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

function count(svg: string, piece: string): number {
  return svg.split(piece).length - 1;
}

/** bricks lists the bricks as drawn, row by row from the top. */
function bricks(svg: string): { x: number; y: number; width: number }[] {
  return [...svg.matchAll(/<rect class="brick"([^>]*)>/g)].map((m) => {
    const a = Object.fromEntries(
      [...m[1]!.matchAll(/([\w-]+)="([^"]*)"/g)].map((v) => [v[1]!, Number(v[2])]),
    );
    return { x: a.x!, y: a.y!, width: a.width! };
  });
}

/** wall is a wall of empty bricks, top bricks at the top and bottom at the bottom. */
function wall(top: number, bottom: number): (number | null)[][] {
  return Array.from({ length: bottom - top + 1 }, (_, i) => Array(top + i).fill(null));
}

test("every brick is drawn once and rests on the two bricks under it", () => {
  for (const [top, bottom] of [
    [1, 2],
    [1, 3],
    [2, 4],
    [1, 5],
    [3, 7],
    [1, 8],
    [7, 8],
  ] as const)
    for (const showRule of [false, true]) {
      const rows = wall(top, bottom);
      const total = rows.flat().length;
      const scene = { kind: "pyramid", rows, ...(showRule ? { rule: "sum", showRule } : {}) };
      const { svg, width, height } = drawn(scene);
      const all = bricks(svg);
      assert.equal(all.length, total, `${top} to ${bottom}`);
      assert.ok(width <= 640 && height <= 640, `${top} to ${bottom}: ${width} × ${height}`);
      let k = 0;
      const placed = rows.map((row) => row.map(() => all[k++]!));
      for (let i = 0; i < rows.length - 1; i++)
        placed[i]!.forEach((b, j) => {
          const left = placed[i + 1]![j]!;
          assert.ok(Math.abs(b.x - (left.x + left.width / 2)) < 0.01, `rows[${i}][${j}]`);
          assert.equal(placed[i + 1]![j + 1]!.y - b.y, 46);
        });
      // the key never covers a brick
      if (showRule) assert.ok(all.every((b) => b.x >= 12 + 112 || b.y >= 12 + 72));
      assert.equal(count(svg, ">a + b<"), showRule ? 1 : 0);
    }
});

test("numbers, texts, things, fills and the ask stand in their bricks", () => {
  const { svg } = drawn({
    kind: "pyramid",
    rows: [
      [{ ask: true }],
      ["x", { value: 12, fill: "yellow" }],
      [{ thing: "fruit.apple" }, null, 9999],
    ],
    rule: "product",
    showRule: true,
    color: "blue",
  });
  assert.equal(count(svg, 'class="brick"'), 6);
  assert.equal(count(svg, 'href="#e1f34e"'), 1);
  assert.equal(count(svg, 'stroke-dasharray="5 4"'), 1);
  assert.equal(count(svg, `fill="${colors.yellow.fill}"`), 1);
  assert.equal(count(svg, `fill="${colors.blue.fill}"`), 5);
  assert.equal(count(svg, ">a × b<"), 1);
  for (const text of [">x<", ">12<", ">9999<"]) assert.equal(count(svg, text), 1, text);
});

const base = { kind: "pyramid", rows: [[null], [null, null], [1, 2, 3]] };

test("each limit refuses with its path and what to write instead", () => {
  const cases: [Obj, string[]][] = [
    [{ ...base, top: 5 }, ["scene.top: not a member of this kind"]],
    [{ ...base, rows: 3 }, ["rows: must be a list"]],
    [{ ...base, rows: [[1, 2]] }, ["rows: must hold at least 2"]],
    [{ ...base, rows: wall(1, 9) }, ["rows: must hold at most 8"]],
    [{ ...base, rows: [[1], 2] }, ["rows[1]: must be a list of bricks"]],
    [{ ...base, rows: [[], [1]] }, ["rows[0]: must hold at least 1 brick"]],
    [
      { ...base, rows: [[1], [1, 2], [1, 2]] },
      ["rows[2]: must hold 3 bricks, one more than rows[1], so that each brick rests on two"],
    ],
    [{ ...base, rows: wall(2, 9) }, ["rows: the bottom row may hold at most 8 bricks"]],
    [
      { ...base, rows: [[null], [null, null], [1, 10001, 3]] },
      ["rows[2][1]: must be from 0 to 10000"],
    ],
    [
      { ...base, rows: [[null], [null, null], [1, "ABCDEFGHI", 3]] },
      ["rows[2][1]: at most 8 characters"],
    ],
    [
      { ...base, rows: [["?"], [null, null], [1, 2, 3]] },
      ['rows[0][0]: write {"ask": true} for the place the question asks'],
    ],
    [
      { ...base, rows: [[{ value: 1, thing: "fruit.apple" }], [null, null], [1, 2, 3]] },
      ["rows[0][0]: holds one of value, thing and ask, not value and thing"],
    ],
    [{ ...base, rule: "difference" }, ["rule: must be one of sum, product"]],
    [{ ...base, rule: "sum", showRule: "yes" }, ["showRule: must be true or false"]],
    [{ ...base, showRule: true }, ["showRule: needs a rule to show, sum or product"]],
    [{ ...base, color: "teal" }, [`color: must be a colour: ${colorNames.join(", ")}`]],
    [
      { ...base, rows: [[9], [4, null], [1, 2, 3]], rule: "sum" },
      ["rows[1][0]: 4 is not the sum of 1 and 2 under it"],
    ],
    [
      { ...base, rows: [[null], [2, 5], [1, 2, 3]], rule: "product" },
      ["rows[1][1]: 5 is not the product of 2 and 3 under it"],
    ],
    [
      { ...base, facts: { values: [[8], [3, 5], [1, 2, 3]] } },
      ["facts: needs the rule the bricks follow, sum or product"],
    ],
  ];
  for (const [scene, want] of cases) assert.deepEqual(checked(scene), want, JSON.stringify(scene));
  // Shown numbers are not checked without a rule: the wall may follow none.
  assert.deepEqual(checked({ ...base, rows: [[9], [4, null], [1, 2, 3]] }), []);
});

test("the facts prove the shown numbers and the rule in every brick", () => {
  const sum = { ...base, rule: "sum" };
  assert.deepEqual(checked({ ...sum, facts: { values: [[8], [3, 5], [1, 2, 3]] } }), []);
  const cases: [Obj, string[]][] = [
    [{ ...sum, facts: [8] }, ["facts: must hold values, row by row as rows"]],
    [
      {
        ...sum,
        facts: {
          values: [
            [3, 5],
            [1, 2, 3],
          ],
        },
      },
      ["facts.values: must hold at least 3"],
    ],
    [
      { ...sum, facts: { values: [[8], [3], [1, 2, 3]] } },
      ["facts.values[1]: must hold at least 2"],
    ],
    [
      { ...sum, facts: { values: [[8], [3, 5], [1, 2, 3]], top: 8 } },
      ["facts.top: not a member of this kind"],
    ],
    [
      { ...sum, facts: { values: [[8], [3, 5], [1, 2, 1.5]] } },
      ["facts.values[2][2]: must be a whole number"],
    ],
    [
      { ...sum, facts: { values: [[9], [3, 6], [1, 2, 4]] } },
      ["facts.values[2][2]: rows[2][2] shows 3, not 4"],
    ],
    [
      { ...sum, facts: { values: [[9], [3, 5], [1, 2, 3]] } },
      ["facts.values[0][0]: 9 is not the sum of 3 and 5 under it"],
    ],
    [{ ...base, rule: "product", facts: { values: [[12], [2, 6], [1, 2, 3]] } }, []],
  ];
  for (const [scene, want] of cases) assert.deepEqual(checked(scene), want, JSON.stringify(scene));
});

const examples = JSON.parse(
  readFileSync(resolve(import.meta.dirname, "../examples/scenes/pyramid.json"), "utf8"),
) as Obj[];

test("the words say every brick from the bottom up, the colour and the key, and work out nothing", () => {
  assert.equal(
    pyramid.describe(examples[0]!),
    "A wall of 6 bricks in 3 rows, from 3 at the bottom to 1 at the top; each brick rests on two bricks of the row below. The bottom row, from left to right: 1, 2, 3. The 2nd row from the bottom: empty, empty. The top brick: ?. A key at the top left shows the rule: the brick on two bricks a and b holds a + b.",
  );
  assert.equal(
    pyramid.describe(examples[3]!),
    "A wall of 6 bricks in 3 rows, from 3 at the bottom to 1 at the top; each brick rests on two bricks of the row below. The bottom row, from left to right: 3, apple, 2. The 2nd row from the bottom: 8, 7. The top brick: 15.",
  );
  const truncated = pyramid.describe(examples[2]!);
  assert.match(truncated, /from 4 at the bottom to 2 at the top/);
  assert.match(truncated, /The bricks are yellow\./);
  assert.match(truncated, /The top row: empty, \?\./);
  assert.match(
    pyramid.describe(examples[7]!),
    /The 2nd row from the bottom: empty, 12 on yellow, empty\./,
  );
  assert.match(pyramid.describe(examples[10]!), /holds a × b\.$/);
  for (const [i, scene] of examples.entries()) {
    const { facts: _, ...shown } = scene;
    assert.equal(pyramid.describe(scene), pyramid.describe(shown), `example ${i + 1}`);
  }
});

test("every example passes, keeps to its width and draws the same bytes twice", () => {
  const grades = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/grades/pyramid.json"), "utf8"),
  ) as { grade: number; why: string }[];
  assert.ok(examples.length >= 11);
  assert.equal(grades.length, examples.length);
  for (const [i, scene] of examples.entries()) {
    const a = drawn(scene);
    assert.ok(a.width <= 640, `example ${i + 1}: ${a.width} wide`);
    assert.equal(a.svg, drawn(structuredClone(scene)).svg, `example ${i + 1}`);
    assert.ok(pyramid.describe(scene).length > 40, `example ${i + 1}`);
    const g = grades[i]!;
    assert.ok(Number.isInteger(g.grade) && g.grade >= 1 && g.grade <= 6, `example ${i + 1}`);
    assert.ok(g.why.split(" ").length <= 12, `example ${i + 1}: ${g.why}`);
  }
});

test("the words of a wall in Russian say every brick from the bottom up, the colour and the key", () => {
  const ru = new Tongue("ru");
  assert.equal(
    pyramid.describe(examples[0]!, ru),
    "Стена: 6 кирпичей в 3 рядах, от 3 внизу до 1 наверху; каждый кирпич лежит на двух кирпичах ряда ниже. Нижний ряд, слева направо: 1, 2, 3. Второй ряд снизу: пусто, пусто. Верхний кирпич: ?. Подсказка слева сверху показывает правило: в кирпиче, который лежит на кирпичах a и b, стоит a + b.",
  );
  assert.equal(
    pyramid.describe(examples[9]!, ru),
    "Стена: 14 кирпичей в 4 рядах, от 5 внизу до 2 наверху; каждый кирпич лежит на двух кирпичах ряда ниже. Кирпичи зелёные. Нижний ряд, слева направо: 4, 5, ?, пусто, 9. Второй ряд снизу: 9, пусто, пусто, 17. Третий ряд снизу: пусто, 23, пусто. Верхний ряд: пусто, пусто.",
  );
  assert.match(pyramid.describe(examples[3]!, ru), /Нижний ряд, слева направо: 3, яблоко, 2\./);
  assert.match(
    pyramid.describe(examples[8]!, ru),
    /Нижний ряд, слева направо: 1, «x», 3, «x», 2\./,
  );
});

test("every example of walls has its words in Russian, in the picture and in its text", () => {
  for (const [i, scene] of examples.entries()) {
    const ru = render(scene, noto, { lang: "ru" });
    assert.deepEqual(latin(ru.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(ru.svg).join(" ")), [], `example ${i + 1}`);
  }
});
