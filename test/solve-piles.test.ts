import assert from "node:assert/strict";
import { test } from "node:test";
import type { PilesScene } from "../src/kinds/piles.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { pilesSolver } from "../src/solve/piles.ts";
import { type Option, type Proof, unread, type Value } from "../src/solve/proof.ts";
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
  [26, move, number(2), [...numbers(1, 3, 4), undecided]],
  [27, move, number(3), [...numbers(1, 2), text("none"), undecided]],
  [28, move, number(4), [...numbers(3, 5), text("none"), undecided]],
  [29, move, text("6 from B"), [...texts("4 from A", "4 from B", "10 from B"), undecided]],
  [30, move, text("d4"), [...texts("a4", "f1", "f3"), undecided]],
  [31, { ask: "moves" }, number(20), [...numbers(9, 10, 21), undecided]],
  [32, move, number(6), [...numbers(4, 5, 7), undecided]],
  [33, move, text("3 from B"), [...texts("5 from A", "2 from B", "8 from C"), undecided]],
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

test("a task with neither a scene nor givens is refused, for every question reads the game", () => {
  for (const a of pilesSolver.questions.filter((q) => q !== "losing-number"))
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

// A game of one heap that no picture shows, told by its givens.

type Told = { take: number[]; last?: "wins" | "loses"; heap?: number };

/** winsFrom plays the game out with no memory of a pattern: does the player to move win from the heap? */
function winsFrom(heap: number, g: Told, seen = new Map<number, boolean>()): boolean {
  if (heap === 0) return g.last === "loses";
  const known = seen.get(heap);
  if (known !== undefined) return known;
  let won = false;
  for (const k of g.take) if (k <= heap && !winsFrom(heap - k, g, seen)) won = true;
  seen.set(heap, won);
  return won;
}

const offers = (question: object, givens: Told, options: readonly Option[]): Proof =>
  pilesSolver.solve(undefined, question as never, givens, { options, choices: undefined } as never);

/** wrongs are what the gate says of a task with no scene, its first option the key. */
const wrongs = (question: object, givens: unknown, options: readonly Option[], key = 0) =>
  checkTask({ solver: "piles", question, givens, options, key } as never);

const losing = { ask: "losing-number" };
const good = { ask: "losing-number", not: true };

test("the heap that loses for the player who starts is found among the numbers offered, in every order", () => {
  const cases: [Told, number, number[]][] = [
    [{ take: [1, 2, 3], last: "wins" }, 20, [18, 19, 21, 23]],
    [{ take: [1, 2, 3, 4, 5] }, 90, [80, 86, 94, 100]],
    [{ take: [1, 2], last: "loses" }, 25, [24, 26, 27, 30]],
    [{ take: [1, 2, 3] }, 10000, [9999, 9998, 9997, 1]],
  ];
  for (const [givens, key, others] of cases) {
    const task = {
      solver: "piles",
      question: losing,
      givens,
      options: [number(key), ...numbers(...others)],
      key: 0,
    };
    for (const t of turns(task as never)) assert.deepEqual(checkTask(t), [], String(key));
  }
  const three = { take: [1, 2, 3] };
  const one = {
    solver: "piles",
    question: good,
    givens: three,
    options: [number(22), ...numbers(4, 8, 20, 40)],
    key: 0,
  };
  for (const t of turns(one as never)) assert.deepEqual(checkTask(t), []);
  // An option that is no number is passed by.
  assert.deepEqual(wrongs(losing, three, [...numbers(20, 21), undecided]), []);
});

test("among the numbers offered none that loses, or two, is no proof", () => {
  const three = { take: [1, 2, 3] };
  const none = offers(losing, three, numbers(18, 19, 21));
  assert.ok(!none.proved);
  assert.equal(none.why, "no heap offered is bad for the player who starts");
  const two = offers(losing, three, numbers(16, 19, 20));
  assert.ok(!two.proved);
  assert.equal(two.why, "16 and 20 are bad for the player who starts");
  const goods = offers(good, three, numbers(4, 5, 6));
  assert.ok(!goods.proved);
  assert.equal(goods.why, "5 and 6 are good for the player who starts");
  // The borderline: the same number offered twice is one number.
  assert.ok(offers(losing, three, numbers(20, 20, 21)).proved);
  assert.ok(wrongs(losing, three, numbers(16, 19, 20)).length > 0);
});

test("a heap no picture shows has one amount that wins, none, or two", () => {
  const four = { take: [1, 2, 3, 4] };
  const task = {
    solver: "piles",
    question: move,
    givens: { heap: 93, ...four },
    options: [number(3), ...numbers(1, 2, 4), text("none")],
    key: 0,
  };
  for (const t of turns(task as never)) assert.deepEqual(checkTask(t), []);
  const told = (givens: Told) => offers(move, givens, []);
  assert.deepEqual(told({ heap: 95, ...four }), { proved: true, answer: text("none"), reads: [] });
  assert.deepEqual(told({ heap: 93, ...four, last: "loses" }), {
    proved: true,
    answer: number(2),
    reads: [],
  });
  const two = told({ heap: 5, take: [1, 3] });
  assert.ok(!two.proved);
  assert.equal(two.why, "2 first moves win: 1 and 3");
  assert.deepEqual(two.candidates, numbers(1, 3));
  assert.deepEqual(told({ heap: 1, take: [1] }), { proved: true, answer: number(1), reads: [] });
  assert.deepEqual(told({ heap: 1, take: [1], last: "loses" }), {
    proved: true,
    answer: text("none"),
    reads: [],
  });
});

test("every small game told by its givens agrees with playing it out, and with its picture", () => {
  const takes = [
    [1],
    [1, 2],
    [1, 3],
    [1, 2, 3],
    [1, 4],
    [1, 2, 5],
    [1, 3, 4],
    [1, 2, 3, 4],
    [1, 5, 9],
  ];
  for (const take of takes)
    for (const last of ["wins", "loses"] as const) {
      const g = { take, last };
      const bad: number[] = [];
      for (let heap = 1; heap <= 60; heap++) {
        if (!winsFrom(heap, g)) bad.push(heap);
        const winning = take.filter((k) => k <= heap && !winsFrom(heap - k, g));
        const at = `${heap}, ${JSON.stringify(g)}`;
        const proof = offers(move, { heap, ...g }, []);
        if (winning.length > 1) {
          assert.ok(!proof.proved, at);
          assert.deepEqual(proof.candidates, numbers(...winning), at);
        } else {
          assert.ok(proof.proved, at);
          assert.deepEqual(
            proof.answer,
            winning.length === 1 ? number(winning[0]!) : text("none"),
            at,
          );
        }
        if (heap <= 36 && take.length <= 4 && take.every((k) => k <= heap)) {
          const drawn = ask({ kind: "piles", game: "piles", piles: [{ count: heap }], ...g }, move);
          assert.equal(drawn.proved, proof.proved, at);
          if (drawn.proved && proof.proved) assert.deepEqual(drawn.answer, proof.answer, at);
        }
      }
      // Any three heaps in a row, and heaps apart: proved just when one of them fits.
      for (let a = 1; a <= 55; a++) {
        const heaps = [a, a + 1, a + 5];
        for (const [question, fit] of [
          [losing, heaps.filter((h) => bad.includes(h))],
          [good, heaps.filter((h) => !bad.includes(h))],
        ] as const) {
          const proof = offers(question, g, numbers(...heaps));
          assert.equal(proof.proved, fit.length === 1);
          if (proof.proved) assert.deepEqual(proof.answer, number(fit[0]!));
        }
      }
    }
});

test("givens that tell no game, and a scene beside them, are refused with their path", () => {
  const some = numbers(20, 21);
  const refusals: [object, unknown, readonly Option[], string][] = [
    [losing, undefined, some, "givens: must be an object with take"],
    [losing, {}, some, "givens.take"],
    [losing, { take: [] }, some, "givens.take: must hold at least 1"],
    [
      losing,
      { take: Array.from({ length: 11 }, (_, i) => i + 1) },
      some,
      "givens.take: must hold at most 10",
    ],
    [losing, { take: [2, 3] }, some, "givens.take: must start at 1"],
    [losing, { take: [1, 3, 2] }, some, "givens.take: list the amounts from the smallest up"],
    [losing, { take: [1, 2, 2] }, some, "givens.take: list the amounts from the smallest up"],
    [losing, { take: [1, 101] }, some, "givens.take[1]: must be from 1 to 100"],
    [losing, { take: [1, 2], last: "draws" }, some, "givens.last: must be one of wins, loses"],
    [losing, { take: [1, 2], heap: 5 }, some, "givens.heap: not a member"],
    [{ ...losing, not: false }, { take: [1, 2] }, some, "question.not: must be true, or left out"],
    [{ ...losing, of: 1 }, { take: [1, 2] }, some, "question.of: not a member"],
    [losing, { take: [1, 2] }, numbers(20, 0), "options[1].number: must be from 1 to 10000"],
    [losing, { take: [1, 2] }, numbers(20, 10001), "options[1].number: must be from 1 to 10000"],
    [losing, { take: [1, 2] }, numbers(20, 20), "options: losing-number answers among"],
    [losing, { take: [1, 2] }, [number(20), undecided], "options: losing-number answers among"],
    [move, { take: [1, 2] }, [], "givens.heap"],
    [move, { heap: 10001, take: [1, 2] }, [], "givens.heap: must be from 1 to 10000"],
    [move, { heap: 9, take: [2] }, [], "givens.take: must start at 1"],
    [{ ask: "winner" }, { heap: 9, take: [1] }, [], "givens.heap: not a member"],
  ];
  const problemsOf = (question: object, givens: unknown, options: readonly Option[]) =>
    pilesSolver.check(question, givens, undefined, { options, choices: undefined } as never);
  for (const [question, givens, options, problem] of refusals) {
    const found = problemsOf(question, givens, options);
    assert.ok(
      found.some((p) => p.startsWith(problem)),
      `${problem}: ${JSON.stringify(found)}`,
    );
  }
  // The borderline of each bound is accepted.
  assert.deepEqual(problemsOf(losing, { take: [1, 100] }, numbers(1, 10000)), []);
  assert.deepEqual(problemsOf(move, { heap: 10000, take: [1] }, []), []);
  assert.deepEqual(
    problemsOf(losing, { take: Array.from({ length: 10 }, (_, i) => i + 1) }, some),
    [],
  );
  assert.ok(
    pilesSolver
      .check(losing, { take: [1, 2] }, gallery[0], { options: some, choices: undefined } as never)
      .includes("scene: losing-number reads no scene; the givens tell the game"),
  );
  refuses(gallery[0], move, { heap: 9, take: [1, 2] }, "givens.heap: not a member");
  assert.equal(offers(losing, undefined as never, some).proved, false);
});
