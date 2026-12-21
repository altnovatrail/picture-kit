import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { overlay } from "../src/kinds/overlay.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { drawnWords, examples, latin } from "./uses.ts";

function problems(scene: Obj): string[] {
  const out: string[] = [];
  overlay.check(scene, out);
  return out;
}

function draw(scene: Obj): string {
  assert.deepEqual(problems(scene), []);
  const pen = new Pen();
  const { width, height } = overlay.draw(scene, pen);
  assert.ok(width > 0 && width <= 640 && height > 0, `size ${width} × ${height}`);
  return pen.markup();
}

const count = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;
const texts = (svg: string, what: string) => svg.split(`>${what}</text>`).length - 1;

const two = {
  kind: "overlay",
  rows: 3,
  cols: 3,
  cards: [
    {
      marks: [
        { at: [1, 1], color: "red" },
        { at: [2, 2], color: "red" },
      ],
    },
    {
      marks: [
        { at: [1, 1], part: "nw", color: "blue" },
        { at: [3, 3], color: "blue" },
      ],
      flip: "horizontal",
    },
  ],
};

test("the cards, the sign of a flip, + and =, and a ? for what is seen", () => {
  const svg = draw({ ...two, show: "ask" });
  assert.equal(count(svg, "fill"), 4);
  assert.equal(count(svg, "flip"), 1);
  assert.equal(count(svg, "turn"), 0);
  assert.equal(texts(svg, "+"), 1);
  assert.equal(texts(svg, "="), 1);
  assert.equal(texts(svg, "?"), 1);
  const words = overlay.describe({ ...two, show: "ask" });
  assert.match(
    words,
    /Card B shows blue: the top-left half of the square at row 1, column 1; the square at row 3, column 3\. Card B is flipped over from left to right, as in a mirror\./,
  );
  assert.match(words, /A question mark stands for what is seen through them\.$/);
  assert.doesNotMatch(words, /Seen through them|column 3; the square at row 3, column 1/);
});

test("laid together, a flipped card is mirrored and the upper mark is seen", () => {
  const svg = draw({ ...two, show: "result" });
  assert.equal(count(svg, "fill"), 4 + 4);
  assert.match(
    overlay.describe({ ...two, show: "result" }),
    /Seen through them: red: the square at row 1, column 1; the square at row 2, column 2\. Blue: the top-right half of the square at row 1, column 3; the square at row 3, column 1\.$/,
  );
  const covered = {
    kind: "overlay",
    rows: 1,
    cols: 1,
    cards: [
      { marks: [{ at: [1, 1], color: "red" }] },
      { marks: [{ at: [1, 1], part: "top", color: "blue" }] },
    ],
    show: "together",
  };
  assert.equal(count(draw(covered), "fill"), 2);
  assert.equal(
    overlay.describe(covered),
    "A transparent card, 1 square wide and 1 high, showing red: the right, bottom and left quarters of the square at row 1, column 1. Blue: the top quarter of the square at row 1, column 1.",
  );
});

test("a turned card carries its shapes round, and the view alone tells only what is seen", () => {
  const scene = {
    kind: "overlay",
    rows: 3,
    cols: 3,
    cards: [
      { marks: [{ at: [3, 1], color: "green" }] },
      { marks: [{ at: [1, 2], shape: "triangle", color: "black" }], turn: 90 },
    ],
    show: "together",
  };
  const svg = draw(scene);
  assert.equal(count(svg, "fill"), 1);
  assert.equal(count(svg, "turn"), 0);
  assert.equal(
    overlay.describe(scene),
    "A transparent card, 3 squares wide and 3 high, showing green: the square at row 3, column 1. A black triangle pointing right at row 2, column 3.",
  );
});

test("the cards alone show and tell their moves", () => {
  const scene = {
    kind: "overlay",
    rows: 2,
    cols: 2,
    cards: [
      { marks: [{ at: [1, 1], color: "yellow" }], label: "P" },
      { marks: [{ at: [2, 2], color: "yellow" }], turn: 180, label: "Q" },
      { marks: [], flip: "vertical", label: "R" },
    ],
    show: "cards",
  };
  const svg = draw(scene);
  assert.equal(count(svg, "fill"), 2);
  assert.equal(count(svg, "flip"), 1);
  assert.equal(count(svg, "turn"), 1);
  assert.equal(texts(svg, "+") + texts(svg, "=") + texts(svg, "?"), 0);
  for (const label of ["P", "Q", "R"]) assert.equal(texts(svg, label), 1);
  assert.match(
    overlay.describe(scene),
    /Card R shows nothing\. Card Q is turned a half turn\. Card R is flipped over from top to bottom\.$/,
  );
});

test("each limit refuses with its path", () => {
  const card = { marks: [{ at: [1, 1], color: "red" }] };
  const base = { kind: "overlay", rows: 3, cols: 3, cards: [card, card] };
  const cases: [Obj, string][] = [
    [{ ...base, extra: 1 }, "scene.extra: not a member of this kind"],
    [{ ...base, rows: 7 }, "rows: must be from 1 to 6"],
    [{ ...base, show: "maybe" }, "show: must be one of ask, result, cards, together"],
    [{ ...base, cards: [card] }, "cards: must hold at least 2"],
    [{ ...base, cards: [card, card, card, card, card] }, "cards: must hold at most 4"],
    [{ ...base, cards: [card, 1] }, "cards[1]: must be a card with marks"],
    [
      {
        ...base,
        rows: 6,
        cols: 6,
        cards: [card, { marks: Array.from({ length: 37 }, () => ({ at: [1, 1] })) }],
      },
      "cards[1].marks: must hold at most 36",
    ],
    [
      { ...base, cards: [card, { marks: [2] }] },
      "cards[1].marks[0]: must be a mark: at, and a part or a shape",
    ],
    [
      { ...base, cards: [card, { marks: [{ at: [4, 1] }] }] },
      "cards[1].marks[0].at[0]: must be from 1 to 3",
    ],
    [
      { ...base, cards: [card, { marks: [{ at: 5 }] }] },
      "cards[1].marks[0].at: must be [row, column], counted from 1 at the top left of the card",
    ],
    [
      { ...base, cards: [card, { marks: [{ at: [2, 2], color: "teal" }] }] },
      "cards[1].marks[0].color: must be a colour",
    ],
    [
      { ...base, cards: [card, { marks: [{ at: [2, 2], part: "middle" }] }] },
      "cards[1].marks[0].part: must be one of",
    ],
    [
      { ...base, cards: [card, { marks: [{ at: [2, 2], shape: "ring" }] }] },
      "cards[1].marks[0].shape: must be one of",
    ],
    [
      { ...base, cards: [card, { marks: [{ at: [2, 2], shape: "heart", turn: 45 }] }] },
      "cards[1].marks[0].turn: must be one of 0, 90, 180, 270, clockwise",
    ],
    [
      { ...base, cards: [card, { ...card, turn: 45 }] },
      "cards[1].turn: must be one of 0, 90, 180, 270, clockwise",
    ],
    [
      { ...base, cols: 2, cards: [card, { ...card, turn: 90 }] },
      "cards[1].turn: a card of 2 by 3 squares turned a quarter turn would not lie on the others",
    ],
    [
      { ...base, cards: [card, { ...card, flip: "sideways" }] },
      "cards[1].flip: must be one of none, horizontal, vertical",
    ],
    [{ ...base, cards: [card, { ...card, label: "ABC" }] }, "cards[1].label: at most 2 characters"],
    [
      {
        ...base,
        cards: [
          { ...card, label: "A" },
          { ...card, label: "A" },
        ],
      },
      "cards[1].label: cards[0] has it already",
    ],
    [
      { ...base, cards: [card, { marks: [{ at: [2, 2] }, { at: [2, 2], part: "nw" }] }] },
      "cards[1].marks[1]: lies on marks[0] of the same card",
    ],
    [
      { ...base, cards: [card, { marks: [{ at: [1, 1], shape: "star" }] }] },
      "cards[1].marks[0]: laid on cards[0], it falls on row 1, column 1, where that card has a filled part",
    ],
    [
      { ...base, cards: [{ marks: [{ at: [1, 1], shape: "star" }] }, card] },
      "cards[0].marks[0]: cards[1], laid on it, fills a part of its square at row 1, column 1 and would hide it",
    ],
    [
      { ...base, rows: 6, cols: 6, cards: [card, card, card, card] },
      "cols: the cards do not fit side by side with squares of at least 20 pixels",
    ],
  ];
  for (const [scene, expected] of cases) {
    const found = problems(scene);
    assert.ok(
      found.some((p) => p.startsWith(expected)),
      `${JSON.stringify(scene)}\nexpected: ${expected}\nfound: ${found.join(" | ")}`,
    );
  }
});

test("every example passes check, draws, hides the answer when it asks, and gives the same bytes twice", () => {
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/overlay.json"), "utf8"),
  ) as Obj[];
  assert.ok(scenes.length >= 11);
  for (const [i, scene] of scenes.entries()) {
    assert.deepEqual(problems(scene), [], `example ${i + 1}`);
    assert.equal(draw(scene), draw(structuredClone(scene)));
    if ((scene.show ?? "ask") === "ask")
      assert.doesNotMatch(overlay.describe(scene), /Seen through them/, `example ${i + 1}`);
  }
});

const ru = new Tongue("ru");

test("transparent cards in Russian: their marks, their moves, and what is seen through them", () => {
  assert.equal(
    overlay.describe(
      {
        kind: "overlay",
        rows: 3,
        cols: 3,
        cards: [
          {
            marks: [
              { at: [1, 1], shape: "circle", color: "red" },
              { at: [3, 2], shape: "diamond" },
              { at: [1, 3], shape: "cross", color: "blue" },
              { at: [2, 1], shape: "triangle", color: "green", turn: 90 },
            ],
          },
          {
            marks: [
              { at: [2, 2], shape: "star", color: "yellow" },
              { at: [2, 3], shape: "heart", color: "pink" },
              { at: [3, 1], shape: "moon", color: "purple" },
            ],
            turn: 270,
            label: "Z",
          },
          {
            marks: [
              { at: [3, 2], part: "top", color: "red" },
              { at: [1, 3], color: "blue" },
            ],
            flip: "vertical",
            turn: 90,
          },
        ],
        show: "result",
      },
      ru,
    ),
    "3 прозрачные карточки рядом, каждая 3 клетки в ширину и 3 в высоту. На карточке A красная точка в ряду 1, столбце 1; синий крестик в ряду 1, столбце 3; зелёный треугольник вершиной вправо в ряду 2, столбце 1; чёрный ромб в ряду 3, столбце 2. На карточке Z жёлтая звезда лучом вверх в ряду 2, столбце 2; розовое сердечко кончиком вниз в ряду 2, столбце 3; фиолетовый полумесяц рожками вправо в ряду 3, столбце 1. На карточке C закрашено красным — верхняя четверть клетки в ряду 3, столбце 2. Закрашено синим — клетка в ряду 1, столбце 3. Карточку Z поворачивают на четверть оборота против часовой стрелки. Карточку C переворачивают сверху вниз, затем поворачивают на четверть оборота по часовой стрелке. Затем карточки кладут одну на другую, совмещая края: карточка A, затем карточка Z, затем карточка C сверху. Метки непрозрачные: где две метки лежат одна на другой, видна верхняя. Сквозь них видно: закрашено красным — левая четверть клетки в ряду 2, столбце 3. Закрашено синим — клетка в ряду 3, столбце 1. Красная точка в ряду 1, столбце 1; розовое сердечко кончиком вправо в ряду 1, столбце 2; синий крестик в ряду 1, столбце 3; зелёный треугольник вершиной вправо в ряду 2, столбце 1; жёлтая звезда лучом влево в ряду 2, столбце 2; чёрный ромб в ряду 3, столбце 2; фиолетовый полумесяц рожками вверх в ряду 3, столбце 3.",
  );
});

test("empty cards, cards alone and the view alone, in Russian", () => {
  const empty = [{ marks: [] }, { marks: [] }];
  assert.equal(
    overlay.describe({ kind: "overlay", rows: 2, cols: 2, cards: empty, show: "result" }, ru),
    "2 прозрачные карточки рядом, каждая 2 клетки в ширину и 2 в высоту. На карточке A ничего нет. На карточке B ничего нет. Затем карточки кладут одну на другую, совмещая края: карточка A, затем карточка B сверху. Сквозь них ничего не видно.",
  );
  assert.equal(
    overlay.describe({ kind: "overlay", rows: 2, cols: 2, cards: empty, show: "together" }, ru),
    "Прозрачная карточка, 2 клетки в ширину и 2 в высоту; на ней ничего нет.",
  );
  assert.equal(
    overlay.describe(
      {
        kind: "overlay",
        rows: 2,
        cols: 3,
        cards: [
          { marks: [{ at: [1, 1], part: "ne", color: "red" }] },
          { marks: [{ at: [1, 1], part: "sw" }], flip: "horizontal" },
        ],
        show: "cards",
      },
      ru,
    ),
    "2 прозрачные карточки рядом, каждая 3 клетки в ширину и 2 в высоту. На карточке A закрашено красным — правая верхняя половина клетки в ряду 1, столбце 1. На карточке B закрашено чёрным — левая нижняя половина клетки в ряду 1, столбце 1. Карточку B переворачивают слева направо, как в зеркале.",
  );
});

test("every example of overlay has its words in Russian, in the picture and in its text", () => {
  for (const [i, scene] of examples("overlay").entries()) {
    const said = render(scene, noto, { lang: "ru" });
    assert.deepEqual(latin(said.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(said.svg).join(" ")), [], `example ${i + 1}`);
  }
});
