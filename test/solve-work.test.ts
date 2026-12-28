import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { unread } from "../src/solve/proof.ts";
import { type WorkGivens, workSolver } from "../src/solve/work.ts";
import { turns } from "./uses.ts";

type Given = WorkGivens | Record<string, unknown>;
const time = { ask: "work-time" };
const alone = { ask: "work-alone" };
const part = (at: number) => ({ ask: "part-done", at });
const answer = (question: unknown, givens: Given, scene?: unknown) => {
  const proof = prove("work", scene, question, givens);
  return proof.proved ? (proof.answer as { number: number }).number : proof.why;
};
const refused = (question: unknown, givens: unknown, scene?: unknown): string => {
  try {
    prove("work", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return error.problems.join("\n");
  }
  assert.fail(`${JSON.stringify(givens)} was not refused`);
};
const bars = (...labels: number[]) => ({
  kind: "bars",
  bars: labels.map((label, i) => ({ label: `Tap ${"ABCDEF"[i]}`, parts: [{ label }] })),
  facts: { values: labels.map((v) => [v]) },
});

test("workers who do so much in a unit of time have done the job after their sum goes into it", () => {
  assert.equal(answer(time, { rates: [40, 30], job: 560 }), 8);
  assert.equal(answer(time, { rates: [40, -10], job: 240 }), 8);
  assert.equal(answer(time, { rates: [40, 30, 10], job: 560 }), 7);
  assert.equal(answer(time, { rates: [30, 20], late: [0, 2], job: 260 }), 6);
  assert.equal(answer(time, { rates: [30, 20, 10], late: [2, 0, 5], job: 310 }), 7);
  // The second begins as the first is done, or later: the first has done it alone.
  assert.equal(answer(time, { rates: [30, 20], late: [0, 5], job: 150 }), 5);
  assert.equal(answer(time, { rates: [30, 20], late: [0, 9], job: 150 }), 5);
  assert.match(String(answer(time, { rates: [40, 30], job: 561 })), /not whole/);
});

test("a job that a drain keeps from being done proves nothing", () => {
  assert.match(String(answer(time, { rates: [40, -40], job: 240 })), /never done/);
  assert.match(String(answer(time, { rates: [40, -50], job: 240, late: [0, 2] })), /never done/);
  // The tap fills it before the stronger drain opens.
  assert.equal(answer(time, { rates: [40, -50], job: 240, late: [0, 6] }), 6);
  assert.match(
    String(answer(time, { rates: [40, -10], job: 240, late: [3, 0] })),
    /before 3 more is let out than there is/,
  );
});

test("workers known by the time each needs alone are together as quick as their shares add up", () => {
  assert.equal(answer(time, { times: [3, 6] }), 2);
  assert.equal(answer(time, { times: [10, 12, 15] }), 4);
  assert.match(
    String(answer(time, { times: [3, 5] })),
    /the time comes to 1.875, which is not whole/,
  );
  assert.equal(answer(alone, { times: [3, "?"], together: 2 }), 6);
  assert.equal(answer(alone, { times: ["?", 12, 15], together: 4 }), 10);
  assert.match(String(answer(alone, { times: [3, "?"], together: 3 })), /without the worker asked/);
  assert.match(String(answer(alone, { times: [7, "?"], together: 5 })), /17.5, which is not whole/);
});

test("the worker asked does what the others leave of each unit of time", () => {
  assert.equal(answer(alone, { rates: [30, "?"], job: 350, time: 7 }), 20);
  assert.equal(answer(alone, { rates: ["?", 30, -10], job: 350, time: 7 }), 30);
  assert.match(
    String(answer(alone, { rates: [50, "?"], job: 350, time: 7 })),
    /without the worker/,
  );
  assert.match(String(answer(alone, { rates: [30, "?"], job: 351, time: 7 })), /not whole/);
});

test("every whole answer is the one a count unit by unit finds", () => {
  let proved = 0;
  for (let a = 1; a <= 6; a++)
    for (let b = -3; b <= 6; b++)
      for (let late = 0; late <= 3; late++)
        for (const job of [6, 12, 20]) {
          if (b === 0) continue;
          const got = answer(time, { rates: [a, b], job, late: [0, late] });
          // By twelfths of a unit, up to a time by which every job here is done or never will be.
          let done = 0;
          let at: number | undefined;
          for (let t = 1; t <= 12 * 40 && at === undefined; t++) {
            done += a + (t > 12 * late ? b : 0);
            if (done === job * 12 && t % 12 === 0) at = t / 12;
            if (done >= job * 12) break;
          }
          if (at !== undefined) proved++;
          assert.equal(typeof got === "number" ? got : undefined, at, `${a} ${b} ${late} ${job}`);
        }
  assert.ok(proved > 40);
  for (let a = 1; a <= 30; a++)
    for (let b = 1; b <= 30; b++) {
      const together = Array.from({ length: 30 }, (_, i) => i + 1).find(
        (t) => t * (a + b) === a * b,
      );
      const got = answer(time, { times: [a, b] });
      assert.equal(typeof got === "number" ? got : undefined, together, `${a} ${b}`);
      if (together !== undefined)
        assert.equal(answer(alone, { times: ["?", b], together }), a, `${b} of ${together}`);
    }
});

test("bars show the workers, one a bar, and every bar is read", () => {
  const two = bars(40, 30);
  assert.equal(answer(time, { bars: "rates", job: 560 }, two), 8);
  assert.equal(answer(time, { bars: "rates", job: 260, late: [0, 2] }, bars(30, 20)), 6);
  assert.equal(answer(time, { bars: "times" }, bars(10, 12, 15)), 4);
  assert.equal(answer(alone, { bars: "times", together: 2 }, bars(3)), 6);
  assert.equal(answer(alone, { bars: "rates", job: 350, time: 5 }, bars(30, 20)), 20);
  const proof = prove("work", two, time, { bars: "rates", job: 560 });
  assert.deepEqual(proof.reads, ["bars[0]", "bars[1]"]);
  assert.deepEqual(unread(workSolver.facts(two as never), proof.reads), []);
});

test("a full task proves its key from its bars under every order of the options", () => {
  const task = {
    solver: "work",
    scene: { ...bars(40, 30), unit: "l" },
    question: time,
    givens: { bars: "rates", job: 560 },
    options: [8, 14, 56, 70, 490].map((number) => ({ number })),
    key: 0,
  };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
});

test("work refuses workers named twice, not at all, by a wrong number or without their job", () => {
  const cases: [unknown, unknown, unknown, RegExp][] = [
    [{ ask: "work" }, {}, undefined, /question.ask: must be one of work-time, work-alone/],
    [time, undefined, undefined, /givens: must name the workers/],
    [time, { job: 5 }, undefined, /by one of rates and times/],
    [time, { rates: [1, 2], times: [1, 2], job: 5 }, undefined, /by one of rates and times/],
    [time, { bars: "rates", job: 5 }, undefined, /givens.bars: the task has no scene of bars/],
    [time, { rates: [1, 2], job: 5 }, bars(1, 2), /givens.rates: the bars show the workers/],
    [time, { bars: "bars", job: 5 }, bars(1, 2), /givens.bars: must say what the bars show/],
    [time, { rates: [4], job: 5 }, undefined, /givens.rates: must hold at least 2/],
    [time, { rates: [4, 4, 4, 4], job: 5 }, undefined, /givens.rates: must hold at most 3/],
    [time, { rates: [4, 0], job: 5 }, undefined, /givens.rates\[1\]: a worker does something/],
    [
      time,
      { rates: [4, 1001], job: 5 },
      undefined,
      /givens.rates\[1\]: must be from -1000 to 1000/,
    ],
    [time, { rates: [-4, -1], job: 5 }, undefined, /only drains/],
    [time, { rates: [4, "?"], job: 5 }, undefined, /ask work-alone of one given as "\?"/],
    [time, { rates: [4, 5] }, undefined, /givens.job: must be a whole number/],
    [time, { rates: [4, 5], job: 10001 }, undefined, /givens.job: must be from 1 to 10000/],
    [alone, { times: ["?", -5], together: 9 }, undefined, /times\[1\]: must be from 1 to 1000/],
    [alone, { times: [4, "?"], together: 2, leave: [1, null] }, undefined, /givens.leave: not a/],
    [time, { times: [4, 1001] }, undefined, /givens.times\[1\]: must be from -1000 to 1000/],
    [time, { times: [-4, -5] }, undefined, /givens.times: only drains/],
    [time, { times: [4, 5], job: 0 }, undefined, /givens.job: must be from 1 to 10000/],
    [time, { times: [4, 5], late: [1, 3] }, undefined, /one worker at least begins at/],
    [time, { bars: "times", late: [0, 1, 2] }, bars(3, 6), /givens.late: must hold at most 2/],
    [time, { times: [4, 5], leave: [2] }, undefined, /givens.leave: must hold at least 2/],
    [time, { times: [4, 5], leave: [2, 3] }, undefined, /givens.leave: all of them leave/],
    [time, { times: [4, 5], leave: [null, null] }, undefined, /givens.leave: nobody leaves/],
    [time, { times: [4, 5], leave: [null, 0] }, undefined, /leave\[1\]: must be from 1 to 100/],
    [
      time,
      { times: [4, 5], late: [0, 3], leave: [null, 3] },
      undefined,
      /givens.leave\[1\]: it begins after 3; it stops later than that/,
    ],
    [part(4), { rates: [4, 5] }, undefined, /part-done asks a part of one job; name the workers/],
    [part(4), { bars: "rates" }, bars(4), /part-done asks a part of one job/],
    [part(0), { times: [4, 5] }, undefined, /question.at: must be from 1 to 1000/],
    [{ ask: "part-done" }, { times: [4, 5] }, undefined, /question.at: must be a whole number/],
    [part(2), { times: [4, 5], job: 2 }, undefined, /givens.job: not a member/],
    [part(2), { times: [4, "?"] }, undefined, /givens.times: part-done knows every worker/],
    [part(2), { times: [1, 2, 3, 4] }, undefined, /givens.times: must hold at most 3/],
    [part(6), { times: [10, 15] }, undefined, /question.at: the job is done after 6; ask an ea/],
    [part(9), { times: [4, -6], leave: [2, null] }, undefined, /givens: before 9 more is let out/],
    [part(6), { times: [4, -2], leave: [null, 3] }, undefined, /givens: before 3 more is let/],
    [part(3), { times: [4, -4] }, undefined, /question.at: nothing is done after 3/],
    [part(3), { times: [9, 9], late: [0, 3] }, undefined, /givens.late\[1\]: is not before 3/],
    [part(3), { times: [9, 9], leave: [null, 4] }, undefined, /givens.leave\[1\]: is not before/],
    [part(2), { bars: "times" }, bars(9, 9, 9, 9), /bars: part-done reads 1 to 3 bars/],
    [time, { rates: null, job: 9, late: [0, 3] }, undefined, /givens.rates: must be a list/],
    [time, { rates: [4, 5], job: 9, late: [0] }, undefined, /givens.late: must hold at least 2/],
    [time, { rates: [4, 5], job: 9, late: [1, 2] }, undefined, /one worker at least begins at/],
    [
      time,
      { rates: [4, 5], job: 9, late: [0, 101] },
      undefined,
      /late\[1\]: must be from 0 to 100/,
    ],
    [alone, { rates: [4, 5], job: 9, time: 1 }, undefined, /must hold one "\?", the worker asked/],
    [alone, { rates: ["?", "?"], job: 9, time: 1 }, undefined, /must hold one "\?"/],
    [alone, { rates: [4, "?"], job: 9 }, undefined, /givens.time: must be a whole number/],
    [alone, { times: [4, "?"] }, undefined, /givens.together: must be a whole number/],
    [alone, { times: [4, "?"], together: 2, job: 1 }, undefined, /givens.job: not a member/],
    [time, { bars: "times" }, bars(3), /bars: work-time reads 2 or 3 bars/],
    [
      alone,
      { bars: "times", together: 2 },
      bars(3, 4, 5),
      /work-alone reads 1 or 2 bars, the work/,
    ],
    [
      time,
      { bars: "times" },
      bars(900, 1001),
      /bars\[1\].parts\[0\].label: must be from 1 to 1000/,
    ],
  ];
  for (const [question, givens, scene, problem] of cases)
    assert.match(refused(question, givens, scene), problem);
});

test("a bar model that shows more than workers is refused", () => {
  const givens = { bars: "times" };
  const more = (change: object) => ({ ...bars(3, 6), ...change });
  const row = (parts: object[], values: number[]) => ({
    kind: "bars",
    bars: [{ parts }, { parts: [{ label: 6 }] }],
    facts: { values: [values, [6]] },
  });
  assert.match(
    refused(time, givens, more({ total: { bars: [0, 1], label: 9 } })),
    /total: work reads bars alone, one a worker/,
  );
  assert.match(
    refused(time, givens, row([{ units: 1 }, { label: 3 }], [3, 3])),
    /bars\[0\].parts: must be one part with a number/,
  );
  assert.match(refused(time, givens, row([{ label: "Ann" }], [3])), /bars\[0\].parts: must be one/);
  const shifted = bars(3, 6) as { bars: { offset?: number }[] };
  shifted.bars[1]!.offset = 2;
  assert.match(refused(time, givens, shifted), /bars\[1\].offset: the bar of a worker starts at/);
});

test("workers told by their times begin late, leave, drain and do many like jobs", () => {
  assert.equal(answer(time, { times: [10, 15], late: [0, 5] }), 8);
  assert.equal(answer(time, { times: [4, 6], job: 20 }), 48);
  assert.equal(answer(time, { times: [4, -6] }), 12);
  assert.equal(answer(time, { times: [9, 12, 18], job: 2 }), 8);
  assert.equal(answer(time, { times: [10, 15], leave: [2, null] }), 12);
  assert.equal(answer(time, { rates: [4, 2], job: 60, leave: [null, 4] }), 13);
  assert.equal(answer(time, { bars: "times", late: [0, 5] }, bars(10, 15)), 8);
  assert.equal(answer(time, { bars: "times", job: 2, leave: [2, null] }, bars(10, 15)), 27);
  // A drain that is shut leaves the tap alone.
  assert.equal(answer(time, { times: [4, -8], leave: [null, 4] }), 6);
  assert.match(String(answer(time, { times: [4, -4] })), /never done/);
  assert.match(String(answer(time, { times: [10, -5], leave: [2, null] })), /before 2 more is let/);
});

test("a job done before one leaves, or as it does, proves nothing", () => {
  assert.match(
    String(answer(time, { times: [3, 6], leave: [5, null] })),
    /^the job is done after 2, and one leaves only after 5$/,
  );
  assert.match(String(answer(time, { times: [3, 6], leave: [2, null] })), /is done after 2, and/);
  assert.equal(answer(time, { times: [3, 6], leave: [1, null] }), 4);
});

test("part-done tells the part of a job done by a time in lowest terms", () => {
  const done = (at: number, givens: Given, scene?: unknown) => {
    const proof = prove("work", scene, part(at), givens);
    return proof.proved && proof.answer;
  };
  assert.deepEqual(done(4, { times: [10, 15] }), { text: "2/3" });
  assert.deepEqual(done(3, { times: [4, -6] }), { text: "1/4" });
  assert.deepEqual(done(1, { times: [6] }), { text: "1/6" });
  assert.deepEqual(done(4, { times: [6, 12], late: [0, 2] }), { text: "5/6" });
  assert.deepEqual(done(4, { times: [6, 12], leave: [2, null] }), { text: "2/3" });
  const scene = bars(20, 30);
  assert.deepEqual(done(6, { bars: "times" }, scene), { text: "1/2" });
  assert.deepEqual(prove("work", scene, part(6), { bars: "times" }).reads, ["bars[0]", "bars[1]"]);
  const task = {
    solver: "work",
    question: part(4),
    givens: { times: [10, 15] },
    options: ["1/3", "2/3", "4/25", "2/5", "1/6"].map((text) => ({ text })),
    key: 1,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
  const twice = { ...task, options: [...task.options.slice(0, 4), { text: "4/6" }] };
  assert.deepEqual(checkTask(twice), ["options[4]: 4/6 is the same part as options[1], 2/3"]);
});

test("late starts, leaves, drains and parts done agree with a count by small steps", () => {
  let [proved, parts] = [0, 0];
  const signed = [-6, -4, 2, 3, 4, 6];
  for (const a of [2, 3, 4, 6])
    for (const b of signed)
      for (const late of [0, 1, 2])
        for (const leave of [null, 1, 3])
          for (const job of [1, 2]) {
            if (leave !== null && leave <= late) continue;
            const givens = {
              times: [a, b],
              job,
              late: [0, late],
              ...(leave === null ? {} : { leave: [null, leave] }),
            };
            // Sixtieths of a unit of time: each worker does 60 / time of the 3600 parts of a job.
            let done = 0;
            let at: number | undefined;
            let under = false;
            const after: number[] = [];
            for (let t = 0; t < 60 * 60 && at === undefined; t++) {
              if (t % 60 === 0) after.push(done);
              const works = t >= 60 * late && (leave === null || t < 60 * leave);
              done += 60 / a + (works ? 60 / b : 0);
              if (done < 0) under = true;
              if (done >= job * 3600) at = (t + (job * 3600 - done) / (done || 1) + 1) / 60;
            }
            const whole = at !== undefined && done === job * 3600 && Number.isInteger(at);
            const want = under || !whole || (leave ?? 0) >= at! ? undefined : at;
            const got = answer(time, givens);
            const label = JSON.stringify(givens);
            assert.equal(typeof got === "number" ? got : undefined, want, label);
            if (want !== undefined) proved++;
            if (job > 1 || under) continue;
            const { job: _, ...told } = givens;
            const from = Math.max(late, leave ?? 0) + 1;
            for (const [t, count] of after.entries()) {
              if (t < from || count === 0 || t > 9) continue;
              const proof = prove("work", undefined, part(t), told);
              const [top, bottom] = (
                proof.proved && "text" in proof.answer ? proof.answer.text : ""
              )
                .split("/")
                .map(Number);
              assert.equal(top! * 3600, count * bottom!, `${label} at ${t}`);
              parts++;
            }
          }
  assert.ok(proved > 60 && parts > 100, `${proved} ${parts}`);
});
