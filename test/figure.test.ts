import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { type Card, change, cuts, drawTurn, figure } from "../src/kinds/figure.ts";
import { overlay } from "../src/kinds/overlay.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { drawnWords, examples, latin } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  figure.check(scene, problems);
  return problems;
}

function paint(scene: Obj): string {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const { width } = figure.draw(scene, pen);
  assert.ok(width <= 660);
  return pen.markup();
}

const one = (card: Card) => paint({ kind: "figure", card });

const parts: Record<string, number> = {
  none: 1,
  cross: 4,
  horizontal: 2,
  vertical: 2,
  diagonals: 4,
  diagonal: 2,
  "anti-diagonal": 2,
  stripes: 3,
  bands: 3,
  grid: 9,
};
const palette = [
  "red",
  "blue",
  "yellow",
  "green",
  "white",
  "purple",
  "orange",
  "pink",
  "gray",
] as const;

/** cards are a card of every cut and shape, with marks of every sort on it. */
const cards: Card[] = cuts.flatMap((cut) =>
  (cut === "grid" ? ["square"] : ["square", "circle"]).map(
    (shape): Card => ({
      shape: shape as Card["shape"],
      cut,
      colors: palette.slice(0, parts[cut]),
      marks: [
        { at: "top-left", dot: "black" },
        { at: "top", arrow: "red" },
        { at: "right", letter: "F", color: "blue" },
        { at: "bottom-left", thing: "animal.cat", turn: 90 },
        { at: "bottom", thing: { shape: "triangle", color: "red" }, mirror: true },
      ],
    }),
  ),
);

test("every example scene passes the check and draws", () => {
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/figure.json"), "utf8"),
  ) as Obj[];
  assert.ok(scenes.length >= 11);
  for (const scene of scenes) paint(scene);
});

test("four quarter turns give the card back, to the byte", () => {
  for (const card of cards) {
    let turned = card;
    for (let i = 0; i < 4; i++) {
      turned = change(turned, { turn: 90 });
      if (i < 3) assert.notDeepEqual(turned, card);
    }
    assert.deepEqual(turned, card);
    assert.equal(one(turned), one(card));
    assert.deepEqual(
      change(card, { turn: 270 }),
      change(change(card, { turn: 180 }), { turn: 90 }),
    );
  }
});

test("a flip twice gives the card back; both flips are a half turn", () => {
  for (const card of cards) {
    for (const flip of ["horizontal", "vertical"] as const)
      assert.equal(one(change(change(card, { flip }), { flip })), one(card));
    assert.equal(
      one(change(change(card, { flip: "horizontal" }), { flip: "vertical" })),
      one(change(card, { turn: 180 })),
    );
  }
});

test("a scene that turns a card draws exactly the turned card", () => {
  for (const card of cards)
    assert.equal(
      paint({ kind: "figure", card, flip: "vertical", turn: 90 }),
      one(change(card, { flip: "vertical", turn: 90 })),
    );
});

test("the moves put every part and mark where it goes", () => {
  const card: Card = { shape: "square", cut: "cross", colors: ["red", "white", "blue", "white"] };
  assert.deepEqual(change(card, { turn: 90 }).colors, ["white", "red", "white", "blue"]);
  assert.deepEqual(change(card, { flip: "horizontal" }).colors, ["white", "red", "white", "blue"]);
  assert.deepEqual(change(card, { swap: [["red", "blue"]] }).colors, [
    "blue",
    "white",
    "red",
    "white",
  ]);
  const halves = change(
    { shape: "circle", cut: "horizontal", colors: ["green", "white"] },
    { turn: 90 },
  );
  assert.deepEqual(halves, { shape: "circle", cut: "vertical", colors: ["white", "green"] });
  const marked = change(
    {
      shape: "square",
      colors: ["white"],
      marks: [
        { at: "top-left", arrow: "red" },
        { at: "centre", letter: "F" },
      ],
    },
    { flip: "horizontal", turn: 90 },
  );
  assert.deepEqual(marked.marks, [
    { at: "bottom-right", arrow: "red", turn: 90 },
    { at: "centre", letter: "F", turn: 90, mirror: true },
  ]);
  assert.equal(
    figure.describe({
      kind: "figure",
      card: { shape: "square", colors: ["white"], marks: [{ at: "top", arrow: "red" }] },
      turn: 90,
    }),
    "A white square card; on it a red arrow at the right pointing right.",
  );
});

test("the picture holds every part of the cut and every mark", () => {
  for (const card of cards) {
    const svg = one(card);
    const fills = svg.match(/stroke-width="1\.5" stroke-linejoin="round"\/>/g) ?? [];
    assert.equal(fills.length, parts[card.cut ?? "none"]);
    assert.equal(svg.split("<text").length - 1, 1);
    assert.equal(svg.split('href="#e1f408"').length - 1, 1);
  }
});

test("the words say the move and both cards", () => {
  const words = figure.describe({
    kind: "figure",
    card: { shape: "square", cut: "vertical", colors: ["red", "white"] },
    flip: "vertical",
    turn: 270,
    swap: [["red", "blue"]],
    show: "ask",
  });
  assert.equal(
    words,
    "On the left, a square card cut down the middle into a left half and a right half: the left half is red, the right half is white. An arrow shows that it is flipped over from top to bottom, as in a mirror, then turned a quarter turn anticlockwise, then its red and blue switched. On the right, a question mark: what does the card look like then?",
  );
});

test("every limit refuses with its path", () => {
  const card = { shape: "square", cut: "cross", colors: ["red", "white", "blue", "white"] };
  const scene = (more: Obj) => ({ kind: "figure", card, ...more });
  assert.deepEqual(refuse(scene({ card: { ...card, colors: ["red"] } })), [
    "card.colors: must hold at least 4",
    'card.colors: a card cut "cross" has 4 parts: top-left quarter, top-right quarter, bottom-right quarter, bottom-left quarter',
  ]);
  assert.deepEqual(
    refuse(scene({ card: { shape: "circle", cut: "grid", colors: Array(9).fill("red") } })),
    ["card.cut: a round card is not cut into a grid"],
  );
  assert.deepEqual(
    refuse(scene({ card: { ...card, cut: "spiral" } }))[0]?.startsWith("card.cut: must be one of"),
    true,
  );
  assert.deepEqual(refuse(scene({ turn: 45 })), [
    "turn: must be one of 0, 90, 180, 270, clockwise",
  ]);
  assert.deepEqual(refuse(scene({ flip: "diagonal" })), [
    "flip: must be one of none, horizontal, vertical",
  ]);
  assert.deepEqual(
    refuse(
      scene({
        swap: [
          ["red", "blue"],
          ["blue", "green"],
        ],
      }),
    ),
    ["swap[1][0]: blue is switched already"],
  );
  assert.deepEqual(refuse(scene({ swap: [["red"]] })), ["swap[0]: must hold at least 2"]);
  assert.deepEqual(refuse(scene({ show: "both" })), [
    'show: "both" shows a move; give a turn, a flip or a swap',
  ]);
  const marks = (list: unknown[]) => scene({ card: { ...card, marks: list } });
  assert.deepEqual(
    refuse(
      marks([
        { at: "top", dot: "red" },
        { at: "top", arrow: "blue" },
      ]),
    ),
    ["card.marks[1].at: another mark is at the top already"],
  );
  assert.deepEqual(
    refuse(marks([{ at: "middle", dot: "red" }]))[0]?.startsWith(
      "card.marks[0].at: must be one of",
    ),
    true,
  );
  assert.deepEqual(refuse(marks([{ at: "top", letter: "ABC" }])), [
    "card.marks[0].letter: at most 2 characters",
  ]);
  assert.deepEqual(refuse(marks([{ at: "top", thing: "fruit.pear", turn: 45 }])), [
    "card.marks[0].turn: must be one of 0, 90, 180, 270",
  ]);
  assert.deepEqual(refuse(marks([{ at: "top", dot: "red", turn: 90 }])), [
    "card.marks[0].turn: not a member of this kind",
  ]);
  assert.deepEqual(refuse(marks([{ at: "top", thing: { ask: true } }])), [
    "card.marks[0].thing: a mark is something on the card, not ask or empty",
  ]);
  assert.deepEqual(
    refuse(marks(Array(10).fill({ at: "top", dot: "red" })))[0],
    "card.marks: must hold at most 9",
  );
});

test("an orange card or mark is said with an", () => {
  const words = figure.describe({
    kind: "figure",
    card: { shape: "circle", colors: ["orange"], marks: [{ at: "centre", arrow: "orange" }] },
  });
  assert.equal(words, "An orange round card; on it an orange arrow in the centre pointing up.");
  assert.match(
    figure.describe({
      kind: "figure",
      card: { shape: "square", colors: ["white"], marks: [{ at: "top", dot: "orange" }] },
      turn: 180,
      show: "both",
    }),
    /On the left, a white square card; on it an orange dot at the top\..* an orange dot at the bottom\.$/,
  );
});

test("a turn is drawn as a child reads it, a quarter or a half of a circle, never in degrees", () => {
  for (const kind of ["figure", "overlay"]) {
    const scenes = JSON.parse(
      readFileSync(resolve(import.meta.dirname, `../examples/scenes/${kind}.json`), "utf8"),
    ) as Obj[];
    for (const scene of scenes) {
      const pen = new Pen();
      (kind === "figure" ? figure : overlay).draw(scene, pen);
      assert.ok(!pen.markup().includes("°"), `${kind}: no degrees`);
    }
  }
  // The shaded part ends where the turn does: at the right for a quarter, at the bottom for a
  // half, at the left for a quarter back.
  for (const [turn, x, y] of [
    [90, 15, 0],
    [180, 0, 15],
    [270, -15, 0],
  ] as const) {
    const pen = new Pen();
    drawTurn(pen, { x: 0, y: 0 }, 15, turn);
    const shade = /<path d="M0 0L0 -15A15 15 0 0 [01] ([\d.-]+) ([\d.-]+)Z"/.exec(pen.markup());
    assert.ok(shade, String(turn));
    assert.ok(Math.abs(Number(shade[1]) - x) < 0.01 && Math.abs(Number(shade[2]) - y) < 0.01);
  }
});

const ru = new Tongue("ru");

test("a card in Russian says its parts, its marks and how each mark lies", () => {
  assert.equal(
    figure.describe(
      {
        kind: "figure",
        card: {
          shape: "square",
          colors: ["white"],
          marks: [
            { at: "top-left", letter: "F", color: "blue", turn: 90 },
            { at: "top", thing: "animal.cat", mirror: true, turn: 270 },
            { at: "centre", dot: "red" },
            { at: "right", arrow: "green", turn: 90 },
            { at: "bottom", letter: "R", mirror: true },
            { at: "bottom-right", thing: { ball: "red" }, turn: 180 },
          ],
        },
      },
      ru,
    ),
    "Белая квадратная карточка; на ней синяя буква F в левом верхнем углу, повёрнутая на четверть оборота по часовой стрелке, кошка сверху, отражённая зеркально, затем повёрнутая на четверть оборота против часовой стрелки, красная точка в центре, зелёная стрелка справа, направленная вправо, буква R снизу, отражённая зеркально, красный шарик в правом нижнем углу, перевёрнутый вверх ногами.",
  );
});

test("a change of a card in Russian names the card once, and its colours as its own after a move", () => {
  assert.equal(
    figure.describe(
      {
        kind: "figure",
        card: {
          shape: "circle",
          cut: "horizontal",
          colors: ["green", "white"],
          marks: [{ at: "top", thing: "fruit.apple" }],
        },
        flip: "vertical",
        turn: 180,
        swap: [["green", "red"]],
        show: "both",
      },
      ru,
    ),
    "Слева круглая карточка, разделённая горизонтальной линией на верхнюю и нижнюю половины: верхняя половина зелёная, нижняя половина белая; на ней яблоко сверху. Стрелка показывает, что карточку переворачивают сверху вниз, как в зеркале, затем поворачивают на пол-оборота, затем меняют местами её зелёный и красный цвета. Справа — что получится: круглая карточка, разделённая горизонтальной линией на верхнюю и нижнюю половины: верхняя половина красная, нижняя половина белая; на ней яблоко сверху, отражённое зеркально.",
  );
  assert.equal(
    figure.describe(
      {
        kind: "figure",
        card: { shape: "circle", cut: "diagonals", colors: ["red", "yellow", "red", "blue"] },
        swap: [
          ["red", "yellow"],
          ["blue", "green"],
        ],
        show: "ask",
      },
      ru,
    ),
    "Слева круглая карточка, разделённая обеими диагоналями на четыре треугольника: верхний треугольник красный, правый треугольник жёлтый, нижний треугольник красный, левый треугольник синий. Стрелка показывает, что у карточки меняют местами красный и жёлтый цвета, затем меняют местами синий и зелёный цвета. Справа знак вопроса: какой станет карточка?",
  );
});

test("every cut of a card and every example of figure has its words in Russian", () => {
  for (const cut of cuts) {
    const colors = Array.from({ length: parts[cut]! }, (_, i) => palette[i % palette.length]!);
    const words = figure.describe(
      {
        kind: "figure",
        card: { shape: "square", cut, colors },
        turn: 270,
        flip: "horizontal",
        show: "both",
      },
      ru,
    );
    assert.deepEqual(latin(words), [], cut);
  }
  for (const [i, scene] of examples("figure").entries()) {
    const said = render(scene, noto, { lang: "ru" });
    assert.deepEqual(latin(said.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(said.svg).join(" ")), [], `example ${i + 1}`);
    assert.equal(
      said.svg.replace(/<title>.*?<\/title>/, ""),
      render(scene, noto).svg.replace(/<title>.*?<\/title>/, ""),
      `example ${i + 1}: the same picture`,
    );
  }
});

test("the signs of a flip from top to bottom and a turn stand apart, and none leaves the picture", () => {
  const card: Card = { shape: "square", cut: "vertical", colors: ["orange", "yellow"] };
  const ys = (svg: string) => {
    const [, tip] = /V([\d.-]+)M[\d.]+ [\d.-]+L/.exec(svg)!.map(Number);
    return tip!;
  };
  const both = paint({ kind: "figure", card, flip: "vertical", turn: 270, show: "ask" });
  const flip = /<path d="M[\d.]+ ([\d.-]+)V([\d.-]+)M/.exec(both)!.map(Number);
  const turn = /<circle cx="[\d.]+" cy="([\d.]+)" r="15" fill="none"/.exec(both)!.map(Number);
  assert.ok(Number.isFinite(ys(both)));
  // The arrow's lower head ends 2 px under its line; the circle's top is 15 over its middle.
  assert.ok(turn[1]! - 15 - (flip[2]! + 2) >= 6, `${flip[2]} and ${turn[1]}`);
  const four = paint({
    kind: "figure",
    card,
    flip: "vertical",
    turn: 90,
    swap: [
      ["orange", "red"],
      ["yellow", "blue"],
    ],
    show: "ask",
  });
  assert.ok(Number(/<path d="M[\d.]+ ([\d.-]+)V[\d.-]+M/.exec(four)![1]) >= 4);
});

test("a card turned first is flipped after it, its signs and its words in that order", () => {
  const card: Card = {
    shape: "square",
    cut: "cross",
    colors: ["blue", "green", "yellow", "yellow"],
    marks: [{ at: "top", dot: "red" }],
  };
  const scene = { kind: "figure", card, turn: 90, flip: "horizontal", first: "turn", show: "both" };
  assert.deepEqual(change(card, { turn: 90, flip: "horizontal", first: "turn" }), {
    ...card,
    colors: ["blue", "yellow", "yellow", "green"],
    marks: [{ at: "left", dot: "red" }],
  });
  const words = figure.describe(scene);
  assert.match(
    words,
    /An arrow shows that it is turned a quarter turn clockwise, then flipped over from left to right, as in a mirror\. .*red dot at the left\.$/,
  );
  assert.match(
    figure.describe(scene, new Tongue("ru")),
    /карточку поворачивают на четверть оборота по часовой стрелке, затем переворачивают слева направо, как в зеркале\./,
  );
  // The turn's sign, a circle, stands over the flip's, a dashed line; with the flip first, under it.
  const heights = (scene_: Obj) => {
    const svg = paint(scene_);
    const circle = /<circle cx="[\d.]+" cy="([\d.]+)" r="15"/.exec(svg)!;
    const dashed = /<path d="M[\d.]+ ([\d.]+)V[\d.]+"[^>]*stroke-dasharray="4 3"/.exec(svg)!;
    return [Number(circle[1]), Number(dashed[1]) + 15];
  };
  const [turn, flip] = heights(scene);
  assert.ok(turn! + 34 < flip!, `${turn} ${flip}`);
  const { first: _, ...flippedFirst } = scene;
  const [under, over] = heights(flippedFirst);
  assert.ok(over! < under!);
  // The colours are switched last, whichever move is first.
  assert.match(
    figure.describe({ ...scene, swap: [["blue", "red"]] }),
    /then flipped over from left to right, as in a mirror, then its blue and red switched\./,
  );
});

test("first is for a card both turned and flipped", () => {
  const card = { shape: "square", colors: ["red"] };
  const both = "first: says which of two moves comes first; give both a flip and a turn";
  const base = { kind: "figure", card, first: "turn" };
  assert.deepEqual(refuse({ ...base, turn: 90 }), [both]);
  assert.deepEqual(refuse({ ...base, turn: 0, flip: "vertical" }), [both]);
  assert.deepEqual(refuse({ ...base, turn: 90, flip: "none" }), [both]);
  assert.deepEqual(refuse({ ...base, turn: 90, flip: "vertical", first: "flip" }), [
    'first: must be "turn", or left out for a card flipped first',
  ]);
  assert.deepEqual(refuse({ ...base, turn: 180, flip: "vertical" }), []);
});
