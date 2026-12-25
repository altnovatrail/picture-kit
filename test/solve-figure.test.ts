import assert from "node:assert/strict";
import { test } from "node:test";
import { change, type FigureScene } from "../src/kinds/figure.ts";
import { SceneError } from "../src/render.ts";
import { figureSolver } from "../src/solve/figure.ts";
import { checkTask, prove, turned } from "../src/solve/index.ts";
import { examples, pictures, turns } from "./uses.ts";

const gallery = examples("figure") as FigureScene[];
const refused = (scene: unknown, question: unknown, choices?: unknown[], givens?: unknown) => {
  try {
    prove("figure", scene, question, givens, choices && pictures(choices));
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
/** after is an option: the scene's card after a change of its own, or unchanged. */
const after = (scene: FigureScene, how: object = {}) => ({
  kind: "figure",
  card: scene.card,
  ...how,
  show: "result",
});
const dotted = (colors: string[], cut: string, at: string, dot: string) => ({
  kind: "figure",
  card: { shape: "square", cut, colors, marks: [{ at, dot }] },
  show: "result",
});

const mirror = {
  kind: "figure",
  card: {
    shape: "square",
    cut: "vertical",
    colors: ["red", "white"],
    marks: [{ at: "top-right", dot: "blue" }],
  },
  flip: "horizontal",
  show: "ask",
};
const mirrorChoices = [
  dotted(["red", "white"], "vertical", "top-right", "blue"),
  dotted(["white", "red"], "vertical", "top-left", "blue"),
  dotted(["white", "red"], "vertical", "top-right", "blue"),
  dotted(["white", "red"], "vertical", "bottom-left", "blue"),
  dotted(["red", "white"], "vertical", "bottom-right", "blue"),
];

test("the topic's examples prove their keys under every order of the options", () => {
  const quarter = {
    kind: "figure",
    card: {
      shape: "square",
      cut: "horizontal",
      colors: ["blue", "white"],
      marks: [{ at: "bottom-left", dot: "red" }],
    },
    turn: 90,
    show: "ask",
  };
  const tasks = [
    { scene: mirror, question: { ask: "mirror-image" }, choices: mirrorChoices, key: 1 },
    {
      scene: quarter,
      question: { ask: "turned" },
      choices: [
        dotted(["white", "blue"], "vertical", "top-left", "red"),
        dotted(["blue", "white"], "vertical", "bottom-right", "red"),
        dotted(["white", "blue"], "horizontal", "top-right", "red"),
        dotted(["blue", "white"], "horizontal", "bottom-right", "red"),
        dotted(["white", "blue"], "vertical", "bottom-left", "red"),
      ],
      key: 0,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "figure", ...task, ...pictures(task.choices) }))
      assert.deepEqual(checkTask(turned), []);
});

test("a turn of the options letters the picture options anew, and the key keeps its card", () => {
  const task = {
    solver: "figure",
    scene: mirror,
    question: { ask: "mirror-image" },
    ...pictures(mirrorChoices),
    key: 1,
  };
  const t = turned(task, 1);
  assert.deepEqual(t.choices, [...mirrorChoices.slice(1), mirrorChoices[0]]);
  assert.equal(t.key, 0);
  const proof = prove("figure", mirror, { ask: "mirror-image" }, undefined, t);
  assert.deepEqual(proof.proved && proof.answer, { letter: "A" });
});

test("turned picks the gallery's cards after their turn, every part moved together", () => {
  const cross = gallery[0]!; // quarters red, white, blue, white; a quarter turn clockwise
  const choices = [
    after(cross),
    after(cross, { turn: 180 }),
    after(cross, { turn: 90 }),
    after(cross, { turn: 270 }),
  ];
  assert.deepEqual(prove("figure", cross, { ask: "turned" }, undefined, pictures(choices)), {
    proved: true,
    answer: { letter: "C" },
    reads: ["card", "turn"],
  });
  const arrows = gallery[19]!; // an arrow at the top left, a dot at the bottom right; a half turn
  const halfChecked = {
    kind: "figure",
    card: {
      shape: "square",
      colors: ["white"],
      marks: [
        { at: "bottom-right", arrow: "orange" },
        { at: "top-left", dot: "orange" },
      ],
    },
    show: "result",
  };
  const proof = prove(
    "figure",
    arrows,
    { ask: "turned" },
    undefined,
    pictures([
      halfChecked,
      after(arrows),
      after(arrows, { turn: 180 }),
      after(arrows, { turn: 90 }),
    ]),
  );
  assert.deepEqual(proof.proved && proof.answer, { letter: "C" });
  const grid = gallery[6]!; // a grid of nine turned back a quarter turn
  const back = prove(
    "figure",
    grid,
    { ask: "turned" },
    undefined,
    pictures([after(grid, { turn: 90 }), after(grid, { turn: 270 }), after(grid)]),
  );
  assert.deepEqual(back.proved && back.answer, { letter: "B" });
  const switched = gallery[8]!; // stripes turned a quarter turn, red and blue switched
  const both = prove(
    "figure",
    switched,
    { ask: "turned" },
    undefined,
    pictures([
      after(switched, { turn: 90 }),
      after(switched, { turn: 90, swap: [["red", "blue"]] }),
    ]),
  );
  assert.deepEqual(both, {
    proved: true,
    answer: { letter: "B" },
    reads: ["card", "turn", "swap"],
  });
});

test("no option that is right has no answer, so no option matches", () => {
  const task = {
    solver: "figure",
    scene: mirror,
    question: { ask: "mirror-image" },
    ...pictures([mirrorChoices[0], mirrorChoices[2]]),
    key: 0,
  };
  assert.deepEqual(checkTask(task), [
    "options: none matches; the solver proves no answer, no picture option shows the card in the mirror",
  ]);
});

test("a card that looks the same after its change, or two options alike, are refused", () => {
  // A letter mirrored is taken to look the same: children write letters both ways round.
  const plain = { kind: "figure", card: { shape: "circle", colors: ["yellow"] }, show: "result" };
  const letter = gallery[4]!;
  assert.deepEqual(refused(letter, { ask: "mirror-image" }, [after(letter), plain]), [
    "card: looks the same after its change, so the card unchanged would be right as well",
  ]);
  const halves = gallery[16]!; // a card cut down the middle, red and white, in a mirror
  assert.deepEqual(
    refused(halves, { ask: "mirror-image" }, [
      after(halves),
      after(halves, { flip: "horizontal" }),
      after(halves, { flip: "vertical" }),
      after(halves, { turn: 180 }),
    ]),
    ["choices[2]: looks the same as choices[0]", "choices[3]: looks the same as choices[1]"],
  );
  const dot = {
    kind: "figure",
    card: { shape: "circle", colors: ["yellow"], marks: [{ at: "centre", dot: "red" }] },
    turn: 90,
    show: "ask",
  };
  assert.deepEqual(refused(dot, { ask: "turned" }, [after(dot as FigureScene), plain]), [
    "card: looks the same after its change, so the card unchanged would be right as well",
  ]);
});

test("the statement's change is the one the question names, and its picture asks", () => {
  const ask = (question: object) => [question, mirrorChoices] as const;
  assert.deepEqual(refused(gallery[0], ...ask({ ask: "mirror-image" })), [
    "flip: mirror-image asks of a card flipped over; give the scene a flip",
    "turn: mirror-image asks of a mirror alone; a turn and a mirror at once is two",
  ]);
  assert.deepEqual(refused(gallery[16], ...ask({ ask: "turned" })), [
    "turn: turned asks of a card turned; give the scene a turn",
    "flip: turned asks of a turn alone; a turn and a mirror at once is two",
  ]);
  assert.deepEqual(refused(gallery[11], ...ask({ ask: "mirror-image" })), [
    "turn: mirror-image asks of a mirror alone; a turn and a mirror at once is two",
  ]);
  assert.deepEqual(refused(gallery[1], ...ask({ ask: "mirror-image" })), [
    'show: the statement\'s picture asks, show "ask", and draws no answer',
  ]);
});

test("the options are figure scenes that show their card, two or more of them", () => {
  const ask = { ask: "mirror-image" };
  assert.deepEqual(refused(mirror, ask), [
    "choices: mirror-image answers by the letter of a picture option, and the task has none; give two or more",
  ]);
  const clock = examples("clock")[0];
  assert.deepEqual(refused(mirror, ask, [mirrorChoices[1], clock, mirror]), [
    "choices[1]: must be a scene of figure",
    'choices[2].show: a picture option shows "result"',
  ]);
  assert.deepEqual(refused(mirror, ask, [mirrorChoices[1], { ...mirror, card: 3 }]), [
    "choices[1].card: must be a card with a shape and colours",
  ]);
  assert.deepEqual(refused(mirror, ask, [mirrorChoices[1]]), ["choices: must hold at least 2"]);
  assert.deepEqual(refused(mirror, ask, mirrorChoices, { flip: "horizontal" }), [
    "givens.flip: not a member of the givens of this solver, which takes none",
  ]);
  assert.deepEqual(refused(mirror, { ask: "rotated" }), [
    "question.ask: must be one of mirror-image, turned, mirror-then-turn, turn-then-mirror",
  ]);
  assert.deepEqual(refused(undefined, ask, mirrorChoices), [
    "scene: mirror-image reads a scene of figure, the card, and the task has none",
  ]);
  assert.equal(figureSolver.solve(undefined, { ask: "turned" }, {}).proved, false);
});

/** both is a card in a mirror, then turned a quarter turn, as the statement's picture asks it. */
const both = {
  kind: "figure",
  card: {
    shape: "square",
    cut: "cross",
    colors: ["blue", "yellow", "yellow", "yellow"],
    marks: [{ at: "right", dot: "red" }],
  },
  flip: "horizontal",
  turn: 90,
  show: "ask",
} as FigureScene;

test("mirror-then-turn picks the card flipped, then turned, under every order of the options", () => {
  const cross = (blue: number, at: string) =>
    dotted(
      [0, 1, 2, 3].map((i) => (i === blue ? "blue" : "yellow")),
      "cross",
      at,
      "red",
    );
  const choices = [
    cross(0, "bottom"), // turned against the clock
    cross(1, "left"), // in the mirror alone
    cross(2, "top"),
    cross(2, "left"), // the dot left as the mirror has it
    cross(3, "top"), // a half turn for the mirror
  ];
  const ask = { ask: "mirror-then-turn" };
  assert.deepEqual(prove("figure", both, ask, undefined, pictures(choices)), {
    proved: true,
    answer: { letter: "C" },
    reads: ["card", "flip", "turn"],
  });
  const task = { solver: "figure", scene: both, question: ask, ...pictures(choices), key: 2 };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
  // The two moves in the other order put the dot at the bottom, another option.
  assert.deepEqual(change(change(both.card, { turn: 90 }), { flip: "horizontal" }).marks, [
    { at: "bottom", dot: "red" },
  ]);
  assert.deepEqual(checkTask({ ...task, ...pictures([choices[0], choices[1]]), key: 0 }), [
    "options: none matches; the solver proves no answer, no picture option shows the card flipped, then turned",
  ]);
});

test("mirror-then-turn switches the colours last, and reads the swap", () => {
  const swapped = { ...both, swap: [["blue", "red"]] } as FigureScene;
  const { flip, turn, swap } = swapped;
  const choices = [after(swapped, { flip, turn }), after(swapped, { flip, turn, swap })];
  assert.deepEqual(
    prove("figure", swapped, { ask: "mirror-then-turn" }, undefined, pictures(choices)),
    { proved: true, answer: { letter: "B" }, reads: ["card", "flip", "turn", "swap"] },
  );
});

test("mirror-then-turn is refused without both moves, with alike options, or a picture that tells", () => {
  const ask = { ask: "mirror-then-turn" };
  const choices = [after(both), after(both, { flip: "horizontal", turn: 90 })];
  const { flip: _, ...unflipped } = both;
  assert.deepEqual(refused(unflipped, ask, choices), [
    "flip: mirror-then-turn asks of a card flipped, then turned; give it a flip",
  ]);
  assert.deepEqual(refused({ ...both, turn: 0 }, ask, choices), [
    "turn: mirror-then-turn asks of a card flipped, then turned; give it a turn",
  ]);
  assert.deepEqual(refused({ ...both, show: "both" }, ask, choices), [
    'show: the statement\'s picture asks, show "ask", and draws no answer',
  ]);
  assert.deepEqual(refused(both, ask, [...choices, choices[1]]), [
    "choices[2]: looks the same as choices[1]",
  ]);
  // The questions of one move keep refusing two.
  assert.deepEqual(refused(both, { ask: "turned" }, choices), [
    "flip: turned asks of a turn alone; a turn and a mirror at once is two",
  ]);
  assert.deepEqual(refused(both, { ask: "mirror-image" }, choices), [
    "turn: mirror-image asks of a mirror alone; a turn and a mirror at once is two",
  ]);
});

test("a card that one move alone, or a switch, makes look as both moves do is refused", () => {
  const halves = { shape: "square", cut: "vertical", colors: ["red", "white"] };
  const less = (scene: object) => {
    const typed = { kind: "figure", show: "ask", ...scene } as FigureScene;
    const plain = { kind: "figure", card: { shape: "circle", colors: ["pink"] }, show: "result" };
    return refused(typed, { ask: "mirror-then-turn" }, [
      { ...after(typed), ...scene, show: "result" },
      plain,
    ]);
  };
  const says = (what: string) => [
    `card: looks the same after its change, so the card ${what} would be right as well`,
  ];
  // Left to right and a half turn come to top to bottom, which halves side by side do not show.
  assert.deepEqual(less({ card: halves, flip: "horizontal", turn: 180 }), says("unchanged"));
  assert.deepEqual(
    less({ card: halves, flip: "vertical", turn: 90 }),
    says("turned and not flipped"),
  );
  const checks = { shape: "square", cut: "cross", colors: ["red", "blue", "red", "blue"] };
  assert.deepEqual(
    less({ card: checks, flip: "horizontal", turn: 180 }),
    says("flipped and not turned"),
  );
  assert.deepEqual(
    less({ card: halves, flip: "horizontal", turn: 180, swap: [["red", "blue"]] }),
    says("neither flipped nor turned"),
  );
  // The switch undoes the half turn, so the card flipped and left so is right by chance.
  assert.deepEqual(
    less({ card: halves, flip: "vertical", turn: 180, swap: [["red", "white"]] }),
    says("unchanged"),
  );
});

test("mirror-then-turn agrees with every card of quarters moved by hand, square by square", () => {
  type Square = [string, string, string, string]; // top left, top right, bottom right, bottom left
  const flipped = ([a, b, c, d]: Square, flip: string): Square =>
    flip === "horizontal" ? [b, a, d, c] : [d, c, b, a];
  const quarters = ([a, b, c, d]: Square, k: number): Square =>
    k === 0 ? [a, b, c, d] : quarters([d, a, b, c], k - 1);
  const names = ["red", "blue", "green"];
  let proved = 0;
  for (let n = 0; n < 81; n++) {
    const colors = [0, 1, 2, 3].map((i) => names[Math.floor(n / 3 ** i) % 3]!) as Square;
    for (const flip of ["horizontal", "vertical"])
      for (const turn of [90, 180, 270]) {
        const card = { shape: "square", cut: "cross", colors };
        const scene = { kind: "figure", card, flip, turn, show: "ask" };
        const key = quarters(flipped(colors, flip), turn / 90);
        const others = [colors, flipped(colors, flip), quarters(colors, turn / 90)];
        const choices = [others[0]!, key].map((c) => ({
          kind: "figure",
          card: { ...card, colors: c },
          show: "result",
        }));
        const ask = { ask: "mirror-then-turn" };
        if (others.some((o) => String(o) === String(key)))
          assert.ok(refused(scene, ask, choices).some((p) => p.startsWith("card: looks the same")));
        else {
          const proof = prove("figure", scene, ask, undefined, pictures(choices));
          assert.deepEqual(proof.proved && proof.answer, { letter: "B" });
          proved++;
        }
      }
  }
  assert.ok(proved > 100);
});

/** ordered is a card turned a quarter turn, then flipped, as the statement's picture asks it. */
const ordered = {
  kind: "figure",
  card: {
    shape: "square",
    cut: "cross",
    colors: ["blue", "green", "yellow", "yellow"],
    marks: [{ at: "top", dot: "red" }],
  },
  turn: 90,
  flip: "horizontal",
  first: "turn",
  show: "ask",
} as FigureScene;

test("turn-then-mirror picks the card turned, then flipped, under every order of the options", () => {
  /** quarters are the places of blue and green, clockwise from the top left. */
  const cross = (blue: number, green: number, at: string) =>
    dotted(
      [0, 1, 2, 3].map((i) => (i === blue ? "blue" : i === green ? "green" : "yellow")),
      "cross",
      at,
      "red",
    );
  const choices = [
    cross(0, 3, "left"),
    cross(2, 1, "right"), // flipped first
    cross(1, 2, "right"), // turned alone
    cross(3, 0, "left"),
    cross(0, 2, "right"),
  ];
  const ask = { ask: "turn-then-mirror" };
  assert.deepEqual(prove("figure", ordered, ask, undefined, pictures(choices)), {
    proved: true,
    answer: { letter: "A" },
    reads: ["card", "flip", "turn", "first"],
  });
  const task = { solver: "figure", scene: ordered, question: ask, ...pictures(choices), key: 0 };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
  assert.deepEqual(checkTask({ ...task, ...pictures([choices[1], choices[2]]) }), [
    "options: none matches; the solver proves no answer, no picture option shows the card turned, then flipped",
  ]);
});

test("turn-then-mirror needs both moves, the turn first and a quarter, and no other question reads it", () => {
  const ask = { ask: "turn-then-mirror" };
  const choices = [after(ordered), after(ordered, { turn: 90 })];
  const { first: _, ...unordered } = ordered;
  const needs = [
    'first: turn-then-mirror asks of a card turned, then flipped; give it a turn, a flip and first "turn"',
  ];
  assert.deepEqual(refused(unordered, ask, choices), needs);
  assert.deepEqual(refused({ ...unordered, flip: "none" }, ask, choices), needs);
  assert.deepEqual(refused({ ...ordered, turn: 180 }, ask, choices), [
    "turn: a half turn gives the same card before a flip and after it; give a quarter turn, 90 or 270",
  ]);
  assert.deepEqual(refused({ ...ordered, show: "both" }, ask, choices), [
    'show: the statement\'s picture asks, show "ask", and draws no answer',
  ]);
  assert.deepEqual(refused(ordered, ask, [choices[0], choices[0]]), [
    "choices[1]: looks the same as choices[0]",
  ]);
  assert.deepEqual(refused(ordered, { ask: "mirror-then-turn" }, choices), [
    "first: only turn-then-mirror reads a card turned first; mirror-then-turn does not",
  ]);
  for (const one of ["mirror-image", "turned"])
    assert.ok(refused(ordered, { ask: one }, choices).some((p) => p.startsWith("first: only")));
});

test("turn-then-mirror agrees with every card of quarters moved by hand, and is refused where the order does not matter", () => {
  type Square = [string, string, string, string]; // top left, top right, bottom right, bottom left
  const flipped = ([a, b, c, d]: Square, flip: string): Square =>
    flip === "horizontal" ? [b, a, d, c] : [d, c, b, a];
  const quarters = ([a, b, c, d]: Square, k: number): Square =>
    k === 0 ? [a, b, c, d] : quarters([d, a, b, c], k - 1);
  const names = ["red", "blue", "green"];
  const tally = { proved: 0, other: 0 };
  for (let n = 0; n < 81; n++) {
    const colors = [0, 1, 2, 3].map((i) => names[Math.floor(n / 3 ** i) % 3]!) as Square;
    for (const flip of ["horizontal", "vertical"])
      for (const turn of [90, 270]) {
        const card = { shape: "square", cut: "cross", colors };
        const scene = { kind: "figure", card, flip, turn, first: "turn", show: "ask" };
        const key = quarters(colors, turn / 90);
        const right = flipped(key, flip);
        const other = quarters(flipped(colors, flip), turn / 90);
        const less = [colors, flipped(colors, flip), key];
        const choices = [colors, right].map((c) => ({
          kind: "figure",
          card: { ...card, colors: c },
          show: "result",
        }));
        const ask = { ask: "turn-then-mirror" };
        const same = (c: Square) => String(c) === String(right);
        if (less.some(same))
          assert.ok(refused(scene, ask, choices).some((p) => p.startsWith("card: looks the same")));
        else if (same(other)) {
          tally.other++;
          assert.deepEqual(refused(scene, ask, choices), [
            "card: looks the same after its change, so the card flipped first and then turned would be right as well",
          ]);
        } else {
          tally.proved++;
          const proof = prove("figure", scene, ask, undefined, pictures(choices));
          assert.deepEqual(proof.proved && proof.answer, { letter: "B" });
        }
      }
  }
  assert.ok(tally.proved > 50, JSON.stringify(tally));
  // Quarters that show no order show no move either; a grid of nine can keep the order alone hidden.
  assert.equal(tally.other, 0);
  const grid = {
    kind: "figure",
    card: {
      shape: "square",
      cut: "grid",
      colors: ["red", "green", "blue", "yellow", "white", "yellow", "blue", "green", "red"],
    },
    flip: "horizontal",
    turn: 90,
    first: "turn",
    show: "ask",
  } as FigureScene;
  const { flip, turn, first } = grid;
  const own = { flip, turn, first };
  const same =
    "card: looks the same after its change, so the card flipped first and then turned would be right as well";
  const ask = { ask: "turn-then-mirror" };
  assert.deepEqual(refused(grid, ask, [after(grid, own), after(grid)]), [same]);
  // With a switch, the other order is right too with its colours switched.
  const swap = [["red", "pink"]];
  const switched = { ...grid, swap } as FigureScene;
  assert.deepEqual(refused(switched, ask, [after(grid, { ...own, swap }), after(grid)]), [same]);
});
