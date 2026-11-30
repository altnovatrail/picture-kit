import assert from "node:assert/strict";
import { test } from "node:test";
import {
  type DiscsScene,
  discs,
  gridAfter,
  periodOf,
  ringAfter,
  seenAfter,
  viewKey,
} from "../src/kinds/discs.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { examples, uses } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  discs.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = discs.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** drawn counts the elements of a class: values, cards, arrows, turns. */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;

/** windows counts the windows of each card drawn: the holes of its path, one outline each. */
const windows = (svg: string) =>
  [...svg.matchAll(/<path d="([^"]*)"[^>]*class="card"/g)].map((m) => m[1]!.split("Z").length - 2);

const clock = ["12", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11"];

const apart: Obj = {
  kind: "discs",
  ring: clock,
  cards: [{ windows: [1, 5, 9], turn: { steps: 3, way: "clockwise" } }],
};
const laid: Obj = { ...apart, show: "laid" };
const two: Obj = {
  kind: "discs",
  ring: ["1", "2", "3", "4", "5", "6", "7", "8"],
  cards: [
    { windows: [1, 3, 5, 7], color: "red", label: "A" },
    { windows: [1, 2, 3], color: "green", label: "B", turn: { steps: 1, way: "clockwise" } },
  ],
};
const dial: Obj = {
  kind: "discs",
  ring: [{ fill: "red" }, { fill: "yellow" }, "fruit.apple", { text: "4", fill: "blue" }, "E"],
  cards: [{ arrows: [1, 3], color: "gray", turn: { steps: 2, way: "anticlockwise" } }],
};
const board: Obj = {
  kind: "discs",
  grid: [
    ["1", "2", "3", "4"],
    ["5", "6", "7", "8"],
    ["9", "10", "11", "12"],
  ],
  cards: [
    {
      size: [2, 2],
      at: [1, 1],
      windows: [
        [1, 1],
        [2, 2],
      ],
      slide: { right: 1, down: 1 },
    },
  ],
};

function variant(base: Obj, change: (s: Obj) => void): Obj {
  const s = structuredClone(base);
  change(s);
  return s;
}

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  const scenes = examples("discs") as Obj[];
  assert.ok(scenes.length >= 17);
  for (const [i, scene] of scenes.entries()) {
    const a = paint(scene);
    assert.ok(a.width <= 640, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(scene)).svg, `example ${i}`);
  }
});

test("every place, card, window, arrow and turn is drawn once", () => {
  const a = paint(apart).svg;
  assert.equal(drawn(a, "value"), 12);
  assert.deepEqual(windows(a), [3]);
  assert.equal(drawn(a, "turn"), 1);
  for (const k of ["12", "1", "11"]) assert.ok(a.includes(`>${k}</text>`), k);
  assert.ok(a.includes(">1/4 turn</text>"));
  // Laid, the face is drawn whole and again under the card, where only its windows show it.
  const l = paint(laid).svg;
  assert.equal(drawn(l, "value"), 12 + 3);
  assert.deepEqual(windows(l), [3]);
  const t = paint(two).svg;
  assert.equal(drawn(t, "value"), 8);
  assert.deepEqual(windows(t), [4, 3]);
  assert.equal(drawn(t, "turn"), 1);
  assert.ok(t.includes(">A</text>") && t.includes(">B</text>"));
  const view = paint({
    ...two,
    show: "view",
    cards: [
      { windows: [1, 3, 5, 7], color: "red" },
      { windows: [1, 2, 3], color: "green" },
    ],
  }).svg;
  // Through the top card's three windows, places 1 and 3 show; place 2 shows the red card under it.
  assert.equal(drawn(view, "value"), 2);
  assert.deepEqual(windows(view), [4, 3]);
  const d = paint(dial).svg;
  assert.equal(drawn(d, "value"), 3);
  assert.equal(drawn(d, "arrow"), 2);
  assert.equal(uses(d, "1f34e"), 1);
  assert.ok(d.includes(">2 places</text>"));
  const b = paint(board).svg;
  assert.equal(drawn(b, "value"), 12 + 12 - 2);
  assert.deepEqual(windows(b), [2]);
  assert.equal(drawn(b, "turn"), 2);
  for (const k of [3, 8, 16]) {
    const ring = Array.from({ length: k }, (_, i) => String(i + 1));
    const svg = paint({ kind: "discs", ring, cards: [{ windows: [1] }] }).svg;
    assert.equal(drawn(svg, "value"), k);
  }
});

test("a board too wide for a row puts its card under it", () => {
  const wide = {
    kind: "discs",
    grid: [Array.from({ length: 8 }, (_, i) => String(i + 1))],
    cards: [{ size: [1, 2], at: [1, 1], windows: [[1, 2]], slide: { right: 2 } }],
  };
  const drawnWide = paint(wide);
  assert.ok(drawnWide.width <= 640 && drawnWide.height > 44 * 2 + 30);
});

test("the words say the face, the cards and their turns, and never what a turn shows", () => {
  assert.equal(
    discs.describe(apart),
    "A round face of 12 places, from place 1 at the top clockwise: 12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10 and 11. Beside it, a blue round card as big as the face, with 3 round windows; laid on the face as drawn, its windows lie over places 1, 5 and 9. Each turn moves the card 3 places clockwise, a quarter of a turn.",
  );
  assert.equal(
    discs.describe(laid),
    "A round face of 12 places, from place 1 at the top clockwise: 12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10 and 11. Beside it, the same face with a blue round card laid on it, as big as the face; through its 3 windows, over places 1, 5 and 9, show 12, 4 and 8. Each turn moves the card 3 places clockwise, a quarter of a turn.",
  );
  assert.equal(
    discs.describe(two),
    "A round face of 8 places, from place 1 at the top clockwise: 1, 2, 3, 4, 5, 6, 7 and 8. Beside it, two round cards as big as the face, laid on it one on the other as drawn: card A, red, at the bottom, with 4 windows over places 1, 3, 5 and 7; and card B, green, on top, with 3 windows over places 1, 2 and 3. A place shows only where both cards have a window over it. Each turn moves card B 1 place clockwise. Card A stays still.",
  );
  assert.equal(
    discs.describe({
      ...two,
      cards: [
        { windows: [2], color: "red" },
        { windows: [1], color: "green" },
      ],
    }),
    "A round face of 8 places, from place 1 at the top clockwise: 1, 2, 3, 4, 5, 6, 7 and 8. Beside it, two round cards as big as the face, laid on it one on the other as drawn: the bottom card, red, with 1 window over place 2; and the top card, green, with 1 window over place 1. A place shows only where both cards have a window over it. The bottom card and the top card stay still.",
  );
  assert.equal(
    discs.describe(dial),
    "A round face of 5 places, from place 1 at the top clockwise: red, yellow, an apple, 4 on blue and E. A grey dial in its middle has 2 arrows that point at places 1 and 3, which show red and an apple. Each turn moves the dial 2 places anticlockwise.",
  );
  assert.equal(
    discs.describe({ ...dial, show: "view", cards: [{ arrows: [2] }] }),
    "A round face of 5 places, from place 1 at the top clockwise: red, yellow, an apple, 4 on blue and E. A blue dial in its middle has an arrow that points at place 2, which shows yellow.",
  );
  assert.equal(
    discs.describe(board),
    "A board of 3 rows of 4 cells, from the top: row 1: 1, 2, 3, 4; row 2: 5, 6, 7, 8; row 3: 9, 10, 11, 12. Beside it, the same board with a blue card of 2 rows of 2 cells laid on it, its top left corner on row 1 column 1; through its 2 windows, on row 1 column 1 and row 2 column 2, show 1 and 6. Each slide moves the card 1 column right and 1 row down, as the arrows beside it show.",
  );
  assert.equal(
    discs.describe({
      ...board,
      show: "view",
      cards: [{ size: [2, 2], at: [2, 3], windows: [[1, 2]] }],
    }),
    "A board of 3 rows of 4 cells under a blue card of 2 rows of 2 cells, its top left corner on row 2 column 3; through its window, on row 2 column 4, shows 8. The other cells it leaves in sight show, from the top: row 1: 1, 2, 3, 4; row 2: 5, 6; row 3: 9, 10.",
  );
  assert.equal(
    discs.describe({
      ...two,
      show: "view",
      cards: [
        { windows: [1, 3, 5, 7], color: "red" },
        { windows: [1, 2, 3], color: "green" },
      ],
    }),
    "A round face of 8 places, counted from place 1 at the top clockwise, under two round cards as big as it, red at the bottom and green on top; the top card has 3 windows, over places 1, 2 and 3: the windows over places 1 and 3 show 1 and 3, and the window over place 2 shows the red card under it.",
  );
  assert.match(
    discs.describe({
      ...two,
      show: "view",
      cards: [
        { windows: [4], color: "red" },
        { windows: [1, 2], color: "green" },
      ],
    }),
    /: none of them shows the face, and those over places 1 and 2 show the red card under it\.$/,
  );
  assert.match(
    discs.describe({
      kind: "discs",
      ring: ["1", "2", "3", "4"],
      cards: [{ windows: [2], turn: { steps: 2, way: "clockwise" } }],
      show: "view",
    }),
    /^A round face of 4 places, counted from place 1 at the top clockwise, under a blue round card as big as the face; through its window, over place 2, shows 2\.$/,
  );
  for (const scene of examples("discs") as Obj[]) {
    const words = discs.describe(scene);
    assert.doesNotMatch(words, /after|then show|will show/, words);
  }
});

test("seenAfter works out what the windows show after turns and slides", () => {
  const a = apart as unknown as DiscsScene;
  assert.deepEqual(ringAfter(a, a.cards[0]!, 1), [4, 8, 12]);
  assert.deepEqual(seenAfter(a, 1), {
    seen: [
      { place: 4, face: "3" },
      { place: 8, face: "7" },
      { place: 12, face: "11" },
    ],
  });
  assert.equal(periodOf(a), 4);
  const t = two as unknown as DiscsScene;
  assert.deepEqual(
    (seenAfter(t, 2) as { seen: { place: number }[] }).seen.map((x) => x.place),
    [3, 5],
  );
  assert.equal(periodOf(t), 8);
  const b = board as unknown as DiscsScene;
  assert.deepEqual(gridAfter(b, 1), [
    [2, 2],
    [3, 3],
  ]);
  assert.deepEqual(seenAfter(b, 2), { off: 1 });
  // A view looks the same when the same places show the same things.
  assert.equal(viewKey(a, 4), viewKey(a, 0));
  assert.notEqual(viewKey(a, 1), viewKey(a, 0));
  assert.equal(
    viewKey(b, 1),
    viewKey({ ...b, cards: [{ ...b.cards[0]!, at: [2, 2], slide: { right: 0 } }] }, 0),
  );
  const d = dial as unknown as DiscsScene;
  assert.notEqual(viewKey(d, 1), viewKey(d, 0));
  assert.equal(
    periodOf({ ...a, cards: [{ windows: [1, 7], turn: { steps: 6, way: "clockwise" } }] }),
    1,
  );
});

test("every limit refuses with its path", () => {
  const cases: [Obj, string][] = [
    [{ ...apart, colour: "red" }, "scene.colour: not a member of this kind"],
    [{ ...apart, show: "side" }, "show: must be one of apart, laid, view"],
    [{ kind: "discs", cards: [] }, "scene: a face is a ring or a grid; give one of them"],
    [{ ...apart, grid: [["1"]] }, "scene: a face is a ring or a grid; give one of them"],
    [{ ...apart, ring: ["1", "2"] }, "ring: must hold at least 3"],
    [{ ...apart, ring: Array.from({ length: 17 }, () => "1") }, "ring: must hold at most 16"],
    [variant(apart, (s) => ((s.ring as unknown[])[0] = "1234")), "ring[0]: at most 3 characters"],
    [
      variant(apart, (s) => ((s.ring as unknown[])[0] = 7)),
      "ring[0]: must be a text, or an object with a fill and a text or a thing",
    ],
    [
      variant(apart, (s) => ((s.ring as unknown[])[0] = { text: "1", thing: "fruit.pear" })),
      "ring[0]: a place shows a text or a thing, not both",
    ],
    [
      variant(apart, (s) => ((s.ring as unknown[])[0] = {})),
      "ring[0]: a place shows a text, a thing or a fill",
    ],
    [
      variant(apart, (s) => ((s.ring as unknown[])[0] = { fill: "teal" })),
      "ring[0].fill: must be a colour of the palette",
    ],
    [
      variant(apart, (s) => ((s.ring as unknown[])[0] = { fill: "red", size: 2 })),
      "ring[0].size: not a member of a place of the face",
    ],
    [
      variant(apart, (s) => ((s.ring as unknown[])[0] = { thing: { ask: true } })),
      'ring[0].thing: a face shows what is there: no "?" and no empty place',
    ],
    [
      variant(apart, (s) => ((s.ring as unknown[])[0] = { thing: "fruit.plum" })),
      'ring[0].thing: "fruit.plum" is not an object of the list',
    ],
    [
      variant(apart, (s) => ((s.ring as unknown[])[0] = { thing: { ball: "red", label: "12" } })),
      "ring[0].thing.label: its text would be 12.5 px, less than 14",
    ],
    [{ ...apart, cards: [] }, "cards: must hold at least 1"],
    [
      {
        ...apart,
        cards: [{ windows: [1] }, { windows: [2], color: "red" }, { windows: [3], color: "green" }],
      },
      "cards: must hold at most 2",
    ],
    [{ ...apart, cards: ["card"] }, "cards[0]: must be a card"],
    [
      { ...apart, cards: [{}] },
      "cards[0]: a round card has windows or, as a dial, arrows; give one of them",
    ],
    [{ ...apart, cards: [{ windows: [0] }] }, "cards[0].windows[0]: must be from 1 to 12"],
    [{ ...apart, cards: [{ windows: [2, 2] }] }, "cards[0].windows[1]: 2 is there twice"],
    [
      { ...apart, cards: [{ windows: [1], size: [1, 1] }] },
      "cards[0].size: not a member of a round card",
    ],
    [{ ...apart, cards: [{ arrows: [1, 2, 3, 4] }] }, "cards[0].arrows: must hold at most 3"],
    [{ ...apart, cards: [{ arrows: [3, 3] }] }, "cards[0].arrows[1]: 3 is there twice"],
    [
      { ...apart, cards: [{ arrows: [1] }, { windows: [1], color: "red" }] },
      "cards[0].arrows: a dial lies alone on its face; give one card",
    ],
    [{ ...apart, cards: [{ arrows: [13] }] }, "cards[0].arrows[0]: must be from 1 to 12"],
    [
      { ...apart, cards: [{ windows: [1], turn: 3 }] },
      'cards[0].turn: must be {"steps": 3, "way": "clockwise"}',
    ],
    [
      { ...apart, cards: [{ windows: [1], turn: { steps: 12, way: "clockwise" } }] },
      "cards[0].turn.steps: must be from 1 to 11",
    ],
    [
      { ...apart, cards: [{ windows: [1], turn: { steps: 1, way: "left" } }] },
      "cards[0].turn.way: must be one of clockwise, anticlockwise",
    ],
    [
      { ...apart, cards: [{ windows: [1], turn: { steps: 1, way: "clockwise", by: 2 } }] },
      "cards[0].turn.by: not a member of a turn",
    ],
    [
      { ...apart, cards: [{ windows: [1], color: "teal" }] },
      "cards[0].color: must be a colour of the palette",
    ],
    [
      { ...apart, cards: [{ windows: [1], color: "white" }] },
      "cards[0].color: a white card does not show on the white ground; give another colour",
    ],
    [
      { ...apart, cards: [{ windows: [1], label: "ABCD" }] },
      "cards[0].label: at most 3 characters",
    ],
    [
      {
        ...two,
        cards: [
          { windows: [1], label: "A", color: "red" },
          { windows: [2], label: "A" },
        ],
      },
      'cards[1].label: "A" names another card too',
    ],
    [
      { ...two, cards: [{ windows: [1] }, { windows: [2] }] },
      "cards[1].color: two cards each have a colour of their own, to tell them apart",
    ],
    [{ ...two, show: "laid" }, 'show: "laid" lays one card on the face; show two cards "apart"'],
    [{ ...apart, show: "view" }, "cards[0].turn: a view shows no turn; leave it out"],
    [{ ...two, show: "view" }, "cards[0].label: a view shows no label; leave it out"],
    [{ ...board, grid: [] }, "grid: must hold at least 1"],
    [{ ...board, grid: Array.from({ length: 7 }, () => ["1"]) }, "grid: must hold at most 6"],
    [{ ...board, grid: [["1", "2"], ["3"]] }, "grid[1]: must hold as many cells as grid[0]"],
    [{ ...board, grid: [Array.from({ length: 9 }, () => "1")] }, "grid[0]: must hold at most 8"],
    [
      { ...board, grid: [[{ thing: { ball: "red", label: "1" } }]] },
      "grid[0][0].thing.label: its text would be 12.5 px, less than 14",
    ],
    [
      { ...board, cards: [{ windows: [[1, 1]] }, { windows: [[1, 1]] }] },
      "cards: must hold at most 1",
    ],
    [
      variant(board, (s) => ((s.cards as Obj[])[0]!.turn = { steps: 1, way: "clockwise" })),
      "cards[0].turn: not a member of a card of a board",
    ],
    [
      variant(board, (s) => ((s.cards as Obj[])[0]!.size = [4, 1])),
      "cards[0].size[0]: must be from 1 to 3",
    ],
    [
      variant(board, (s) => ((s.cards as Obj[])[0]!.size = 2)),
      "cards[0].size: must be [row, column]",
    ],
    [
      variant(board, (s) => ((s.cards as Obj[])[0]!.at = [3, 4])),
      "cards[0].at: a card of 2 by 2 cells laid there runs off the board",
    ],
    [
      variant(board, (s) => ((s.cards as Obj[])[0]!.windows = [[3, 1]])),
      "cards[0].windows[0][0]: must be from 1 to 2",
    ],
    [
      variant(
        board,
        (s) =>
          ((s.cards as Obj[])[0]!.windows = [
            [1, 1],
            [1, 1],
          ]),
      ),
      "cards[0].windows[1]: [1,1] is there twice",
    ],
    [
      variant(board, (s) => ((s.cards as Obj[])[0]!.slide = { right: 0 })),
      "cards[0].slide: moves by right or down, a whole number other than 0; left and up are less than 0",
    ],
    [
      variant(board, (s) => ((s.cards as Obj[])[0]!.slide = { right: 8 })),
      "cards[0].slide.right: must be from -7 to 7",
    ],
    [
      variant(board, (s) => ((s.cards as Obj[])[0]!.slide = "right")),
      'cards[0].slide: must be {"right": 1}, {"down": 1} or both',
    ],
    [
      variant(board, (s) => ((s.cards as Obj[])[0]!.slide = { up: 1 })),
      "cards[0].slide.up: not a member of a slide",
    ],
    [{ ...board, show: "apart" }, 'show: a board shows its card laid on it; show "laid" or "view"'],
    [{ ...board, show: "view" }, "cards[0].slide: a view shows no slide; leave it out"],
  ];
  for (const [scene, problem] of cases)
    assert.ok(refuse(scene).includes(problem), `${problem}\n${refuse(scene).join("\n")}`);
  // A ring of 16 places with two long turns would be wider than a picture.
  const wide = {
    kind: "discs",
    ring: Array.from({ length: 16 }, (_, i) => String(i + 1)),
    cards: [
      { windows: [1], color: "red", turn: { steps: 7, way: "anticlockwise" } },
      { windows: [1], color: "green", turn: { steps: 7, way: "clockwise" } },
    ],
  };
  assert.match(refuse(wide).join("\n"), /^scene: the picture would be \d+ px wide, more than 640/);
});
