import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { calendarSolver } from "../src/solve/calendar.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("calendar");
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("calendar", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const answer = (scene: unknown, question: unknown, givens?: unknown) => {
  const proof = prove("calendar", scene, question, givens);
  return proof.proved ? proof.answer : proof;
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const days = (...ds: string[]) => ds.map((text) => ({ text }));
const sheets = (...s: object[]) => ({ kind: "calendar", style: "sheets", sheets: s });

test("the topic's examples prove their keys under every order of the options", () => {
  const tasks = [
    {
      scene: sheets({ day: 9, weekday: "Wed" }),
      question: { ask: "weekday-before" },
      givens: { days: 2 },
      options: days("Monday", "Tuesday", "Wednesday", "Thursday", "Friday"),
      key: 0,
    },
    {
      scene: {
        kind: "calendar",
        month: "June",
        first: "Sat",
        days: 30,
        marks: [{ day: 12, thing: "toy.kite" }],
      },
      question: { ask: "weekday-of-date" },
      options: days("Monday", "Tuesday", "Wednesday", "Thursday", "Saturday"),
      key: 2,
    },
    {
      scene: sheets({ day: 3 }, { ask: "day" }),
      question: { ask: "date-after" },
      givens: { days: 7 },
      options: numbers(4, 7, 9, 10, 11),
      key: 3,
    },
    {
      scene: { kind: "calendar", month: "May", first: "Thu", days: 31, blots: [10, 17, 24, 31] },
      question: { ask: "date-after" },
      givens: { days: 14, from: { weekday: "Sat", nth: 1 } },
      options: numbers(10, 14, 15, 16, 17),
      key: 4,
    },
    {
      scene: sheets({ day: 8, weekday: "Mon" }, { day: 16, ask: "weekday" }),
      question: { ask: "weekday-after" },
      givens: { days: 9, is: "tomorrow" },
      options: days("Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"),
      key: 2,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "calendar", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
});

test("the weekday some days after or before today, the week going round", () => {
  assert.deepEqual(prove("calendar", gallery[12], { ask: "weekday-after" }, { days: 1 }), {
    proved: true,
    answer: { text: "Tuesday" },
    reads: ["sheets[0]", "sheets[1]"],
  });
  const wed = sheets({ day: 9, weekday: "Wed" });
  assert.deepEqual(answer(wed, { ask: "weekday-after" }, { days: 10 }), { text: "Saturday" });
  assert.deepEqual(answer(wed, { ask: "weekday-before" }, { days: 3, is: "yesterday" }), {
    text: "Monday",
  });
  assert.deepEqual(answer(wed, { ask: "weekday-after" }, { days: 7, is: "tomorrow" }), {
    text: "Tuesday",
  });
  const thirty = prove("calendar", gallery[7], { ask: "weekday-after" }, { days: 25 });
  assert.deepEqual(thirty.proved && thirty.answer, { text: "Friday" });
  assert.deepEqual(thirty.reads, ["sheets[0]", "sheets[2]"]);
  assert.deepEqual(
    checkTask({
      solver: "calendar",
      scene: gallery[7],
      question: { ask: "weekday-after" },
      givens: { days: 25 },
      options: days("Friday", "Monday"),
      key: 0,
    }),
    ["scene: sheets[1] is a fact the solver did not read; the task does not need it"],
  );
});

test("sheets that do not agree with the count, or name another month, are refused", () => {
  assert.deepEqual(refused(gallery[12], { ask: "weekday-before" }, { days: 1, is: "tomorrow" }), [
    "sheets[1].day: the sheet shows the 6th, and the day counted to is the 3rd",
  ]);
  assert.deepEqual(refused(gallery[12], { ask: "weekday-before" }, { days: 9 }), [
    "sheets[1].day: the sheet shows the 6th, and the day counted to is the day before the 1st",
  ]);
  assert.deepEqual(refused(gallery[10], { ask: "weekday-after" }, { days: 8 }), [
    "sheets[1].month: the count runs into another month, and sheets show no month's length",
  ]);
  assert.deepEqual(refused(sheets({ day: 4 }), { ask: "weekday-after" }, { days: 2 }), [
    "sheets[0].weekday: the sheet shows no weekday to count from",
  ]);
  assert.deepEqual(
    refused(
      sheets({ day: 4, weekday: "Mon" }, { day: 5, ask: "weekday" }, { day: 6, ask: "weekday" }),
      { ask: "weekday-after" },
      { days: 1 },
    ),
    ["sheets: 2 sheets ask the weekday; the question answers one"],
  );
  assert.deepEqual(
    refused(sheets({ day: 4 }), { ask: "weekday-after" }, { days: 0, sheet: 3, is: "now" }),
    [
      "givens.days: must be from 1 to 1000",
      "givens.sheet: must be from 0 to 0",
      "givens.is: must be one of yesterday, today, tomorrow",
    ],
  );
});

test("the date some days after: on sheets, or from a date or a weekday of a page", () => {
  assert.deepEqual(prove("calendar", gallery[3], { ask: "date-after" }, { days: 3 }), {
    proved: true,
    answer: { number: 17 },
    reads: ["sheets[0]", "sheets[1]"],
  });
  assert.deepEqual(refused(gallery[3], { ask: "date-after" }, { days: 4 }), [
    "sheets[1].weekday: the sheet shows Fri, and the day counted to is Sat",
  ]);
  assert.deepEqual(refused(sheets({ day: 25 }), { ask: "date-after" }, { days: 5 }), [
    "givens.days: the count reaches past the 28th, and sheets show no month's length",
  ]);
  assert.deepEqual(
    refused(sheets({ weekday: "Mon", ask: "day" }), { ask: "date-after" }, { days: 1 }),
    ["sheets[0].day: the sheet shows no date to count from"],
  );
  assert.deepEqual(prove("calendar", gallery[1], { ask: "date-after" }, { days: 3, from: 3 }), {
    proved: true,
    answer: { number: 6 },
    reads: ["first", "start", "count", "ask"],
  });
  const star = prove("calendar", gallery[9], { ask: "date-after" }, { days: 13, from: 25 });
  assert.deepEqual(star.proved && star.answer, { number: 7 });
  assert.deepEqual(star.reads, ["first", "days", "start", "count", "ask", "blots", "marks[0]"]);
  const cake = prove("calendar", gallery[11], { ask: "date-after" }, { days: 4, from: 10 });
  assert.deepEqual(cake.proved && cake.answer, { number: 14 });
  const sunday = prove(
    "calendar",
    gallery[4],
    { ask: "date-after" },
    { days: 21, from: { weekday: "Sun", nth: 1 } },
  );
  assert.deepEqual(sunday.proved && sunday.answer, { number: 24 });
  const week = { kind: "calendar", style: "strip", first: "Mon", start: 3, count: 7 };
  const saturday = prove(
    "calendar",
    week,
    { ask: "date-after" },
    { days: 1, from: { weekday: "Fri", nth: 1 } },
  );
  assert.deepEqual(saturday.proved && saturday.answer, { number: 8 });
});

test("a count from a page that leaves it, or answers another date than it asks, is refused", () => {
  assert.deepEqual(refused(gallery[1], { ask: "date-after" }, { days: 3, from: 4 }), [
    "ask: the page asks the 6th, and the question answers the 7th",
  ]);
  assert.deepEqual(refused(gallery[1], { ask: "date-after" }, { days: 9, from: 3 }), [
    "givens.days: 9 days after the 3rd is past the last date the strip shows",
  ]);
  assert.deepEqual(refused(gallery[1], { ask: "date-after" }, { days: 1, from: 30 }), [
    "givens.from: the strip shows no date 30",
  ]);
  assert.deepEqual(
    refused(
      { kind: "calendar", style: "strip", start: 3, count: 7 },
      { ask: "date-after" },
      {
        days: 1,
        from: { weekday: "Mon", nth: 1 },
      },
    ),
    ["givens.from: the strip names no weekdays; count from a date"],
  );
  assert.deepEqual(
    refused(gallery[0], { ask: "date-after" }, { days: 1, from: { weekday: "Wed", nth: 6, x: 1 } }),
    ["givens.from.x: not a member of a day of a weekday", "givens.from.nth: must be from 1 to 5"],
  );
  assert.deepEqual(
    refused(gallery[0], { ask: "date-after" }, { days: 1, from: { weekday: "Tue", nth: 5 } }),
    ["givens.from: the page shows no 5th Tue"],
  );
  assert.deepEqual(refused(gallery[0], { ask: "date-after" }, { days: 1, from: "Monday" }), [
    'givens.from: must be a date, or a weekday and nth, as {"weekday": "Sat", "nth": 1}',
  ]);
  assert.deepEqual(refused(gallery[0], { ask: "date-after" }, { days: 1, sheet: 0 }), [
    "givens.sheet: not a member of the givens of date-after on a month",
  ]);
});

test("the weekday of a date on a month page, from its column", () => {
  assert.deepEqual(prove("calendar", gallery[0], { ask: "weekday-of-date" }), {
    proved: true,
    answer: { text: "Thursday" },
    reads: ["first", "days", "month", "marks[0]"],
  });
  assert.deepEqual(answer(gallery[4], { ask: "weekday-of-date" }), { text: "Sunday" });
  assert.deepEqual(answer(gallery[8], { ask: "weekday-of-date" }, { date: 14 }), {
    text: "Saturday",
  });
  const april = prove("calendar", gallery[13], { ask: "weekday-of-date" }, { date: 15 });
  assert.deepEqual(april.proved && april.answer, { text: "Wednesday" });
  assert.deepEqual(april.reads, ["first", "days", "month", "askWeekdays", "marks[1]"]);
  assert.deepEqual(refused(gallery[2], { ask: "weekday-of-date" }), [
    "givens.date: the page marks or asks no one date, so name it",
  ]);
  assert.deepEqual(refused(gallery[4], { ask: "weekday-of-date" }, { date: 23 }), [
    "ask: the page asks the 24th, and the question answers the 23rd",
  ]);
  assert.deepEqual(refused(gallery[0], { ask: "weekday-of-date" }, { date: 32 }), [
    "givens.date: must be from 1 to 31",
  ]);
  assert.deepEqual(refused(gallery[1], { ask: "weekday-of-date" }, { date: 4 }), [
    "style: weekday-of-date reads a month page, not a strip",
  ]);
  assert.deepEqual(refused(gallery[3], { ask: "weekday-of-date" }, { date: 4 }), [
    "style: weekday-of-date reads a month page, not torn-off sheets",
  ]);
  assert.deepEqual(refused(gallery[0], { ask: "weekday-after" }, { days: 2 }), [
    "style: weekday-after counts from torn-off sheets; a month shows the weekdays",
  ]);
});

test("the facts are the sheets, or the page and its marks; the question and givens are read", () => {
  assert.deepEqual(calendarSolver.facts(gallery[7] as never), [
    "sheets[0]",
    "sheets[1]",
    "sheets[2]",
  ]);
  assert.deepEqual(calendarSolver.facts(gallery[2] as never), [
    "first",
    "days",
    "month",
    "marks[0]",
    "marks[1]",
  ]);
  assert.deepEqual(refused(gallery[0], { ask: "day-of" }), [
    "question.ask: must be one of weekday-after, weekday-before, weekday-of-date, date-after, month-after, month-before, count-weekday, days-between, first-weekday, weekday-times, same-date, how-many-dates",
  ]);
  assert.deepEqual(refused(gallery[0], { ask: "weekday-of-date" }, [3]), [
    "givens: must be an object",
  ]);
  assert.equal(calendarSolver.solve(undefined, { ask: "date-after" }, { days: 1 }).proved, false);
  assert.deepEqual(calendarSolver.check({ ask: "date-after" }, { days: 1 }, undefined), [
    "scene: date-after reads a scene of calendar, and the task has none",
  ]);
  assert.equal(calendarSolver.questions.length, 12);
});

test("grade 2 counts months round the year and the dates of a weekday in a month", () => {
  assert.deepEqual(
    answer(sheets({ month: "October", day: 5 }), { ask: "month-after" }, { months: 4 }),
    {
      text: "February",
    },
  );
  assert.deepEqual(
    answer(sheets({ month: "March", day: 8 }), { ask: "month-before" }, { months: 5 }),
    {
      text: "October",
    },
  );
  assert.deepEqual(
    answer(sheets({ month: "May", day: 1 }), { ask: "month-after" }, { months: 24 }),
    {
      text: "May",
    },
  );
  const asking = prove(
    "calendar",
    sheets({ month: "June", day: 12 }, { day: 12, ask: "month" }),
    { ask: "month-after" },
    { months: 7 },
  );
  assert.deepEqual(asking, {
    proved: true,
    answer: { text: "January" },
    reads: ["sheets[0]", "sheets[1]"],
  });
  const page = (first: string, n: number) => ({ kind: "calendar", first, days: n });
  assert.deepEqual(answer(page("Fri", 31), { ask: "count-weekday" }, { weekday: "Sun" }), {
    number: 5,
  });
  assert.deepEqual(answer(page("Fri", 30), { ask: "count-weekday" }, { weekday: "Mon" }), {
    number: 4,
  });
  assert.deepEqual(answer(page("Mon", 28), { ask: "count-weekday" }, { weekday: "Mon" }), {
    number: 4,
  });
  const sunday = { kind: "calendar", month: "May", first: "Sun", days: 31, weekStart: "Sun" };
  const counted = prove("calendar", sunday, { ask: "count-weekday" }, { weekday: "Tue" });
  assert.deepEqual(counted, {
    proved: true,
    answer: { number: 5 },
    reads: ["first", "days", "weekStart", "month"],
  });
  const tasks = [
    {
      solver: "calendar",
      scene: sheets({ month: "October", day: 5 }),
      question: { ask: "month-after" },
      givens: { months: 4 },
      options: days("January", "February", "March", "June", "October"),
      key: 1,
    },
    {
      solver: "calendar",
      scene: page("Fri", 31),
      question: { ask: "count-weekday" },
      givens: { weekday: "Sun" },
      options: numbers(3, 4, 5, 6, 7),
      key: 2,
    },
  ];
  for (const task of tasks) for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
});

test("month-after and count-weekday refuse what they do not read", () => {
  assert.deepEqual(
    refused(
      sheets({ month: "Octember", day: 30, weekday: "Mon" }),
      { ask: "month-after" },
      { months: 25 },
    ),
    ["givens.months: must be from 1 to 24"],
  );
  assert.deepEqual(
    refused(
      sheets({ month: "Octember", day: 30, weekday: "Mon" }),
      { ask: "month-after" },
      { months: 2 },
    ),
    [
      'sheets[0].month: must be the whole name of a month, as "January"',
      "sheets[0].weekday: months later the weekday is not known",
      "sheets[0].day: not every month has the 30th",
    ],
  );
  assert.deepEqual(
    refused(
      sheets({ day: 3 }, { ask: "month", day: 4 }, { ask: "month", day: 3 }),
      { ask: "month-before" },
      { months: 2 },
    ),
    [
      "sheets[0].month: the sheet shows no month",
      "sheets: 2 sheets ask the month; the question answers one",
      "sheets[1].day: months later the date is the same as on sheets[0]",
    ],
  );
  assert.deepEqual(
    refused(
      { kind: "calendar", first: "Mon", days: 30 },
      { ask: "month-after" },
      { months: 2, days: 3 },
    ),
    [
      "givens.days: not a member of the givens of month-after on a month",
      "style: month-after counts from torn-off sheets, not a month",
    ],
  );
  assert.deepEqual(
    refused(
      { kind: "calendar", first: "Mon", days: 30, marks: [{ day: 3, color: "red" }], blots: [4] },
      { ask: "count-weekday" },
      { weekday: "Monday" },
    ),
    [
      "givens.weekday: must be one of Mon, Tue, Wed, Thu, Fri, Sat, Sun",
      "marks: count-weekday reads the month's dates, not its marks",
      "blots: count-weekday reads the month's dates, not its blots",
    ],
  );
  assert.deepEqual(
    refused(sheets({ month: "May", day: 2 }), { ask: "count-weekday" }, { weekday: "Mon" }),
    ["style: count-weekday reads a month page, not torn-off sheets"],
  );
  assert.deepEqual(refused(undefined, { ask: "count-weekday" }, { weekday: "Mon" }), [
    "scene: count-weekday reads a scene of calendar, and the task has none",
  ]);
});

const names = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const shorts = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const wholes = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const page = (month: string | undefined, first: string, n: number, more: object = {}) => ({
  kind: "calendar",
  ...(month === undefined ? {} : { month }),
  first,
  days: n,
  ...more,
});
/** The months of a run by the computer's own calendar, March of a year to a February of 28 days. */
const runOf = (year: number) =>
  Array.from({ length: 12 }, (_, i) => {
    const at = (day: number) => new Date(Date.UTC(year, 2 + i, day));
    const n = new Date(Date.UTC(year, 3 + i, 0)).getUTCDate();
    return {
      month: names[(2 + i) % 12]!,
      days: Array.from({ length: n }, (_, d) => at(d + 1).getUTCDay()),
    };
  });
/** Seven runs, 1 March on each of the weekdays. */
const runs = [2005, 2006, 2001, 2002, 2004, 2008, 2009].map(runOf);

test("the weekday up to 1000 days on or back is told by the days left after whole weeks", () => {
  const tue = sheets({ day: 14, weekday: "Tue" });
  assert.deepEqual(answer(tue, { ask: "weekday-after" }, { days: 100 }), { text: "Thursday" });
  assert.deepEqual(answer(tue, { ask: "weekday-after" }, { days: 365 }), { text: "Wednesday" });
  assert.deepEqual(answer(tue, { ask: "weekday-before" }, { days: 200, is: "yesterday" }), {
    text: "Saturday",
  });
  assert.deepEqual(
    answer(sheets({ day: 8, weekday: "Wed" }), { ask: "weekday-after" }, { days: 1000 }),
    {
      text: "Tuesday",
    },
  );
  for (let n = 1; n <= 1000; n++) {
    const on = new Date(Date.UTC(2030, 0, 1 + n)).getUTCDay();
    const back = new Date(Date.UTC(2030, 0, 1 - n)).getUTCDay();
    assert.deepEqual(answer(tue, { ask: "weekday-after" }, { days: n }), { text: wholes[on] });
    assert.deepEqual(answer(tue, { ask: "weekday-before" }, { days: n }), { text: wholes[back] });
  }
  assert.deepEqual(refused(tue, { ask: "weekday-after" }, { days: 1001 }), [
    "givens.days: must be from 1 to 1000",
  ]);
  assert.deepEqual(refused(tue, { ask: "date-after" }, { days: 32 }), [
    "givens.days: must be from 1 to 31",
  ]);
  assert.deepEqual(
    refused(
      sheets({ day: 14, weekday: "Tue" }, { day: 22, ask: "weekday" }),
      { ask: "weekday-after" },
      { days: 100 },
    ),
    ["sheets[1].day: the sheet shows the 22nd, and the day counted to is past the month's end"],
  );
});

test("another month than the page's or the sheet's is laid out from it", () => {
  assert.deepEqual(
    prove(
      "calendar",
      page("October", "Thu", 31),
      { ask: "weekday-of-date" },
      { month: "December", date: 9 },
    ),
    { proved: true, answer: { text: "Wednesday" }, reads: ["first", "days", "month"] },
  );
  assert.deepEqual(
    answer(
      page("May", "Fri", 31),
      { ask: "date-after" },
      { month: "June", days: 7, from: { weekday: "Sun", nth: 1 } },
    ),
    { number: 14 },
  );
  assert.deepEqual(
    answer(page("May", "Wed", 31), { ask: "count-weekday" }, { month: "June", weekday: "Sat" }),
    { number: 5 },
  );
  assert.deepEqual(
    prove(
      "calendar",
      sheets({ month: "September", day: 4, weekday: "Fri" }),
      { ask: "weekday-of-date" },
      { month: "August", date: 4 },
    ),
    { proved: true, answer: { text: "Tuesday" }, reads: ["sheets[0]"] },
  );
  const marked = page("May", "Fri", 31, { weekStart: "Sun", marks: [{ day: 8, color: "red" }] });
  const same = { month: "June", date: 8 };
  assert.deepEqual(prove("calendar", marked, { ask: "weekday-of-date" }, same), {
    proved: true,
    answer: { text: "Monday" },
    reads: ["first", "days", "weekStart", "month", "marks[0]"],
  });
  const task = {
    solver: "calendar",
    scene: marked,
    question: { ask: "weekday-of-date" },
    givens: { month: "June", date: 9 },
    options: days("Tuesday", "Monday"),
    key: 0,
  };
  assert.deepEqual(checkTask(task), [
    "scene: marks[0] is a fact the solver did not read; the task does not need it",
  ]);
});

test("the months of the run agree with a real calendar, each month and date", () => {
  assert.deepEqual(new Set(runs.map((r) => r[0]!.days[0])).size, 7);
  for (const run of runs)
    run.forEach((from, i) => {
      assert.ok(from.month !== "February" || from.days.length === 28);
      const scene = page(from.month, shorts[from.days[0]!]!, from.days.length);
      const last = from.days.length;
      const sheet = sheets({ month: from.month, day: last, weekday: shorts[from.days[last - 1]!] });
      run.forEach((to, j) => {
        if (i === j || Math.abs(i - j) > 3) return;
        const { month } = to;
        to.days.forEach((weekday, d) => {
          const givens = { month, date: d + 1 };
          const want = { text: wholes[weekday] };
          assert.deepEqual(answer(scene, { ask: "weekday-of-date" }, givens), want);
          assert.deepEqual(answer(sheet, { ask: "weekday-of-date" }, givens), want);
        });
        shorts.forEach((weekday, w) => {
          const dates = to.days.flatMap((x, d) => (x === w ? [d + 1] : []));
          assert.deepEqual(answer(scene, { ask: "count-weekday" }, { month, weekday }), {
            number: dates.length,
          });
          const last = { month, days: 21, from: { weekday, nth: 1 } };
          assert.deepEqual(answer(scene, { ask: "date-after" }, last), { number: dates[3] });
        });
      });
    });
});

test("another month is refused where its days are not known", () => {
  const ask = { ask: "weekday-of-date" };
  const may = page("May", "Fri", 31);
  assert.deepEqual(refused(page(undefined, "Fri", 31), ask, { month: "June", date: 1 }), [
    "month: name the month",
  ]);
  assert.deepEqual(refused(page("April", "Fri", 31), ask, { month: "June", date: 1 }), [
    "days: April has 30 days, not 31",
  ]);
  assert.deepEqual(refused(page("February", "Fri", 29), ask, { month: "January", date: 1 }), [
    "days: February has 28 days, not 29",
  ]);
  assert.deepEqual(refused(page("Mayday", "Fri", 31), ask, { month: "Jun", date: 1 }), [
    'givens.month: must be the whole name of a month, as "January"',
    'month: must be the whole name of a month, as "January"',
  ]);
  assert.deepEqual(refused(may, ask, { month: "June", date: 31 }), [
    "givens.date: must be from 1 to 30",
  ]);
  assert.deepEqual(refused(may, ask, { month: "June" }), [
    "givens.date: name the date of the month asked about",
  ]);
  assert.deepEqual(refused(may, ask, { month: "May", date: 3 }), [
    "givens.month: May is the scene's own month; leave it out",
  ]);
  assert.deepEqual(answer(may, ask, { month: "August", date: 1 }), { text: "Saturday" });
  assert.deepEqual(refused(may, ask, { month: "September", date: 1 }), [
    "givens.month: September is more than 3 months from May in the run from March to February",
  ]);
  assert.deepEqual(refused(page("February", "Fri", 28), ask, { month: "March", date: 1 }), [
    "givens.month: March is more than 3 months from February in the run from March to February",
  ]);
  assert.deepEqual(
    refused(page("May", "Fri", 31, { ask: [3], blots: [4], askWeekdays: ["Mon"] }), ask, {
      month: "June",
      date: 3,
    }),
    [
      "ask: a question about another month reads the page's days, not its ask",
      "blots: a question about another month reads the page's days, not its blots",
      "askWeekdays: a question about another month reads the page's days, not its askWeekdays",
    ],
  );
  assert.deepEqual(refused(may, { ask: "date-after" }, { month: "June", days: 7, from: 3 }), [
    'givens.from: in another month a count runs from a weekday and nth, as {"weekday": "Sat", "nth": 1}',
  ]);
  assert.deepEqual(
    refused(
      page("May", "Fri", 31, { marks: [{ day: 3, color: "red" }] }),
      { ask: "count-weekday" },
      { month: "June", weekday: "Sat" },
    ),
    ["marks: count-weekday in another month reads the page's days, not its marks"],
  );
  const strip = {
    kind: "calendar",
    style: "strip",
    month: "May",
    first: "Fri",
    start: 1,
    count: 7,
  };
  assert.deepEqual(
    refused(
      strip,
      { ask: "date-after" },
      { month: "June", days: 7, from: { weekday: "Sun", nth: 1 } },
    ),
    ["style: date-after in another month reads a month page, not a strip"],
  );
  assert.deepEqual(refused(strip, ask, { month: "June", date: 1 }), [
    "style: weekday-of-date reads a month page, not a strip",
  ]);
  assert.deepEqual(
    refused(sheets({ month: "April", day: 31 }, { day: 2 }), ask, { month: "June", date: 1 }),
    [
      "sheets: another month is counted from one sheet, not 2",
      "sheets[0].weekday: the sheet shows no weekday to count from",
      "sheets[0].day: April has 30 days, and no 31st",
    ],
  );
  assert.deepEqual(
    refused(
      sheets({ month: "May", day: 2 }),
      { ask: "count-weekday" },
      { month: "June", weekday: "Mon" },
    ),
    ["style: count-weekday reads a month page, not torn-off sheets"],
  );
});

test("a date counted across the ends of months, on or back", () => {
  const across = { ask: "date-after", across: true };
  const at = (month: string, day: number) => sheets({ month, day });
  assert.deepEqual(prove("calendar", at("April", 26), across, { days: 10 }), {
    proved: true,
    answer: { text: "6 May" },
    reads: ["sheets[0]"],
  });
  assert.deepEqual(answer(at("December", 10), across, { days: 30 }), { text: "9 January" });
  assert.deepEqual(answer(at("June", 10), across, { days: 21, back: true }), { text: "20 May" });
  assert.deepEqual(answer(at("November", 20), across, { days: 100 }), { text: "28 February" });
  assert.deepEqual(refused(at("November", 21), across, { days: 100 }), [
    "givens.days: the count goes over the end of February; tell the leap years with givens.leap",
  ]);
  assert.deepEqual(answer(at("March", 11), across, { days: 10, back: true }), { text: "1 March" });
  assert.deepEqual(refused(at("March", 10), across, { days: 10, back: true }), [
    "givens.days: the count goes over the end of February; tell the leap years with givens.leap",
  ]);
  const days = runs[0]!.flatMap((m) => m.days.map((_, d) => ({ month: m.month, day: d + 1 })));
  days.forEach(({ month, day }, i) => {
    for (const n of [1, 29, 30, 31, 61, 100]) {
      const [on, back] = [days[i + n], days[i - n]];
      if (on)
        assert.deepEqual(answer(at(month, day), across, { days: n }), {
          text: `${on.day} ${on.month}`,
        });
      if (back)
        assert.deepEqual(answer(at(month, day), across, { days: n, back: true }), {
          text: `${back.day} ${back.month}`,
        });
    }
  });
  assert.deepEqual(answer(at("May", 3), { ask: "date-after", across: false }, { days: 4 }), {
    number: 7,
  });
  assert.deepEqual(
    refused(
      sheets({ day: 3, weekday: "Mon" }, { ask: "day" }),
      { ask: "date-after", across: true },
      { days: 101, back: 1, is: "today" },
    ),
    ["givens.is: not a member of the givens of date-after across months"],
  );
  assert.deepEqual(
    refused(sheets({ day: 3, weekday: "Mon" }, { ask: "day" }), across, { days: 101, back: 1 }),
    [
      "givens.days: must be from 1 to 100",
      "givens.back: must be true or false",
      "sheets: date-after across months reads one sheet, not 2",
      "sheets[0].weekday: date-after across months counts dates, and reads no weekday",
      "sheets[0].month: name the month",
    ],
  );
  assert.deepEqual(refused(sheets({ month: "May", ask: "day" }), across, { days: 1 }), [
    "sheets[0].day: the sheet shows no date",
  ]);
  assert.deepEqual(refused(page("May", "Mon", 31), { ask: "date-after", across: 1 }, { days: 1 }), [
    "question.across: must be true or false",
  ]);
  assert.deepEqual(refused(page("May", "Mon", 31), across, { days: 1 }), [
    "style: date-after across months counts from a torn-off sheet, not a month",
  ]);
});

test("the days between two sheets, with both ends or without", () => {
  const ask = { ask: "days-between" };
  const from = (a: [string, number], b: [string, number]) =>
    sheets({ month: a[0], day: a[1] }, { month: b[0], day: b[1] });
  const spring = from(["April", 17], ["June", 5]);
  assert.deepEqual(prove("calendar", spring, ask), {
    proved: true,
    answer: { number: 49 },
    reads: ["sheets[0]", "sheets[1]"],
  });
  assert.deepEqual(answer(spring, ask, { both: true }), { number: 50 });
  assert.deepEqual(answer(from(["November", 20], ["February", 28]), ask, { both: true }), {
    number: 101,
  });
  assert.deepEqual(refused(from(["November", 19], ["February", 28]), ask), [
    "sheets[1]: is 101 days after sheets[0], more than 100",
  ]);
  const late = "sheets[1]: must be later than sheets[0] in the run from March to February";
  assert.deepEqual(refused(from(["May", 5], ["May", 5]), ask), [late]);
  assert.deepEqual(refused(from(["February", 20], ["March", 5]), ask), [late]);
  assert.deepEqual(
    refused(sheets({ month: "May", day: 5, weekday: "Mon" }, { month: "June", day: 31 }), ask, {
      both: 1,
    }),
    [
      "givens.both: must be true or false",
      "sheets[0].weekday: days-between counts dates, and reads no weekday",
      "sheets[1].day: June has 30 days, and no 31st",
    ],
  );
  assert.deepEqual(refused(sheets({ month: "May", day: 5 }), ask), [
    "sheets: days-between reads two sheets, not 1",
  ]);
  assert.deepEqual(refused(page("May", "Mon", 31), ask), [
    "style: days-between reads two torn-off sheets, not a month",
  ]);
});

test("the weekday of the 1st from how many times weekdays come", () => {
  const ask = { ask: "first-weekday" };
  assert.deepEqual(prove("calendar", undefined, ask, { days: 30, counts: { Sun: 5, Mon: 4 } }), {
    proved: true,
    answer: { text: "Saturday" },
    reads: [],
  });
  const open = prove("calendar", undefined, ask, { days: 30, counts: { Sun: 5 } });
  assert.deepEqual(open, {
    proved: false,
    candidates: [{ text: "Saturday" }, { text: "Sunday" }],
    why: "the 1st may be a Saturday or a Sunday",
    reads: [],
  });
  const none = prove("calendar", undefined, ask, { days: 30, counts: { Sun: 5, Tue: 5 } });
  assert.deepEqual(!none.proved && [none.candidates, none.why], [
    [],
    "no month of 30 days has its weekdays so",
  ]);
  // Every choice of counts of three weekdays, against the pages written out day by day.
  for (const n of [29, 30, 31])
    for (const [a, b, c] of [
      [0, 1, 2],
      [0, 3, 5],
    ] as const)
      for (let bits = 0; bits < 8; bits++) {
        const want = [a, b, c].map((_, i) => 4 + ((bits >> i) & 1));
        const fits = [1, 2, 3, 4, 5, 6, 0].filter((first) => {
          const all = Array.from({ length: n }, (_, d) => (first + d) % 7);
          return [a, b, c].every((w, i) => all.filter((x) => x === w).length === want[i]);
        });
        const counts = Object.fromEntries([a, b, c].map((w, i) => [shorts[w]!, want[i]]));
        const proof = prove("calendar", undefined, ask, { days: n, counts });
        const got = proof.proved ? [proof.answer] : proof.candidates;
        assert.deepEqual(
          got,
          fits.map((w) => ({ text: wholes[w] })),
        );
        assert.equal(proof.proved, fits.length === 1);
      }
  assert.deepEqual(refused(page("May", "Mon", 31), ask, { days: 30, counts: { Sun: 5 } }), [
    "scene: first-weekday reads no scene; the statement tells it all",
  ]);
  assert.deepEqual(refused(undefined, ask), [
    'givens: must give the days and the counts, as {"days": 30, "counts": {"Sun": 5, "Mon": 4}}',
  ]);
  assert.deepEqual(refused(undefined, ask, { days: 28, counts: { Sunday: 5, Mon: 6 } }), [
    "givens.days: in 28 days each weekday comes four times, whatever the 1st is; it is 29 to 31",
    "givens.counts.Sunday: not a member of the weekdays, Mon to Sun",
    "givens.counts.Mon: must be from 4 to 5",
  ]);
  assert.deepEqual(refused(undefined, ask, { days: 30, counts: {} }), [
    "givens.counts: must name from one to four weekdays",
  ]);
  assert.deepEqual(refused(undefined, ask, { days: 30, counts: 5 }), [
    'givens.counts: must give how many times weekdays come, as {"Sun": 5, "Mon": 4}',
  ]);
});

/** The computer's own years: the scene's year is leap years before 2048, whose February has 29 days. */
const yearOf = (leap: number) => 2048 - leap;
const dayIn = (year: number, month: number, date: number) =>
  Date.UTC(year, month, date) / 86_400_000;
const weekdayIn = (year: number, month: number, date: number) =>
  new Date(Date.UTC(year, month, date)).getUTCDay();
const daysIn = (year: number, month: number) => new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

test("with the leap years told, a date is counted over the end of February", () => {
  const ask = { ask: "date-after", across: true };
  const feb = sheets({ month: "February", day: 25 });
  assert.deepEqual(answer(feb, ask, { days: 8, leap: 0 }), { text: "4 March" });
  assert.deepEqual(answer(feb, ask, { days: 8, leap: 2 }), { text: "5 March" });
  assert.deepEqual(answer(feb, ask, { days: 4, leap: 0 }), { text: "29 February" });
  const task = {
    solver: "calendar",
    scene: feb,
    question: ask,
    givens: { days: 8, leap: 0 },
    options: days("17 February", "3 March", "4 March", "5 March", "33 February"),
    key: 2,
  };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
  for (const leap of [0, 1, 2, 3])
    for (const month of [0, 1, 2, 10, 11])
      for (const day of [1, 15, 28, 29, 31]) {
        if (day > daysIn(yearOf(leap), month)) continue;
        for (const n of [1, 3, 29, 60, 100])
          for (const back of [false, true]) {
            const to = new Date(Date.UTC(yearOf(leap), month, day + (back ? -n : n)));
            assert.deepEqual(
              answer(sheets({ month: names[month], day }), ask, { days: n, back, leap }),
              { text: `${to.getUTCDate()} ${names[to.getUTCMonth()]}` },
            );
          }
      }
  const last = sheets({ month: "February", day: 29 });
  assert.deepEqual(answer(last, ask, { days: 1, leap: 0 }), { text: "1 March" });
  assert.deepEqual(refused(last, ask, { days: 1, leap: 3 }), [
    "sheets[0].day: February has 28 days, and no 29th",
  ]);
  assert.deepEqual(refused(feb, ask, { days: 1, leap: 4 }), ["givens.leap: must be from 0 to 3"]);
  assert.deepEqual(refused(feb, ask, { days: 1, leap: "yes" }), [
    "givens.leap: must be a whole number",
  ]);
});

test("with the leap years told, the second sheet is the first such date after the first", () => {
  const ask = { ask: "days-between" };
  const two = (m: string, d: number, n: string, e: number) =>
    sheets({ month: m, day: d }, { month: n, day: e });
  assert.deepEqual(answer(two("January", 26, "March", 14), ask, { leap: 0 }), { number: 48 });
  assert.deepEqual(answer(two("January", 26, "March", 14), ask, { leap: 1, both: true }), {
    number: 48,
  });
  assert.deepEqual(answer(two("May", 3, "May", 3), ask, { leap: 1 }), { number: 366 });
  assert.deepEqual(answer(two("May", 3, "May", 3), ask, { leap: 0 }), { number: 365 });
  assert.deepEqual(answer(two("February", 28, "February", 29), ask, { leap: 1 }), { number: 366 });
  for (const leap of [0, 1, 2, 3]) {
    const year = yearOf(leap);
    for (const m of [0, 1, 2, 7, 11])
      for (const d of [1, 20, 29])
        for (const n of [0, 1, 2, 7, 11])
          for (const e of [1, 20, 28]) {
            if (d > daysIn(year, m)) continue;
            const from = dayIn(year, m, d);
            const next = [year, year + 1].map((y) => dayIn(y, n, e)).find((x) => x > from)!;
            assert.deepEqual(answer(two(names[m]!, d, names[n]!, e), ask, { leap }), {
              number: next - from,
            });
          }
  }
  assert.deepEqual(refused(two("February", 27, "February", 29), ask, { leap: 1 }), [
    "sheets[1].day: the first 29th of February after sheets[0] is 367 days on, more than 366",
  ]);
  assert.deepEqual(refused(two("February", 29, "June", 31), ask, { leap: 2 }), [
    "sheets[0].day: February has 28 days, and no 29th",
    "sheets[1].day: June has no 31st",
  ]);
  assert.deepEqual(
    refused(sheets({ month: "May", day: 1 }, { month: "Juin", day: 1 }), ask, { leap: 2 }),
    ['sheets[1].month: must be the whole name of a month, as "January"'],
  );
  assert.deepEqual(
    refused(sheets({ month: "May", day: 1 }, { month: "June", ask: "day" }), ask, { leap: 2 }),
    ["sheets[1].day: the sheet shows no date"],
  );
});

test("with the leap years told, a weekday of any month up to four years away", () => {
  const ask = { ask: "weekday-of-date" };
  const sheet = (month: string, day: number, weekday: string) => sheets({ month, day, weekday });
  const of = (month: string, date: number, more: object = {}) => ({
    month,
    date,
    leap: 0,
    ...more,
  });
  assert.deepEqual(
    [
      answer(sheet("September", 8, "Thu"), ask, of("September", 8, { years: 1 })),
      answer(sheet("February", 10, "Sat"), ask, of("February", 10, { years: -1 })),
      answer(sheet("March", 5, "Mon"), ask, of("January", 5)),
      answer(sheet("March", 5, "Mon"), ask, of("January", 5, { years: 0 })),
    ],
    days("Friday", "Friday", "Thursday", "Thursday"),
  );
  for (const leap of [0, 1, 2, 3]) {
    const year = yearOf(leap);
    for (let m = 0; m < 12; m++) {
      const first = shorts[weekdayIn(year, m, 1)]!;
      const scene = page(names[m], first, daysIn(year, m));
      const torn = sheet(names[m]!, 17, shorts[weekdayIn(year, m, 17)]!);
      for (let years = -4; years <= 4; years++)
        for (let to = 0; to < 12; to++) {
          if (years === 0 && to === m) continue;
          const date = daysIn(year + years, to);
          const givens = { month: names[to], date, leap, years };
          const want = { text: wholes[weekdayIn(year + years, to, date)] };
          assert.deepEqual(answer(scene, ask, givens), want);
          assert.deepEqual(answer(torn, ask, givens), want);
        }
      for (const [w, weekday] of shorts.entries()) {
        const to = (m + 5) % 12;
        const all = Array.from({ length: daysIn(year, to) }, (_, d) => weekdayIn(year, to, d + 1));
        assert.deepEqual(
          answer(scene, { ask: "count-weekday" }, { month: names[to], weekday, leap }),
          { number: all.filter((x) => x === w).length },
        );
      }
    }
  }
  assert.deepEqual(
    answer(
      page("January", "Mon", 31),
      { ask: "count-weekday" },
      {
        month: "February",
        weekday: "Thu",
        leap: 0,
      },
    ),
    { number: 5 },
  );
});

test("the leap years are refused where they are not read or do not fit the scene", () => {
  const ask = { ask: "weekday-of-date" };
  const sat = sheets({ month: "February", day: 10, weekday: "Sat" });
  assert.deepEqual(refused(sat, ask, { month: "February", date: 10, leap: 0 }), [
    "givens.month: February is the scene's own month; leave it out",
  ]);
  assert.deepEqual(refused(sat, ask, { month: "February", date: 29, leap: 0, years: 1 }), [
    "givens.date: must be from 1 to 28",
  ]);
  assert.deepEqual(refused(sat, ask, { month: "May", date: 1, years: 1 }), [
    "givens.years: tell the leap years, which move a weekday, with givens.leap",
  ]);
  assert.deepEqual(refused(sat, ask, { month: "May", date: 1, years: 5, leap: 0 }), [
    "givens.years: must be from -4 to 4",
  ]);
  for (const [n, leap, has] of [
    [28, 0, 29],
    [29, 1, 28],
  ] as const)
    assert.deepEqual(refused(page("February", "Fri", n), ask, { month: "May", date: 1, leap }), [
      `days: February has ${has} days, not ${n}`,
    ]);
  const may = page("May", "Fri", 31);
  assert.deepEqual(refused(may, ask, { date: 1, leap: 0, years: 1 }), [
    "givens.leap: weekday-of-date reads it beside givens.month, the month asked about",
    "givens.years: weekday-of-date reads it beside givens.month, the month asked about",
  ]);
  assert.deepEqual(refused(may, { ask: "count-weekday" }, { weekday: "Mon", leap: 0 }), [
    "givens.leap: count-weekday reads it beside givens.month, the month asked about",
  ]);
  assert.deepEqual(refused(may, { ask: "date-after" }, { days: 1, from: 3, leap: 0 }), [
    "givens.leap: not a member of the givens of date-after on a month",
  ]);
});

test("the weekday of the 1st where the length of the month is not told", () => {
  const ask = { ask: "first-weekday" };
  assert.deepEqual(answer(undefined, ask, { days: 29, counts: { Sun: 5 } }), { text: "Sunday" });
  assert.deepEqual(answer(undefined, ask, { counts: { Tue: 5, Wed: 4, Sun: 5 } }), {
    text: "Sunday",
  });
  assert.deepEqual(answer(undefined, ask, { counts: { Fri: 5, Thu: 4 } }), { text: "Friday" });
  const none = prove("calendar", undefined, ask, { counts: { Sun: 5, Tue: 5, Mon: 4 } });
  assert.deepEqual(!none.proved && [none.why, none.candidates], [
    "no month has its weekdays so",
    [],
  ]);
  // Every choice of counts of three weekdays, against every month of every length.
  for (let bits = 0; bits < 8; bits++) {
    const want = [0, 2, 5].map((w, i) => [w, 4 + ((bits >> i) & 1)] as const);
    const fits = [1, 2, 3, 4, 5, 6, 0].filter((first) =>
      [28, 29, 30, 31].some((n) => {
        const all = Array.from({ length: n }, (_, d) => (first + d) % 7);
        return want.every(([w, times]) => all.filter((x) => x === w).length === times);
      }),
    );
    const counts = Object.fromEntries(want.map(([w, times]) => [shorts[w]!, times]));
    const proof = prove("calendar", undefined, ask, { counts });
    assert.deepEqual(
      proof.proved ? [proof.answer] : proof.candidates,
      fits.map((w) => ({ text: wholes[w] })),
    );
    assert.equal(proof.proved, fits.length === 1);
  }
});

test("how many times a weekday comes at the most or the least in so many days", () => {
  const times = (is: string, n: number) =>
    answer(undefined, { ask: "weekday-times", is }, { days: n });
  assert.deepEqual(
    [31, 75, 365].flatMap((n) => [times("most", n), times("fewest", n)]),
    numbers(5, 4, 11, 10, 53, 52),
  );
  for (let n = 7; n <= 366; n++) {
    const counts = Array.from(
      { length: 7 },
      (_, first) =>
        Array.from({ length: n }, (_, d) => (first + d) % 7).filter((x) => x === 0).length,
    );
    assert.deepEqual(
      [times("most", n), times("fewest", n)],
      numbers(Math.max(...counts), Math.min(...counts)),
    );
  }
  assert.deepEqual(refused(undefined, { ask: "weekday-times" }, { days: 6 }), [
    "question.is: must be one of most, fewest",
    "givens.days: must be from 7 to 366",
  ]);
  assert.deepEqual(
    refused(page("May", "Mon", 31), { ask: "weekday-times", is: "most" }, { days: 367, leap: 0 }),
    [
      "scene: weekday-times reads no scene; the statement tells it all",
      "givens.leap: not a member of the givens of weekday-times",
      "givens.days: must be from 7 to 366",
    ],
  );
  assert.deepEqual(refused(undefined, { ask: "weekday-times", is: "most" }), [
    'givens: must give the days in a row, as {"days": 31}',
  ]);
});
