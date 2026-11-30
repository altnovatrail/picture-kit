import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { gapsSolver } from "../src/solve/gaps.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { examples, turns } from "./uses.ts";

const lines = examples("line");
const necklaces = examples("necklace");
const answer = (scene: unknown, question: unknown, givens?: unknown) => {
  const proof = prove("gaps", scene, question, givens);
  assert.ok(proof.proved, JSON.stringify(question));
  return proof.answer;
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("gaps", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const row = (n: number, thing: string, more: object = {}) => ({
  kind: "line",
  style: "row",
  things: Array.from({ length: n }, () => thing),
  ...more,
});

test("gaps: one fewer than the points of a line, as many as the beads of a closed necklace", () => {
  assert.deepEqual(prove("gaps", lines[0], { ask: "gaps" }), {
    proved: true,
    answer: { number: 5 },
    reads: ["count", "gaps", "total"],
  });
  assert.deepEqual(answer(lines[2], { ask: "gaps" }), { number: 12 });
  assert.deepEqual(answer(lines[11], { ask: "gaps" }), { number: 8 });
  assert.deepEqual(answer(lines[11], { ask: "gaps" }, { per: 2 }), { number: 8 });
  assert.deepEqual(answer(necklaces[11], { ask: "gaps" }), { number: 6 });
  assert.deepEqual(answer(necklaces[12], { ask: "gaps" }), { number: 4 });
  assert.deepEqual(answer(necklaces[12], { ask: "gaps" }, { per: 3 }), { number: 12 });
});

test("gaps of a line whose middle is not shown: the points the statement tells, or the last label", () => {
  assert.deepEqual(prove("gaps", lines[21], { ask: "gaps" }), {
    proved: true,
    answer: { number: 9 },
    reads: ["count", "unseen", "labels"],
  });
  assert.deepEqual(answer(lines[21], { ask: "gaps" }, { points: 10, per: 2 }), { number: 18 });
  const trees = prove("gaps", lines[22], { ask: "gaps" }, { points: 9 });
  assert.deepEqual(trees.proved && trees.answer, { number: 16 });
  assert.deepEqual(trees.reads, [
    "things[0]",
    "things[1]",
    "things[2]",
    "things[3]",
    "things[4]",
    "unseen",
    "gaps",
    "total",
  ]);
});

test("points: on a number line from its first two points, between two places, or every one", () => {
  const flags = {
    kind: "line",
    style: "numbers",
    count: 11,
    start: 0,
    by: 1,
    marks: [
      { at: 0, thing: "thing.flag" },
      { at: 2, thing: "thing.flag" },
    ],
  };
  assert.deepEqual(prove("gaps", flags, { ask: "points" }, { to: 10 }), {
    proved: true,
    answer: { number: 6 },
    reads: ["count", "marks[0]", "marks[1]"],
  });
  const odd = prove("gaps", flags, { ask: "points" }, { to: 9 });
  assert.equal(odd.proved, false);
  assert.match(!odd.proved ? odd.why : "", /from 0 to 9 is no whole number of steps of 2/);
  assert.deepEqual(answer(lines[16], { ask: "points", between: [2, 5] }), { number: 2 });
  assert.ok(prove("gaps", lines[16], { ask: "points", between: [1, 7] }).reads.includes("labels"));
  assert.deepEqual(answer(row(7, "nature.tree"), { ask: "points", between: [3, 7] }), {
    number: 3,
  });
  assert.deepEqual(answer(lines[0], { ask: "points" }), { number: 6 });
  assert.deepEqual(answer(lines[2], { ask: "points" }), { number: 7 });
  const unseen = prove("gaps", lines[22], { ask: "points" }, { gaps: 8 });
  assert.deepEqual(unseen.proved && unseen.answer, { number: 9 });
  assert.ok(unseen.reads.includes("unseen"));
});

test("cuts and pieces of a log: one piece more than its cut lines", () => {
  assert.deepEqual(prove("gaps", lines[4], { ask: "pieces" }), {
    proved: true,
    answer: { number: 4 },
    reads: ["count", "gaps"],
  });
  assert.deepEqual(answer(lines[4], { ask: "pieces" }, { cuts: 3 }), { number: 4 });
  assert.deepEqual(prove("gaps", lines[5], { ask: "cuts" }).reads, ["count"]);
  const log = { kind: "line", style: "log", count: 4 };
  assert.deepEqual(answer(log, { ask: "cuts" }, { pieces: 5, per: 3 }), { number: 12 });
  assert.deepEqual(prove("gaps", log, { ask: "pieces" }).reads, ["count"]);
});

test("the topic's examples prove their keys under every order of the options", () => {
  const tasks = [
    {
      scene: row(4, "animal.duck", { gaps: ["2 m", "", ""] }),
      question: { ask: "gaps" },
      options: numbers(2, 3, 4, 6, 8),
      key: 3,
    },
    {
      scene: { kind: "line", style: "log", count: 5 },
      question: { ask: "cuts" },
      givens: { pieces: 6 },
      options: numbers(4, 5, 6, 7, 12),
      key: 1,
    },
    {
      scene: row(5, "nature.tree"),
      question: { ask: "gaps" },
      givens: { per: 2 },
      options: numbers(5, 7, 8, 10, 12),
      key: 2,
    },
    {
      scene: {
        kind: "line",
        style: "numbers",
        count: 11,
        start: 0,
        by: 1,
        marks: [
          { at: 0, thing: "thing.flag" },
          { at: 2, thing: "thing.flag" },
        ],
      },
      question: { ask: "points" },
      givens: { to: 10 },
      options: numbers(4, 5, 6, 10, 11),
      key: 2,
    },
    {
      scene: {
        kind: "necklace",
        necklaces: [
          { beads: Array.from({ length: 6 }, () => "nature.wood") },
          { open: true, beads: Array.from({ length: 6 }, () => "nature.wood") },
        ],
      },
      question: { ask: "gaps" },
      options: numbers(5, 6, 10, 11, 12),
      key: 3,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "gaps", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
});

test("a fact the question does not read refuses the task: the picture distracts", () => {
  const task = {
    solver: "gaps",
    scene: lines[13],
    question: { ask: "points" },
    options: numbers(4, 3, 5, 6, 2),
    key: 0,
  };
  assert.deepEqual(checkTask(task), [
    "scene: labels is a fact the solver did not read; the task does not need it",
    "scene: gaps is a fact the solver did not read; the task does not need it",
    "scene: lengths is a fact the solver did not read; the task does not need it",
  ]);
  assert.deepEqual(gapsSolver.facts(necklaces[5] as never).slice(6, 9), [
    "necklaces[0].beads[6]",
    "necklaces[0].cut",
    "necklaces[1].beads[0]",
  ]);
  assert.deepEqual(gapsSolver.facts(lines[6] as never), [
    "count",
    "jumps[0]",
    "jumps[1]",
    "jumps[2]",
    "marks[0]",
  ]);
});

test("a question the scene cannot answer is refused with its path", () => {
  assert.deepEqual(refused(lines[4], { ask: "gaps" }, { per: 0, ticks: 2 }), [
    "givens.ticks: not a member of the givens of gaps",
    "givens.per: must be from 1 to 20",
    "style: gaps reads a fence, a row or a strip; a log is read by cuts and pieces",
  ]);
  assert.deepEqual(refused(lines[9], { ask: "gaps" }, 3), [
    "givens: must be an object",
    "style: gaps reads a fence, a row or a strip; a stairs is read by points",
  ]);
  assert.deepEqual(refused(lines[1], { ask: "gaps" }, { per: 1 }), [
    "lengths: gaps counts gaps that are all the same; leave lengths out",
    "gaps: the labelled gaps differ; gaps counts gaps that are all the same",
    "givens.per: 1, and the picture labels a gap 2",
  ]);
  assert.deepEqual(refused(lines[3], { ask: "gaps" }), [
    "lengths: gaps counts gaps that are all the same; leave lengths out",
    'gaps[2]: "?" is no amount a gap stands for, as "2 m"',
    "gaps: the labelled gaps differ; gaps counts gaps that are all the same",
    'total: shows the whole length the question asks; write "?" or leave it out',
  ]);
  assert.deepEqual(refused(lines[0], { ask: "gaps" }, { per: 2, points: 6 }), [
    "givens.per: 2, and the picture labels a gap 1",
    "givens.points: the line shows every point; leave points out",
  ]);
  assert.deepEqual(refused(lines[22], { ask: "gaps" }), [
    "givens.points: the line's middle is not shown, so the statement tells how many points it has",
  ]);
  assert.deepEqual(refused(lines[22], { ask: "gaps" }, { points: 5 }), [
    "givens.points: must be more than the 5 drawn, for the middle not shown holds more",
  ]);
  assert.deepEqual(refused(lines[21], { ask: "gaps" }, { points: 12 }), [
    "givens.points: 12, and the label of the last point says 10",
  ]);
  assert.deepEqual(refused(necklaces[11], { ask: "gaps" }, { points: 6 }), [
    "givens.points: a necklace shows every bead; leave points out",
  ]);
  assert.deepEqual(refused(necklaces[11], { ask: "points" }), [
    "scene.kind: points reads a line: a number line, a fence, a row or a strip",
  ]);
  assert.deepEqual(refused(lines[9], { ask: "points" }), [
    "style: points reads a number line, a fence, a row or a strip, not a stairs",
  ]);
  assert.deepEqual(refused(lines[6], { ask: "points", between: [1, 2] }, { gaps: 2 }), [
    "question.between: a number line's points are counted up to givens.to",
    "givens.gaps: a number line takes to, not gaps",
    "marks: points reads the first two points of a number line, two marks",
  ]);
  const marks = (a: object, b: object, more: object = {}) => ({
    kind: "line",
    style: "numbers",
    count: 11,
    marks: [a, b],
    ...more,
  });
  assert.deepEqual(
    refused(marks({ at: 4, thing: "thing.flag" }, { at: 2, thing: "nature.tree" }), {
      ask: "points",
    }),
    [
      "marks[1].thing: the two first points are marks of one thing",
      "marks[1].at: the second point stands further along than the first",
      "givens.to: the statement tells where the last point stands",
    ],
  );
  const two = marks({ at: 0, thing: "thing.flag" }, { at: 4, thing: "thing.flag" });
  assert.deepEqual(refused(two, { ask: "points" }, { to: 12 }), [
    "givens.to: 12 is not on the line",
  ]);
  assert.deepEqual(refused(two, { ask: "points" }, { to: 3 }), [
    "givens.to: the last point stands past the second, at 4",
  ]);
  assert.deepEqual(refused(lines[0], { ask: "points", between: [5, 2] }, { to: 3, gaps: 1 }), [
    "givens.to: only a number line takes to",
    "question.between: must be two places from 1 to 6, the first to the left, as [3, 8]",
    "givens.gaps: points between two places reads the places, not gaps",
  ]);
  assert.deepEqual(refused(lines[22], { ask: "points", between: [1, 2] }), [
    "unseen: points between two places counts them, so the line shows its middle",
  ]);
  assert.deepEqual(refused(lines[0], { ask: "points" }, { gaps: 5 }), [
    "givens.gaps: the line shows every point; leave gaps out",
  ]);
  assert.deepEqual(refused(lines[22], { ask: "points" }), [
    "givens.gaps: the line's middle is not shown, so the statement tells how many gaps it has",
  ]);
  assert.deepEqual(refused(lines[22], { ask: "points" }, { gaps: 4 }), [
    "givens.gaps: must be at least 5, for the middle not shown holds more",
  ]);
  assert.deepEqual(refused(lines[0], { ask: "cuts" }), ["style: cuts reads a log, style log"]);
  assert.deepEqual(refused(necklaces[11], { ask: "pieces" }), [
    "style: pieces reads a log, style log",
  ]);
  assert.deepEqual(refused(lines[4], { ask: "cuts" }, { pieces: 3 }), [
    "givens.pieces: 3, and the log's 3 cut lines make 4",
  ]);
  assert.deepEqual(refused(lines[4], { ask: "pieces" }, { cuts: 4 }), [
    "givens.cuts: 4, and the log has 3 cut lines",
  ]);
  assert.deepEqual(refused(lines[4], { ask: "posts" }), [
    "question.ask: must be one of gaps, points, cuts, pieces",
  ]);
});

test("the solver reads no missing scene", () => {
  assert.equal(gapsSolver.solve(undefined, { ask: "gaps" }, {}).proved, false);
  assert.deepEqual(gapsSolver.questions, ["gaps", "points", "cuts", "pieces"]);
});
