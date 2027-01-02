import assert from "node:assert/strict";
import { test } from "node:test";
import { checkTask, prove } from "../src/solve/index.ts";
import { candidates, enumerated as found, once, rowOf, turns, unasked } from "./uses.ts";

const ask = (want?: string) => ({ ask: "by-answers", ...(want === undefined ? {} : { want }) });
const keep = (by: string[], clue: object, said: string) => ({ by, keep: clue, said });
const liar = (by: string[], said: string) => ({ by, liar: true, said });
const shared = (by: number) => ({ leaves: { by, left: 0 } });
const even = { parity: "even" };
const above = (n: number) => ({ "more-than": n });
const shape = (name: string, color: string) => ({ shape: name, color });

test("by-answers finds the hidden number from answers that liars turn round", () => {
  const through = ["Ida", "Jon"];
  const twins = {
    from: 1,
    to: 9,
    people: through,
    liars: 1,
    answers: [
      keep(through, above(5), "yes"),
      keep(through, even, "yes"),
      keep(through, shared(3), "no"),
    ],
  };
  assert.equal(found(ask(), twins), 3);
  const robot = {
    from: 10,
    to: 40,
    people: ["robot"],
    answers: [
      keep(["robot"], shared(7), "no"),
      keep(["robot"], even, "yes"),
      // That it is more than 0 is known beforehand: the robot lies.
      keep(["robot"], above(0), "no"),
      keep(["robot"], above(30), "yes"),
    ],
  };
  assert.equal(found(ask("hidden"), robot), 21);
  assert.equal(found(ask("who"), robot), "robot");
  const cards = { people: through, liars: 1, answers: [keep(through, above(4), "no")] };
  const five = rowOf("1", "2", "3", "4", "5");
  assert.equal(found(ask(), cards, five), 5);
  const herself = {
    from: 1,
    to: 10,
    people: ["Ida"],
    answers: [
      keep(["Ida", "Ida"], above(6), "yes"),
      keep(["Ida", "Ida"], even, "no"),
      keep(["Ida", "Ida"], shared(3), "yes"),
    ],
  };
  assert.equal(found(ask(), herself), 9);
  const task = {
    solver: "enumerate",
    scene: five,
    question: ask(),
    givens: cards,
    options: [{ number: 4 }, { number: 5 }, { undecided: true }],
    key: 1,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
});

test("by-answers finds who is sure to lie, asked of liars alone", () => {
  const two = { people: ["Jon", "Fay"], answers: [liar(["Jon", "Fay"], "yes")] };
  assert.equal(found(ask("who"), two), "Jon");
  const either = { people: ["Jon", "Fay"], liars: 1, answers: [liar(["Jon"], "no")] };
  assert.equal(found(ask("who"), either), "no one of the people is sure to lie");
  assert.deepEqual(candidates(ask("who"), either), ["Jon", "Fay"]);
  const both = { ...two, liars: 2 };
  assert.equal(found(ask("who"), both), "Jon and Fay are all sure to lie");
  assert.deepEqual(candidates(ask("who"), both), []);
  // Nobody can call himself a liar.
  const never = { people: ["Jon"], answers: [liar(["Jon"], "yes")] };
  assert.equal(found(ask("who"), never), "nothing fits all the answers");
});

test("by-answers finds the question that tells it for sure", () => {
  const asked = (text: string, by: string[], clue?: object) => ({
    text,
    by,
    ...(clue ? { keep: clue } : { liar: true }),
  });
  const sly = {
    from: 1,
    to: 8,
    people: ["Ida"],
    ask: [
      asked("Is it even?", ["Ida"], even),
      asked("Are you a liar?", ["Ida"]),
      asked("Is it more than 10?", ["Ida"], above(10)),
    ],
  };
  assert.equal(found(ask("question"), sly), "Is it more than 10?");
  const goal = {
    ...sly,
    goal: even,
    ask: [
      asked("Is it even?", ["Ida"], even),
      asked("Would you say that it is even?", ["Ida", "Ida"], even),
    ],
  };
  assert.equal(found(ask("question"), goal), "Would you say that it is even?");
  const twice = {
    ...goal,
    ask: [...goal.ask, asked("And that it is odd?", ["Ida", "Ida"], { parity: "odd" })],
  };
  assert.equal(
    found(ask("question"), twice),
    'several questions tell it: "Would you say that it is even?", "And that it is odd?"',
  );
  assert.deepEqual(candidates(ask("question"), twice), []);
  const none = { ...goal, ask: [goal.ask[0]!, asked("Are you a liar?", ["Ida"])] };
  assert.equal(found(ask("question"), none), "no question tells it for sure");
  const texts = goal.ask.map(({ text }) => ({ text }));
  const task = { solver: "enumerate", question: ask("question"), givens: goal, options: texts };
  for (const t of turns({ ...task, key: 1 })) assert.deepEqual(checkTask(t), []);
  assert.deepEqual(unasked(ask("question"), goal, undefined, [texts[0], { text: "Is it red?" }]), [
    "givens.ask[1].text: is no option of the task",
    'givens.ask: the option "Is it red?" is not among them',
  ]);
  assert.deepEqual(unasked(ask("question"), { ...goal, goal: above(0) }), [
    "givens.goal: all that may be hidden keep it, or none, so nothing is to be found out",
  ]);
  assert.deepEqual(unasked(ask("question"), { ...sly, liars: 1 }), [
    "givens.liars: tells already whether the one person lies",
  ]);
  assert.deepEqual(unasked(ask("question"), { ...sly, people: ["Ida", "Jon"] }), [
    "givens.goal: with none the question shows whether the one person lies; name one",
  ]);
  assert.deepEqual(unasked(ask("question"), { ...goal, ask: [goal.ask[0], goal.ask[0]] }), [
    "givens.ask[1].text: stands twice",
  ]);
});

const shapes = [
  shape("circle", "red"),
  shape("circle", "blue"),
  shape("star", "red"),
  shape("star", "blue"),
];

test("by-answers reads shapes of a row, and the cells of a grid", () => {
  const givens = {
    people: ["Ida", "Jon"],
    liars: 1,
    answers: [
      keep(["Ida", "Jon"], { color: "red" }, "yes"),
      keep(["Jon", "Ida"], { shape: "star" }, "no"),
    ],
  };
  const row = rowOf(...shapes);
  assert.deepEqual(found(ask(), givens, row), shapes[3]);
  const board = {
    kind: "grid",
    cells: [
      [{ thing: shapes[0] }, { thing: shapes[1] }, null],
      [{ thing: shapes[2] }, { thing: shapes[3] }, null],
    ],
  };
  assert.deepEqual(prove("enumerate", board, ask(), givens), {
    proved: true,
    answer: { thing: shapes[3] },
    reads: ["cells[0][0]", "cells[0][1]", "cells[1][0]", "cells[1][1]"],
  });
  const task = { solver: "enumerate", scene: board, question: ask(), givens };
  const options = shapes.map((thing) => ({ thing }));
  for (const t of turns({ ...task, options, key: 3 })) assert.deepEqual(checkTask(t), []);
  const open = { ...givens, answers: [givens.answers[0]] };
  assert.equal(found(ask(), open, row), "2 things fit the answers: blue circle, blue star");
  assert.deepEqual(candidates(ask(), open, row), [shapes[1], shapes[3]]);
  const numbers = {
    kind: "grid",
    cells: [
      ["4", { text: "7" }],
      [{ thing: { card: "12" } }, "0"],
    ],
  };
  const ida = { people: ["Ida"], answers: [keep(["Ida", "Ida"], above(7), "yes")] };
  assert.equal(found(ask(), ida, numbers), 12);
  assert.equal(
    found(ask(), { ...ida, answers: [keep(["Ida"], above(7), "yes")] }, numbers),
    "4 numbers fit the answers: 0, 4, 7, 12",
  );
});

test("by-answers agrees with every number and every crowd of liars tried", () => {
  let at = 41;
  const next = (from: number, to: number) => {
    at = (at * 48_271) % 2_147_483_647;
    return from + (at % (to - from + 1));
  };
  const clues: [object, (n: number) => boolean][] = [
    [even, (n) => n % 2 === 0],
    [above(6), (n) => n > 6],
    [{ "less-than": 4 }, (n) => n < 4],
    [shared(3), (n) => n % 3 === 0],
    [{ square: true }, (n) => [1, 4, 9].includes(n)],
  ];
  const people = ["A", "B", "C"];
  for (let i = 0; i < 150; i++) {
    const asked = once(
      Array.from({ length: next(1, 5) }, () => ({
        by: Array.from({ length: next(1, 3) }, () => people[next(0, 2)]!),
        clue: next(0, 5),
        said: next(0, 1) === 1,
      })),
    );
    if (asked.every((a) => a.clue === 5)) continue;
    const liars = next(0, 4);
    const right: { n: number; crowd: string[] }[] = [];
    for (let n = 1; n <= 12; n++)
      for (let set = 0; set < 8; set++) {
        const crowd = people.filter((_, k) => (set >> k) & 1);
        if (liars < 4 && crowd.length !== liars) continue;
        const fits = asked.every(({ by, clue, said }) => {
          // Worked as it is told: the last one answers, and each before him passes on what he says.
          let answer = clue === 5 ? crowd.includes(by.at(-1)!) : clues[clue]![1](n);
          for (const name of by.toReversed()) answer = crowd.includes(name) ? !answer : answer;
          return answer === said;
        });
        if (fits) right.push({ n, crowd });
      }
    const givens = {
      from: 1,
      to: 12,
      people,
      ...(liars < 4 ? { liars } : {}),
      answers: asked.map(({ by, clue, said }) => ({
        by,
        ...(clue === 5 ? { liar: true } : { keep: clues[clue]![0] }),
        said: said ? "yes" : "no",
      })),
    };
    const text = JSON.stringify(givens);
    const fit = [...new Set(right.map((r) => r.n))];
    if (fit.length === 1) assert.equal(found(ask(), givens), fit[0], text);
    else assert.deepEqual(candidates(ask(), givens), fit.slice(0, 10), text);
    const sure = people.filter((p) => right.every((r) => r.crowd.includes(p)));
    const proof = prove("enumerate", undefined, ask("who"), givens);
    assert.equal(proof.proved, right.length > 0 && sure.length === 1, text);
    if (proof.proved) assert.deepEqual(proof.answer, { text: sure[0] });
  }
});

test("by-answers refuses what it cannot ask, and a scene that shows more", () => {
  const ida = (clue: object) => ({ people: ["Ida"], answers: [keep(["Ida"], clue, "yes")] });
  const row = rowOf("1", "2", "3", "4");
  const no = (givens: object, scene?: unknown, want?: string) => unasked(ask(want), givens, scene);
  assert.deepEqual(no(ida(even)), [
    "givens.from: must be a whole number",
    "givens.to: must be a whole number",
  ]);
  assert.deepEqual(no({ ...ida(even), from: 5, to: 5 }), [
    "givens.to: must be above givens.from, 5",
  ]);
  assert.deepEqual(no({ ...ida(even), from: 1, to: 5 }, row), [
    "givens.from: the scene shows what may be hidden",
  ]);
  assert.deepEqual(no(ida({ color: "red" }), row), [
    "givens.answers[0].keep: a number is kept by a test of a number",
  ]);
  assert.deepEqual(no(ida(even), rowOf(...shapes)), [
    "givens.answers[0].keep: a shape is asked about by its colour or its shape",
  ]);
  const code = { tried: { number: "123", placed: 1, moved: 0 } };
  assert.deepEqual(no({ ...ida(code), from: 100, to: 999 }), [
    "givens.answers[0].keep: a try is at a code of so many digits, givens.places 3 or 4",
    'givens.answers[0].keep: a try is at a code of different digits; add {"different": true}',
  ]);
  assert.deepEqual(no(ida(even), rowOf("1", "2", "1", shapes[0]!)), [
    "things[0]: by-answers reads number cards alone, or coloured shapes alone",
    "things[1]: by-answers reads number cards alone, or coloured shapes alone",
    "things[2]: by-answers reads number cards alone, or coloured shapes alone",
  ]);
  assert.deepEqual(no(ida(even), rowOf("1", "2", "1")), [
    "things: by-answers reads 4 to 12 cards or shapes",
  ]);
  assert.deepEqual(no(ida(even), rowOf("1", "2", "1", "3")), [
    'things[2]: shows card "1" as things[0] does',
  ]);
  const walled = {
    kind: "grid",
    cells: [
      ["1", "2"],
      ["3", "4"],
    ],
    walls: "all",
  };
  assert.deepEqual(no(ida(even), walled), ["walls: by-answers reads the cells of the grid alone"]);
  const filled = {
    kind: "grid",
    cells: [
      ["1", { fill: "red", text: "2" }],
      ["3", ""],
    ],
  };
  assert.deepEqual(no(ida(even), filled), [
    "cells[0][1]: by-answers reads number cards alone, or coloured shapes alone",
    "cells[1][1]: by-answers reads number cards alone, or coloured shapes alone",
  ]);
  const lies = { people: ["Ida"], answers: [liar(["Ida"], "no")] };
  assert.deepEqual(no(lies, row, "who"), ["scene: no clue asks about what it shows"]);
  assert.deepEqual(no({ ...lies, from: 1, to: 9 }, undefined, "who"), [
    "givens.from: no clue asks about the hidden number",
  ]);
  assert.deepEqual(no({ ...lies, from: 1, to: 9 }), [
    "givens.answers: none asks about what is hidden; give one with keep",
  ]);
  assert.deepEqual(
    no(
      {
        people: ["Ida", "Ida"],
        liars: 3,
        goal: even,
        answers: [
          { by: ["Jon"], liar: false, said: "maybe" },
          { by: ["Ida"], said: "yes" },
        ],
      },
      undefined,
      "who",
    ),
    [
      "givens.people[1]: Ida is named twice",
      "givens.liars: must be from 0 to 2",
      "givens.goal: does not go with want who",
      "givens.from: must be a whole number",
      "givens.to: must be a whole number",
      "givens.answers[0].by[0]: must be one of givens.people",
      "givens.answers[0].said: must be one of yes, no",
      "givens.answers[0].liar: must be true",
      'givens.answers[1]: must hold by and one of keep and liar, as {"by": ["Ida"], "keep": {"more-than": 5}, "said": "yes"}',
    ],
  );
});

test("by-answers refuses an answer told twice", () => {
  const more = { by: ["Ida"], keep: { "more-than": 5 }, said: "yes" };
  const givens = { people: ["Ida"], liars: 0, from: 1, to: 6, answers: [more, more] };
  assert.deepEqual(unasked({ ask: "by-answers" }, givens), [
    "givens.answers[1]: tells what givens.answers[0] tells already",
  ]);
});
