import assert from "node:assert/strict";
import { test } from "node:test";
import { change, gridOf, join, type PixelsScene } from "../src/kinds/pixels.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { type PixelsQuestion, pixelsSolver } from "../src/solve/pixels.ts";
import { type Offered, unread } from "../src/solve/proof.ts";
import { examples, pictures, turns } from "./uses.ts";

const gallery = examples("pixels") as PixelsScene[];
/** answer is the answer proved, or the proof that proves none. */
const answer = (scene: unknown, question: unknown, offered?: Offered) => {
  const proof = prove("pixels", scene, question, undefined, offered);
  return proof.proved ? proof.answer : proof;
};
const refused = (scene: unknown, question: unknown, givens?: unknown, choices?: unknown[]) => {
  try {
    prove("pixels", scene, question, givens, choices && pictures(choices));
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
/** pic is a picture option: one card of these rows, in the palette named or white and black. */
const pic = (rows: string[], palette?: string[]) => ({
  kind: "pixels",
  ...(palette ? { palette } : {}),
  cards: [{ rows }],
});
const texts = (...ts: string[]) => ts.map((text) => ({ text }));
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const r2 = ["01", "10"];
const one = (card: object, more: object = {}) => ({ kind: "pixels", cards: [card], ...more });

/** The picture options of the gallery's scenes that ask which picture comes out. */
const choices: Record<number, object[]> = {
  4: [
    ["00000", "01111", "01111", "01111", "00000"],
    ["11110", "10001", "10001", "10001", "01111"],
    ["00000", "01110", "01110", "01110", "00000"],
    ["00000", "00000", "01110", "01110", "01110"],
    ["11110", "11111", "11111", "11111", "01111"],
  ].map((rows) => pic(rows)),
  5: [
    ["00100", "01010", "10001", "01010", "00100"],
    ["00100", "00100", "11111", "00100", "00100"],
    ["01110", "11111", "11111", "11111", "01110"],
    ["00100", "01110", "11111", "01110", "00100"],
    ["00100", "01110", "11111", "11111", "00100"],
  ].map((rows) => pic(rows)),
  7: [
    ["01021", "22101", "12101", "01021"],
    ["12010", "10121", "10122", "12010"],
    ["01021", "12101", "22101", "01021"],
    ["21020", "20212", "20211", "21020"],
    ["12010", "10122", "10121", "12010"],
  ].map((rows) => pic(rows, ["white", "red", "blue"])),
  8: [
    ["00000", "10000", "10100", "10100", "11111"],
    ["11111", "00001", "00101", "00101", "00000"],
    ["11111", "10000", "10100", "10100", "00000"],
    ["00000", "00001", "00101", "00101", "11111"],
    ["11110", "10000", "11100", "10000", "10000"],
  ].map((rows) => pic(rows)),
};

/** The question each scene of the gallery is drawn for, and its answer. */
const asked: [number, PixelsQuestion, object][] = [
  [0, { ask: "count" }, { number: 25 }],
  [1, { ask: "code", row: 5 }, { text: "0 1 1 3 1 1" }],
  [2, { ask: "count" }, { number: 10 }],
  [3, { ask: "count" }, { number: 12 }],
  [4, { ask: "picture" }, { letter: "C" }],
  [5, { ask: "picture" }, { letter: "D" }],
  [6, { ask: "code", row: 3 }, { text: "45" }],
  [7, { ask: "picture" }, { letter: "B" }],
  [8, { ask: "picture" }, { letter: "D" }],
  [9, { ask: "count", color: "white" }, { number: 9 }],
  [10, { ask: "count", color: "white" }, { number: 8 }],
  [11, { ask: "cell", at: [3, 3] }, { text: "black" }],
  [12, { ask: "cell", at: [2, 2] }, { text: "green" }],
];

test("every scene of the gallery proves the answer of its question, reading every fact", () => {
  assert.equal(asked.length, gallery.length);
  for (const [i, question, value] of asked) {
    const offered = choices[i] && pictures(choices[i]);
    const proof = prove("pixels", gallery[i], question, undefined, offered);
    assert.deepEqual(proof.proved && proof.answer, value, `scene ${i}`);
    assert.deepEqual(unread(pixelsSolver.facts(gallery[i]!), proof.reads), [], `scene ${i}`);
  }
});

test("full tasks of five options prove their keys under every order of the options", () => {
  const tasks: [number, object, number][] = [
    [0, { options: numbers(21, 23, 25, 27, 29) }, 2],
    [1, { options: texts("0 1 1 3 1 1", "1 1 3 1 1", "0 1 3 1 1", "1 1 1 3 1 1", "0 2 3 2") }, 0],
    [2, { options: numbers(8, 10, 12, 16, 32) }, 1],
    [3, { options: numbers(9, 12, 13, 16, 18) }, 1],
    [4, pictures(choices[4]!), 2],
    [5, pictures(choices[5]!), 3],
    [6, { options: texts("33", "44", "45", "51", "54") }, 2],
    [7, pictures(choices[7]!), 1],
    [8, pictures(choices[8]!), 3],
    [9, { options: numbers(9, 10, 13, 15, 24) }, 0],
    [10, { options: numbers(7, 8, 9, 16, 17) }, 1],
    [12, { options: texts("yellow", "green", "blue") }, 1],
  ];
  for (const [i, offered, key] of tasks) {
    const task = { solver: "pixels", scene: gallery[i], question: asked[i]![1], ...offered, key };
    for (const turned of turns(task as Parameters<typeof checkTask>[0]))
      assert.deepEqual(checkTask(turned), [], `scene ${i}: ${JSON.stringify(turned.options)}`);
  }
  const twoColours = {
    solver: "pixels",
    scene: gallery[11],
    question: asked[11]![1],
    options: texts("white", "black"),
    key: 1,
  };
  for (const turned of turns(twoColours)) assert.deepEqual(checkTask(turned), []);
});

// --- the answers against the cards worked by hand -------------------------------------------------

test("the answers agree with the cards changed or laid together by hand", () => {
  // Card A of the third scene, its rows 1, 3, 5 and 7 kept and of each its cells 1, 3, 5 and 7.
  const kept = gallery[2]!.cards[0]!.rows.filter((_, r) => r % 2 === 0);
  const left = kept.map((row) => [...row].filter((_, c) => c % 2 === 0).join(""));
  assert.deepEqual(left, ["1010", "1111", "1100", "1010"]);
  assert.deepEqual(answer(gallery[2], { ask: "count" }), { number: 10 });
  assert.deepEqual(answer(gallery[2], { ask: "count", of: "A" }), { number: 32 });
  // A cell of the result is black where exactly one card is: the block of B against the board of A.
  const result = join(
    "one",
    gridOf(gallery[3]!.cards[0]!.rows),
    gridOf(gallery[3]!.cards[1]!.rows),
  );
  assert.deepEqual(
    result.map((row) => row.join("")),
    ["01001", "10110", "01001", "01010", "10101"],
  );
  for (const [of, count] of [
    ["A", 13],
    ["B", 9],
    ["result", 12],
  ] as const)
    assert.deepEqual(answer(gallery[3], { ask: "count", of }), { number: count });
  // Each change of one card counts and colours as the card it gives.
  const card = ["0110", "1000", "0011"];
  for (const op of ["turn-right", "turn-left", "half-turn", "mirror", "flip", "swap"] as const) {
    const after = change(op, gridOf(card));
    const scene = one({ rows: card }, { ops: [op] });
    const black = after.flat().filter((v) => v === 1).length;
    assert.deepEqual(answer(scene, { ask: "count" }), { number: black }, op);
    for (const [r, row] of after.entries())
      for (const [c, v] of row.entries())
        assert.deepEqual(
          answer(scene, { ask: "cell", at: [r + 1, c + 1] }),
          { text: v === 1 ? "black" : "white" },
          `${op} ${r} ${c}`,
        );
  }
  // A blank card's code tells its picture: a cell of it, and the picture among the options.
  const blank = one({ rows: ["0110", "1001"], show: "blank", code: "binary" });
  assert.deepEqual(answer(blank, { ask: "cell", at: [2, 4] }), { text: "black" });
  const offered = pictures([pic(["1001", "0110"]), pic(["0110", "1001"])]);
  assert.deepEqual(answer(blank, { ask: "picture" }, offered), {
    letter: "B",
  });
  // A card of digits is coloured by its key, and its cells are asked of.
  const digits = one(
    { rows: ["01", "23"], show: "digits" },
    {
      palette: ["white", "red", "blue", "yellow"],
    },
  );
  assert.deepEqual(answer(digits, { ask: "cell", at: [2, 2] }), { text: "yellow" });
  assert.deepEqual(answer(digits, { ask: "count", color: "red" }), { number: 1 });
  // A hidden line of runs that starts black is 0 first.
  const runs = one({ rows: ["1100", "0011"], code: "runs", hide: [1, 2] });
  assert.deepEqual(answer(runs, { ask: "code", row: 1 }), { text: "0 2 2" });
  assert.deepEqual(answer(runs, { ask: "code", row: 2 }), { text: "2 2" });
});

test("a picture no option shows, or a scene of none, has no answer", () => {
  const scene = one({ rows: ["011", "100"] }, { ops: ["mirror"] });
  const proof = prove(
    "pixels",
    scene,
    { ask: "picture" },
    undefined,
    pictures([pic(["011", "100"]), pic(["111", "000"])]),
  );
  assert.equal(proof.proved, false);
  assert.match(!proof.proved ? proof.why : "", /^no picture option shows the result$/);
  assert.equal(pixelsSolver.solve(undefined, { ask: "count" }, undefined).proved, false);
  assert.deepEqual(pixelsSolver.check({ ask: "count" }, undefined, undefined), [
    "scene: count reads a scene of pixel cards, and the task has none",
  ]);
});

test("a question that the scene does not fit is refused, saying why", () => {
  const changed = one({ rows: ["011", "100"] }, { ops: ["mirror"] });
  const right = pic(["110", "001"]);
  const labelled = {
    kind: "pixels",
    cards: [
      { rows: r2, label: "A" },
      { rows: ["11", "00"], label: "B" },
    ],
    join: "one",
  };
  const three = one({ rows: ["012", "210"] }, { palette: ["white", "red", "blue"], ops: ["flip"] });
  const hidden = one({ rows: r2, code: "runs", hide: [2] });
  const cases: [unknown, unknown, string[], unknown?, unknown[]?][] = [
    [changed, "count", ['question: must be an object with ask, as {"ask": "count"}']],
    [changed, { ask: "count", by: 1 }, ["question.by: not a member of a question count"]],
    [changed, { ask: "paint" }, ["question.ask: must be one of count, picture, code, cell"]],
    [
      changed,
      { ask: "count", of: "A" },
      ['question.of: must be "result" or a card\'s label, and the cards have none'],
    ],
    [
      labelled,
      { ask: "count", of: "C" },
      ['question.of: must be "result" or a card\'s label: A, B'],
    ],
    [
      one({ rows: r2 }),
      { ask: "count", of: "result" },
      ["question.of: the scene changes no card, so nothing comes out of it"],
    ],
    [three, { ask: "count" }, ["question.color: the palette has 3 colours; say which to count"]],
    [
      three,
      { ask: "count", color: "green" },
      ["question.color: must be a colour of the palette: white, red, blue"],
    ],
    [
      one({ rows: r2 }),
      { ask: "picture" },
      ["question.of: the card shows its colours; picture asks of what is not drawn"],
      undefined,
      [pic(r2), pic(["10", "01"])],
    ],
    [
      one({ rows: r2, show: "digits" }),
      { ask: "picture" },
      ["question.of: the card shows digits; picture asks of the result or a blank card"],
      undefined,
      [pic(r2), pic(["10", "01"])],
    ],
    [
      labelled,
      { ask: "cell", at: [1, 1], of: "B" },
      ["question.of: card B shows its colours; cell asks of what is not drawn"],
    ],
    [
      changed,
      { ask: "picture" },
      [
        "choices: picture answers by the letter of a picture option, and the task has none; give two or more",
      ],
    ],
    [
      changed,
      { ask: "picture" },
      ["choices[1]: must be a scene of pixels"],
      undefined,
      [right, { kind: "growth", rule: "dot-squares" }],
    ],
    [
      changed,
      { ask: "picture" },
      ["choices[1]: a picture option is one card, unchanged"],
      undefined,
      [right, changed],
    ],
    [
      changed,
      { ask: "picture" },
      ["choices[1].cards[0]: a picture option shows its colours, with no code"],
      undefined,
      [right, one({ rows: ["110", "001"], code: "runs" })],
    ],
    [
      changed,
      { ask: "picture" },
      ["choices[1].cards[0]: a picture option shows its colours, with no code"],
      undefined,
      [right, one({ rows: ["110", "001"], show: "digits" })],
    ],
    [
      changed,
      { ask: "picture" },
      ["choices[1]: looks the same as choices[0]"],
      undefined,
      [right, pic(["110", "001"], ["white", "black"])],
    ],
    [
      changed,
      { ask: "picture" },
      ["choices[1].palette: a picture option has the scene's colours"],
      undefined,
      [right, pic(["110", "001"], ["white", "red"])],
    ],
    [changed, { ask: "code", row: 1 }, ["question.of: the result has no code beside it"]],
    [
      one({ rows: r2, code: "runs" }),
      { ask: "code", row: 1 },
      ["question.row: the code of row 1 is drawn; hide it to ask of it"],
    ],
    [hidden, { ask: "code", row: 3 }, ["question.row: must be from 1 to 2"]],
    [hidden, { ask: "code" }, ["question.row: must be a whole number"]],
    [changed, { ask: "cell", at: [1] }, ["question.at: must be a cell, [row, column], as [2, 3]"]],
    [changed, { ask: "cell", at: "a1" }, ["question.at: must be a cell, [row, column], as [2, 3]"]],
    [changed, { ask: "cell", at: [3, 1] }, ["question.at[0]: must be from 1 to 2"]],
    [changed, { ask: "cell", at: [1, 4] }, ["question.at[1]: must be from 1 to 3"]],
    [changed, { ask: "count" }, ["givens: must be an object"], 3],
    [
      changed,
      { ask: "count" },
      ["givens.numbers: not a member of the givens of this solver, which takes none"],
      { numbers: [1] },
    ],
  ];
  for (const [scene, question, problems, givens, offered] of cases)
    assert.deepEqual(
      refused(scene, question, givens, offered),
      problems,
      JSON.stringify([question, offered]),
    );
});

test("the facts are the palette named, each card and its changes or rule; a question reads its card", () => {
  assert.deepEqual(pixelsSolver.facts(gallery[3]!), ["cards[0]", "cards[1]", "join"]);
  assert.deepEqual(pixelsSolver.facts(gallery[12]!), ["palette", "cards[0]", "ops"]);
  assert.deepEqual(pixelsSolver.facts(gallery[0]!), ["cards[0]"]);
  assert.deepEqual(prove("pixels", gallery[3], { ask: "count", of: "B" }).reads, ["cards[1]"]);
  assert.deepEqual(prove("pixels", gallery[12], { ask: "cell", at: [1, 1] }).reads, [
    "palette",
    "cards[0]",
    "ops",
  ]);
  assert.deepEqual(prove("pixels", gallery[2], { ask: "count", of: "A" }).reads, ["cards[0]"]);
});
