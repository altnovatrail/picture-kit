import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { calendar, cellOf, datesOf, ordinal } from "../src/kinds/calendar.ts";
import { Tongue } from "../src/lang.ts";
import { objects } from "../src/objects.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { colors } from "../src/style.ts";
import { drawnWords, examples, latin, uses } from "./uses.ts";

function problems(scene: Obj): string[] {
  const out: string[] = [];
  calendar.check(scene, out);
  return out;
}

function draw(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(problems(scene), []);
  const pen = new Pen();
  const size = calendar.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** written counts how many times a picture writes a text. */
function written(svg: string, words: string): number {
  return svg.split(`>${words}</text>`).length - 1;
}

/** at reads where a text is written: its x, and its y as given. */
function at(svg: string, words: string): { x: number; y: number } {
  const m = new RegExp(`<text x="([\\d.]+)" y="([\\d.]+)"[^>]*>${words}</text>`).exec(svg)!;
  return { x: Number(m[1]), y: Number(m[2]) };
}

function parts(svg: string, name: string): number {
  return svg.split(`class="${name}"`).length - 1;
}

test("a month page writes every date once, the 1st under its weekday and a week to a row", () => {
  const scene = { kind: "calendar", month: "May", first: "Wed", days: 31 };
  const { svg, width } = draw(scene);
  assert.ok(width <= 640);
  for (let d = 1; d <= 31; d++) assert.equal(written(svg, String(d)), 1, `${d}`);
  for (const w of ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"])
    assert.equal(written(svg, w), 1, w);
  assert.equal(written(svg, "May"), 1);
  // The 1st stands under Wednesday, the 8th under it a row lower, the 6th under Monday.
  assert.equal(at(svg, "1").x, at(svg, "Wed").x);
  assert.equal(at(svg, "8").x, at(svg, "Wed").x);
  assert.ok(at(svg, "8").y > at(svg, "1").y);
  assert.equal(at(svg, "6").x, at(svg, "Mon").x);
  assert.deepEqual(cellOf(scene as never, 31), { row: 4, col: 4 });
  assert.equal(
    calendar.describe(scene),
    "A calendar page for May: 31 days in 5 rows of weeks, the columns from Monday to Sunday. The 1st is in the first row under Wednesday, and the dates follow in order, a row for each week, up to the 31st.",
  );
});

test("a week may start on Sunday, and a February of 28 days from a Sunday takes 4 rows", () => {
  const scene = { kind: "calendar", weekStart: "Sun", first: "Sun", days: 28 };
  const { svg } = draw(scene);
  assert.equal(at(svg, "1").x, at(svg, "Sun").x);
  assert.ok(at(svg, "Sun").x < at(svg, "Mon").x);
  assert.equal(at(svg, "28").x, at(svg, "Sat").x);
  assert.match(
    calendar.describe(scene),
    /28 days in 4 rows of weeks, the columns from Sunday to Saturday/,
  );
});

test("marks colour their dates and carry things; the words name each", () => {
  const scene = {
    kind: "calendar",
    first: "Thu",
    days: 30,
    marks: [
      { day: 12, thing: "food.birthday-cake" },
      { day: 20, color: "green", thing: "toy.balloon" },
      { day: 3, color: "red" },
    ],
  };
  const { svg } = draw(scene);
  assert.equal(parts(svg, "marked"), 2);
  assert.ok(
    svg.includes(`fill="${colors.green.fill}" stroke="#1d2433" stroke-width="1.5" class="marked"`),
  );
  assert.equal(uses(svg, objects["food.birthday-cake"]!.code), 1);
  assert.equal(uses(svg, objects["toy.balloon"]!.code), 1);
  for (const d of [3, 12, 20]) assert.equal(written(svg, String(d)), 1);
  const words = calendar.describe(scene);
  assert.match(words, /The 12th has a birthday cake drawn on it\./);
  assert.match(words, /The 20th is coloured green and has a balloon drawn on it\./);
  assert.match(words, /The 3rd is coloured red\./);
});

test("asked and blotted dates are not written, and the words say where they stand, not what they are", () => {
  const scene = {
    kind: "calendar",
    first: "Fri",
    days: 31,
    blots: [5, 6, 7, 8, 9, 10, 25],
    ask: [24],
    marks: [{ day: 24, color: "yellow" }],
  };
  const { svg } = draw(scene);
  assert.equal(parts(svg, "blot"), 7);
  assert.equal(svg.split('stroke-dasharray="5 4"').length - 1, 1);
  for (const d of [5, 6, 7, 8, 9, 10, 24, 25]) assert.equal(written(svg, String(d)), 0, `${d}`);
  for (const d of [1, 4, 11, 23, 31]) assert.equal(written(svg, String(d)), 1, `${d}`);
  const words = calendar.describe(scene);
  assert.match(words, /Row 1: empty, empty, empty, empty, 1, 2, 3\./);
  assert.match(words, /Row 2: 4, a blot, a blot, a blot, a blot, a blot, a blot\./);
  assert.match(words, /Row 4: 18, 19, 20, 21, 22, 23, \?\./);
  assert.match(words, /The question mark in row 4 under Sunday is coloured yellow\./);
  assert.doesNotMatch(words, /24|25th|first row under/);
});

test("a strip runs past the end of a month into the next, each day under its weekday", () => {
  const scene = {
    kind: "calendar",
    style: "strip",
    first: "Sat",
    start: 27,
    count: 8,
    days: 30,
    ask: [4],
  };
  assert.deepEqual(datesOf(scene as never), [27, 28, 29, 30, 1, 2, 3, 4]);
  const { svg } = draw(scene);
  for (const d of [27, 28, 29, 30, 1, 2, 3]) assert.equal(written(svg, String(d)), 1, `${d}`);
  assert.equal(written(svg, "4"), 0);
  assert.equal(written(svg, "Sat"), 2);
  assert.equal(at(svg, "1").x, at(svg, "Wed").x);
  assert.equal(
    calendar.describe(scene),
    "A strip of 8 days in a row, from the left: Saturday 27, Sunday 28, Monday 29, Tuesday 30, Wednesday 1, Thursday 2, Friday 3, Saturday ?.",
  );
});

test("torn-off sheets show a month, a date and a weekday, a question mark for the one asked", () => {
  const scene = {
    kind: "calendar",
    style: "sheets",
    sheets: [
      { month: "March", day: 15, weekday: "Wed" },
      { month: "June", day: 23, ask: "weekday" },
      { month: "June", weekday: "Fri", ask: "day" },
    ],
  };
  const { svg, width } = draw(scene);
  assert.ok(width <= 640);
  assert.equal(parts(svg, "sheet"), 3);
  assert.equal(written(svg, "15"), 1);
  assert.equal(written(svg, "23"), 1);
  assert.equal(written(svg, "Wednesday"), 1);
  assert.equal(written(svg, "Friday"), 1);
  assert.equal(written(svg, "June"), 2);
  assert.equal(svg.split('stroke-dasharray="5 4"').length - 1, 2);
  assert.equal(
    calendar.describe(scene),
    "3 torn-off calendar sheets in a row. Sheet 1: March, 15, Wednesday. Sheet 2: June, 23, ?. Sheet 3: June, ?, Friday.",
  );
});

test("dates are said as ordinals", () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 30, 31].map(ordinal), [
    "1st",
    "2nd",
    "3rd",
    "4th",
    "11th",
    "12th",
    "13th",
    "21st",
    "22nd",
    "23rd",
    "30th",
    "31st",
  ]);
});

test("each limit refuses with its path", () => {
  const page = { kind: "calendar", first: "Mon", days: 30 };
  const strip = { kind: "calendar", style: "strip", start: 1, count: 7 };
  const cases: [Obj, string][] = [
    [
      { kind: "calendar", style: "year", first: "Mon", days: 30 },
      "style: must be one of month, strip, sheets",
    ],
    [{ kind: "calendar", days: 30 }, "first: give the weekday of the 1st"],
    [{ ...page, first: "Monday" }, "first: must be one of Mon, Tue, Wed, Thu, Fri, Sat, Sun"],
    [{ ...page, days: 32 }, "days: must be from 28 to 31"],
    [{ kind: "calendar", first: "Mon" }, "days: must be a whole number"],
    [{ ...page, weekStart: "Sat" }, "weekStart: must be one of Mon, Sun"],
    [{ ...page, month: "The month of May" }, "month: at most 12 characters"],
    [{ ...page, color: "teal" }, "color: must be a colour"],
    [{ ...page, start: 3 }, 'start: a calendar of style "month" has no start'],
    [{ ...strip, weekStart: "Sun" }, 'weekStart: a calendar of style "strip" has no weekStart'],
    [{ ...page, size: 2 }, "scene.size: not a member of this kind"],
    [{ ...page, ask: [31] }, "ask[0]: the calendar shows no date 31"],
    [{ ...page, ask: [3, 3] }, "ask[1]: names the 3rd twice"],
    [{ ...page, ask: Array.from({ length: 11 }, (_, i) => i + 1) }, "ask: must hold at most 10"],
    [{ ...page, blots: [0] }, "blots[0]: must be from 1 to 31"],
    [{ ...page, ask: [5], blots: [5] }, "blots[0]: the 5th is asked"],
    [
      { ...page, blots: Array.from({ length: 30 }, (_, i) => i + 1) },
      "blots: at least one date must show",
    ],
    [{ ...page, marks: [{ day: 3 }] }, "marks[0]: give a colour, a thing or both"],
    [{ ...page, marks: [{ day: 3, color: "teal" }] }, "marks[0].color: must be a colour"],
    [{ ...page, marks: [{ day: 3, thing: "fruit.durian" }] }, 'marks[0].thing: "fruit.durian"'],
    [
      { ...page, marks: [{ day: 3, thing: { ask: true } }] },
      "marks[0].thing: must be an object or a drawn thing",
    ],
    [
      { ...page, marks: [{ day: 31, color: "red" }] },
      "marks[0].day: the calendar shows no date 31",
    ],
    [
      {
        ...page,
        marks: [
          { day: 3, color: "red" },
          { day: 3, color: "blue" },
        ],
      },
      "marks[1].day: the 3rd is marked twice",
    ],
    [
      { ...page, blots: [3], marks: [{ day: 3, color: "red" }] },
      "marks[0].day: the 3rd is under a blot",
    ],
    [
      { ...page, marks: [{ day: 3, color: "red", size: 2 }] },
      "marks[0].size: not a member of this kind",
    ],
    [{ kind: "calendar", style: "strip", count: 7 }, "start: must be a whole number"],
    [{ ...strip, count: 15 }, "count: must be from 2 to 14"],
    [{ ...strip, count: 1 }, "count: must be from 2 to 14"],
    [{ ...strip, start: 31, days: 30 }, "start: a month of 30 days has no date 31"],
    [{ ...strip, ask: [9] }, "ask[0]: the calendar shows no date 9"],
    [{ kind: "calendar", style: "sheets" }, "sheets: must be a list"],
    [{ kind: "calendar", style: "sheets", sheets: [] }, "sheets: must hold at least 1"],
    [
      { kind: "calendar", style: "sheets", sheets: Array.from({ length: 6 }, () => ({ day: 1 })) },
      "sheets: must hold at most 5",
    ],
    [
      { kind: "calendar", style: "sheets", sheets: [{ month: "May" }] },
      'sheets[0].day: give the date, or "ask": "day"',
    ],
    [
      { kind: "calendar", style: "sheets", sheets: [{ day: 32 }] },
      "sheets[0].day: must be from 1 to 31",
    ],
    [
      { kind: "calendar", style: "sheets", sheets: [{ day: 3, weekday: "Monday" }] },
      "sheets[0].weekday: must be one of Mon",
    ],
    [
      { kind: "calendar", style: "sheets", sheets: [{ day: 3, month: "September!" }] },
      "sheets[0].month: at most 9 characters",
    ],
    [
      { kind: "calendar", style: "sheets", sheets: [{ day: 3, ask: "day" }] },
      "sheets[0].day: the sheet asks its day, so it shows none",
    ],
    [
      { kind: "calendar", style: "sheets", sheets: [{ day: 3, ask: "year" }] },
      "sheets[0].ask: must be one of day, weekday, month",
    ],
    [
      { kind: "calendar", style: "sheets", sheets: [{ day: 3, color: "red" }] },
      "sheets[0].color: not a member of this kind",
    ],
    [
      { kind: "calendar", style: "sheets", sheets: [{ day: 3 }], first: "Mon" },
      'first: a calendar of style "sheets" has no first',
    ],
  ];
  for (const [scene, problem] of cases) {
    const found = problems(scene);
    assert.ok(
      found.some((p) => p.startsWith(problem)),
      `${JSON.stringify(scene)}: expected "${problem}", got ${JSON.stringify(found)}`,
    );
  }
});

test("every example passes check, keeps within 640 pixels, and gives the same bytes twice", () => {
  const read = (folder: string) =>
    JSON.parse(
      readFileSync(resolve(import.meta.dirname, `../examples/${folder}/calendar.json`), "utf8"),
    ) as Obj[];
  const scenes = read("scenes");
  const grades = read("grades");
  assert.ok(scenes.length >= 11);
  assert.equal(grades.length, scenes.length);
  for (const [i, scene] of scenes.entries()) {
    const { svg, width } = draw(scene);
    assert.ok(width <= 640, `example ${i + 1}: ${width} wide`);
    assert.equal(svg, draw(structuredClone(scene)).svg, `example ${i + 1}`);
    assert.ok(calendar.describe(scene).length > 40);
    const g = grades[i]!;
    assert.ok(Number.isInteger(g.grade) && (g.grade as number) >= 1 && (g.grade as number) <= 6);
    assert.ok(String(g.why).split(" ").length <= 12, `grade ${i + 1}: why too long`);
  }
});

test("a month page may ask the names of weekdays: a question mark heads their columns, and the words name columns by place", () => {
  const all = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const scene = {
    kind: "calendar",
    month: "May",
    first: "Wed",
    days: 31,
    askWeekdays: all,
    ask: [20],
    marks: [{ day: 20, color: "yellow" }],
  };
  const { svg } = draw(scene);
  for (const w of all) assert.equal(written(svg, w), 0, w);
  // seven heads and one date, each a question mark in a dashed ring
  assert.equal(svg.split('stroke-dasharray="5 4"').length - 1, 8);
  const words = calendar.describe(scene);
  assert.equal(
    words,
    "A calendar page for May: 31 days in 5 rows of weeks, in 7 columns headed, from left to right: ?, ?, ?, ?, ?, ?, ?. Row 1: empty, empty, 1, 2, 3, 4, 5. Row 2: 6, 7, 8, 9, 10, 11, 12. Row 3: 13, 14, 15, 16, 17, 18, 19. Row 4: ?, 21, 22, 23, 24, 25, 26. Row 5: 27, 28, 29, 30, 31, empty, empty. The question mark in row 4 in the 1st column is coloured yellow.",
  );
  assert.doesNotMatch(words, /day\b|Mon|Wed/);
  const one = { kind: "calendar", first: "Sat", days: 30, weekStart: "Sun", askWeekdays: ["Sat"] };
  const drawnOne = draw(one).svg;
  assert.equal(written(drawnOne, "Sat"), 0);
  assert.equal(written(drawnOne, "Sun"), 1);
  assert.equal(
    calendar.describe(one),
    "A calendar page: 30 days in 6 rows of weeks, in 7 columns headed, from left to right: Sunday, Monday, Tuesday, Wednesday, Thursday, Friday, ?. The 1st is in the first row in the 7th column, and the dates follow in order, a row for each week, up to the 30th.",
  );
  assert.deepEqual(problems({ ...one, askWeekdays: ["Sat", "Sat"] }), [
    "askWeekdays[1]: names Sat twice",
  ]);
  assert.deepEqual(problems({ ...one, askWeekdays: ["Caturday"] }), [
    "askWeekdays[0]: must be one of Mon, Tue, Wed, Thu, Fri, Sat, Sun",
  ]);
  assert.deepEqual(problems({ ...one, askWeekdays: [] }), ["askWeekdays: must hold at least 1"]);
  assert.deepEqual(
    problems({ kind: "calendar", style: "strip", start: 1, count: 5, askWeekdays: ["Mon"] }),
    [
      'askWeekdays: a calendar of style "strip" has no askWeekdays; it has month, first, monthFirst, days, start, count, marks, ask, blots, color',
    ],
  );
});

const ru = new Tongue("ru");

test("the words of a month page in Russian name its month, its columns and its marks", () => {
  assert.equal(
    calendar.describe(
      {
        kind: "calendar",
        month: "July",
        first: "Tue",
        days: 31,
        marks: [
          { day: 18, color: "red" },
          { day: 3, thing: "animal.fish" },
          { day: 5, color: "yellow", thing: "fruit.apple" },
        ],
      },
      ru,
    ),
    "Страница календаря за июль: 31 день, 5 рядов, по ряду на неделю, столбцы от понедельника до воскресенья. 1-е число стоит в первом ряду под вторником, дальше числа идут по порядку, по ряду на неделю, до 31-го. 18-е число закрашено красным. 3-е число: на нём нарисована рыбка. 5-е число закрашено жёлтым, и на нём нарисовано яблоко.",
  );
  assert.equal(
    calendar.describe(
      {
        kind: "calendar",
        weekStart: "Sun",
        first: "Sat",
        days: 30,
        askWeekdays: ["Mon"],
        ask: [20],
        blots: [1],
        marks: [{ day: 20, color: "green" }],
      },
      ru,
    ),
    "Страница календаря: 30 дней, 6 рядов, по ряду на неделю, 7 столбцов, слева направо подписаны: воскресенье, ?, вторник, среда, четверг, пятница, суббота. Ряд 1: пусто, пусто, пусто, пусто, пусто, пусто, клякса. Ряд 2: 2, 3, 4, 5, 6, 7, 8. Ряд 3: 9, 10, 11, 12, 13, 14, 15. Ряд 4: 16, 17, 18, 19, ?, 21, 22. Ряд 5: 23, 24, 25, 26, 27, 28, 29. Ряд 6: 30, пусто, пусто, пусто, пусто, пусто, пусто. Знак вопроса в ряду 4 в столбце 5 закрашен зелёным.",
  );
});

test("the words of a strip and of sheets in Russian say every day in order", () => {
  assert.equal(
    calendar.describe(
      {
        kind: "calendar",
        style: "strip",
        month: "June – July",
        first: "Sat",
        start: 29,
        count: 4,
        days: 30,
        ask: [1],
        blots: [30],
        marks: [{ day: 1, color: "yellow" }],
      },
      ru,
    ),
    "Полоска календаря с подписью «Июнь – Июль»: 4 дня подряд, слева направо: суббота 29, воскресенье клякса, понедельник ?, вторник 2. Третья клетка, со знаком вопроса, закрашена жёлтым.",
  );
  assert.equal(
    calendar.describe(
      {
        kind: "calendar",
        style: "sheets",
        sheets: [
          { month: "March", day: 6, weekday: "Mon" },
          { month: "March", weekday: "Thu", ask: "day" },
          { day: 31, ask: "month" },
          { day: 31, ask: "weekday" },
        ],
      },
      ru,
    ),
    "4 листка отрывного календаря в ряд. Листок 1: март, 6, понедельник. Листок 2: март, ?, четверг. Листок 3: ?, 31. Листок 4: 31, ?.",
  );
  assert.equal(
    calendar.describe({ kind: "calendar", style: "sheets", sheets: [{ day: 12 }] }, ru),
    "Листок отрывного календаря: 12.",
  );
});

test("a calendar draws its months and weekdays in Russian, and a month of its own words by the texts", () => {
  const page = render({ kind: "calendar", month: "May", first: "Wed", days: 31 }, noto, {
    lang: "ru",
  }).svg;
  assert.deepEqual(drawnWords(page).slice(0, 8), ["Май", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"]);
  const strip = render(
    { kind: "calendar", style: "strip", first: "Fri", start: 1, count: 3 },
    noto,
    { lang: "ru" },
  ).svg;
  assert.deepEqual(drawnWords(strip).slice(0, 3), ["Пт", "Сб", "Вс"]);
  const sheets = render(
    {
      kind: "calendar",
      style: "sheets",
      sheets: [1, 2, 3, 4, 5].map((d) => ({ month: "September", day: d, weekday: "Mon" })),
    },
    noto,
    { lang: "ru" },
  ).svg;
  assert.ok(drawnWords(sheets).includes("Сентябрь"));
  // The longest name of a day keeps within the narrowest sheet.
  const monday = /font-size="([\d.]+)"[^>]*>Понедельник</.exec(sheets);
  assert.ok(monday && Number(monday[1]) * 6.28 <= 108 - 8 + 0.5, monday?.[1]);
  assert.throws(
    () =>
      render({ kind: "calendar", month: "Spring", first: "Mon", days: 30 }, noto, { lang: "ru" }),
    /"Spring": no words in ru/,
  );
  const spring = render({ kind: "calendar", month: "Spring", first: "Mon", days: 30 }, noto, {
    lang: "ru",
    texts: { Spring: "Весна" },
  });
  assert.ok(drawnWords(spring.svg).includes("Весна"));
  assert.match(spring.alt, /^Страница календаря за Весна:/);
});

test("every example of calendars has its words in Russian, in the picture and in its text", () => {
  for (const [i, scene] of examples("calendar").entries()) {
    const said = render(scene, noto, { lang: "ru" });
    assert.deepEqual(latin(said.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(said.svg).join(" ")), [], `example ${i + 1}`);
  }
});

test("a strip may tell the weekday of the 1st, and its first cell is held to it", () => {
  const strip = { kind: "calendar", style: "strip", start: 10, count: 5, days: 31 };
  // The 10th is two weekdays after the 1st.
  assert.deepEqual(problems({ ...strip, first: "Wed", monthFirst: "Mon" }), []);
  assert.deepEqual(problems({ ...strip, first: "Mon", monthFirst: "Mon" }), [
    "first: the strip starts on the 10th, a Wednesday where the 1st is a Monday, not a Monday",
  ]);
  assert.deepEqual(problems({ ...strip, monthFirst: "Mon" }), [
    "monthFirst: holds the weekday in first to account; give first",
  ]);
  assert.match(
    problems({ ...strip, first: "Wed", monthFirst: "Monday" })[0]!,
    /^monthFirst: must be/,
  );
  assert.match(
    problems({ kind: "calendar", style: "month", first: "Mon", days: 31, monthFirst: "Mon" })[0]!,
    /^monthFirst: /,
  );
  const told = { ...strip, first: "Wed" };
  assert.equal(draw({ ...told, monthFirst: "Mon" }).svg, draw(told).svg);
});
