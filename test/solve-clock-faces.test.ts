import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { pictures, turns } from "./uses.ts";

type Offer = { options?: readonly unknown[]; choices?: readonly unknown[] };
const clocks = (...times: string[]) => ({ kind: "clock", clocks: times.map((time) => ({ time })) });
const refused = (scene: unknown, question: unknown, givens?: unknown, offer?: Offer) => {
  try {
    prove("clock", scene, question, givens, offer);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const answer = (scene: unknown, question: unknown, givens?: unknown) => {
  const proof = prove("clock", scene, question, givens);
  return proof.proved ? proof.answer : proof.why;
};
/** clockAt words minutes from 12:00, before it or many rounds after, as a face shows them. */
const clockAt = (minutes: number) => {
  const m = ((minutes % 720) + 720) % 720;
  return `${Math.floor(m / 60) || 12}:${String(m % 60).padStart(2, "0")}`;
};

test("two wrong clocks tell the hours gone, the real time and when both were right", () => {
  const now = clocks("4:45", "4:00");
  const ask = (want: string) => ({ ask: "drift-pair", want });
  const off = [5, -4];
  assert.deepEqual(answer(now, ask("true"), { off }), { text: "4:20" });
  assert.deepEqual(answer(now, ask("set"), { off }), { text: "11:20" });
  assert.deepEqual(answer(now, ask("hours"), { off }), { number: 5 });
  assert.deepEqual(prove("clock", now, ask("true"), { off }).reads, ["clocks[0]", "clocks[1]"]);
  // A right clock is off by 0, and both may be fast, or slow.
  assert.deepEqual(answer(clocks("2:00", "2:21"), ask("true"), { off: [-7, 0] }), { text: "2:21" });
  assert.deepEqual(answer(clocks("8:15", "8:06"), ask("true"), { off: [5, 2] }), { text: "8:00" });
  // Half an hour gone is no whole number of hours, but a whole minute.
  const half = clocks("3:20", "2:55");
  assert.match(String(answer(half, ask("hours"), { off: [40, -10] })), /no whole number of hours/);
  assert.deepEqual(answer(half, ask("true"), { off: [40, -10] }), { text: "3:00" });
  assert.match(String(answer(half, ask("true"), { off: [5, -6] })), /between two minutes/);
  const task = {
    solver: "clock",
    scene: now,
    question: ask("true"),
    givens: { off },
    options: ["4:00", "4:20", "4:40", "5:10", "11:20"].map((text) => ({ text })),
    key: 1,
  };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
});

test("the hours of two wrong clocks agree with running them on from the time they were right", () => {
  for (const off of [
    [5, -4],
    [0, -4],
    [-3, -10],
    [12, 7],
    [59, -59],
  ])
    for (const set of [0, 437, 719])
      for (let hours = 1; Math.abs(off[0]! - off[1]!) * hours < 360; hours++) {
        const real = set + 60 * hours;
        const scene = clocks(...off.map((o) => clockAt(real + o * hours)));
        const got = ["hours", "true", "set"].map((want) =>
          answer(scene, { ask: "drift-pair", want }, { off }),
        );
        const expected = [{ number: hours }, { text: clockAt(real) }, { text: clockAt(set) }];
        assert.deepEqual(got, expected, `${off} from ${set}, ${hours} hours`);
      }
});

test("two wrong clocks are refused alike, 6 hours apart, or the wrong one ahead", () => {
  const ask = { ask: "drift-pair", want: "true" };
  const off = [5, -4];
  assert.deepEqual(refused(clocks("4:00", "4:00"), ask, { off }), [
    "clocks: the two show the same time, so no time has gone",
  ]);
  assert.deepEqual(refused(clocks("4:00", "10:00"), ask, { off }), [
    "clocks: the two are 6 hours apart, which does not tell the one ahead",
  ]);
  assert.deepEqual(refused(clocks("4:00", "4:45"), ask, { off }), [
    "clocks: clocks[0] should be ahead by givens.off, and the shorter way round it is behind",
  ]);
  assert.match(refused(clocks("4:45", "4:00"), ask, { off: [-4, 5] })[0]!, /clocks\[1\] should be/);
  assert.deepEqual(refused(clocks("4:45", "4:00"), ask, { off: [5, 5] }), [
    "givens.off: the two go wrong alike, and never part",
  ]);
  assert.deepEqual(refused(clocks("4:45", "4:00"), ask, { off: [5, 60] }), [
    "givens.off[1]: must be from -59 to 59",
  ]);
  assert.deepEqual(refused(clocks("4:45", "4:00"), ask), [
    'givens: must give off, as {"off": [5, -4]}',
  ]);
  assert.match(refused(clocks("4:45"), ask, { off })[0]!, /^clocks: drift-pair reads two clocks/);
  const asks = { kind: "clock", clocks: [{ time: "4:45" }, { ask: true }] };
  assert.deepEqual(refused(asks, ask, { off }), [
    "clocks[1]: asks its time, and drift-pair reads the time it shows",
  ]);
  const mirror = { kind: "clock", clocks: [{ time: "4:45", mirror: true }, { time: "4:00" }] };
  assert.match(refused(mirror, ask, { off })[0]!, /^clocks\[0\]\.mirror: /);
  assert.match(
    refused(clocks("4:45", "4:00"), { ...ask, want: "rate" }, { off })[0]!,
    /^question\.want: must be one of true, set, hours/,
  );
});

test("the real time among wrong clocks fits every error once, or is not proved", () => {
  const ask = { ask: "real-among" };
  const three = clocks("8:50", "9:05", "9:25");
  assert.deepEqual(answer(three, ask, { wrong: [5, 15, 20] }), { text: "9:10" });
  assert.deepEqual(answer(three, ask, { wrong: [20, 5, 15] }), { text: "9:10" });
  assert.deepEqual(
    answer(clocks("11:58", "12:03", "12:10", "11:40"), ask, { wrong: [2, 3, 10, 20] }),
    {
      text: "12:00",
    },
  );
  // One clock may be right.
  assert.deepEqual(answer(clocks("9:00", "9:07", "8:58"), ask, { wrong: [0, 2, 7] }), {
    text: "9:00",
  });
  const none = prove("clock", three, ask, { wrong: [5, 15, 21] });
  assert.ok(!none.proved && none.candidates.length === 0);
  // Faces that lie evenly read the same from either end.
  const several = prove("clock", clocks("9:00", "9:10", "9:20"), ask, { wrong: [5, 15, 25] });
  assert.ok(!several.proved);
  assert.deepEqual(several.candidates, [{ text: "8:55" }, { text: "9:25" }]);
  assert.equal(several.why, "2 times fit: 8:55, 9:25");
  const picked = prove(
    "clock",
    three,
    ask,
    { wrong: [5, 15, 20] },
    pictures(["9:05", "9:10"].map((t) => clocks(t))),
  );
  assert.deepEqual(picked.proved && picked.answer, { letter: "B" });
  assert.deepEqual(refused(three, ask, { wrong: [5, 5, 60] }), [
    "givens.wrong[1]: names 5 twice",
    "givens.wrong[2]: must be from 0 to 59",
  ]);
  assert.deepEqual(refused(three, ask, { wrong: [5, 15, 20, 25] }), [
    "givens.wrong: gives 4 errors for 3 clocks; one for each",
  ]);
  assert.match(refused(three, ask)[0]!, /^givens: must give wrong/);
  assert.match(
    refused(clocks("8:50", "9:05"), ask, { wrong: [5, 15, 20] })[0]!,
    /reads three or four/,
  );
});

test("a way there and back lasts half of both, and the clocks there are ahead by half of their gap", () => {
  const four = clocks("10:00", "5:00", "1:00", "2:00");
  const ask = (want: string) => ({ ask: "there-and-back", want });
  assert.deepEqual(answer(four, ask("way")), { text: "4 hours" });
  assert.deepEqual(answer(four, ask("ahead")), { text: "3 hours" });
  assert.equal(prove("clock", four, ask("way")).reads.length, 4);
  for (const [way, ahead] of [
    [125, 65],
    [359, 300],
    [61, 1],
  ] as const) {
    const [out, home] = [615, 400];
    const scene = clocks(
      clockAt(out),
      clockAt(out + way + ahead),
      clockAt(home + ahead),
      clockAt(home + way),
    );
    const said = (m: number) =>
      [
        m >= 60 ? `${Math.floor(m / 60)} hour${m >= 120 ? "s" : ""}` : "",
        m % 60 ? `${m % 60} minute${m % 60 > 1 ? "s" : ""}` : "",
      ]
        .filter(Boolean)
        .join(" ");
    assert.deepEqual(answer(scene, ask("way")), { text: said(way) });
    assert.deepEqual(answer(scene, ask("ahead")), { text: said(ahead) });
  }
  assert.deepEqual(refused(clocks("10:00", "5:01", "1:00", "2:00"), ask("way")), [
    "clocks: the ways seem to last 481 minutes together, and half of them is no whole minute",
  ]);
  const behind = clocks("1:00", "2:00", "10:00", "5:00");
  assert.deepEqual(answer(behind, ask("way")), { text: "4 hours" });
  for (const scene of [behind, clocks("1:00", "3:00", "4:00", "6:00")])
    assert.deepEqual(refused(scene, ask("ahead")), [
      "question.want: the way there does not seem the longer, so the clocks there are not ahead",
    ]);
  assert.deepEqual(refused(clocks("1:00", "1:00", "4:00", "4:00"), ask("way")), [
    "clocks[1]: a landing at the time of its start leaves no time for the way",
    "clocks[3]: a landing at the time of its start leaves no time for the way",
  ]);
  assert.match(
    refused(clocks("1:00", "2:00"), ask("way"))[0]!,
    /reads four clocks: the start at home/,
  );
  assert.match(refused(four, ask("way"), { off: [1, 2] })[0]!, /^givens\.off: /);
  assert.deepEqual(
    refused(four, ask("way"), undefined, pictures([clocks("4:00"), clocks("3:00")])),
    ["choices: there-and-back answers how long it is, not by a picture option"],
  );
});

test("the hands meet, stand opposite and make right angles as often as walking the face shows", () => {
  const count = (time: string, make: string, hours: number) =>
    answer(clocks(time), { ask: "hands", make }, { hours });
  assert.deepEqual(count("12:00", "together", 12), { number: 11 });
  assert.deepEqual(count("12:00", "opposite", 12), { number: 11 });
  assert.deepEqual(count("12:00", "right-angle", 12), { number: 22 });
  assert.deepEqual(count("12:00", "right-angle", 6), { number: 11 });
  assert.deepEqual(count("12:00", "right-angle", 24), { number: 44 });
  // From 3:00 the right angle of the start is not counted; at 9:00, the end, it is.
  assert.deepEqual(count("3:00", "right-angle", 6), { number: 11 });
  assert.deepEqual(count("6:00", "opposite", 1), { number: 0 });
  assert.deepEqual(count("5:00", "opposite", 1), { number: 1 });
  // Walked in elevenths of a minute, where the hands make every figure at a step of the walk.
  const whole = 720 * 11;
  const figures = { together: [0], opposite: [360], "right-angle": [180, 540] };
  for (const start of [0, 180, 317, 540, 719])
    for (const [make, turns] of Object.entries(figures))
      for (const hours of [1, 5, 13]) {
        let number = 0;
        for (let k = 1; k <= hours * 60 * 11; k++) {
          // In elevenths of half a degree the minute hand turns 12 at a step, and the hour hand 1.
          const at = 11 * start + k;
          const apart = (((12 * at) % whole) - (at % whole) + whole) % whole;
          if (turns.some((turn) => 11 * turn === apart)) number++;
        }
        assert.deepEqual(
          count(clockAt(start), make, hours),
          { number },
          `${start} ${make} ${hours}`,
        );
      }
  const ask = { ask: "hands", make: "together" };
  assert.deepEqual(refused(clocks("12:00"), ask, { hours: 49 }), [
    "givens.hours: must be from 1 to 48",
  ]);
  assert.match(refused(clocks("12:00"), ask)[0]!, /^givens: must give hours/);
  assert.match(
    refused(clocks("12:00"), { ...ask, make: "line" }, { hours: 1 })[0]!,
    /^question\.make/,
  );
  assert.match(
    refused(clocks("12:00", "1:00"), ask, { hours: 1 })[0]!,
    /reads one clock, the start/,
  );
  assert.deepEqual(
    refused(clocks("12:00"), ask, { hours: 1 }, pictures([clocks("4:00"), clocks("3:00")])),
    ["choices: hands answers with a number of times, not a picture option"],
  );
});

test("a clock is set ahead or back so that it is right later", () => {
  const ask = { ask: "drift", want: "set-to" };
  const set = (time: string, givens: object) => answer(clocks(time), ask, givens);
  assert.deepEqual(set("10:00", { right: "7:00", loses: 4 }), { text: "10:36" });
  assert.deepEqual(set("10:00", { right: "7:00", gains: 4 }), { text: "9:24" });
  assert.deepEqual(set("10:00", { right: "7:00", loses: 20, unit: "seconds" }), { text: "10:03" });
  assert.match(String(set("10:00", { right: "7:30", gains: 5 })), /between two minutes/);
  // What it is set to runs on to the right time, as the question what a wrong clock shows has it.
  for (const loses of [3, 7, 30]) {
    const { text } = set("10:00", { right: "3:00", loses }) as { text: string };
    const [h, m] = text.split(":").map(Number) as [number, number];
    assert.equal(clockAt(h * 60 + m + 5 * (60 - loses)), "3:00");
  }
  assert.deepEqual(refused(clocks("10:00"), ask, { right: "10:00", loses: 4 }), [
    "givens.right: it is 10:00 now; the clock is to be right later, under 12 hours on",
  ]);
  assert.deepEqual(refused(clocks("10:00"), ask, { set: "7:00", loses: 4 }), [
    "givens.set: not a member of the givens of drift",
    'givens.right: must be the time "H:MM" when the clock will be right',
  ]);
  assert.match(refused(clocks("10:00"), ask)[0]!, /when the clock will be right, as \{"right"/);
});

test("clocks are right again together once each is whole rounds wrong", () => {
  const ask = { ask: "drift-gap", want: "right" };
  const two = clocks("12:00", "12:00");
  const days = { ...ask, in: "days" };
  assert.deepEqual(answer(two, ask, { off: [2, -5] }), { number: 720 });
  assert.deepEqual(answer(two, days, { off: [2, -5] }), { number: 30 });
  assert.deepEqual(answer(two, ask, { off: [6, -4] }), { number: 360 });
  assert.deepEqual(answer(two, days, { off: [6, -4] }), { number: 15 });
  assert.deepEqual(answer(clocks("9:00"), ask, { off: [-5] }), { number: 144 });
  assert.match(String(answer(two, ask, { off: [7, -14] })), /720 ÷ 7 hours, no whole number/);
  for (let a = 1; a < 60; a += 4)
    for (let b = 1; b < 60; b += 3) {
      // A right moment of both comes at the latest after 720 hours.
      const first = Array.from({ length: 720 }, (_, i) => i + 1).find(
        (h) => (h * a) % 720 === 0 && (h * b) % 720 === 0,
      )!;
      const got = answer(two, ask, { off: [a, -b] });
      // The hour found may be the second or a later moment, the first between two whole hours.
      const earlier = Array.from({ length: 58 }, (_, i) => i + 2).some(
        (n) => (first * a) % (720 * n) === 0 && (first * b) % (720 * n) === 0,
      );
      if (earlier) assert.match(String(got), /no whole number of hours/, `${a} ${b}`);
      else assert.deepEqual(got, { number: first }, `${a} ${b}`);
    }
  assert.deepEqual(refused(two, days, { off: [16, -48] }), [
    "question.in: both are right again after 720 ÷ 16 hours, no whole number of days",
  ]);
  assert.deepEqual(
    refused(two, { ask: "drift-gap", want: "hours", in: "days" }, { off: [2, -5], apart: 7 }),
    ['question.in: must be "days", with want "right" alone, or left out for hours'],
  );
  assert.deepEqual(refused(two, ask, { off: [2, -5], hours: 3 }), [
    "givens.hours: not a member of the givens of drift-gap that asks right",
  ]);
  assert.deepEqual(refused(two, ask), [
    'givens: must say how the clocks go wrong, as {"off": [6, -4]}',
  ]);
  assert.match(
    refused(two, ask, { off: [2, -5] }, pictures([clocks("4:00"), clocks("3:00")]))[0]!,
    /right with a number, not a picture option/,
  );
});

test("a step may tell its minutes alone, up to a whole day of them", () => {
  const after = (minutes: number) =>
    answer(clocks("9:50"), { ask: "time-after" }, { steps: [{ minutes }] });
  assert.deepEqual(after(500), { text: "6:10" });
  assert.deepEqual(after(1440), { text: "9:50" });
  assert.deepEqual(answer(clocks("9:50"), { ask: "time-before" }, { steps: [{ minutes: 1000 }] }), {
    text: "5:10",
  });
  assert.deepEqual(
    refused(clocks("9:50", "11:50"), { ask: "duration" }, { without: [{ minutes: 60 }] }),
    ["givens.without[0].minutes: must be from 0 to 59"],
  );
});

const handsAt = (want: string, more: object = {}) => ({ ask: "hands-at", want, ...more });
const inHours = { in: "h" };

test("the hands make a told angle, at a time, after minutes or after parts of an hour", () => {
  const past = { angle: 42, side: "past" };
  assert.deepEqual(answer(clocks("3:00"), handsAt("minutes"), past), { number: 24 });
  assert.deepEqual(answer(clocks("3:00"), handsAt("time"), past), { text: "3:24" });
  const behind = { angle: 18, side: "behind" };
  assert.deepEqual(answer(clocks("5:00"), handsAt("time"), behind), { text: "5:24" });
  assert.deepEqual(answer(clocks("4:00"), handsAt("between"), { angle: 66 }), { number: 24 });
  assert.deepEqual(answer(clocks("4:00"), handsAt("minutes", inHours), { angle: 66, nth: 2 }), {
    text: "31/55",
  });
  // As the minute hand at 12:00 is where the hour hand is, the start is not counted.
  const meets = handsAt("minutes", inHours);
  assert.deepEqual(answer(clocks("12:00"), meets, { angle: 0 }), { text: "12/11" });
  assert.deepEqual(answer(clocks("12:00"), meets, { angle: 0, nth: 11 }), { text: "12" });
  assert.deepEqual(answer(clocks("3:00"), meets, past), { text: "2/5" });
  assert.deepEqual(answer(clocks("12:00"), handsAt("between", inHours), { angle: 0 }), {
    text: "12/11",
  });
  assert.equal(
    answer(clocks("12:00"), handsAt("minutes"), { angle: 0 }),
    "it is 65 whole minutes and 5/11 of one",
  );
  assert.deepEqual(answer(undefined, meets, { swap: true }), { text: "12/13" });
  assert.deepEqual(prove("clock", clocks("3:00"), handsAt("minutes"), past).reads, ["clocks[0]"]);
  const task = {
    solver: "clock",
    scene: clocks("3:00"),
    question: handsAt("minutes"),
    givens: past,
    options: [8, 18, 20, 24, 42].map((number) => ({ number })),
    key: 3,
  };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
  const faces = pictures(["3:12", "3:20", "3:24", "3:42", "4:24"].map((time) => clocks(time)));
  const drawn = { ...task, question: handsAt("time"), ...faces, key: 2 };
  assert.deepEqual(checkTask(drawn), []);
  assert.notDeepEqual(checkTask({ ...drawn, key: 1 }), []);
});

test("the told angles agree with turning both hands by elevenths of a minute", () => {
  const whole = 720 * 11;
  const parts = (text: string) => {
    const [n, d = 1] = text.split("/").map(Number) as [number, number?];
    return n / d;
  };
  for (const start of [0, 180, 245, 317, 540, 719])
    for (const angle of [0, 1, 18, 42, 66, 90, 135, 179, 180])
      for (const side of angle % 180 === 0 ? [undefined] : [undefined, "behind", "past"]) {
        // In elevenths of half a degree the minute hand turns 12 at a step, and the hour hand 1.
        const at: number[] = [];
        for (let k = 1; at.length < 23; k++) {
          const gap = (11 * (11 * start + k)) % whole;
          const [past, behind] = [gap === 22 * angle, gap === (whole - 22 * angle) % whole];
          if (side === "past" ? past : side === "behind" ? behind : past || behind) at.push(k);
        }
        for (const nth of [1, 2, 3, 22]) {
          const g = { angle, ...(side ? { side } : {}), nth };
          const what = `${start} ${JSON.stringify(g)}`;
          const [hit, next] = [at[nth - 1]!, at[nth]!];
          const face = clocks(clockAt(start));
          const told = (want: string, more?: object) => answer(face, handsAt(want, more), g);
          for (const [want, k] of [
            ["minutes", hit],
            ["between", next - hit],
          ] as const) {
            const { text } = told(want, inHours) as { text: string };
            assert.ok(Math.abs(parts(text) * 660 - k) < 1e-6, `${what} ${want}`);
            if (k % 11 === 0) assert.deepEqual(told(want), { number: k / 11 }, what);
            else assert.match(String(told(want)), /whole minutes and \d+\/11 of one/, what);
          }
          if (hit % 11 === 0)
            assert.deepEqual(told("time"), { text: clockAt(start + hit / 11) }, what);
          else assert.match(String(told("time")), /of one/, what);
        }
      }
  // To change places the hour hand has to go on by what the minute hand lacks of whole rounds: so
  // both together have gone whole rounds. Stepped in 1001sts of 12 hours, 77 of which are a 13th.
  const together = Array.from({ length: 1001 }, (_, k) => k + 1).find((k) => (13 * k) % 1001 === 0);
  const { text } = answer(undefined, handsAt("minutes", inHours), { swap: true }) as {
    text: string;
  };
  assert.ok(Math.abs(parts(text) - (12 * together!) / 1001) < 1e-9);
});

test("a told angle refuses a side it has not, a changing of places on a face, and other faces", () => {
  const swap = { swap: true };
  const minutes = handsAt("minutes");
  for (const [scene, question, givens, problem] of [
    [
      clocks("3:00"),
      minutes,
      { angle: 0, side: "past" },
      /^givens\.side: an angle of 0 has no side/,
    ],
    [clocks("3:00"), minutes, { angle: 180, side: "behind" }, /^givens\.side: an angle of 180/],
    [clocks("3:00"), minutes, { angle: 181 }, /^givens\.angle: must be from 0 to 180/],
    [clocks("3:00"), minutes, { angle: 7.5 }, /^givens\.angle: must be a whole number/],
    [
      clocks("3:00"),
      minutes,
      { angle: 90, side: "left" },
      /^givens\.side: must be one of behind, past/,
    ],
    [clocks("3:00"), minutes, { angle: 90, nth: 0 }, /^givens\.nth: must be from 1 to 22/],
    [
      clocks("3:00"),
      minutes,
      { angle: 90, hours: 3 },
      /^givens\.hours: not a member of the givens of hands-at/,
    ],
    [clocks("3:00"), minutes, undefined, /^givens: must give the angle, as \{"angle": 42/],
    [
      clocks("3:00"),
      handsAt("hours"),
      { angle: 90 },
      /^question\.want: must be one of minutes, time, between/,
    ],
    [
      clocks("3:00"),
      handsAt("time", inHours),
      { angle: 90 },
      /^question\.in: must be "h", with want/,
    ],
    [
      clocks("3:00"),
      handsAt("minutes", { in: "min" }),
      { angle: 90 },
      /^question\.in: must be "h"/,
    ],
    [clocks("3:00", "4:00"), minutes, { angle: 90 }, /reads one clock, the start/],
    [undefined, minutes, { angle: 90 }, /^scene: /],
    [clocks("3:00"), handsAt("minutes", inHours), swap, /^clocks: from a whole minute of a face/],
    [undefined, minutes, swap, /^question\.want: with swap ask the "minutes", with in "h"/],
    [undefined, handsAt("between", inHours), swap, /^question\.want: with swap/],
    [undefined, handsAt("minutes", inHours), { swap: 1 }, /^givens\.swap: must be true/],
    [undefined, handsAt("minutes", inHours), { ...swap, angle: 9 }, /^givens\.angle: not a member/],
    [
      { kind: "clock", clocks: [{ time: "3:00", mirror: true }] },
      minutes,
      { angle: 90 },
      /^clocks\[0\]\.mirror/,
    ],
    [
      { kind: "clock", clocks: [{ time: "3:00", digital: true }] },
      minutes,
      { angle: 90 },
      /^clocks\[0\]\.digital/,
    ],
  ] as const)
    assert.match(refused(scene, question, givens).join("\n"), problem, JSON.stringify(givens));
  const offer = pictures([clocks("4:00"), clocks("3:00")]);
  for (const [scene, givens] of [
    [clocks("3:00"), { angle: 90 }],
    [undefined, swap],
  ] as const)
    assert.match(
      refused(scene, handsAt("minutes", inHours), givens, offer).join("\n"),
      /^choices: hands-at answers minutes with a length of time, not a picture option/,
    );
});
