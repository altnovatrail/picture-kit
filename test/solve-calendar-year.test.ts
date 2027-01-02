import assert from "node:assert/strict";
import { test } from "node:test";
import { dayWords, weekdays } from "../src/kinds/calendar.ts";
import { months } from "../src/solve/calendar.ts";
import { asks } from "./asks.ts";

const { answer, open, refused } = asks("calendar");
const sheet = (month: string, day: number, weekday: string) => ({
  kind: "calendar",
  style: "sheets",
  sheets: [{ month, day, weekday }],
});
const same = (want: string) => ({ ask: "same-date", want });
const none = undefined;

/** The weekday, 0 for Monday, of a date of a year, by the calendar of the language itself. */
const weekdayOf = (year: number, month: number, day: number) =>
  (new Date(Date.UTC(year, month, day)).getUTCDay() + 6) % 7;
/** Fourteen years hold every beginning of an ordinary year and of a leap one. */
const years = Array.from({ length: 28 }, (_, i) => 2001 + i);
const kindOf = (year: number) => (year % 4 === 0 ? "leap" : "ordinary");

test("same-date follows one date through the months of a year", () => {
  const ten = { date: 10, weekday: "Sat", times: 3, year: "ordinary" };
  assert.deepEqual(answer(none, same("january"), ten), { text: "Monday" });
  const february = sheet("February", 1, "Sun");
  assert.deepEqual(answer(february, same("next"), { year: "leap" }), { text: "August" });
  const january = sheet("January", 1, "Wed");
  assert.deepEqual(answer(january, same("page"), { year: "ordinary" }), { text: "October" });
  assert.deepEqual(answer(january, same("page"), { year: "leap" }), { text: "July" });
  assert.deepEqual(answer(none, same("most")), { number: 3 });
  assert.deepEqual(answer(none, same("fewest"), { date: 13, weekday: "Fri" }), { number: 1 });
  assert.deepEqual(answer(none, same("happens"), { times: 0 }), { truth: false });
  assert.deepEqual(answer(none, same("happens"), { times: 3, year: "leap" }), { truth: true });
});

test("same-date agrees with the years of the calendar", () => {
  for (const date of [1, 13, 28]) {
    const made = new Map<string, Set<string>>();
    for (const year of years) {
      const kind = kindOf(year);
      const falls = months.map((_, m) => weekdayOf(year, m, date));
      weekdays.forEach((weekday, w) => {
        const key = `${kind} ${weekday} ${falls.filter((f) => f === w).length}`;
        made.set(key, (made.get(key) ?? new Set()).add(weekdays[weekdayOf(year, 0, 1)]!));
      });
      months.forEach((month, m) => {
        const scene = sheet(month, date, weekdays[falls[m]!]!);
        const count = falls.filter((f) => f === falls[m]).length;
        assert.deepEqual(answer(scene, same("months"), { year: kind }), { number: count });
        const fridays = falls.filter((f) => f === 4).length;
        assert.deepEqual(answer(scene, same("months"), { year: kind, weekday: "Fri" }), {
          number: fridays,
        });
        const next = months.find((_, k) => k > m && falls[k] === falls[m]);
        if (next) assert.deepEqual(answer(scene, same("next"), { year: kind }), { text: next });
        else assert.deepEqual(open(scene, same("next"), { year: kind }), []);
        const days = (k: number) => new Date(Date.UTC(year, k + 1, 0)).getUTCDate();
        const pages = months.filter(
          (_, k) => k !== m && falls[k] === falls[m] && days(k) === days(m),
        );
        if (pages.length === 1)
          assert.deepEqual(answer(scene, same("page"), { year: kind }), { text: pages[0] });
        else
          assert.deepEqual(
            open(scene, same("page"), { year: kind }),
            pages.map((text) => ({ text })),
          );
      });
    }
    for (const year of ["ordinary", "leap"])
      for (const weekday of ["Mon", "Fri"])
        for (const times of [0, 1, 2, 3]) {
          const fits = weekdays.filter((w) => made.get(`${year} ${weekday} ${times}`)?.has(w));
          const givens = { date, weekday, times, year };
          const texts = fits.map((w) => ({ text: dayWords[w] }));
          if (fits.length === 1) assert.deepEqual(answer(none, same("january"), givens), texts[0]);
          else assert.deepEqual(open(none, same("january"), givens), texts);
          const there = [...made.keys()].some((k) => k.startsWith(year) && k.endsWith(` ${times}`));
          assert.deepEqual(answer(none, same("happens"), { times, year }), { truth: there });
        }
  }
});

test("same-date refuses what it does not read", () => {
  const page = sheet("January", 1, "Wed");
  assert.match(refused(page, same("most")), /"most" reads no scene/);
  assert.match(refused(none, same("next"), { year: "leap" }), /one torn-off sheet/);
  assert.match(refused(page, same("next")), /givens\.year: must be one of/);
  assert.match(refused(page, same("next"), { year: "leap", date: 3 }), /date: not a member/);
  assert.match(refused(none, same("january"), { date: 29, weekday: "Fri" }), /from 1 to 28/);
  assert.match(refused(none, same("often")), /question\.want/);
  assert.match(refused(none, same("most"), [] as never), /givens: must be an object/);
  const late = sheet("Jan", 31, "Wed");
  assert.match(refused(late, same("page"), { year: "leap" }), /whole name of a month.*\n.*1 to 28/);
  const bare = { ...page, sheets: [{ month: "January", day: 1, ask: "weekday" }] };
  assert.match(refused(bare, same("page"), { year: "leap" }), /must show the weekday/);
  const two = { ...page, sheets: [...page.sheets, ...page.sheets] };
  assert.match(refused(two, same("page"), { year: "leap" }), /reads one torn-off sheet/);
});

const count = (form: string, rule: object, more: object = {}) =>
  answer(none, { ask: "how-many-dates" }, { form, rule, ...more });

test("how-many-dates counts what is written by a rule", () => {
  assert.deepEqual(count("ddmm", { mirror: true }), { number: 6 });
  assert.deepEqual(count("ddmm", { swapped: true }), { number: 132 });
  assert.deepEqual(count("ddmm", { product: 36 }), { number: 6 });
  assert.deepEqual(count("ddmm", { only: [0, 1, 2] }), { number: 40 });
  assert.deepEqual(count("hhmm", { mirror: true }), { number: 16 });
  assert.deepEqual(count("ddmmyyyy", { mirror: true }, { from: 2000, to: 2999 }), { number: 60 });
  assert.deepEqual(count("ddmmyyyy", { mirror: true }, { from: 1000, to: 1999 }), { number: 61 });
  assert.deepEqual(count("ddmm", { product: 372 }), { number: 1 });
  assert.deepEqual(count("ddmm", { product: 371 }), { number: 0 });
});

test("how-many-dates agrees with writing every date of some centuries", () => {
  const [from, to] = [1895, 2105];
  const tell: [object, (written: string, day: number, month: number) => boolean][] = [
    [{ mirror: true }, (w) => w === [...w].reverse().join("")],
    [{ product: 58 }, (_, day, month) => day * month === 58],
    [{ only: [0, 2, 9] }, (w) => /^[029]+$/.test(w)],
  ];
  const counts = tell.map(() => 0);
  for (let t = Date.UTC(from, 0, 1); t <= Date.UTC(to, 11, 31); t += 86_400_000) {
    const at = new Date(t);
    const [day, month] = [at.getUTCDate(), at.getUTCMonth() + 1];
    const two = (n: number) => String(n).padStart(2, "0");
    const written = `${two(day)}${two(month)}${at.getUTCFullYear()}`;
    tell.forEach(([, fits], i) => {
      if (fits(written, day, month)) counts[i]!++;
    });
  }
  tell.forEach(([rule], i) => {
    assert.deepEqual(count("ddmmyyyy", rule, { from, to }), { number: counts[i] });
  });
  const times = Array.from({ length: 24 }, (_, h) =>
    Array.from({ length: 60 }, (_, m) => `${h < 10 ? "0" : ""}${h}${m < 10 ? "0" : ""}${m}`),
  ).flat();
  assert.deepEqual(count("hhmm", { only: [0, 3, 5] }), {
    number: times.filter((t) => /^[035]+$/.test(t)).length,
  });
});

test("how-many-dates refuses rules that do not go with the form", () => {
  const q = { ask: "how-many-dates" };
  const no = (givens: object) => refused(none, q, givens);
  const mirror = { mirror: true };
  assert.match(no({ form: "ddmm", rule: mirror, from: 2000 }), /givens\.from: not a member/);
  assert.match(no({ form: "ddmmyyyy", rule: mirror, from: 2000 }), /givens\.to/);
  assert.match(no({ form: "ddmmyyyy", rule: mirror, from: 2000, to: 1999 }), /is below givens/);
  assert.match(no({ form: "hhmm", rule: { product: 4 } }), /of a day and a month, not of a time/);
  assert.match(no({ form: "hhmm", rule: { swapped: true } }), /goes with "ddmm"/);
  assert.match(no({ form: "ddmm", rule: { mirror: 1 } }), /must be true/);
  assert.match(no({ form: "ddmm", rule: { ...mirror, product: 3 } }), /must be one of/);
  assert.match(no({ form: "ddmm", rule: { only: [1, 1, 12] } }), /named twice\n.*from 0 to 9/);
  assert.match(no({ form: "mmdd", rule: mirror }), /givens\.form/);
  const scene = sheet("January", 1, "Wed");
  assert.match(refused(scene, q, { form: "ddmm", rule: mirror }), /reads no scene/);
});
