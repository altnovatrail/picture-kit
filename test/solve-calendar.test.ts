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
      "givens.days: must be from 1 to 31",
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
    "question.ask: must be one of weekday-after, weekday-before, weekday-of-date, date-after, month-after, month-before, count-weekday",
  ]);
  assert.deepEqual(refused(gallery[0], { ask: "weekday-of-date" }, [3]), [
    "givens: must be an object",
  ]);
  assert.equal(calendarSolver.solve(undefined, { ask: "date-after" }, { days: 1 }).proved, false);
  assert.deepEqual(calendarSolver.check({ ask: "date-after" }, { days: 1 }, undefined), [
    "scene: date-after reads a scene of calendar, and the task has none",
  ]);
  assert.equal(calendarSolver.questions.length, 7);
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
