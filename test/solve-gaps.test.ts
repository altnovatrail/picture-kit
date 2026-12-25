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
    "givens.per: must be from 1 to 10000",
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
    "question.ask: must be one of gaps, points, cuts, pieces, gap-worth, reaches",
  ]);
});

test("the solver reads no missing scene", () => {
  assert.equal(gapsSolver.solve(undefined, { ask: "gaps" }, {}).proved, false);
  assert.deepEqual(gapsSolver.questions, [
    "gaps",
    "points",
    "cuts",
    "pieces",
    "gap-worth",
    "reaches",
  ]);
});

const ring = (n: number, more: object = {}) => ({
  kind: "necklace",
  necklaces: [{ beads: Array.from({ length: n }, () => "thing.post"), ...more }],
});
const fence = (count: number, more: object = {}) => ({
  kind: "line",
  style: "fence",
  count,
  ...more,
});
const log = (count: number, more: object = {}) => ({ kind: "line", style: "log", count, ...more });
const why = (scene: unknown, question: unknown, givens?: unknown) => {
  const proof = prove("gaps", scene, question, givens);
  assert.ok(!proof.proved, JSON.stringify(proof));
  assert.deepEqual(proof.candidates, []);
  return proof.why;
};

test("gap-worth shares what some gaps are worth, and takes it for the gaps asked", () => {
  const worth = { ask: "gap-worth" };
  assert.deepEqual(prove("gaps", fence(9), worth, { from: [1, 4], worth: 30, to: [1, 9] }), {
    proved: true,
    answer: { number: 80 },
    reads: ["count"],
  });
  assert.deepEqual(
    prove("gaps", row(4, "thing.lantern"), worth, { from: [1, 4], worth: 24, to: [1, 2] }),
    {
      proved: true,
      answer: { number: 8 },
      reads: ["things[0]", "things[1]", "things[2]", "things[3]"],
    },
  );
  // Round a closed necklace the way goes clockwise, past the top for a second place before the first.
  assert.deepEqual(answer(ring(14), worth, { from: [1, 5], worth: 80, to: [5, 1] }), {
    number: 200,
  });
  assert.deepEqual(answer(ring(12), worth, { from: [1, 12], worth: 110, to: "round" }), {
    number: 120,
  });
  assert.deepEqual(answer(ring(12), worth, { from: [12, 1], worth: 7, to: [11, 2] }), {
    number: 21,
  });
  assert.deepEqual(answer(ring(6, { open: true }), worth, { from: [2, 4], worth: 6, to: [1, 6] }), {
    number: 15,
  });
  // A log's places are its pieces: 4 pieces are 3 cuts, 8 are 7.
  assert.deepEqual(prove("gaps", log(7), worth, { from: [1, 4], worth: 15, to: [1, 8] }), {
    proved: true,
    answer: { number: 35 },
    reads: ["count"],
  });
  assert.equal(
    why(fence(9), worth, { from: [1, 4], worth: 31, to: [1, 9] }),
    "31 shared by 3 gaps is no whole number",
  );
  // A line whose middle is not shown has places up to 100, or up to the last its labels tell.
  const unseen = fence(5, { unseen: 3 });
  assert.deepEqual(prove("gaps", unseen, worth, { from: [3, 7], worth: 8, to: [1, 100] }), {
    proved: true,
    answer: { number: 198 },
    reads: ["count", "unseen"],
  });
  const told = fence(5, { unseen: 3, labels: ["1", "2", "", "", "30"] });
  assert.deepEqual(prove("gaps", told, worth, { from: [1, 3], worth: 10, to: [1, 30] }), {
    proved: true,
    answer: { number: 145 },
    reads: ["count", "unseen", "labels"],
  });
  assert.deepEqual(refused(told, worth, { from: [1, 3], worth: 10, to: [1, 31] }), [
    "givens.to[1]: must be from 1 to 30",
  ]);
  const floors = {
    kind: "line",
    style: "row",
    things: ["1", "2", "3", "4", "5", "6", "7"].map((card) => ({ card })),
  };
  assert.deepEqual(answer(floors, worth, { from: [1, 3], worth: 40, to: [1, 7] }), {
    number: 120,
  });
});

test("reaches finds the place so far along, on a line, a string or a log", () => {
  const reaches = { ask: "reaches" };
  assert.deepEqual(
    prove("gaps", fence(4, { unseen: 2 }), reaches, { from: [1, 4], worth: 30, far: 90 }),
    { proved: true, answer: { number: 10 }, reads: ["count", "unseen"] },
  );
  assert.deepEqual(answer(fence(10), reaches, { from: [1, 4], worth: 30, far: 90 }), {
    number: 10,
  });
  assert.deepEqual(answer(fence(10), reaches, { from: [3, 5], worth: 8, far: 12 }), { number: 6 });
  assert.deepEqual(answer(ring(8, { open: true }), reaches, { from: [1, 2], worth: 5, far: 35 }), {
    number: 8,
  });
  assert.deepEqual(answer(log(6), reaches, { from: [1, 4], worth: 15, far: 30 }), { number: 7 });
  assert.equal(
    why(fence(9), reaches, { from: [1, 4], worth: 30, far: 90 }),
    "the places end at 9, and 90 on would be place 10",
  );
  assert.equal(
    why(log(5), reaches, { from: [1, 4], worth: 15, far: 30 }),
    "the places end at 6, and 30 on would be place 7",
  );
  assert.match(
    why(fence(4, { unseen: 2 }), reaches, { from: [1, 2], worth: 1, far: 10000 }),
    /the places end at 10000/,
  );
  assert.equal(
    why(fence(9), reaches, { from: [1, 4], worth: 30, far: 25 }),
    "25 is no whole number of gaps of 10",
  );
  assert.equal(
    why(fence(9), reaches, { from: [1, 4], worth: 10, far: 20 }),
    "10 shared by 3 gaps is no whole number",
  );
  assert.deepEqual(refused(ring(8), reaches, { from: [1, 2], worth: 5, far: 35 }), [
    "necklaces[0]: reaches reads a line, a string or a log; a closed necklace comes round again",
  ]);
  assert.deepEqual(refused(log(6), reaches, { from: [2, 4], worth: 10, far: 10001 }), [
    "givens.far: must be from 1 to 10000",
    "givens.from: on a log reaches counts its pieces, so from begins at 1",
  ]);
});

test("gap-worth and reaches agree with walking the gaps one by one, on every line and ring up to 8", () => {
  for (let n = 3; n <= 8; n++)
    for (const closed of [false, true]) {
      const scene = closed ? ring(n) : fence(n);
      const walk = (a: number, b: number) => {
        let k = 0;
        for (let at = a; at !== b; at = (at % n) + 1) k++;
        return k;
      };
      for (let a = 1; a <= n; a++)
        for (let b = 1; b <= n; b++) {
          if (a === b || (!closed && a > b)) continue;
          const from = [a, b];
          const worth = 6 * walk(a, b);
          for (let to = 1; to <= n; to++) {
            if (to === a || (!closed && to < a)) continue;
            const far = 6 * walk(a, to);
            assert.deepEqual(answer(scene, { ask: "gap-worth" }, { from, worth, to: [a, to] }), {
              number: far,
            });
            if (!closed)
              assert.deepEqual(answer(scene, { ask: "reaches" }, { from, worth, far }), {
                number: to,
              });
          }
        }
    }
});

test("gap-worth is refused where the places, the labels or the scene do not fit", () => {
  const worth = { ask: "gap-worth" };
  const good = { from: [1, 4], worth: 30, to: [1, 5] };
  const cases: [unknown, unknown, string[]][] = [
    [
      fence(6),
      undefined,
      [
        "givens.worth: must be a whole number",
        "givens.from: must be two places, as [1, 5]",
        "givens.to: must be two places, as [1, 5]",
      ],
    ],
    [
      fence(6),
      { ...good, worth: 10001, per: 2 },
      [
        "givens.per: not a member of the givens of gap-worth",
        "givens.worth: must be from 1 to 10000",
      ],
    ],
    [fence(6), { ...good, to: [1, 7] }, ["givens.to[1]: must be from 1 to 6"]],
    [fence(6), { ...good, from: [2, 2] }, ["givens.from: names place 2 twice"]],
    [
      fence(6),
      { ...good, to: [5, 1] },
      ["givens.to: the smaller place comes first; only a closed necklace goes past the top"],
    ],
    [
      fence(6),
      { ...good, to: "round" },
      ['givens.to: "round" is every gap of a closed necklace; name two places'],
    ],
    [
      ring(6, { open: true }),
      { ...good, to: "round" },
      ['givens.to: "round" is every gap of a closed necklace; name two places'],
    ],
    [
      log(6),
      { ...good, to: "round" },
      ['givens.to: "round" is every gap of a closed necklace; name two places'],
    ],
    [log(3), good, ["givens.to[1]: must be from 1 to 4"]],
    [
      fence(6, { labels: ["", "2", "", "7", "", ""] }),
      good,
      ["labels[3]: shows 7, and it stands at place 4"],
    ],
    [
      { kind: "line", style: "row", things: ["3", "4", "5", "6", "7"].map((card) => ({ card })) },
      good,
      [0, 1, 2, 3, 4].map(
        (i) => `things[${i}].card: shows ${i + 3}, and it stands at place ${i + 1}`,
      ),
    ],
    [
      ring(6, { beads: [{ ball: "red", label: "2" }, ...Array(5).fill("thing.post")] }),
      good,
      // A bead takes no label: the kind refuses it before the solver reads it.
      [],
    ],
    [
      fence(5, { unseen: 3, labels: ["", "", "", "20", "22"] }),
      good,
      ["labels[4]: 22 is no place counted on past the middle not shown"],
    ],
    [
      fence(5, { unseen: 3, labels: ["", "", "", "", "5"] }),
      { ...good, to: [1, 2] },
      ["labels[4]: 5 is no place counted on past the middle not shown"],
    ],
    [
      fence(5, { gaps: ["2 m", "", "", ""], total: "8 m" }),
      good,
      [
        "gaps: gap-worth is told what gaps are worth by givens.worth; leave gaps out",
        "total: gap-worth is told what gaps are worth by givens.worth; leave total out",
      ],
    ],
    [
      fence(5, { lengths: [1, 2, 1, 1] }),
      good,
      ["lengths: gap-worth reads gaps that are all the same; leave lengths out"],
    ],
    [
      { kind: "line", style: "stairs", count: 6 },
      good,
      ["style: gap-worth reads a fence, a row, a strip or a log, not a stairs"],
    ],
    [
      { kind: "line", style: "numbers", count: 6 },
      good,
      ["style: gap-worth reads a fence, a row, a strip or a log, not a numbers"],
    ],
    [
      { kind: "necklace", necklaces: [ring(6).necklaces[0], ring(6).necklaces[0]] },
      good,
      ["necklaces: gap-worth reads one, and there are 2"],
    ],
  ];
  for (const [scene, givens, problems] of cases) {
    const got = refused(scene, worth, givens);
    if (problems.length > 0) assert.deepEqual(got, problems);
  }
  // A label past the middle that is not the last one's still tells the last place.
  const nineteen = fence(5, { unseen: 3, labels: ["", "", "", "18", ""] });
  assert.deepEqual(refused(nineteen, worth, { ...good, to: [1, 20] }), [
    "givens.to[1]: must be from 1 to 19",
  ]);
  const card = {
    kind: "necklace",
    necklaces: [{ beads: [{ card: "4" }, ...Array(5).fill("thing.post")] }],
  };
  assert.deepEqual(refused(card, worth, good), [
    "necklaces[0].beads[0].card: shows 4, and it stands at place 1",
  ]);
  const ball = {
    kind: "line",
    style: "row",
    things: [...Array(5).fill("thing.post"), { ball: "red", label: "9" }],
  };
  assert.deepEqual(refused(ball, worth, good), [
    "things[5].label: shows 9, and it stands at place 6",
  ]);
  assert.deepEqual(gapsSolver.check(worth, good, undefined), [
    "scene: gap-worth reads a line, a necklace or a log, and the task has none",
  ]);
});

test("a gap stands for up to 10000, and the tasks of a gap's worth prove their keys", () => {
  assert.deepEqual(answer(ring(12), { ask: "gaps" }, { per: 30 }), { number: 360 });
  assert.deepEqual(answer(log(4), { ask: "cuts" }, { per: 100 }), { number: 400 });
  assert.deepEqual(answer(fence(5, { gaps: ["2500 m", "", "", ""] }), { ask: "gaps" }), {
    number: 10000,
  });
  const long = fence(5, { unseen: 3, labels: ["1", "2", "", "", "501"] });
  assert.deepEqual(answer(long, { ask: "gaps" }, { per: 20 }), { number: 10000 });
  assert.deepEqual(answer(fence(5, { unseen: 3 }), { ask: "points" }, { gaps: 400 }), {
    number: 401,
  });
  const tasks = [
    {
      scene: row(8, "nature.tree"),
      question: { ask: "gap-worth" },
      givens: { from: [1, 5], worth: 40, to: [1, 8] },
      options: numbers(10, 60, 64, 70, 80),
      key: 3,
    },
    {
      scene: ring(14),
      question: { ask: "gap-worth" },
      givens: { from: [1, 5], worth: 80, to: [5, 1] },
      options: numbers(80, 160, 180, 200, 280),
      key: 3,
    },
  ];
  for (const task of tasks)
    for (const turn of turns({ solver: "gaps", ...task })) assert.deepEqual(checkTask(turn), []);
});

const firs = (n: number, more: object = {}) => row(n, "nature.fir", more);
const track = {
  kind: "line",
  style: "numbers",
  count: 13,
  start: 0,
  by: 10,
  marks: [
    { at: 0, thing: "thing.flag" },
    { at: 20, thing: "thing.flag" },
  ],
};

test("equal rows: one row's points or gaps, as many times as there are rows", () => {
  assert.deepEqual(answer(track, { ask: "points" }, { to: 120, rows: 2 }), { number: 14 });
  assert.deepEqual(answer(firs(7), { ask: "gaps" }, { per: 3, rows: 2 }), { number: 36 });
  assert.deepEqual(answer(firs(7), { ask: "points" }, { rows: 10 }), { number: 70 });
  const long = firs(5, { unseen: 3 });
  assert.deepEqual(answer(long, { ask: "points" }, { gaps: 20, rows: 3 }), { number: 63 });
  assert.deepEqual(answer(long, { ask: "gaps" }, { points: 21, rows: 3 }), { number: 60 });
});

test("gap-worth of equal rows, told by the points of all rows together", () => {
  const ask = { ask: "gap-worth" };
  const road = firs(10, { unseen: 9 });
  const told = { rows: 2, points: 42, from: "row", worth: 1000, to: [3, 8] };
  const proof = prove("gaps", road, ask, told);
  assert.deepEqual(proof.proved && proof.answer, { number: 250 });
  assert.ok(proof.reads.includes("unseen"));
  assert.deepEqual(
    answer(firs(7), ask, { rows: 2, points: 14, from: [1, 2], worth: 20, to: "row" }),
    { number: 120 },
  );
  assert.deepEqual(
    answer(road, ask, { rows: 2, points: 42, from: [1, 21], worth: 1000, to: [3, 8] }),
    { number: 250 },
  );
  // The last label tells the place that the points of a row do.
  const numbered = {
    kind: "line",
    style: "fence",
    count: 4,
    unseen: 2,
    labels: ["1", "", "", "11"],
  };
  assert.deepEqual(
    answer(numbered, ask, { rows: 3, points: 33, from: "row", worth: 50, to: [1, 5] }),
    { number: 20 },
  );
  // As many posts as walking the row, one by one, gives.
  for (let rows = 2; rows <= 10; rows++)
    for (let n = 2; n <= 8; n++)
      for (let to = 2; to <= n; to++) {
        let walked = 0;
        for (let place = 1; place < to; place++) walked += 7;
        const g = { rows, points: rows * n, from: "row", worth: 7 * (n - 1), to: [1, to] };
        assert.deepEqual(answer(firs(n), ask, g), { number: walked });
      }
});

test("logs sawn alike: the cuts of all of them, and the time they take", () => {
  assert.deepEqual(answer(log(3), { ask: "cuts" }, { logs: 3, pieces: 12, per: 4 }), {
    number: 36,
  });
  assert.deepEqual(answer(log(3), { ask: "cuts" }, { logs: 3 }), { number: 9 });
  assert.deepEqual(answer(log(12), { ask: "cuts" }, { logs: 10, pieces: 130 }), { number: 120 });
  assert.deepEqual(
    answer(log(3), { ask: "gap-worth" }, { from: [1, 4], worth: 18, to: [1, 3], logs: 5 }),
    { number: 60 },
  );
});

test("rows and logs are refused where the scene or the points do not fit", () => {
  const ask = { ask: "gap-worth" };
  const road = firs(10, { unseen: 9 });
  const whole = { rows: 2, points: 42, from: "row", worth: 1000, to: [3, 8] };
  const cases: [unknown, unknown, unknown, string[]][] = [
    [firs(7), { ask: "gaps" }, { rows: 1 }, ["givens.rows: must be from 2 to 10"]],
    [firs(7), { ask: "gaps" }, { rows: 11 }, ["givens.rows: must be from 2 to 10"]],
    [
      necklaces[11],
      { ask: "gaps" },
      { rows: 2 },
      ["givens.rows: a row is a line of points; leave rows out"],
    ],
    [
      firs(7, { total: "?" }),
      { ask: "gaps" },
      { per: 3, rows: 2 },
      ["total: is the length of one row, and with rows the question asks all; leave it out"],
    ],
    [
      firs(7),
      { ask: "points", between: [1, 4] },
      { rows: 2 },
      ["givens.rows: points between two places are of one row; leave rows out"],
    ],
    [log(3), { ask: "pieces" }, { logs: 2 }, ["givens.logs: not a member of the givens of pieces"]],
    [
      log(3),
      { ask: "cuts" },
      { logs: 3, pieces: 11 },
      ["givens.pieces: 11, and the 3 logs' 3 cut lines each make 12"],
    ],
    [
      log(3),
      { ask: "cuts" },
      { logs: 3, pieces: 131 },
      [
        "givens.pieces: must be from 2 to 130",
        "givens.pieces: 131, and the 3 logs' 3 cut lines each make 12",
      ],
    ],
    [log(3), { ask: "cuts" }, { rows: 2 }, ["givens.rows: not a member of the givens of cuts"]],
    [
      road,
      ask,
      { ...whole, points: 43 },
      ["givens.points: 2 equal rows do not share 43 points evenly"],
    ],
    [
      firs(7),
      ask,
      { ...whole, rows: 4, points: 4 },
      ["givens.points: 4 leave a row 1 point; a row has 2 at least"],
    ],
    [
      firs(7),
      ask,
      { ...whole, points: 16 },
      ["givens.points: 16 make rows of 8, and the line shown whole has 7"],
    ],
    [
      road,
      ask,
      { ...whole, points: 20 },
      ["givens.points: 20 make rows of 10; the line draws 10, and its middle not shown holds more"],
    ],
    [
      { kind: "line", style: "fence", count: 4, unseen: 2, labels: ["1", "", "", "11"] },
      ask,
      { ...whole, points: 24 },
      ["givens.points: make rows of 12, and the label past the middle tells 11"],
    ],
    [road, ask, { ...whole, to: [3, 22] }, ["givens.to[1]: must be from 1 to 21"]],
    [
      road,
      ask,
      { ...whole, to: "row" },
      ['givens.to: is "row", as from is; one of them is, at most'],
    ],
    [
      road,
      ask,
      { ...whole, points: undefined },
      ["givens.points: tell the points of all 2 rows together"],
    ],
    [
      road,
      ask,
      { ...whole, rows: undefined },
      ["givens.points: are the points of all rows together; give rows, or leave points out"],
    ],
    [
      road,
      ask,
      { from: "row", worth: 1000, to: [3, 8] },
      ["givens.from: must be two places, as [1, 5]"],
    ],
    [road, ask, { ...whole, rows: 1 }, ["givens.rows: must be from 2 to 10"]],
    [log(3), ask, { ...whole }, ["givens.rows: a row is a line of points; leave rows out"]],
    [necklaces[11], ask, { ...whole }, ["givens.rows: a row is a line of points; leave rows out"]],
    [
      firs(7),
      ask,
      { from: [1, 2], worth: 5, to: [1, 3], logs: 2 },
      ["givens.logs: only a log is sawn; leave logs out"],
    ],
    [
      log(3),
      ask,
      { ...whole, logs: 2 },
      ["givens.rows: a row is a line of points; leave rows out"],
    ],
    [
      firs(7),
      { ask: "reaches" },
      { from: [1, 2], worth: 5, far: 10, rows: 2 },
      ["givens.rows: not a member of the givens of reaches"],
    ],
  ];
  for (const [scene, question, givens, problems] of cases)
    assert.deepEqual(refused(scene, question, givens), problems, JSON.stringify(givens));
});
