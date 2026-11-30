import assert from "node:assert/strict";
import { test } from "node:test";
import type { PilesScene } from "../src/kinds/piles.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { pilesSolver } from "../src/solve/piles.ts";
import { type Option, unread, type Value } from "../src/solve/proof.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("piles") as PilesScene[];
const ask = (scene: unknown, question: unknown, givens?: unknown) =>
  prove("piles", scene, question, givens);
const answer = (scene: unknown, question: unknown) => {
  const proof = ask(scene, question);
  assert.ok(proof.proved, `${JSON.stringify(question)}: ${JSON.stringify(proof)}`);
  return proof.answer;
};
const refuses = (scene: unknown, question: unknown, givens: unknown, problem: string) => {
  try {
    prove("piles", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    assert.ok(
      error.problems.some((p) => p.startsWith(problem)),
      `expected "${problem}", got ${JSON.stringify(error.problems)}`,
    );
    return;
  }
  assert.fail(`${JSON.stringify(question)} was not refused`);
};
const text = (t: string): Value => ({ text: t });
const number = (n: number): Value => ({ number: n });
const texts = (...ts: string[]) => ts.map((t) => text(t));
const numbers = (...ns: number[]) => ns.map((n) => number(n));
const undecided: Option = { undecided: true };
const winner = { ask: "winner" };
const move = { ask: "move" };

/** The task each gallery scene was drawn for: its question, its answer and four wrong options. */
const tasks: [number, object, Value, Option[]][] = [
  [0, move, number(2), [...numbers(1, 3, 5), undecided]],
  [1, winner, text("Max"), [...texts("Ola", "neither", "both"), undecided]],
  [2, winner, text("Zoe"), [...texts("Leo", "neither", "both"), undecided]],
  [3, winner, text("Ann"), [...texts("Ben", "neither", "both"), undecided]],
  [4, move, number(2), [...numbers(1, 3, 4), undecided]],
  [5, winner, text("Dan"), [...texts("Kim", "neither", "both"), undecided]],
  [6, move, text("c3"), [...texts("a3", "b3", "d1"), undecided]],
  [7, { ask: "moves" }, number(11), [...numbers(6, 7, 12), undecided]],
  [8, move, text("2 from A"), [...texts("1 from A", "2 from B", "3 from B"), undecided]],
  [9, move, number(3), [...numbers(1, 2, 4), undecided]],
  [
    10,
    { ask: "losing" },
    text("3, 6 and 9"),
    texts("4, 8 and 12", "2, 5, 8 and 11", "3 and 6", "6 and 9"),
  ],
  [11, move, text("e5"), [...texts("e4", "f4", "d3"), undecided]],
  [12, winner, text("Oli"), [...texts("Nia", "neither", "both"), undecided]],
  [
    13,
    { ask: "losing" },
    text("1, 4, 7 and 10"),
    texts("3, 6 and 9", "2, 5, 8 and 11", "1, 4 and 7", "4, 7 and 10"),
  ],
  [14, move, text("f6"), [...texts("h1", "g6", "h5"), undecided]],
  [
    15,
    { ask: "losing" },
    text("b3, c2, d6 and f4"),
    texts("b2, c3, d4, e5, f6 and g7", "b3 and c2", "b3, c2, d5 and e4", "c2, d6 and f4"),
  ],
  [16, move, number(5), [...numbers(2, 3, 4), undecided]],
  [17, move, text("2 from D"), [...texts("4 from A", "1 from B", "5 from C"), undecided]],
  [
    18,
    { ask: "losing" },
    text("2, 7, 9 and 14"),
    texts("7 and 14", "2, 4, 6 and 8", "3, 6, 9, 12 and 15", "1, 7, 9 and 15"),
  ],
  [19, winner, text("Ian"), [...texts("Ada", "neither", "both"), undecided]],
  [20, move, text("2 from A"), [...texts("7 from A", "9 from B", "3 from C"), undecided]],
  [21, { ask: "how-many-losing" }, number(6), numbers(4, 5, 7, 8)],
  [22, move, number(1), [...numbers(2, 3, 4), undecided]],
  [23, { ask: "how-many-losing" }, number(5), numbers(3, 4, 6, 7)],
  [24, { ask: "how-many-losing" }, number(15), numbers(7, 8, 16, 32)],
  [25, move, text("3 from Z"), [...texts("4 from Z", "1 from X", "2 from X"), undecided]],
];

test("the task of every gallery scene is proved, and the gate holds its key among five options in every order", () => {
  assert.equal(tasks.length, gallery.length);
  for (const [n, question, key, others] of tasks) {
    assert.deepEqual(answer(gallery[n], question), key, `scene ${n}`);
    const task = {
      solver: "piles",
      scene: gallery[n],
      question,
      options: [key, ...others],
      key: 0,
    };
    for (const t of turns(task)) assert.deepEqual(checkTask(t), [], `scene ${n}`);
  }
});

test("who wins, the move that wins, the positions that lose and how long a game lasts", () => {
  // With no names, the winner is the player who moves first, or the other.
  assert.deepEqual(answer(gallery[4], winner), text("first"));
  assert.deepEqual(answer(gallery[23], winner), text("second"));
  // A position that loses has no move that wins.
  assert.deepEqual(answer(gallery[1], move), text("none"));
  assert.deepEqual(answer(gallery[12], move), text("none"));
  assert.deepEqual(answer(gallery[10], move), number(3), "a strip's move names the cell");
  assert.deepEqual(answer(gallery[24], move), text("g7"));
  assert.deepEqual(answer(gallery[0], { ask: "losing" }), text("3"));
  assert.deepEqual(answer(gallery[22], { ask: "how-many-losing" }), number(9));
  assert.deepEqual(answer(gallery[14], { ask: "how-many-losing" }), number(7));
  assert.deepEqual(
    answer(gallery[11], { ask: "losing" }),
    text("a3, a5, c1, c3, c5, e1, e3 and e5"),
  );
  // Taking any number from a single pile, the one to move takes it all: no count loses.
  assert.deepEqual(
    answer({ kind: "piles", game: "piles", piles: [{ count: 6 }] }, { ask: "losing" }),
    text("none"),
  );
  assert.deepEqual(answer(gallery[3], { ask: "moves" }), number(5));
  assert.deepEqual(answer(gallery[19], { ask: "moves" }), number(34));
  assert.deepEqual(
    answer(
      { kind: "piles", game: "piles", piles: [{ count: 3 }, { count: 4 }], take: [1] },
      {
        ask: "moves",
      },
    ),
    number(7),
  );
});

test("a question the game answers in several ways is not proved, and names them", () => {
  const queen = ask(gallery[21], move);
  assert.ok(!queen.proved);
  assert.deepEqual(queen.candidates, texts("e8", "b3"));
  assert.equal(queen.why, '2 first moves win: "e8" and "b3"');
  const task = {
    solver: "piles",
    scene: gallery[21],
    question: move,
    options: [undecided, ...texts("e8", "b3", "h1", "none")],
    key: 0,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
  const long = ask(gallery[0], { ask: "moves" });
  assert.ok(!long.proved);
  assert.deepEqual(long.candidates, numbers(3, 4, 5));
  assert.equal(long.why, "the game can last from 3 to 5 moves, as the players choose");
});

test("each wrong question or givens is refused with its path", () => {
  const cases: [unknown, unknown, unknown, string][] = [
    [gallery[0], { ask: "who" }, undefined, "question.ask: must be one of"],
    [gallery[0], { ask: "move", of: "A" }, undefined, "question.of: not a member"],
    [gallery[0], winner, { first: "Mia" }, "givens.first: not a member"],
    [gallery[0], winner, 3, "givens: must be an object"],
    [gallery[3], move, undefined, "question.ask: move asks for the one move that wins"],
    [gallery[7], { ask: "losing" }, undefined, "question.ask: losing asks about positions a bar"],
    [
      gallery[19],
      { ask: "how-many-losing" },
      undefined,
      "question.ask: how-many-losing asks about positions a bar",
    ],
    [
      gallery[20],
      { ask: "losing" },
      undefined,
      "question.ask: losing asks about the positions of one pile; of 3 piles they are too many",
    ],
    [
      gallery[8],
      { ask: "how-many-losing" },
      undefined,
      "question.ask: how-many-losing asks about the positions of one pile; of 2 piles",
    ],
  ];
  for (const [scene, question, givens, problem] of cases) refuses(scene, question, givens, problem);
});

test("a task with no scene is refused, for every question reads the game", () => {
  for (const a of pilesSolver.questions)
    assert.ok(
      pilesSolver
        .check({ ask: a }, undefined, undefined)
        .includes(
          `scene: ${a} reads a scene of piles, the game and its first position, and the task has none`,
        ),
      a,
    );
  assert.equal(pilesSolver.solve(undefined, { ask: "winner" }, undefined).proved, false);
});

test("the reads cover every fact of the game: its kind, its position and its rule", () => {
  for (const [n, question] of tasks) {
    const proof = ask(gallery[n], question);
    assert.deepEqual(unread(pilesSolver.facts(gallery[n]!), proof.reads), [], `scene ${n}`);
  }
  assert.deepEqual(pilesSolver.facts(gallery[25]!), ["game", "piles", "last"]);
  assert.deepEqual(pilesSolver.facts(gallery[16]!), ["game", "strip", "take"]);
  assert.deepEqual(pilesSolver.facts(gallery[15]!), ["game", "board"]);
  assert.deepEqual(ask(gallery[3], winner).reads, ["game", "bar", "players"]);
  // How long a game lasts does not hang on who takes the last counter: a task asking it of a game
  // whose last counter loses shows a rule it does not need.
  const misere = ask(gallery[13], { ask: "moves" });
  assert.deepEqual(unread(pilesSolver.facts(gallery[13]!), misere.reads), ["last"]);
  assert.deepEqual(
    checkTask({
      solver: "piles",
      scene: gallery[13],
      question: { ask: "moves" },
      options: [undecided, ...numbers(6, 7, 8, 11)],
      key: 0,
    }),
    ["scene: last is a fact the solver did not read; the task does not need it"],
  );
});
