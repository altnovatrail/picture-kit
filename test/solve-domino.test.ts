import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { dominoSolver } from "../src/solve/domino.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { examples, pictures, turns } from "./uses.ts";

const gallery = examples("domino");
type Offer = { options?: readonly unknown[]; choices?: readonly unknown[] };
const ask = (scene: unknown, question: unknown, givens?: unknown, offer?: Offer) =>
  prove("domino", scene, question, givens, offer);
const answer = (scene: unknown, question: unknown, givens?: unknown, offer?: Offer) => {
  const proof = ask(scene, question, givens, offer);
  return proof.proved ? proof.answer : proof.why;
};
const refused = (scene: unknown, question: unknown, givens?: unknown, offer?: Offer) => {
  try {
    prove("domino", scene, question, givens, offer);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const tile = (a: unknown, b: unknown) => ({ kind: "domino", layout: "row", tiles: [[a, b]] });
const choices = (...tiles: [number, number][]) => ({
  kind: "choices",
  options: tiles.map(([a, b]) => tile(a, b)),
});
/** offer is a task's picture options, one tile each. */
const offer = (...tiles: [unknown, unknown][]) => pictures(tiles.map(([a, b]) => tile(a, b)));
const chain = (...tiles: unknown[]) => ({ kind: "domino", layout: "chain", tiles });
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const letters = (...ls: string[]) => ls.map((letter) => ({ letter }));

// The tiles of the gallery's three dominoes to compare, as options to pick from.
const three = choices(...(gallery[12] as { tiles: [number, number][] }).tiles);

test("most-pips names the tile with the most dots, or the fewest, by its letter; a tie has no answer", () => {
  assert.deepEqual(ask(three, { ask: "most-pips" }), {
    proved: true,
    answer: { letter: "A" },
    reads: ["options[0]", "options[1]", "options[2]"],
  });
  assert.deepEqual(answer(choices([6, 0], [3, 4], [1, 1]), { ask: "most-pips", fewest: true }), {
    letter: "C",
  });
  const tie = ask(three, { ask: "most-pips", fewest: true });
  assert.deepEqual(!tie.proved && tie.candidates, []);
  assert.match(!tie.proved ? tie.why : "", /B and C have 5 dots each, a tie/);
});

test("odd-one-out names the one tile whose total differs from the total the others share", () => {
  assert.deepEqual(
    answer(choices([6, 0], [1, 5], [2, 5], [3, 3]), { ask: "odd-one-out" }, { property: "total" }),
    {
      letter: "C",
    },
  );
});

test("chain-half reads the half that the asked one touches: a ? or a cloud", () => {
  assert.deepEqual(ask(gallery[1], { ask: "chain-half" }), {
    proved: true,
    answer: { number: 3 },
    reads: ["tiles[0]", "tiles[1]", "tiles[2]", "tiles[3]"],
  });
});

test("missing-tile names the one tile offered that fills the gap, either way round", () => {
  assert.deepEqual(
    answer(
      chain([4, 1], ["?", "?"], [6, 2]),
      { ask: "missing-tile" },
      undefined,
      offer([6, 1], [1, 2], [4, 6]),
    ),
    {
      letter: "A",
    },
  );
  // A gap at the end of a chain matches its one neighbour; in a ring, the gap's two neighbours wrap.
  assert.deepEqual(
    answer(chain(["?", "?"], [3, 5]), { ask: "missing-tile" }, undefined, offer([5, 2], [2, 3])),
    {
      letter: "B",
    },
  );
  const ring = {
    kind: "domino",
    layout: "ring",
    tiles: [
      ["?", "?"],
      [3, 5],
      [5, 2],
      [2, 4],
    ],
  };
  assert.deepEqual(
    answer(ring, { ask: "missing-tile" }, undefined, offer([3, 3], [4, 3], [2, 3])),
    { letter: "B" },
  );
  const two = ask(
    chain(["?", "?"], [3, 5]),
    { ask: "missing-tile" },
    undefined,
    offer([1, 3], [2, 3]),
  );
  assert.deepEqual(!two.proved && two.candidates, []);
  assert.match(!two.proved ? two.why : "", /A and B both fill the gap/);
  assert.match(
    String(
      answer(chain(["?", "?"], [3, 5]), { ask: "missing-tile" }, undefined, offer([1, 2], [2, 4])),
    ),
    /no tile offered fills the gap/,
  );
});

test("hidden-half shares the dots out of sight between the clouds", () => {
  assert.deepEqual(answer(gallery[2], { ask: "hidden-half" }, { total: 30 }), { number: 3 });
  assert.deepEqual(answer(gallery[5], { ask: "hidden-half" }, { total: 31, same: true }), {
    number: 2,
  });
  assert.deepEqual(ask(gallery[3], { ask: "hidden-half" }, { total: 20 }).reads, [
    "tiles[0]",
    "tiles[1]",
    "tiles[2]",
    "tiles[3]",
  ]);
  assert.match(
    String(answer(gallery[2], { ask: "hidden-half" }, { total: 20 })),
    /in sight, 27, are more than 20/,
  );
  assert.match(
    String(answer(gallery[5], { ask: "hidden-half" }, { total: 30, same: true })),
    /3 dots do not share into 2 halves of 0 to 9/,
  );
  assert.match(
    String(answer(gallery[2], { ask: "hidden-half" }, { total: 40 })),
    /13 dots do not share into 1 half of 0 to 9/,
  );
});

test("a question the tiles cannot answer is refused with its path", () => {
  assert.deepEqual(refused(gallery[1], { ask: "most-pips" }), [
    "question.ask: most-pips reads tiles offered as options, not a domino scene",
  ]);
  assert.deepEqual(refused(three, { ask: "chain-half" }), [
    "question.ask: chain-half reads a domino scene",
  ]);
  assert.deepEqual(
    refused(
      { kind: "choices", options: [tile(1, 2), tile("?", 3), "fruit.pear"] },
      { ask: "most-pips", fewest: 1 },
    ),
    ["question.fewest: must be true or false"],
  );
  assert.deepEqual(
    refused(
      { kind: "choices", options: [tile(1, 2), tile("?", 3), "fruit.pear"] },
      { ask: "most-pips" },
    ),
    [
      "options[1]: must be a domino scene of one tile, both halves showing their dots",
      "options[2]: must be a domino scene of one tile, both halves showing their dots",
    ],
  );
  assert.deepEqual(
    refused(choices([1, 2], [3, 4]), { ask: "odd-one-out" }, { property: "total" }),
    ["options: odd-one-out needs three tiles or more"],
  );
  assert.deepEqual(
    refused(choices([1, 2], [3, 4], [2, 2], [5, 1]), { ask: "odd-one-out" }, { property: "total" }),
    [
      "options: no one tile has a total of its own while the others share one; the totals are 3, 7, 4, 6",
    ],
  );
  assert.deepEqual(refused(three, { ask: "odd-one-out" }), [
    'givens.property: odd-one-out needs what the statement compares, "total"',
  ]);
  assert.deepEqual(refused(three, { ask: "odd-one-out" }, { property: "look", total: 3 }), [
    "givens.total: not a member of the givens of odd-one-out",
    "givens.property: must be one of total",
  ]);
  assert.deepEqual(refused(three, { ask: "most-pips" }, { total: 3 }), [
    "givens.total: not a member of the givens of most-pips",
  ]);
  assert.deepEqual(refused(three, { ask: "most-pips" }, 4), ["givens: must be an object"]);
  assert.deepEqual(refused(gallery[0], { ask: "chain-half" }), [
    "question.ask: chain-half reads a chain or a ring, not a row",
    'tiles: chain-half asks one half, a "?" or a cloud; the row has 2 "?" and 0 clouds',
  ]);
  assert.deepEqual(refused(gallery[4], { ask: "chain-half" }), [
    "tiles[0]: its half 4 touches 2 of tiles[1]; touching halves match",
    "tiles[1]: its half 5 touches 2 of tiles[2]; touching halves match",
    "tiles[2]: its half 3 touches 4 of tiles[3]; touching halves match",
  ]);
  assert.deepEqual(refused(chain(["?", 1], [1, 4]), { ask: "chain-half" }), [
    "tiles[0]: the half asked is an end of the chain and touches none",
  ]);
  const gap = chain([4, 1], ["?", "?"], [6, 2]);
  const missing = { ask: "missing-tile" };
  assert.deepEqual(refused(gap, missing, undefined, offer([1, 6], [6, 1], [2, 2])), [
    "choices[1]: is choices[0] or it turned round, the same tile",
  ]);
  assert.deepEqual(
    refused(
      gap,
      missing,
      undefined,
      pictures([tile(1, 6), chain([1, 2], [2, 3]), examples("clock")[0]]),
    ),
    [
      "choices[1]: must be a domino scene of one tile, both halves showing their dots",
      "choices[2]: must be a scene of domino",
    ],
  );
  assert.deepEqual(refused(gap, missing, undefined, offer([1, 6], [7, 10])).length, 1);
  assert.deepEqual(refused(gap, missing), [
    "choices: missing-tile answers by the letter of a picture option, and the task has none; give two or more",
  ]);
  assert.deepEqual(
    refused(
      chain([4, 1], ["?", "cloud"], [6, 2]),
      { ask: "missing-tile" },
      undefined,
      offer([1, 6], [2, 2]),
    ),
    ['tiles: missing-tile needs one gap, a tile ["?", "?"], and every other half showing its dots'],
  );
  assert.deepEqual(
    refused(chain(["?", "?"]), { ask: "missing-tile" }, undefined, offer([1, 6], [2, 2])),
    ["tiles: the gap needs a tile beside it"],
  );
  assert.deepEqual(refused(gallery[0], { ask: "hidden-half" }, { total: 20, same: "yes" }), [
    "givens.same: must be true or false",
  ]);
  assert.deepEqual(refused(gallery[0], { ask: "hidden-half" }, { total: 20 }), [
    'tiles[4]: shows "?"; hidden-half reads the dots in sight and the clouds',
    "tiles: hidden-half needs a cloud",
  ]);
  assert.deepEqual(refused(gallery[5], { ask: "hidden-half" }, { total: 31 }), [
    "givens.same: with 2 clouds, hidden-half needs the statement to say they hide the same",
  ]);
  assert.deepEqual(refused(gallery[5], { ask: "hidden-half" }), [
    "givens.total: hidden-half needs the total the statement gives",
  ]);
});

test("the facts of tiles are those that show dots, or every option", () => {
  assert.deepEqual(dominoSolver.facts(gallery[0] as never), [
    "tiles[0]",
    "tiles[1]",
    "tiles[2]",
    "tiles[3]",
  ]);
  assert.deepEqual(dominoSolver.facts(gallery[10] as never).length, 7);
  assert.deepEqual(dominoSolver.facts(three as never), ["options[0]", "options[1]", "options[2]"]);
  assert.equal(dominoSolver.solve(undefined, { ask: "chain-half" }, {}).proved, false);
  assert.equal(dominoSolver.solve(undefined, { ask: "most-pips" }, {}).proved, false);
});

test("with no scene, most-pips and odd-one-out read the task's picture options, and only they", () => {
  assert.deepEqual(ask(undefined, { ask: "most-pips" }, undefined, offer([6, 0], [3, 4], [1, 1])), {
    proved: true,
    answer: { letter: "B" },
    reads: [],
  });
  assert.deepEqual(
    answer(undefined, { ask: "odd-one-out" }, { property: "total" }, offer([6, 0], [1, 5], [2, 5])),
    { letter: "C" },
  );
  assert.deepEqual(
    refused(undefined, { ask: "odd-one-out" }, { property: "total" }, offer([6, 0], [1, 5])),
    ["choices: odd-one-out needs three tiles or more"],
  );
  assert.deepEqual(
    refused(undefined, { ask: "most-pips" }, undefined, pictures([tile(1, 2), tile("?", 3)])),
    ["choices[1]: must be a domino scene of one tile, both halves showing their dots"],
  );
  assert.deepEqual(refused(undefined, { ask: "most-pips" }), [
    "scene: most-pips reads tiles offered as options, a scene of choices or the task's picture options, and the task has none",
  ]);
  assert.deepEqual(refused(undefined, { ask: "chain-half" }), [
    "scene: chain-half reads a domino scene, a chain or a ring, and the task has none",
  ]);
  assert.deepEqual(refused(three, { ask: "most-pips" }, undefined, offer([6, 0], [3, 4])), [
    "choices: the scene of choices draws the tiles; offer them once",
  ]);
  assert.deepEqual(refused(gallery[1], { ask: "most-pips" }, undefined, offer([6, 0], [3, 4])), [
    "question.ask: most-pips reads tiles offered as options, not a domino scene",
  ]);
});

test("the tiles of the topic dominoes prove their keys under every order of the options", () => {
  const abcde = letters("A", "B", "C", "D", "E");
  const tasks = [
    {
      scene: choices([6, 0], [3, 4], [5, 1], [1, 2], [2, 2]),
      question: { ask: "most-pips" },
      options: abcde,
      key: 1,
    },
    {
      scene: chain([3, 1], [1, 4], [4, "?"], [2, 6]),
      question: { ask: "chain-half" },
      options: numbers(1, 2, 4, 6, 8),
      key: 1,
    },
    {
      scene: choices([6, 0], [1, 5], [2, 5], [3, 3], [4, 2]),
      question: { ask: "odd-one-out" },
      givens: { property: "total" },
      options: abcde,
      key: 2,
    },
    {
      scene: chain([4, 1], ["?", "?"], [6, 2], [2, 2]),
      question: { ask: "missing-tile" },
      ...offer([1, 6], [1, 2], [4, 6], [5, 6], [1, 4]),
      key: 0,
    },
    {
      question: { ask: "most-pips", fewest: true },
      ...offer([6, 0], [3, 4], [5, 1], [1, 2], [2, 2]),
      key: 3,
    },
    {
      scene: {
        kind: "domino",
        layout: "row",
        tiles: [
          [2, "cloud"],
          [3, 1],
          ["cloud", 2],
        ],
      },
      question: { ask: "hidden-half" },
      givens: { total: 12, same: true },
      options: numbers(2, 3, 4, 8, 12),
      key: 0,
    },
    { scene: gallery[1], question: { ask: "chain-half" }, options: numbers(1, 3, 4, 5), key: 1 },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "domino", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
});
