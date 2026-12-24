import assert from "node:assert/strict";
import { test } from "node:test";
import type { CommandsScene } from "../src/kinds/commands.ts";
import { SceneError } from "../src/render.ts";
import { commandsSolver } from "../src/solve/commands.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { examples, pictures, turns } from "./uses.ts";

const gallery = examples("commands") as CommandsScene[];
/** choices, when given, are the task's picture options, A first. */
const ask = (scene: unknown, question: unknown, choices?: unknown[], givens?: unknown) =>
  prove("commands", scene, question, givens, choices && pictures(choices));
const answer = (scene: unknown, question: unknown, choices?: unknown[]) => {
  const proof = ask(scene, question, choices);
  return proof.proved ? proof.answer : proof.why;
};
const refused = (scene: unknown, question: unknown, choices?: unknown[], givens?: unknown) => {
  try {
    prove("commands", scene, question, givens, choices && pictures(choices));
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const program = (...commands: unknown[]) => ({ kind: "commands", commands });
const texts = (...ts: string[]) => ts.map((text) => ({ text }));

// The examples of the topic of mazes and paths, built as its words say.
const robotLetters = {
  kind: "commands",
  walker: "toy.robot",
  start: { at: [4, 2] },
  board: {
    rows: 4,
    cols: 5,
    marks: [
      { at: [1, 3], label: "A" },
      { at: [2, 3], label: "B" },
      { at: [1, 4], label: "C" },
      { at: [3, 4], label: "D" },
      { at: [1, 2], label: "E" },
    ],
  },
  commands: ["up", "right", "right", "up", "left", "up"],
};
const robotGift = {
  kind: "commands",
  walker: "toy.robot",
  start: { at: [3, 1] },
  board: {
    rows: 3,
    cols: 4,
    target: { at: [1, 4], thing: "toy.gift" },
    obstacles: [{ at: [2, 2] }, { at: [3, 3] }],
  },
};
const giftPrograms = [
  program("right", "right", "right", "up", "up"),
  program("up", "up", "right", "right", "right"),
  program("right", "up", "right", "right", "up"),
  program("up", "right", "right", "right", "up"),
  program("up", "up", "right", "right"),
];

test("the topic's examples of programs prove their keys under every order of the options", () => {
  const tasks = [
    {
      scene: robotLetters,
      question: { ask: "ends-at" },
      options: texts("A", "B", "C", "D", "E"),
      key: 0,
    },
    {
      scene: robotGift,
      question: { ask: "which-program" },
      ...pictures(giftPrograms),
      key: 1,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "commands", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
});

test("ends-at follows the arrows and names the mark, the target or the thing it stops on", () => {
  assert.deepEqual(ask(robotLetters, { ask: "ends-at" }), {
    proved: true,
    answer: { text: "A" },
    reads: [
      "start",
      "commands",
      "board.marks[0]",
      "board.marks[1]",
      "board.marks[2]",
      "board.marks[3]",
      "board.marks[4]",
    ],
  });
  assert.deepEqual(answer(gallery[0], { ask: "ends-at" }), { text: "B" });
  assert.deepEqual(answer(gallery[12], { ask: "ends-at" }), { text: "A" });
  // Steps and a jump from the way the frog faces, over the rock.
  assert.deepEqual(ask(gallery[14], { ask: "ends-at" }).reads, [
    "start",
    "commands",
    "board.obstacles[0]",
    "board.marks[0]",
    "board.marks[1]",
    "board.marks[2]",
  ]);
  assert.deepEqual(answer(gallery[14], { ask: "ends-at" }), { text: "A" });
  const turning = {
    ...gallery[14],
    start: { at: [1, 1], facing: "down" },
    board: { ...gallery[14]!.board, rows: 2 },
    commands: ["turn-left", "step", "turn-right", "step", "turn-left", "jump"].concat([
      "turn-left",
      "step",
      "turn-right",
      "step",
    ]),
  };
  assert.deepEqual(answer(turning, { ask: "ends-at" }), { text: "A" });
  const gift = {
    ...robotGift,
    board: { ...robotGift.board, things: [{ at: [2, 1], thing: "fruit.apple" }] },
    commands: [{ repeat: 2, do: ["up"] }, "right", "right", "right"],
  };
  assert.deepEqual(answer(gift, { ask: "ends-at" }), { thing: "toy.gift" });
  assert.deepEqual(answer({ ...gift, commands: ["up"] }, { ask: "ends-at" }), {
    thing: "fruit.apple",
  });
  const nothing = ask({ ...gift, commands: ["up", "up"] }, { ask: "ends-at" });
  assert.equal(nothing.proved, false);
  assert.deepEqual(!nothing.proved && nothing.candidates, []);
  assert.match(
    !nothing.proved ? nothing.why : "",
    /stops at row 1, column 1, where nothing stands/,
  );
});

test("which-program finds the one program that reaches the target round the obstacles", () => {
  assert.deepEqual(ask(robotGift, { ask: "which-program" }, giftPrograms), {
    proved: true,
    answer: { letter: "B" },
    reads: ["start", "board.target", "board.obstacles[0]", "board.obstacles[1]"],
  });
  const twice = [...giftPrograms.slice(0, 2), giftPrograms[1]!];
  assert.match(
    String(answer(robotGift, { ask: "which-program" }, twice)),
    /options B and C all bring/,
  );
  const none = [giftPrograms[0]!, giftPrograms[4]!];
  assert.match(
    String(answer(robotGift, { ask: "which-program" }, none)),
    /no option brings the walker to the gift/,
  );
  // A wall in the way answers no, as an obstacle does.
  const walled = {
    ...robotGift,
    board: {
      ...robotGift.board,
      walls: [
        [
          [1, 2],
          [1, 3],
        ],
      ],
    },
  };
  const fenced = ask(walled, { ask: "which-program" }, giftPrograms);
  assert.match(!fenced.proved ? fenced.why : "", /no option brings/);
  assert.deepEqual(fenced.reads.slice(-1), ["board.walls[0]"]);
  // Blocks run from the way the board's walker faces.
  const facing = { ...robotGift, start: { at: [3, 1], facing: "up" } };
  const blocks = [
    program("step", "step", "turn-right", "step", "jump"),
    program("step", "turn-right", "step", "step", "turn-left", "step"),
  ];
  assert.deepEqual(answer(facing, { ask: "which-program" }, blocks), { letter: "A" });
});

test("a program the rules of moving do not allow, or that the picture hides, is refused", () => {
  assert.deepEqual(refused(gallery[2], { ask: "ends-at" }), [
    "commands[1]: is a ?, a command the program does not show",
  ]);
  assert.deepEqual(refused(gallery[3], { ask: "ends-at" }), [
    "commands[0].repeat: is a ? for the count, which the program does not show",
  ]);
  assert.deepEqual(
    refused({ ...robotLetters, commands: ["up", "up", "up", "up"] }, { ask: "ends-at" }),
    ["commands[3]: takes the walker off the board from row 1, column 2"],
  );
  assert.deepEqual(refused({ ...robotGift, commands: ["right", "right"] }, { ask: "ends-at" }), [
    "commands[1]: ends a move on the obstacle at row 3, column 3",
  ]);
  const walls = gallery[13]!;
  assert.deepEqual(refused({ ...walls, commands: ["right"] }, { ask: "ends-at" }), [
    "commands[0]: goes through the wall between row 3, column 1 and row 3, column 2",
  ]);
  const branch = { ...robotGift, commands: [{ if: "nature.rock", yes: ["up"] }] };
  assert.deepEqual(refused(branch, { ask: "ends-at" }), [
    "commands[0]: is an if, which this solver does not run",
  ]);
  assert.deepEqual(
    refused({ ...robotGift, commands: ["up"] }, { ask: "ends-at" }, undefined, { a: 1 }),
    ["givens.a: not a member of the givens of this solver, which takes none"],
  );
  assert.deepEqual(refused(robotGift, { ask: "ends-at" }), [
    "commands: ends-at runs the scene's program, and it has none",
  ]);
  assert.deepEqual(refused(program("up"), { ask: "ends-at" }), [
    "board: ends-at runs a program on a board, and the scene has none",
  ]);
  assert.deepEqual(refused(robotGift, { ask: "where" }), [
    "question.ask: must be one of ends-at, faces-at-end, which-program",
  ]);
});

test("which-program refuses options that are no programs, or that leave the board", () => {
  const which = { ask: "which-program" };
  assert.deepEqual(refused(robotGift, which), [
    "choices: which-program answers by the letter of a picture option, and the task has none; give two or more",
  ]);
  assert.deepEqual(refused(robotGift, which, giftPrograms, { more: 1 }), [
    "givens.more: not a member of the givens of this solver, which takes none",
  ]);
  assert.deepEqual(
    refused(robotGift, which, [
      examples("grid")[0],
      { ...robotGift, commands: ["up"] },
      { kind: "commands", walker: "toy.robot", commands: ["up"] },
    ]),
    [
      "choices[0]: must be a scene of commands",
      "choices[1].board: an option is a program with no board",
      "choices[1].start: the walker starts where the board's scene puts it",
    ],
  );
  assert.deepEqual(
    refused(robotGift, which, [
      program("up"),
      { kind: "commands", walker: "toy.robot", start: { facing: "up" }, commands: ["sideways"] },
      { kind: "commands", walker: "toy.robot" },
    ]),
    [
      'choices[1].commands[0]: "sideways" is not a command: up, down, left, right, step, jump, turn-left, turn-right, {"ask": true}, a repeat or an if',
      "choices[2]: needs commands, a board, or both",
    ],
  );
  assert.deepEqual(refused(robotGift, which, [program("left"), program("step")]), [
    "choices[0].commands[0]: takes the walker off the board from row 3, column 1",
    "choices[1].commands[0]: is step, and the walker faces no way: give start.facing",
  ]);
  assert.deepEqual(refused(undefined, which, giftPrograms), [
    "scene: which-program reads a scene of commands, the board, and the task has none",
  ]);
  const noTarget = { ...robotLetters, commands: undefined };
  assert.deepEqual(refused(noTarget, { ask: "which-program" }, giftPrograms), [
    "board.target: which-program brings the walker to the target, and there is none",
  ]);
  assert.deepEqual(
    refused({ ...robotGift, commands: ["up"] }, { ask: "which-program" }, giftPrograms),
    ["commands: which-program runs the options' programs; the board's scene holds none"],
  );
});

test("a mark, a thing or a drawn way that which-program does not read refuses the task", () => {
  const marked = {
    ...robotGift,
    board: {
      ...robotGift.board,
      marks: [{ at: [1, 1], label: "A" }],
      path: [
        [2, 1],
        [1, 1],
      ],
    },
  };
  assert.deepEqual(
    checkTask({
      solver: "commands",
      scene: marked,
      question: { ask: "which-program" },
      ...pictures(giftPrograms),
      key: 1,
    }),
    [
      "scene: board.marks[0] is a fact the solver did not read; the task does not need it",
      "scene: board.path is a fact the solver did not read; the task does not need it",
    ],
  );
});

test("the solver lists its questions and facts, and reads no missing scene", () => {
  assert.deepEqual(commandsSolver.questions, ["ends-at", "faces-at-end", "which-program"]);
  assert.equal(commandsSolver.solve(undefined, { ask: "ends-at" }, {}).proved, false);
  assert.deepEqual(commandsSolver.facts(gallery[13]!), [
    "start",
    "commands[0]",
    "commands[1]",
    "commands[2]",
    "commands[3]",
    "commands[4]",
    "commands[5]",
    "commands[6]",
    "board.target",
    "board.walls[0]",
    "board.walls[1]",
    "board.walls[2]",
    "board.walls[3]",
    "board.walls[4]",
  ]);
  assert.deepEqual(commandsSolver.facts(program("up") as CommandsScene), ["commands[0]"]);
});

const looking = {
  kind: "commands",
  walker: "toy.robot",
  start: { at: [4, 2], facing: "up" },
  board: {
    rows: 5,
    cols: 5,
    things: [
      { at: [4, 1], thing: "toy.teddy" },
      { at: [4, 5], thing: "toy.gift" },
    ],
  },
  commands: [{ repeat: 3, do: ["step", "step", "turn-right"] }],
};
/** seen asks faces-at-end of the board above with some of it changed. */
const seen = (board: object, more: object = {}) =>
  answer({ ...looking, ...more, board: { rows: 5, cols: 5, ...board } }, { ask: "faces-at-end" });

test("faces-at-end names the first thing ahead of the walker once the program has stopped", () => {
  // It stops at [4, 4] facing left; its start at [4, 2] is an empty cell on the way.
  assert.deepEqual(ask(looking, { ask: "faces-at-end" }), {
    proved: true,
    answer: { thing: "toy.teddy" },
    reads: ["start", "commands", "board.things[0]", "board.things[1]"],
  });
  assert.deepEqual(
    answer(looking, { ask: "ends-at" }),
    "the program stops at row 4, column 4, where nothing stands",
  );
  const mark = {
    marks: [
      { at: [4, 3], label: "A" },
      { at: [4, 1], label: "B" },
    ],
  };
  assert.deepEqual(seen(mark), { text: "A" });
  assert.deepEqual(seen({ target: { at: [4, 1], thing: "toy.gift" } }), { thing: "toy.gift" });
  // What stands where it stops is not what it looks at.
  assert.deepEqual(
    seen({
      marks: [
        { at: [4, 4], label: "C" },
        { at: [4, 1], label: "B" },
      ],
    }),
    { text: "B" },
  );
  const from = "the program stops at row 4, column 4 facing left, looking";
  assert.equal(
    seen({ marks: [{ at: [4, 5], label: "A" }] }),
    `${from} where nothing stands up to the edge of the board`,
  );
  assert.equal(
    seen({
      ...mark,
      walls: [
        [
          [4, 3],
          [4, 4],
        ],
      ],
    }),
    `${from} at the wall between row 4, column 4 and row 4, column 3`,
  );
  assert.equal(
    seen({ marks: [{ at: [4, 1], label: "B" }], obstacles: [{ at: [4, 3] }] }),
    `${from} at the obstacle at row 4, column 3`,
  );
  // Behind the first thing, a wall or a rock hides nothing.
  assert.deepEqual(
    seen({
      ...mark,
      walls: [
        [
          [4, 1],
          [4, 2],
        ],
      ],
    }),
    { text: "A" },
  );
});

test("faces-at-end refuses what ends-at refuses, a walker that faces no way and a bare board", () => {
  const faces = { ask: "faces-at-end" };
  assert.deepEqual(refused({ ...looking, start: { at: [4, 2] }, commands: ["up"] }, faces), [
    "start.facing: faces-at-end needs the way the walker faces at the start",
  ]);
  assert.deepEqual(refused({ ...looking, board: { rows: 5, cols: 5 } }, faces), [
    "board: faces-at-end needs a mark, a thing or a target to look at",
  ]);
  assert.deepEqual(refused({ ...looking, commands: ["step", "step", "step", "step"] }, faces), [
    "commands[3]: takes the walker off the board from row 1, column 2",
  ]);
  const { commands: _, ...none } = looking;
  assert.deepEqual(refused(none, faces), [
    "commands: faces-at-end runs the scene's program, and it has none",
  ]);
  assert.deepEqual(refused(looking, { ...faces, of: 1 }), [
    "question.of: not a member of a question faces-at-end",
  ]);
});
