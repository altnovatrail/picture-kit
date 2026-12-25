import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { targetSolver } from "../src/solve/target.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("target");
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const ask = (scene: unknown, question: unknown, givens?: unknown, totals?: number[]) =>
  prove("target", scene, question, givens, totals && { options: numbers(...totals) });
const answer = (scene: unknown, question: unknown, givens?: unknown, totals?: number[]) => {
  const proof = ask(scene, question, givens, totals);
  return proof.proved ? proof.answer : proof.why;
};
const refused = (scene: unknown, question: unknown, givens?: unknown, options?: unknown[]) => {
  try {
    prove("target", scene, question, givens, options && { options });
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const board = (b: object) => ({ kind: "target", targets: [b] });

test("score adds the darts of a board, or its hoops, and reads its scores and its darts", () => {
  assert.deepEqual(ask(gallery[0], { ask: "score" }), {
    proved: true,
    answer: { number: 4 },
    reads: ["targets[0].rings", "targets[0].hits"],
  });
  assert.deepEqual(answer(gallery[5], { ask: "score" }), { number: 22 });
  assert.deepEqual(answer(gallery[9], { ask: "score" }), { number: 46 });
  assert.deepEqual(ask(gallery[1], { ask: "score" }), {
    proved: true,
    answer: { number: 5 },
    reads: ["targets[0].pegs"],
  });
  assert.deepEqual(answer(gallery[12], { ask: "score" }), { number: 8 });
  assert.deepEqual(answer(gallery[2], { ask: "score", board: "Ben" }), { number: 9 });
  assert.deepEqual(ask(gallery[3], { ask: "score", board: 0 }).reads, [
    "targets[0].zones",
    "targets[0].hits",
  ]);
});

test("impossible-total finds the one total offered that the darts cannot score", () => {
  assert.deepEqual(ask(gallery[4], { ask: "impossible-total" }, { darts: 2 }, [2, 6, 7, 15, 20]), {
    proved: true,
    answer: { number: 7 },
    reads: ["targets[0].rings"],
  });
  const bull = ask(gallery[10], { ask: "impossible-total" }, { darts: 1 }, [3, 8, 9, 25]);
  assert.deepEqual(bull.proved && bull.answer, { number: 9 });
  assert.deepEqual(bull.reads, ["targets[0].zones", "targets[0].bull"]);
  const rings = board({ rings: [5, 3, 1] });
  assert.deepEqual(answer(rings, { ask: "impossible-total" }, { darts: 3 }, [3, 9, 13, 15, 16]), {
    number: 16,
  });
  const none = ask(rings, { ask: "impossible-total" }, { darts: 2 }, [2, 4, 6]);
  assert.deepEqual(!none.proved && none.candidates, []);
  assert.match(!none.proved ? none.why : "", /can score every one of 2, 4, 6/);
  assert.match(
    String(answer(rings, { ask: "impossible-total" }, { darts: 2 }, [3, 5, 7])),
    /can score none of 3, 5, 7/,
  );
});

test("the board whose darts score the most or the fewest is named by its label; a tie has no answer", () => {
  const most = ask(gallery[3], { ask: "which-holder-most" });
  assert.deepEqual(most.proved && most.answer, { text: "Lena" });
  assert.deepEqual(most.reads, [
    "targets[0].zones",
    "targets[0].hits",
    "targets[0].label",
    "targets[1].zones",
    "targets[1].hits",
    "targets[1].label",
  ]);
  assert.deepEqual(answer(gallery[8], { ask: "which-holder-most" }), { text: "A" });
  assert.deepEqual(answer(gallery[8], { ask: "which-holder-fewest" }), { text: "C" });
  assert.deepEqual(answer(gallery[11], { ask: "which-holder-most" }), { text: "Mia" });
  const tie = ask(gallery[2], { ask: "which-holder-most" });
  assert.deepEqual(!tie.proved && tie.candidates, []);
  assert.match(!tie.proved ? tie.why : "", /Ann and Ben score 9 each, a tie/);
});

test("a question the boards cannot answer is refused with its path", () => {
  assert.deepEqual(refused(gallery[4], { ask: "score" }), ["targets[0]: has no darts to score"]);
  assert.deepEqual(refused(gallery[7], { ask: "score" }), [
    "targets[0].total: shows the score already",
    "targets[0].pegs[1]: holds hoops, and its score is asked",
  ]);
  assert.deepEqual(refused(gallery[2], { ask: "score" }), [
    "question.board: score reads one board of 2; name it",
  ]);
  assert.deepEqual(refused(gallery[2], { ask: "score", board: "Cat" }), [
    "question.board: none of targets is labelled Cat",
  ]);
  assert.deepEqual(refused(board({ pegs: [{ score: 1 }, { score: 2 }] }), { ask: "score" }), [
    "targets[0]: has no hoops to score",
  ]);
  assert.deepEqual(refused(gallery[0], { ask: "score" }, { darts: 2 }), [
    "givens.darts: not a member of the givens of score",
  ]);
  const total = { ask: "impossible-total" };
  assert.deepEqual(refused(gallery[4], total, undefined, numbers(1, 1)), [
    "givens.darts: impossible-total needs the number of darts the statement names",
    "options: impossible-total asks which of the totals offered; offer two or more",
  ]);
  assert.deepEqual(refused(gallery[4], total, { darts: 1 }, [{ text: "two" }, ...numbers(1, 2)]), [
    "options[0]: impossible-total offers totals, each a whole number",
  ]);
  assert.deepEqual(refused(gallery[4], total, { darts: 5 }, numbers(1, 2)), [
    "givens.darts: must be from 1 to 4",
  ]);
  assert.deepEqual(refused(gallery[1], total, { darts: 2 }, numbers(1, 2)), [
    "targets[0]: impossible-total counts darts on rings or zones, not hoops",
  ]);
  assert.deepEqual(
    refused(board({ rings: [{ ask: true }, 2, 1] }), total, { darts: 2 }, numbers(1, 2)),
    ["targets[0]: a score is asked, and impossible-total adds every score"],
  );
  assert.deepEqual(refused(gallery[4], total, 3, numbers(1, 2)), [
    "givens: must be an object",
    "givens.darts: impossible-total needs the number of darts the statement names",
  ]);
  assert.deepEqual(refused(gallery[0], { ask: "which-holder-fewest" }), [
    "question.ask: which-holder-fewest needs two boards or more",
    "question.ask: which-holder-fewest names a board by its label, and targets[0] has none",
  ]);
  const twins = {
    kind: "target",
    targets: [
      { rings: [3, 2, 1], hits: [1], label: "A" },
      { rings: [3, 2, 1], hits: [2], label: "A" },
    ],
  };
  assert.deepEqual(refused(twins, { ask: "which-holder-most" }), [
    "question.ask: which-holder-most names a board by its label, and two boards share one",
  ]);
  const hidden = refused(gallery[6], { ask: "which-holder-most" });
  assert.equal(hidden.length, 6);
  assert.equal(
    hidden[0],
    "targets[0].hits[0]: lands where the score is asked, which the question has to read",
  );
  assert.deepEqual(refused(gallery[0], { ask: "bullseye" }), [
    "question.ask: must be one of score, impossible-total, ways-to-score, which-holder-most, which-holder-fewest",
  ]);
});

test("the facts of targets are their scores, their darts and the totals they show", () => {
  assert.deepEqual(targetSolver.facts(gallery[7] as never), [
    "targets[0].pegs",
    "targets[0].total",
  ]);
  assert.deepEqual(targetSolver.facts(gallery[5] as never), [
    "targets[0].zones",
    "targets[0].bull",
    "targets[0].hits",
  ]);
  assert.equal(targetSolver.solve(undefined, { ask: "score" }, {}).proved, false);
  assert.deepEqual(refused(undefined, { ask: "score" }), [
    "scene: score reads a scene of targets, and the task has none",
  ]);
  // A board with darts drawn shows what impossible-total does not need.
  assert.deepEqual(
    checkTask({
      solver: "target",
      scene: gallery[0],
      question: { ask: "impossible-total" },
      givens: { darts: 1 },
      options: numbers(1, 2, 3),
      key: 0,
    }),
    [
      "scene: targets[0].hits is a fact the solver did not read; the task does not need it",
      "options: none matches; the solver proves no answer, the darts can score every one of 1, 2, 3",
    ],
  );
});

test("the boards of the topic number-puzzles prove their keys under every order of the options", () => {
  const tasks = [
    {
      scene: board({ rings: [3, 2, 1], hits: [1, 2, 2] }),
      question: { ask: "score" },
      options: numbers(3, 5, 6, 7, 8),
      key: 3,
    },
    {
      scene: board({ rings: [5, 3, 1] }),
      question: { ask: "impossible-total" },
      givens: { darts: 2 },
      options: numbers(2, 4, 6, 7, 10),
      key: 3,
    },
    {
      scene: gallery[11],
      question: { ask: "which-holder-most" },
      options: [{ text: "Mia" }, { text: "Tom" }, { undecided: true }],
      key: 0,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "target", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
});

test("ways-to-score counts the ways the darts share out over the scores", () => {
  const ways = (b: object, darts: number, total: number) =>
    answer(board(b), { ask: "ways-to-score" }, { darts, total });
  const zones = { zones: [1, 2, 3, 4, 5, 6] };
  assert.deepEqual(ask(board(zones), { ask: "ways-to-score" }, { darts: 3, total: 10 }), {
    proved: true,
    answer: { number: 6 },
    reads: ["targets[0].zones"],
  });
  assert.deepEqual(ways({ rings: [20, 10, 5] }, 3, 30), { number: 2 });
  // Two parts with one score, and a bull's-eye with it too, are one score.
  assert.deepEqual(ways({ zones: [1, 2, 1, 2], bull: 2 }, 2, 3), { number: 1 });
  assert.deepEqual(ways({ zones: [1, 2, 3], bull: 25 }, 2, 27), { number: 1 });
  assert.equal(ways({ rings: [20, 10, 5] }, 3, 24), "3 darts cannot score 24");
  assert.equal(ways(zones, 4, 25), "4 darts cannot score 25");
  // Every set of darts, in order of score, tried one by one.
  const scores = [9, 7, 5, 3, 1];
  for (let total = 1; total <= 37; total++) {
    let k = 0;
    for (const a of scores)
      for (const b of scores)
        for (const c of scores)
          for (const d of scores) if (a >= b && b >= c && c >= d && a + b + c + d === total) k++;
    const want = k > 0 ? { number: k } : `4 darts cannot score ${total}`;
    assert.deepEqual(ways({ rings: scores }, 4, total), want);
  }
  for (const t of turns({
    solver: "target",
    scene: board(zones),
    question: { ask: "ways-to-score" },
    givens: { darts: 3, total: 10 },
    options: numbers(3, 5, 6, 8, 27),
    key: 2,
  }))
    assert.deepEqual(checkTask(t), []);
});

test("ways-to-score is refused where the board or the givens do not fit it", () => {
  const why = (b: object, givens?: unknown) => refused(board(b), { ask: "ways-to-score" }, givens);
  const rings = { rings: [3, 2, 1] };
  assert.deepEqual(why(rings), [
    "givens.darts: ways-to-score needs the number of darts the statement names",
    "givens.total: ways-to-score needs the total the statement names",
  ]);
  assert.deepEqual(why(rings, { darts: 5, total: 10001, x: 1 }), [
    "givens.x: not a member of the givens of ways-to-score",
    "givens.darts: must be from 1 to 4",
    "givens.total: must be from 1 to 10000",
  ]);
  const good = { darts: 2, total: 4 };
  assert.deepEqual(why({ pegs: [{ score: 1 }, { score: 2 }] }, good), [
    "targets[0]: ways-to-score counts darts on rings or zones, not hoops",
  ]);
  assert.deepEqual(why({ rings: [3, { ask: true }, 1], hits: [1] }, good), [
    "targets[0]: a score is asked, and ways-to-score adds every score",
    "targets[0].hits: ways-to-score reads a board with no dart on it",
  ]);
  assert.deepEqual(refused(gallery[2], { ask: "ways-to-score" }, good), [
    "question.board: ways-to-score reads one board of 2; name it",
  ]);
});
