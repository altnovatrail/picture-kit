import assert from "node:assert/strict";
import { test } from "node:test";
import {
  add,
  cmp,
  div,
  mul,
  type Q,
  q,
  same,
  sub,
  write,
  zero,
} from "../src/kinds/motion-parts.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { leastTime } from "../src/solve/work-jobs.ts";
import { turns } from "./uses.ts";

const answer = (question: unknown, givens?: unknown, scene?: unknown) => {
  const proof = prove("work", scene, question, givens);
  return proof.proved && "number" in proof.answer ? proof.answer.number : proof;
};
const why = (question: unknown, givens?: unknown, scene?: unknown) => {
  const proof = prove("work", scene, question, givens);
  assert.ok(!proof.proved);
  return proof.why;
};
const refuse = (question: unknown, givens?: unknown, scene?: unknown) => {
  try {
    prove("work", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};

const store = (want: string, more: object = {}) => ({ ask: "store", want, ...more });
const stories = (...all: [number, number][]) => ({
  stories: all.map(([by, time]) => ({ by, time })),
});

test("a store that grows is told by two stories", () => {
  const grass = stories([5, 8], [8, 4]);
  assert.equal(answer(store("for-ever"), grass), 2);
  assert.equal(answer(store("growth"), grass), 2);
  assert.equal(answer(store("start"), grass), 24);
  assert.equal(answer(store("time", { by: 8 }), stories([4, 15], [6, 5])), 3);
  assert.equal(answer(store("start"), stories([4, 24], [6, 12])), 48);
  assert.equal(answer(store("by", { time: 20 }), stories([10, 12], [17, 5])), 8);
  const later = { by: 2, later: { after: 5, more: 12 } };
  assert.equal(answer(store("time", later), stories([6, 20], [9, 8])), 10);
  // The grass dries up: 10 portions less each day.
  const dry = stories([20, 5], [15, 6]);
  assert.equal(answer(store("time", { by: 5 }), dry), 10);
  assert.equal(answer(store("growth"), dry), -10);
  // A growth of 7/2: three stay for ever, and the growth itself is no whole number.
  const half = stories([5, 6], [8, 2]);
  assert.equal(answer(store("for-ever"), half), 3);
  assert.equal(why(store("growth"), half), "the growth comes to 3.5, which is not whole");
});

test("a store whose stories or whose end cannot be proves nothing", () => {
  const grass = stories([5, 8], [8, 4]);
  assert.equal(why(store("time", { by: 2 }), grass), "the store never runs out with 2 eaters");
  assert.equal(
    why(store("time", { by: 1, later: { after: 3, more: 1 } }), grass),
    "the store never runs out with 2 eaters",
  );
  assert.equal(
    why(store("time", { by: 14, later: { after: 2, more: 1 } }), grass),
    "the store is gone after 2, and more come only after 2",
  );
  assert.equal(why(store("time", { by: 9 }), grass), "the time comes to 24/7, which is not whole");
  assert.equal(
    why(store("start"), stories([5, 8], [4, 4])),
    "more eaters do not empty the store sooner, so it held nothing at first",
  );
  const dry = stories([20, 5], [15, 6]);
  assert.equal(why(store("for-ever"), dry), "the store runs out even with one eater");
  assert.equal(
    why(store("by", { time: 15 }), dry),
    "the store is gone before 15 with no eater at all",
  );
});

test("a store answers as it is used up unit by unit", () => {
  let proved = 0;
  for (let growth = -3; growth <= 4; growth++)
    for (const start of [24, 60])
      for (const [a, b] of [
        [6, 8],
        [7, 9],
        [5, 10],
      ] as const) {
        /** gone steps through the time in twelfths, as the store is whole at the end of a story. */
        const gone = (by: number, later = { after: 0, more: 0 }) => {
          let left = start * 12;
          for (let t = 0; t < 12 * 200; t++) {
            left += growth - by - (t >= 12 * later.after ? later.more : 0);
            if (left <= 0) return left === 0 ? (t + 1) / 12 : undefined;
          }
          return undefined;
        };
        const [s, t] = [gone(a), gone(b)];
        if (!Number.isInteger(s) || !Number.isInteger(t)) continue;
        const told = stories([a, s!], [b, t!]);
        assert.equal(answer(store("start"), told), start);
        assert.equal(answer(store("growth"), told), growth);
        for (let by = 1; by <= 12; by++) {
          if (by === a || by === b) continue;
          const time = gone(by);
          const got = answer(store("time", { by }), told);
          assert.equal(
            typeof got === "number" ? got : undefined,
            Number.isInteger(time) ? time : undefined,
          );
          if (Number.isInteger(time)) {
            assert.equal(answer(store("by", { time }), told), by);
            proved++;
          }
          const later = { after: 2, more: 5 };
          const then = gone(by, later);
          const both = answer(store("time", { by, later }), told);
          assert.equal(
            typeof both === "number" ? both : undefined,
            Number.isInteger(then) && then! > 2 ? then : undefined,
          );
        }
      }
  assert.ok(proved > 20, `${proved}`);
});

test("a store told or asked otherwise is refused", () => {
  const grass = stories([5, 8], [8, 4]);
  const cases: [unknown, unknown, string][] = [
    [
      store("start"),
      stories([5, 8], [5, 4]),
      "givens.stories[1].by: is that of the first story; the two differ in both",
    ],
    [
      store("start"),
      stories([5, 8], [6, 8]),
      "givens.stories[1].time: is that of the first story; the two differ in both",
    ],
    [store("start"), stories([5, 8]), "givens.stories: must hold at least 2"],
    [
      store("start"),
      { stories: [3, { by: 5, time: 0 }] },
      'givens.stories[0]: must be a story, as {"by": 5, "time": 8}',
    ],
    [
      store("start"),
      { stories: [{ by: 5, time: 0 }, 3] },
      "givens.stories[0].time: must be from 1 to 1000",
    ],
    [
      store("start"),
      undefined,
      'givens: must hold two stories, as {"stories": [{"by": 5, "time": 8}, …]}',
    ],
    [store("grass"), grass, "question.want: must be one of for-ever, growth, start, time, by"],
    [store("start", { by: 4 }), grass, "question.by: not a member of a store asked start"],
    [store("time"), grass, "question.by: must be a whole number"],
    [store("time", { by: 5 }), grass, "question.by: a story tells it already; ask another"],
    [store("by", { time: 4 }), grass, "question.time: a story tells it already; ask another"],
    [
      store("time", { by: 5, later: 3 }),
      grass,
      'question.later: must tell who comes, as {"after": 5, "more": 12}',
    ],
    [
      store("time", { by: 5, later: { after: 0, more: 2 } }),
      grass,
      "question.later.after: must be from 1 to 1000",
    ],
  ];
  for (const [question, givens, want] of cases) {
    const problems = refuse(question, givens);
    assert.ok(problems.includes(want), `${want}\n${problems.join("\n")}`);
  }
  assert.deepEqual(refuse(store("start"), grass, { kind: "grid", cells: [["1"]] }), [
    "scene: store reads its stories from the givens; the task has no scene",
  ]);
});

const share = { ask: "share-jobs" };
const table = (times: number[][], more: object = {}) => ({
  kind: "grid",
  rowLabels: ["Nia", "Tom", "Ben"].slice(0, times.length),
  colLabels: ["A", "B", "C", "D"].slice(0, times[0]!.length),
  cells: times.map((row) => row.map(String)),
  ...more,
});

test("the least time of jobs that are cut anywhere, from a table or from the givens", () => {
  const cases: [number[][], number][] = [
    [
      [
        [10, 4],
        [15, 5],
      ],
      8,
    ],
    [
      [
        [6, 8],
        [12, 3],
      ],
      5,
    ],
    [
      [
        [20, 12],
        [30, 10],
      ],
      16,
    ],
    [
      [
        [4, 10],
        [10, 24],
        [18, 30],
      ],
      8,
    ],
    [
      [
        [4, 3, 10],
        [12, 4, 15],
      ],
      10,
    ],
    [
      [
        [10, 10],
        [12, 12],
        [15, 15],
      ],
      8,
    ],
    // One job for two, each with half of its time.
    [[[6], [3]], 2],
  ];
  for (const [times, want] of cases) {
    assert.equal(answer(share, { times }), want);
    const proof = prove("work", table(times), share);
    assert.deepEqual(proof, { proved: true, answer: { number: want }, reads: ["cells"] });
  }
  assert.equal(
    why(share, {
      times: [
        [10, 4],
        [15, 6],
      ],
    }),
    "the least time comes to 8.4, which is not whole",
  );
  for (const turned of turns({
    solver: "work",
    scene: table([
      [10, 4],
      [15, 5],
    ]),
    question: share,
    options: [3, 6, 8, 10, 14].map((number) => ({ number })),
    key: 2,
  }))
    assert.deepEqual(checkTask(turned), []);
});

/**
 * leastPlan is the least time by the plans themselves: how long each one is at each job, every job
 * done and nobody at work longer than the whole time. The best plan is one of those in which as
 * many of the unknowns are above 0 as there are conditions, and all of these are tried.
 */
function leastPlan(times: number[][]): Q {
  const [m, n] = [times.length, times[0]!.length];
  // The unknowns: a time of each at each job, a rest for each, and the whole time, last.
  const columns: Q[][] = [];
  const unit = (at: number, v: Q) => Array.from({ length: n + m }, (_, i) => (i === at ? v : zero));
  times.forEach((row, i) => {
    row.forEach((t, j) => {
      columns.push(unit(j, q(1, t)).map((v, k) => (k === n + i ? q(1) : v)));
    });
  });
  for (let i = 0; i < m; i++) columns.push(unit(n + i, q(1)));
  const whole = Array.from({ length: n + m }, (_, i) => (i < n ? zero : q(-1)));
  const right = Array.from({ length: n + m }, (_, i) => (i < n ? q(1) : zero));
  let best: Q | undefined;
  const tryWith = (chosen: number[]) => {
    const used = [...chosen.map((c) => columns[c]!), whole];
    const rows = right.map((r, i) => [...used.map((c) => c[i]!), r]);
    for (let c = 0; c < used.length; c++) {
      const at = rows.findIndex((row, i) => i >= c && !same(row[c]!, zero));
      if (at < 0) return;
      [rows[c], rows[at]] = [rows[at]!, rows[c]!];
      const head = rows[c]!.map((v) => div(v, rows[c]![c]!));
      rows[c] = head;
      rows.forEach((row, i) => {
        if (i !== c) rows[i] = row.map((v, k) => sub(v, mul(row[c]!, head[k]!)));
      });
    }
    const found = rows.map((row) => row.at(-1)!);
    if (found.some((v) => cmp(v, zero) < 0)) return;
    const time = found.at(-1)!;
    if (!best || cmp(time, best) < 0) best = time;
  };
  const pick = (from: number, chosen: number[]) => {
    if (chosen.length === n + m - 1) tryWith(chosen);
    else for (let c = from; c < columns.length; c++) pick(c + 1, [...chosen, c]);
  };
  pick(0, []);
  return add(best!, zero);
}

test("the least time is that of the best of all plans", () => {
  // A row of numbers that looks like chance and is the same each time.
  let seed = 7;
  const next = () => {
    seed = (seed * 48271) % 2147483647;
    return 1 + (seed % 20);
  };
  for (const [m, n, tries] of [
    [2, 1, 10],
    [2, 2, 30],
    [2, 3, 20],
    [2, 4, 8],
    [3, 1, 10],
    [3, 2, 12],
    [3, 3, 3],
  ] as const)
    for (let k = 0; k < tries; k++) {
      const times = Array.from({ length: m }, () => Array.from({ length: n }, next));
      assert.equal(write(leastTime(times)), write(leastPlan(times)), JSON.stringify(times));
    }
});

test("jobs told otherwise are refused", () => {
  const times = [
    [10, 4],
    [15, 5],
  ];
  const cases: [unknown, unknown, string][] = [
    [
      undefined,
      undefined,
      'givens: must hold the times of each one, as {"times": [[10, 4], [15, 5]]}',
    ],
    [{ times: [[10, 4]] }, undefined, "givens.times: must hold at least 2"],
    [
      { times: [[10, 4], [15]] },
      undefined,
      "givens.times[1]: must hold a time for each job, as the first row does",
    ],
    [
      {
        times: [
          [10, 0],
          [15, 4],
        ],
      },
      undefined,
      "givens.times[0][1]: must be from 1 to 1000",
    ],
    [
      {
        times: [
          [1, 2, 3, 4, 5],
          [1, 2, 3, 4, 5],
        ],
      },
      undefined,
      "givens.times[0]: must hold at most 4",
    ],
    [{ times }, table(times), "givens: the table tells the times; leave givens out"],
    [undefined, table([[10, 4]]), "cells: must hold at least 2"],
    [
      undefined,
      table([
        [10, 1001],
        [15, 5],
      ]),
      "cells[0][1]: must be from 1 to 1000",
    ],
    [
      undefined,
      {
        kind: "grid",
        cells: [
          ["10", ""],
          ["15", { ask: true }],
        ],
      },
      "cells[0][1]: must be a whole number, how long the one of its row needs alone",
    ],
    [
      {},
      table(times, { rightLabels: ["14", "20"] }),
      "rightLabels: share-jobs reads a table of times alone; leave rightLabels out",
    ],
    [
      undefined,
      { kind: "bars", bars: [{ label: "A", parts: [{ label: 3 }] }], facts: { values: [[3]] } },
      "scene: share-jobs reads a table of times, a grid",
    ],
  ];
  for (const [givens, scene, want] of cases) {
    const problems = refuse(share, givens, scene);
    assert.ok(problems.includes(want), `${want}\n${problems.join("\n")}`);
  }
  assert.deepEqual(refuse({ ask: "work-time" }, { bars: "times" }, table(times)), [
    "scene: work-time reads bars; only share-jobs reads a grid",
  ]);
});
