import assert from "node:assert/strict";
import { test } from "node:test";
import { checkTask } from "../src/solve/index.ts";
import { asker, lot, offers, once, turns } from "./uses.ts";

const { found, left, refused } = asker("signs");
const week = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const full = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const day = { ask: "talk-day", want: "day" };
const many = { ask: "talk-day", want: "how-many" };
const own = { ask: "talk-day", want: "lying-day" };
const lie = (by: string, off: number, lies = true, on = 0, of = by) => ({ by, on, of, off, lies });

/** tableOf is a grid of the days of the week, a speaker's days of lies purple. */
const tableOf = (lies: Record<string, string[]>) => ({
  kind: "grid",
  rowLabels: Object.keys(lies),
  colLabels: week,
  cells: Object.values(lies).map((days) =>
    week.map((d) => (days.includes(d) ? { fill: "purple" } : "")),
  ),
});
const parrots = { Kit: ["Mon", "Wed", "Fri"], Rio: ["Thu", "Fri", "Sat"] };
const talk = [
  { by: "Kit", of: "Rio", off: 1, lies: true },
  { by: "Rio", of: "Rio", off: -1, lies: true },
];

test("talk-day finds the day from a table or from the days told", () => {
  assert.equal(found(day, { said: talk }, tableOf(parrots)), "Thursday");
  assert.equal(found(day, { lies: parrots, said: talk }), "Thursday");
  const task = {
    solver: "signs",
    scene: tableOf(parrots),
    question: day,
    givens: { said: talk },
    options: offers("Monday", "Wednesday", "Thursday", "Friday", "Sunday").options,
    key: 2,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
  const more = tableOf({ ...parrots, Sam: [] });
  assert.deepEqual(checkTask({ ...task, scene: more }), [
    "scene: cells[2] is a fact the solver did not read; the task does not need it",
  ]);
  const both = { lies: { K: ["Mon", "Tue", "Fri"] }, said: [lie("K", -1), lie("K", 1)] };
  assert.equal(found(day, both), "Friday");
  const running = {
    lies: { K: ["Wed", "Sat", "Sun"] },
    said: [lie("K", -1), lie("K", -1, true, 1)],
  };
  assert.equal(found(day, running), "Wednesday");
});

test("talk-day counts the days on which all of it can be said", () => {
  const first = ["Mon", "Tue", "Wed"];
  const yesterday = { lies: { Leo: first }, said: [lie("Leo", -1)] };
  assert.equal(found(many, yesterday), 2);
  assert.deepEqual(left(day, yesterday), ["Monday", "Thursday"]);
  assert.equal(found(day, yesterday), "several days fit: Monday, Thursday");
  const two = {
    lies: { Leo: first, Mia: ["Thu", "Fri", "Sat"] },
    said: [lie("Leo", 1, false), lie("Mia", 1, false)],
  };
  assert.equal(found(many, two), 4);
  // Nobody can say that he lies today.
  const now = { lies: { Leo: first }, said: [{ by: "Leo", of: "Leo", lies: true }] };
  assert.equal(found(many, now), 0);
  assert.equal(found(day, now), "on no day of the week can all of it be said");
});

test("talk-day finds the one day of lies that is not known", () => {
  const robot = {
    lies: { robot: 1 },
    said: [
      { by: "robot", "lies-on": ["Wed", "Sat"] },
      { by: "robot", on: 1, is: ["Tue", "Wed"] },
      { by: "robot", on: 2, "lies-on": ["Thu", "Fri"] },
    ],
  };
  assert.equal(found(own, robot), "Wednesday");
  assert.deepEqual(left(own, { lies: { robot: 1 }, said: [robot.said[1]] }), full);
});

test("talk-day agrees with a walk over every week, day by day", () => {
  const next = lot(11);
  const some = (least: number, most: number) => {
    const days = week.filter(() => next(3) === 0).slice(0, most);
    return days.length < least ? week.slice(0, least) : days;
  };
  for (let round = 0; round < 250; round++) {
    const unknown = next(2) === 1;
    const lies: Record<string, string[] | number> = { A: some(0, 7), B: unknown ? 1 : some(0, 7) };
    const spoken = Array.from({ length: 2 + next(3) }, () => {
      const by = "AB"[next(2)]!;
      const on = next(7);
      const form = next(by === "B" && unknown ? 3 : 2);
      if (form === 2) return { by, on, "lies-on": some(1, 6) };
      if (form === 1) return { by, on, is: some(1, 6) };
      return { by, on, of: "AB"[next(2)]!, off: next(7) - 3, lies: next(2) === 1 };
    });
    spoken.push({ by: "A", on: 0, of: "B", off: 0, lies: next(2) === 1 });
    const said = once(spoken);
    const firsts = new Set<string>();
    const hidden = new Set<string>();
    for (const b of unknown ? week.map((d) => [d]) : [lies.B as string[]])
      for (let first = 0; first < 7; first++) {
        const days: Record<string, string[]> = { A: lies.A as string[], B: b };
        const fine = said.every((s) => {
          const at = first + s.on;
          const here = week[at % 7]!;
          const true_ =
            "is" in s
              ? s.is!.includes(here)
              : "lies-on" in s
                ? s["lies-on"]!.includes(b[0]!)
                : days[s.of!]!.includes(week[(at + 7 + s.off!) % 7]!) === s.lies;
          return days[s.by]!.includes(here) ? !true_ : true_;
        });
        if (!fine) continue;
        firsts.add(full[first]!);
        hidden.add(full[week.indexOf(b[0]!)]!);
      }
    const label = JSON.stringify({ lies, said });
    const same = (question: object, days: Set<string>) => {
      if (days.size === 1) assert.equal(found(question, { lies, said }), [...days][0], label);
      else
        assert.deepEqual(
          left(question, { lies, said }),
          full.filter((d) => days.has(d)),
          label,
        );
    };
    same(day, firsts);
    if (unknown) same(own, hidden);
    else assert.equal(found(many, { lies, said }), firsts.size, label);
  }
});

test("talk-day refuses what it does not read, each with its path", () => {
  const said = [lie("Kit", -1)];
  const lies = { Kit: ["Mon"] };
  const bad = (givens: object, question: object = day, scene?: unknown) =>
    refused(question, givens, scene);
  assert.deepEqual(bad({ lies, said }, { ask: "talk-day", want: "when" }), [
    "question.want: must be one of day, lying-day, how-many",
  ]);
  assert.match(bad({ said })[0]!, /^givens\.lies: must say when each speaker lies/);
  assert.deepEqual(bad({ lies: { Kit: ["Mon", "Mon", "Moon"] }, said }), [
    "givens.lies.Kit[1]: Mon stands twice",
    "givens.lies.Kit[2]: must be one of Mon, Tue, Wed, Thu, Fri, Sat, Sun",
  ]);
  assert.deepEqual(bad({ lies: { Kit: 4 }, said }), ["givens.lies.Kit: must be from 1 to 3"]);
  assert.deepEqual(bad({ lies: { " ": 1 }, said }), [
    "givens.lies: a name is a text of 1 to 20 characters",
  ]);
  assert.deepEqual(bad({ lies: {}, said }), ["givens.lies: must name one to three"]);
  assert.deepEqual(bad({ lies: { ...lies, Rio: [] }, said }), [
    "givens.lies.Rio: nobody says anything of Rio",
  ]);
  const form = /^givens\.said\[0\]: must hold by and one of lies, is and lies-on/;
  assert.match(bad({ lies, said: [{ by: "Kit" }] })[0]!, form);
  assert.match(bad({ lies, said: ["Kit"] })[0]!, form);
  assert.deepEqual(bad({ lies, said: [{ by: "Bo", of: "Al", off: 4, lies: 1, on: 7 }] }), [
    "givens.said[0].by: must be one of the speakers: Kit",
    "givens.said[0].on: must be from 0 to 6",
    "givens.said[0].of: must be one of the speakers: Kit",
    "givens.said[0].off: must be from -3 to 3",
    "givens.said[0].lies: must be true or false",
  ]);
  assert.deepEqual(bad({ lies, said: [{ by: "Kit", is: week, off: 1 }] }), [
    "givens.said[0].off: not a member of a sentence with is",
    "givens.said[0].is: must hold at most 6",
  ]);
  assert.deepEqual(bad({ lies: { Kit: 2 }, said: [{ by: "Kit", "lies-on": ["Mon"] }] }), [
    "givens.said[0].lies-on: speaks of one day of lies, and Kit has 2",
  ]);
  assert.deepEqual(bad({ lies: { Kit: 1 }, said }, many), [
    "givens.lies: how-many needs the days on which each speaker lies, not how many",
  ]);
  assert.deepEqual(bad({ lies, said }, own), [
    "givens.lies: lying-day needs one speaker with lies 1, and the days of the rest",
  ]);
  const grid = tableOf(lies);
  const table = (more: object) => bad({ said }, day, { ...grid, ...more });
  assert.deepEqual(bad({ said, lies }, day, grid), [
    "givens.lies: the scene shows when each speaker lies",
  ]);
  assert.deepEqual(table({ walls: "all" }), [
    "walls: talk-day reads the rows of the speakers and their cells alone",
  ]);
  assert.deepEqual(table({ rowLabels: undefined }), [
    "rowLabels: must name the speaker of each row, no two the same",
  ]);
  assert.deepEqual(table({ colLabels: ["Mon", ...week.slice(0, 6)] }), [
    "colLabels: must be the seven weekdays, Mon, Tue, Wed, Thu, Fri, Sat, Sun",
  ]);
  const row = (...cells: unknown[]) => [[...cells, ...week.slice(cells.length).map(() => "")]];
  assert.deepEqual(table({ cells: row({ fill: "purple" }, { fill: "red" }) }), [
    "cells: the days of lies are all filled in one colour",
  ]);
  assert.deepEqual(table({ cells: row("x", { text: "x", fill: "red" }, null) }), [
    'cells[0][0]: must be empty, "", or filled on a day of lies',
    'cells[0][1]: must be empty, "", or filled on a day of lies',
    'cells[0][2]: must be empty, "", or filled on a day of lies',
  ]);
  const four = { A: [], B: [], C: [], D: [] };
  assert.deepEqual(bad({ said: [lie("A", 1)] }, day, tableOf(four)), [
    "cells: talk-day reads one to three rows, a speaker each",
  ]);
});

test("talk-day refuses a sentence told twice, whatever is left out of it", () => {
  const twice = ["givens.said[1]: tells what givens.said[0] tells already"];
  const lies = { K: ["Mon", "Tue"] };
  const yes = { by: "K", of: "K", lies: true };
  assert.deepEqual(refused(day, { lies, said: [yes, { ...yes, on: 0, off: 0 }] }), twice);
  const is = { by: "K", is: ["Sat", "Sun"] };
  assert.deepEqual(
    refused(many, { lies, said: [is, { on: 0, is: ["Sun", "Sat"], by: "K" }] }),
    twice,
  );
  const on = { by: "K", "lies-on": ["Mon"] };
  assert.deepEqual(refused(own, { lies: { K: 1 }, said: [on, on] }), twice);
  // The same words on another day are another fact.
  assert.equal(found(many, { lies, said: [is, { ...is, on: 1 }] }), 3);
});
