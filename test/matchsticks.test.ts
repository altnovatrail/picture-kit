import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { matchsticks } from "../src/kinds/matchsticks.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { colors, outline } from "../src/style.ts";
import { drawnWords, examples, latin } from "./uses.ts";

function checked(scene: Obj): string[] {
  const problems: string[] = [];
  matchsticks.check(scene, problems);
  return problems;
}

function drawn(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(checked(scene), []);
  const pen = new Pen();
  const size = matchsticks.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

function parts(svg: string, name: string): number {
  return svg.split(`class="${name}"`).length - 1;
}

/** boxes reads the box each match covers, its outline included; matches lie across or upright. */
function boxes(svg: string): { x1: number; y1: number; x2: number; y2: number }[] {
  const found = svg.matchAll(
    /<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"[^>]*?(?:transform="rotate\(([\d.-]+) [^"]*")?[^>]*class="match"/g,
  );
  return [...found].map((m) => {
    const [x, y, w, h] = m.slice(1, 5).map(Number) as [number, number, number, number];
    const upright = m[5] === "90";
    const cx = x + w / 2;
    const cy = y + h / 2;
    const [a, b] = upright ? [h / 2, w / 2] : [w / 2, h / 2];
    const o = outline / 2;
    return { x1: cx - a - o, y1: cy - b - o, x2: cx + a + o, y2: cy + b + o };
  });
}

const digits: Record<string, number> = {
  "0": 6,
  "1": 2,
  "2": 5,
  "3": 5,
  "4": 4,
  "5": 5,
  "6": 6,
  "7": 3,
  "8": 7,
  "9": 6,
  "+": 2,
  "-": 1,
  "−": 1,
  "=": 2,
  " ": 0,
};

test("every match of a text, a grid and a mark is drawn once", () => {
  for (const [text, k] of [
    ["108", 15],
    ["6+4=4", 18],
    ["7−1=6", 14],
    ["12 0", 13],
  ] as const) {
    const { svg, width } = drawn({ kind: "matchsticks", text });
    assert.equal(parts(svg, "match"), k, text);
    assert.equal(parts(svg, "head"), k, text);
    assert.equal(parts(svg, "symbol"), [...text].filter((c) => c !== " ").length, text);
    assert.equal(parts(svg, "ghost"), 0);
    assert.ok(width <= 640);
  }
  const moved = drawn({
    kind: "matchsticks",
    text: "0+4=4",
    marks: [
      { char: 0, place: "middle", mark: "ghost" },
      { char: 0, place: "upper-right", mark: "blue" },
    ],
  }).svg;
  assert.equal(parts(moved, "match"), 18);
  assert.equal(parts(moved, "ghost"), 1);
  assert.equal(moved.split(`fill="${colors.blue.fill}"`).length - 1, 1);
  const grid = drawn({
    kind: "matchsticks",
    sticks: [
      [0, 0, 1, 0],
      [1, 0, 2, 0],
      [0, 0, 0, 1],
      { at: [1, 0, 1, 1], mark: "red" },
      { at: [0, 1, 1, 1], mark: "ghost" },
    ],
  }).svg;
  assert.equal(parts(grid, "match"), 4);
  assert.equal(parts(grid, "ghost"), 1);
  const triangle = drawn({
    kind: "matchsticks",
    grid: "triangle",
    sticks: [
      [0.5, 0, 0, 1],
      [0.5, 0, 1, 1],
      [0, 1, 1, 1],
    ],
  }).svg;
  assert.equal(parts(triangle, "match"), 3);
  assert.equal(triangle.split("rotate(").length - 1, 4, "two slanting matches, each with its head");
});

test("a 1 stands narrow, and matches meeting at a point keep apart", () => {
  const ones = drawn({ kind: "matchsticks", text: "11" }).width;
  const sevens = drawn({ kind: "matchsticks", text: "77" }).width;
  assert.equal(sevens - ones, 100, "a 1 is two steps of 50 px narrower than a 7");
  const wide = drawn({
    kind: "matchsticks",
    text: "1",
    marks: [{ char: 0, place: "top", mark: "ghost" }],
  }).width;
  assert.equal(
    wide - drawn({ kind: "matchsticks", text: "1" }).width,
    50,
    "a mark on its left side widens it",
  );
  for (const scene of [
    { kind: "matchsticks", text: "8" },
    {
      kind: "matchsticks",
      sticks: [
        [0, 0, 1, 0],
        [1, 0, 2, 0],
        [0, 0, 0, 1],
        [1, 0, 1, 1],
        [2, 0, 2, 1],
        [0, 1, 1, 1],
        [1, 1, 2, 1],
      ],
    },
  ]) {
    const at = boxes(drawn(scene).svg);
    assert.equal(at.length, 7);
    for (const [i, p] of at.entries())
      for (const q of at.slice(i + 1))
        assert.ok(
          p.x2 <= q.x1 || q.x2 <= p.x1 || p.y2 <= q.y1 || q.y2 <= p.y1,
          `${JSON.stringify(p)} meets ${JSON.stringify(q)}`,
        );
  }
  const [across] = [
    ...drawn({ kind: "matchsticks", text: "-" }).svg.matchAll(
      /<rect x="([\d.]+)" y="[\d.]+" width="([\d.]+)"[^>]*\/><ellipse cx="([\d.]+)"/g,
    ),
  ];
  assert.ok(
    Number(across![3]) < Number(across![1]) + Number(across![2]) / 2,
    "the head is at the left end",
  );
});

test("each limit refuses with its path", () => {
  const cases: [Obj, string][] = [
    [{ kind: "matchsticks" }, "scene: give text, for digits and signs, or sticks, for a grid"],
    [
      { kind: "matchsticks", text: "1", sticks: [[0, 0, 1, 0]] },
      "scene: give text or sticks, not both",
    ],
    [{ kind: "matchsticks", text: "12a" }, 'text: "a" cannot be laid in matches here'],
    [{ kind: "matchsticks", text: "8888888888888" }, "text: at most 12 characters"],
    [{ kind: "matchsticks", text: " 12" }, "text: leave out the spaces at its ends"],
    [
      { kind: "matchsticks", text: "888888888" },
      "text: its 9 symbols make the picture 730 px wide, more than 640",
    ],
    [{ kind: "matchsticks", text: "12", grid: "square" }, "grid: only sticks stand on a grid"],
    [{ kind: "matchsticks", sticks: [[0, 0, 1, 0]], marks: [] }, "marks: only a text has marks"],
    [{ kind: "matchsticks", text: "8", marks: [] }, "marks: must hold at least 1"],
    [
      { kind: "matchsticks", text: "181", marks: [{ char: 5, place: "top", mark: "ghost" }] },
      "marks[0].char: must be from 0 to 2",
    ],
    [
      { kind: "matchsticks", text: "8", marks: [{ char: 0, place: "left", mark: "ghost" }] },
      "marks[0].place: must be one of top, upper-left",
    ],
    [
      { kind: "matchsticks", text: "-", marks: [{ char: 0, place: "upper", mark: "ghost" }] },
      "marks[0].place: must be one of middle, upright",
    ],
    [
      { kind: "matchsticks", text: "8", marks: [{ char: 0, place: "top", mark: "ghost" }] },
      "marks[0].place: the 8 has a match at its top; an empty place goes where there is none",
    ],
    [
      { kind: "matchsticks", text: "1", marks: [{ char: 0, place: "top", mark: "red" }] },
      "marks[0].place: the 1 has no match at its top; colour a match that is there",
    ],
    [
      {
        kind: "matchsticks",
        text: "1",
        marks: [{ char: 0, place: "upper-right", mark: "yellow" }],
      },
      'marks[0].mark: must be "ghost", for an empty place drawn dashed, or a colour that stands out',
    ],
    [
      { kind: "matchsticks", text: "1 2", marks: [{ char: 1, place: "top", mark: "red" }] },
      "marks[0].char: the 2nd symbol is a space",
    ],
    [
      {
        kind: "matchsticks",
        text: "7",
        marks: [
          { char: 0, place: "top", mark: "red" },
          { char: 0, place: "top", mark: "blue" },
        ],
      },
      "marks[1]: marks the same place as marks[0]",
    ],
    [
      { kind: "matchsticks", text: "7", marks: [{ char: 0, place: "top", mark: "red", size: 2 }] },
      "marks[0].size: not a member of this kind",
    ],
    [{ kind: "matchsticks", sticks: [] }, "sticks: must hold at least 1"],
    [
      {
        kind: "matchsticks",
        sticks: Array.from({ length: 61 }, (_, i) => [
          i % 12,
          Math.floor(i / 12),
          (i % 12) + 1,
          Math.floor(i / 12),
        ]),
      },
      "sticks: must hold at most 60",
    ],
    [
      { kind: "matchsticks", sticks: [[0, 0, 2, 0]] },
      "sticks[0]: a match joins two neighbouring points, one step apart across or down",
    ],
    [
      { kind: "matchsticks", sticks: [[0, 0, 1, 1]] },
      "sticks[0]: a match joins two neighbouring points",
    ],
    [
      { kind: "matchsticks", sticks: [[0.5, 0, 1.5, 0]] },
      "sticks[0][0]: across must be a whole number from 0 to 12",
    ],
    [
      { kind: "matchsticks", sticks: [[0, 9, 1, 9]] },
      "sticks[0][1]: down must be a whole number from 0 to 8",
    ],
    [
      {
        kind: "matchsticks",
        sticks: [
          [0, 0, 1, 0],
          [1, 0, 0, 0],
        ],
      },
      "sticks[1]: lies where sticks[0] lies",
    ],
    [
      { kind: "matchsticks", sticks: [{ at: [0, 0, 1] }] },
      "sticks[0].at: must be [across, down, across, down]",
    ],
    [
      { kind: "matchsticks", sticks: [{ at: [0, 0, 1, 0], mark: "teal" }] },
      'sticks[0].mark: must be "ghost"',
    ],
    [
      { kind: "matchsticks", grid: "hex", sticks: [[0, 0, 1, 0]] },
      "grid: must be one of square, triangle",
    ],
    [
      { kind: "matchsticks", grid: "triangle", sticks: [[0, 0, 0.5, 0]] },
      "sticks[0]: a match joins two neighbouring points: one step apart in a row",
    ],
    [
      { kind: "matchsticks", grid: "triangle", sticks: [[0, 0, 10.5, 0]] },
      "sticks[0][2]: across must be a number in steps of 0.5 from 0 to 10",
    ],
    [
      {
        kind: "matchsticks",
        grid: "triangle",
        sticks: [
          [0, 0, 1, 0],
          [0.5, 0, 1.5, 0],
        ],
      },
      "sticks[1]: its points are off the grid of the first stick",
    ],
    [
      { kind: "matchsticks", sticks: [[0, 0, 1, 0]], size: 2 },
      "scene.size: not a member of this kind",
    ],
  ];
  for (const [scene, problem] of cases) {
    const found = checked(scene);
    assert.ok(
      found.some((p) => p.startsWith(problem)),
      `expected "${problem}", got ${JSON.stringify(found)}`,
    );
  }
});

test("the words give every match by its place, and judge nothing", () => {
  assert.equal(
    matchsticks.describe({
      kind: "matchsticks",
      text: "7−1=6",
      marks: [
        { char: 0, place: "lower-left", mark: "ghost" },
        { char: 4, place: "middle", mark: "blue" },
      ],
    }),
    "Matches laid out as 7 − 1 = 6, each digit made of matches as on a digital clock. The matches of each symbol, from the left — 7: top, upper right, lower right; −: one match across; 1: upper right, lower right; =: two matches across, one above the other; 6: top, upper left, middle, lower left, lower right, bottom. Coloured matches: blue at the middle of the 6, the 5th symbol. Empty places drawn dashed, with no match in them: the lower left of the 7, the 1st symbol.",
  );
  assert.equal(
    matchsticks.describe({
      kind: "matchsticks",
      sticks: [
        [0, 0, 1, 0],
        [2, 0, 1, 0],
        [0, 0, 0, 1],
        { at: [1, 0, 1, 1], mark: "red" },
        { at: [0, 1, 1, 1], mark: "ghost" },
      ],
    }),
    "Matches on a square grid of points, each match one step long between two neighbouring points. Places are (across, down), in steps from the top left point. Lying across: 2 matches end to end from (0, 0) to (2, 0). Standing upright: one match from (0, 0) to (0, 1). Coloured matches: a red one from (1, 0) to (1, 1). Empty places drawn dashed, with no match in them: from (0, 1) to (1, 1).",
  );
  assert.equal(
    matchsticks.describe({
      kind: "matchsticks",
      grid: "triangle",
      sticks: [
        [0.5, 0, 0, 1],
        [1, 1, 0.5, 0],
        [0, 1, 1, 1],
      ],
    }),
    "Matches on a triangular grid of points: the points stand in rows, each row shifted half a step from the next, and each match joins two neighbouring points, in a row or slanting to the next row. Places are (across, row), across in steps from the left and rows from the top. Lying across: one match from (0, 1) to (1, 1). Slanting down to the right: one match from (0.5, 0) to (1, 1). Slanting down to the left: one match from (0.5, 0) to (0, 1).",
  );
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/matchsticks.json"), "utf8"),
  ) as Obj[];
  for (const s of scenes) {
    const words = matchsticks.describe(s);
    assert.doesNotMatch(
      words,
      /\b(true|false|right sum|wrong|correct|squares|triangles|rhombi|answer)\b/,
      words,
    );
    if (typeof s.text === "string")
      assert.ok(
        words.includes(
          [...s.text]
            .join("")
            .replace(/[+=−-]/g, " $& ")
            .replace(/-/g, "−")
            .replace(/ +/g, " ")
            .trim(),
        ),
        words,
      );
  }
});

test("every example passes, keeps to its width and draws the same bytes twice", () => {
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/matchsticks.json"), "utf8"),
  ) as Obj[];
  const grades = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/grades/matchsticks.json"), "utf8"),
  ) as { grade: number; why: string }[];
  assert.ok(scenes.length >= 11);
  assert.equal(grades.length, scenes.length);
  for (const [i, scene] of scenes.entries()) {
    const a = drawn(scene);
    assert.ok(a.width <= 640, `example ${i + 1}: ${a.width} wide`);
    assert.equal(a.svg, drawn(structuredClone(scene)).svg, `example ${i + 1}`);
    const marks = (scene.marks as Obj[] | undefined) ?? [];
    const sticks = (scene.sticks as unknown[] | undefined) ?? [];
    const ghosts =
      marks.filter((m) => m.mark === "ghost").length +
      sticks.filter((t) => !Array.isArray(t) && (t as Obj).mark === "ghost").length;
    const matches =
      typeof scene.text === "string"
        ? [...scene.text].reduce((k, c) => k + digits[c]!, 0)
        : sticks.length - ghosts;
    assert.equal(parts(a.svg, "match"), matches, `example ${i + 1}`);
    assert.equal(parts(a.svg, "ghost"), ghosts, `example ${i + 1}`);
    const g = grades[i]!;
    assert.ok(Number.isInteger(g.grade) && g.grade >= 1 && g.grade <= 6, `example ${i + 1}`);
    assert.ok(g.why.split(" ").length <= 12, `example ${i + 1}: ${g.why}`);
  }
});

const ru = new Tongue("ru");

test("the words of matches laid as a text in Russian name every match and every mark", () => {
  assert.equal(
    matchsticks.describe(
      {
        kind: "matchsticks",
        text: "6−1=5",
        marks: [
          { char: 0, place: "middle", mark: "red" },
          { char: 0, place: "upper-right", mark: "ghost" },
          { char: 2, place: "lower-left", mark: "ghost" },
        ],
      },
      ru,
    ),
    "Спички выложены в виде 6 − 1 = 5, каждая цифра из спичек, как на электронных часах. Спички каждого знака слева направо — 6: верхняя, левая верхняя, средняя, левая нижняя, правая нижняя, нижняя; −: одна спичка горизонтально; 1: правая верхняя, правая нижняя; =: две спички горизонтально, одна над другой; 5: верхняя, левая верхняя, средняя, правая нижняя, нижняя. Цветные спички: красная — средняя спичка первого знака (6). Пустые места, нарисованные пунктиром, без спичек: место правой верхней спички первого знака (6); место левой нижней спички третьего знака (1).",
  );
  assert.match(
    matchsticks.describe({ kind: "matchsticks", text: "1+1" }, ru),
    /\+: одна спичка горизонтально и одна вертикально через неё/,
  );
});

test("the words of matches on a grid in Russian say their runs, colours and empty places", () => {
  assert.equal(
    matchsticks.describe(
      {
        kind: "matchsticks",
        grid: "triangle",
        sticks: [
          [0, 1, 1, 1],
          [0.5, 0, 0, 1],
          [0.5, 0, 1, 1],
          { at: [1, 1, 1.5, 0], mark: "blue" },
          { at: [1, 1, 2, 1], mark: "ghost" },
        ],
      },
      ru,
    ),
    "Спички на треугольной сетке точек: точки стоят рядами, каждый ряд сдвинут на полшага от следующего, и каждая спичка соединяет две соседние точки — в ряду или наискосок к следующему ряду. Места — (вправо, ряд): вправо в шагах слева, ряды сверху. Лежат горизонтально: одна спичка от (0, 1) до (1, 1). Наискосок вниз вправо: одна спичка от (0.5, 0) до (1, 1). Наискосок вниз влево: одна спичка от (0.5, 0) до (0, 1). Цветные спички: синяя — от (1.5, 0) до (1, 1). Пустые места, нарисованные пунктиром, без спичек: от (1, 1) до (2, 1).",
  );
  assert.equal(
    matchsticks.describe(
      {
        kind: "matchsticks",
        sticks: [
          [0, 0, 1, 0],
          [1, 0, 2, 0],
          [0, 0, 0, 1],
        ],
      },
      ru,
    ),
    "Спички на квадратной сетке точек, каждая спичка длиной в один шаг между двумя соседними точками. Места — (вправо, вниз), в шагах от верхней левой точки. Лежат горизонтально: 2 спички подряд от (0, 0) до (2, 0). Стоят вертикально: одна спичка от (0, 0) до (0, 1).",
  );
});

test("every example of matchsticks has its words in Russian, and draws no words", () => {
  for (const [i, scene] of examples("matchsticks").entries()) {
    const said = render(scene, noto, { lang: "ru" });
    assert.deepEqual(latin(said.alt), [], `example ${i + 1}`);
    assert.deepEqual(drawnWords(said.svg), [], `example ${i + 1}`);
  }
});

test("wide gives every 1 its full cell, so that a match has room at its top", () => {
  const xs = (scene: Obj) => boxes(drawn(scene).svg).map((b) => b.x1);
  const narrow = xs({ kind: "matchsticks", text: "31" });
  const wide = xs({ kind: "matchsticks", text: "31", wide: true });
  assert.deepEqual(wide.slice(0, 5), narrow.slice(0, 5));
  for (const i of [5, 6]) assert.equal(Math.round(wide[i]! - narrow[i]!), 50);
  // The places are where a 7 has its own, its top one free of the 3.
  assert.deepEqual(wide.slice(5), xs({ kind: "matchsticks", text: "37" }).slice(6));
  // A 1 that opens the text has it too: the text is as wide as with a 7 there.
  const width = (scene: Obj) => drawn(scene).width;
  assert.equal(
    width({ kind: "matchsticks", text: "1+9=4", wide: true }),
    width({ kind: "matchsticks", text: "7+9=4" }),
  );
  assert.equal(
    matchsticks.describe({ kind: "matchsticks", text: "31", wide: true }),
    matchsticks.describe({ kind: "matchsticks", text: "31" }),
  );
  assert.deepEqual(checked({ kind: "matchsticks", text: "31", wide: false }), [
    "wide: must be true, or left out",
  ]);
  assert.deepEqual(checked({ kind: "matchsticks", text: "37", wide: true }), [
    "wide: gives every 1 its full cell, and the text has none; leave it out",
  ]);
  assert.deepEqual(checked({ kind: "matchsticks", sticks: [[0, 0, 1, 0]], wide: true }), [
    "wide: only a text has a 1 to give its full cell; leave it out",
  ]);
});
