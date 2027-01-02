import assert from "node:assert/strict";
import { test } from "node:test";
import type { SpinnerScene } from "../src/kinds/spinner.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { unread, type Value } from "../src/solve/proof.ts";
import { type SpinnerGivens, type SpinnerQuestion, spinnerSolver } from "../src/solve/spinner.ts";
import { bestOf } from "../src/solve/spinner-split.ts";
import type { ColorName } from "../src/style.ts";

const text = (words: string) => ({ text: words });
const ball = (color: ColorName) => ({ thing: { ball: color } });
/** wheel is a spinner of equal parts of these colours. */
const wheel = (...colors: string[]) => ({ sectors: colors.map((color) => ({ color })) });
const wheels = (...all: string[][]) =>
  ({ kind: "spinner", spinners: all.map((c) => wheel(...c)) }) as SpinnerScene;
const jar = (counts: Record<string, number>) =>
  ({
    kind: "spinner",
    bags: [
      { items: Object.entries(counts).map(([c, count]) => ({ ...ball(c as ColorName), count })) },
    ],
  }) as SpinnerScene;
const numbered = (angles: number[], texts = angles.map((_, i) => String(i + 1))) =>
  ({
    kind: "spinner",
    degrees: true,
    spinners: [
      {
        sectors: angles.map((angle, i) => ({
          color: ["red", "blue", "green", "yellow", "pink", "white"][i],
          text: texts[i],
          angle,
        })),
      },
    ],
  }) as SpinnerScene;

function answer(scene: unknown, question: SpinnerQuestion, givens?: SpinnerGivens): Value | string {
  const proof = prove("spinner", scene, question, givens);
  if (scene) assert.deepEqual(unread(spinnerSolver.facts(scene as SpinnerScene), proof.reads), []);
  return proof.proved ? proof.answer : proof.why;
}

function refuse(
  scene: unknown,
  question: unknown,
  givens?: unknown,
  options: unknown[] = [],
): readonly string[] {
  try {
    prove("spinner", scene, question, givens, { options });
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return error.problems;
  }
  assert.fail("the question was not refused");
}

const three = wheels(
  ["green", "white"],
  ["green", "white", "white", "white"],
  ["green", "white", "white", "white", "white"],
);
const green = { of: text("green"), by: "colour" } as const;

test("the chance of several steps, by spinners, by things taken out and by chances told", () => {
  const steps = { ask: "chance-steps" } as const;
  const cases: [SpinnerScene | undefined, SpinnerQuestion, SpinnerGivens | undefined, string][] = [
    [three, { ...steps, ...green, come: "some" }, undefined, "7/10"],
    [three, { ...steps, ...green, come: "all" }, {}, "1/40"],
    [three, { ...steps, ...green, come: "none" }, undefined, "3/10"],
    [three, { ...steps, of: text("green"), come: "first", at: 3 }, undefined, "3/40"],
    [three, { ...steps, come: "same", by: "colour" }, undefined, "13/40"],
    [jar({ red: 3, blue: 2 }), { ...steps, of: ball("red"), come: "all" }, { draws: 2 }, "3/10"],
    [
      jar({ red: 3, blue: 2 }),
      { ...steps, of: ball("red"), come: "all" },
      { draws: 2, back: true },
      "9/25",
    ],
    [jar({ red: 4, blue: 3, green: 2 }), { ...steps, come: "same" }, { draws: 2 }, "5/18"],
    [
      jar({ red: 2, blue: 4 }),
      { ...steps, of: ball("red"), come: "first", at: 3 },
      { draws: 5 },
      "1/5",
    ],
    [
      jar({ red: 2, blue: 4 }),
      { ...steps, of: ball("red"), come: "first", at: [1, 3, 5] },
      { draws: 5 },
      "3/5",
    ],
    // More red balls than there are: never; and with all taken out, both reds surely.
    [jar({ red: 2, blue: 4 }), { ...steps, of: ball("red"), come: 3 }, { draws: 5 }, "0"],
    [jar({ red: 2, blue: 4 }), { ...steps, of: ball("red"), come: 2 }, { draws: 6 }, "1"],
    [
      jar({ red: 1, blue: 2, green: 3 }),
      { ...steps, of: [ball("red"), ball("blue")], come: 1 },
      { draws: 2, back: false },
      "3/5",
    ],
    [wheels(["red", "blue", "blue"]), { ...steps, of: text("blue"), come: 2 }, { spins: 3 }, "4/9"],
    [
      numbered([180, 90, 90]),
      { ...steps, of: [{ number: 1 }, { number: 3 }], come: "all" },
      { spins: 2 },
      "9/16",
    ],
    [undefined, { ...steps, come: "some" }, { steps: ["1/2", "1/3"] }, "2/3"],
    [undefined, { ...steps, come: 1 }, { steps: ["1/2", "2/6"] }, "1/2"],
    [undefined, { ...steps, come: "first", at: [1, 2] }, { steps: ["1/2", "1/3", "1/4"] }, "2/3"],
  ];
  for (const [scene, question, givens, want] of cases)
    assert.deepEqual(
      answer(scene, question, givens),
      text(want),
      JSON.stringify([question, givens]),
    );
});

test("the chance of several steps is that of every sequence counted one by one", () => {
  /** count tells in how many sequences of steps the lucky places come as asked, and of how many. */
  const count = (steps: string[][], back: boolean, ok: (seen: string[]) => boolean) => {
    let [hits, all] = [0, 0];
    const go = (seen: number[]) => {
      if (seen.length === steps.length) {
        all++;
        if (ok(seen.map((i, k) => steps[k]![i]!))) hits++;
        return;
      }
      steps[seen.length]!.forEach((_, i) => {
        if (back || !seen.includes(i)) go([...seen, i]);
      });
    };
    go([]);
    return [hits, all] as const;
  };
  const isRed = (c: string) => c === "red";
  const ways: [object, (seen: string[]) => boolean][] = [
    [{ of: "red", come: "all" }, (s) => s.every(isRed)],
    [{ of: "red", come: "none" }, (s) => !s.some(isRed)],
    [{ of: "red", come: "some" }, (s) => s.some(isRed)],
    [{ of: "red", come: 1 }, (s) => s.filter(isRed).length === 1],
    [{ of: "red", come: 2 }, (s) => s.filter(isRed).length === 2],
    [{ come: "same" }, (s) => new Set(s).size === 1],
    [{ of: "red", come: "first", at: 2 }, (s) => s.indexOf("red") === 1],
    [{ of: "red", come: "first", at: [1, 3] }, (s) => [0, 2].includes(s.indexOf("red"))],
  ];
  const agree = (
    scene: SpinnerScene,
    way: object,
    givens: SpinnerGivens,
    [hits, all]: readonly [number, number],
  ) => {
    const got = answer(scene, { ask: "chance-steps", ...way } as SpinnerQuestion, givens);
    const [top, bottom = 1] = (got as { text: string }).text.split("/").map(Number);
    assert.equal(top! * all, hits * bottom, JSON.stringify([scene, way, givens]));
  };
  const spins = [
    ["red", "blue"],
    ["red", "blue", "green"],
    ["blue", "red", "red", "green"],
  ];
  for (const [way, ok] of ways) {
    const said = (of: (c: "red") => unknown) => ("of" in way ? { ...way, of: of("red") } : way);
    agree(wheels(...spins), said(text), {}, count(spins, true, ok));
    agree(wheels(spins[2]!), said(text), { spins: 4 }, count(Array(4).fill(spins[2]!), true, ok));
    for (const counts of [
      { red: 3, blue: 2, green: 1 },
      { red: 1, blue: 3 },
    ])
      for (const back of [true, false]) {
        const things = Object.entries(counts).flatMap(([c, k]) => Array<string>(k).fill(c));
        agree(jar(counts), said(ball), { draws: 3, back }, count(Array(3).fill(things), back, ok));
      }
  }
});

test("steps that are none, or asked of what nothing shows, are refused", () => {
  const two = jar({ red: 3, blue: 2 });
  const all = { ask: "chance-steps", of: ball("red"), come: "all" };
  const cases: [unknown, unknown, unknown, string][] = [
    [two, all, { draws: 6 }, "givens.draws: the jar holds 5 things, and none is put back"],
    [two, all, { draws: 7, back: true }, "givens.draws: must be from 2 to 6"],
    [two, all, undefined, "givens.draws: must be a whole number"],
    [two, all, 3, "givens: must be an object"],
    [two, all, { draws: 2, back: 1 }, "givens.back: must be true or false"],
    [
      two,
      all,
      { spins: 2 },
      "givens.spins: not a member of the givens of chance-steps with one jar",
    ],
    [
      two,
      { ...all, at: 1 },
      { draws: 2 },
      'question.at: names the step of the first lucky outcome; ask it with "first"',
    ],
    [two, { ...all, come: "first", at: 3 }, { draws: 2 }, "question.at: must be from 1 to 2"],
    [
      two,
      { ...all, come: "first", at: [1, 1] },
      { draws: 2 },
      "question.at[1]: names step 1 twice",
    ],
    [
      two,
      { ...all, come: "first", at: [1, 3] },
      { draws: 2 },
      "question.at[1]: must be from 1 to 2",
    ],
    [two, { ...all, come: "first" }, { draws: 2 }, "question.at: must be a whole number"],
    [two, { ...all, come: 3 }, { draws: 2 }, "question.come: must be from 0 to 2"],
    [
      two,
      { ...all, come: "both" },
      { draws: 2 },
      "question.come: must be one of all, none, some, same, first, or how many of the steps are lucky",
    ],
    [
      two,
      { ask: "chance-steps", come: "all" },
      { draws: 2 },
      "question.of: chance-steps reads the lucky outcome, or outcomes",
    ],
    [
      two,
      { ...all, come: "same" },
      { draws: 2 },
      "question.of: same is of whichever outcome comes; leave of out",
    ],
    [
      two,
      { ...all, of: ball("green") },
      { draws: 2 },
      "question.of: the scene shows green ball nowhere",
    ],
    [
      two,
      { ...all, of: [ball("red"), ball("red")] },
      { draws: 2 },
      "question.of[1]: names one outcome twice",
    ],
    [
      two,
      { ...all, by: "colour" },
      { draws: 2 },
      "question.by: a jar's things answer by themselves; leave by out",
    ],
    [
      { ...two, table: { op: "+" } },
      all,
      { draws: 2 },
      "table: chance-steps reads one jar alone here; leave table out",
    ],
    [
      { kind: "spinner", bags: [two.bags![0], two.bags![0]] },
      all,
      { draws: 2 },
      "bags: chance-steps reads two or three spinners, one spinner or one jar",
    ],
    [
      { ...three, bags: two.bags },
      { ...all, of: text("green") },
      undefined,
      "bags: chance-steps reads spinners alone here; leave bags out",
    ],
    [
      three,
      { ...all, of: text("green") },
      { spins: 2 },
      "givens.spins: not a member of the givens of chance-steps with several spinners, each spun once",
    ],
    [
      wheels(["red", "blue"]),
      { ...all, of: text("red") },
      undefined,
      "givens.spins: must be a whole number",
    ],
    [
      undefined,
      { ask: "chance-steps", come: "all" },
      { steps: ["1/2", "2/2"] },
      'givens.steps[1]: must be a chance more than 0 and less than 1, as "1/2"',
    ],
    [
      undefined,
      { ask: "chance-steps", come: "all" },
      { steps: ["1/2"] },
      "givens.steps: must hold at least 2",
    ],
    [
      undefined,
      all,
      { steps: ["1/2", "1/3"] },
      "question.of: the steps given are of the lucky outcome; leave of out",
    ],
    [
      undefined,
      { ask: "chance-steps", come: "same" },
      { steps: ["1/2", "1/3"] },
      "question.come: same reads every outcome of a step, and the steps given tell the lucky one alone",
    ],
  ];
  for (const [scene, question, givens, want] of cases) {
    const problems = refuse(scene, question, givens);
    assert.ok(problems.includes(want), `${want}\n${problems.join("\n")}`);
  }
  assert.deepEqual(
    refuse(undefined, { ask: "chance-steps", come: "all" }, { steps: ["1/2", "1/3"] }, [
      text("1/6"),
      text("2/12"),
    ]),
    ["options[1]: 2/12 is the same part as options[0], 1/6"],
  );
});

test("the chance of any one of several outcomes is their chances added", () => {
  const top = numbered([24, 48, 72, 96, 120]);
  const die = numbered([180, 36, 36, 36, 36, 36], ["6", "1", "2", "3", "4", "5"]);
  const numbers = (...all: number[]) => all.map((number) => ({ number }));
  assert.deepEqual(answer(top, { ask: "chance", of: numbers(2, 4) }), text("2/5"));
  assert.deepEqual(answer(die, { ask: "chance", of: numbers(1, 3, 5) }), text("3/10"));
  assert.deepEqual(answer(die, { ask: "chance", of: numbers(1, 2, 3, 4, 5, 6) }), text("1"));
  assert.deepEqual(
    answer(jar({ red: 1, blue: 2, green: 5 }), { ask: "chance", of: [ball("red"), ball("blue")] }),
    text("3/8"),
  );
  const cases: [unknown, string][] = [
    [numbers(2), "question.of: must hold at least 2"],
    [numbers(2, 7), "question.of[1]: spinners[0] shows 7 nowhere"],
    [numbers(2, 2), "question.of[1]: names one outcome twice"],
    [
      [{ number: 1 }, { letter: "A" }],
      'question.of[1]: an outcome is a number, a text or a thing, as {"text": "red"}',
    ],
  ];
  for (const [of, want] of cases) assert.deepEqual(refuse(top, { ask: "chance", of }), [want]);
  assert.deepEqual(
    refuse(top, { ask: "chance", of: numbers(2, 4) }, undefined, [text("2/5"), text("4/10")]),
    ["options[1]: 4/10 is the same part as options[0], 2/5"],
  );
});

test("a table of differences takes the smaller number from the larger", () => {
  const dice: SpinnerScene = { kind: "spinner", table: { op: "difference", blank: true } };
  assert.deepEqual(answer(dice, { ask: "chance-result", result: 2 }), text("2/9"));
  assert.deepEqual(answer(dice, { ask: "count-result", result: 0 }), { number: 6 });
  assert.deepEqual(answer(dice, { ask: "likeliest-result" }), { number: 1 });
});

test("the best sharing of two sorts among boxes", () => {
  const split = { ask: "best-split", want: "chance" } as const;
  const red = { of: ball("red") };
  const cases: [SpinnerScene | undefined, object, SpinnerGivens, Value][] = [
    [jar({ red: 8, blue: 8 }), { ...split, ...red }, { boxes: 3 }, text("17/21")],
    [jar({ blue: 3, red: 3 }), { ...split, ...red }, { boxes: 2 }, text("7/10")],
    [jar({ red: 5, blue: 5 }), { ...split, ...red, want: "fullest" }, { boxes: 2 }, { number: 9 }],
    [undefined, split, { boxes: 2, lucky: 5, others: 4, least: true }, text("5/16")],
    [undefined, split, { boxes: 2, lucky: 6, others: 6, each: 3 }, text("2/3")],
    [undefined, { ...split, want: "others" }, { boxes: 2, lucky: 9, chance: "5/6" }, { number: 4 }],
    // As many things as the boxes need: one each, whatever goes where.
    [undefined, split, { boxes: 3, lucky: 1, others: 2 }, text("1/3")],
  ];
  for (const [scene, question, givens, want] of cases)
    assert.deepEqual(answer(scene, question as SpinnerQuestion, givens), want);
  // The one lucky thing goes alone, and the others lie in the two other boxes in any way.
  const full = prove(
    "spinner",
    undefined,
    { ask: "best-split", want: "fullest" },
    { boxes: 3, lucky: 1, others: 4 },
  );
  assert.ok(!full.proved);
  assert.deepEqual(full.candidates, [{ number: 3 }, { number: 2 }]);
  // All four lucky things in a box of 8, the others in the second: 12 others, or any more, give 1/4.
  const flat = prove(
    "spinner",
    undefined,
    { ask: "best-split", want: "others" },
    { boxes: 2, lucky: 4, each: 8, chance: "1/4" },
  );
  assert.ok(!flat.proved);
  assert.deepEqual(flat.candidates, [{ number: 12 }, { number: 13 }]);
  assert.equal(
    answer(
      undefined,
      { ask: "best-split", want: "others" },
      { boxes: 2, lucky: 9, chance: "99/100" },
    ),
    "with no number of others from 1 to 12 is the largest chance 99/100",
  );
});

test("the best sharing is the best of every way to put the things one by one", () => {
  for (let lucky = 1; lucky <= 5; lucky++)
    for (let others = 1; others <= 8 - lucky; others++)
      for (const boxes of [2, 3])
        for (const each of [1, 2])
          for (const least of [false, true]) {
            const k = lucky + others;
            if (k < boxes * each) continue;
            let best: number | undefined;
            let fullest = new Set<number>();
            for (let way = 0; way < boxes ** k; way++) {
              const [a, n] = [Array(boxes).fill(0), Array(boxes).fill(0)] as [number[], number[]];
              for (let i = 0, w = way; i < k; i++, w = Math.floor(w / boxes)) {
                n[w % boxes]!++;
                if (i < lucky) a[w % boxes]!++;
              }
              if (n.some((v) => v < each)) continue;
              // 840 is shared by every number of things up to 8.
              const sum = a.reduce((t, v, i) => t + (v * 840) / n[i]!, 0);
              if (best === undefined || (least ? sum < best : sum > best)) {
                best = sum;
                fullest = new Set();
              }
              if (sum === best) fullest.add(Math.max(...n));
            }
            const givens = { boxes, each, least, lucky, others };
            const got = answer(undefined, { ask: "best-split", want: "chance" }, givens);
            const [top, bottom = 1] = (got as { text: string }).text.split("/").map(Number);
            assert.equal(top! * 840 * boxes, best! * bottom, JSON.stringify(givens));
            const full = prove(
              "spinner",
              undefined,
              { ask: "best-split", want: "fullest" },
              givens,
            );
            const held = full.proved ? [full.answer] : full.candidates;
            assert.deepEqual(
              new Set(held.map((v) => (v as { number: number }).number)),
              fullest,
              JSON.stringify(givens),
            );
            const many = prove(
              "spinner",
              undefined,
              { ask: "best-split", want: "others" },
              {
                boxes,
                each,
                least,
                lucky,
                chance:
                  (got as { text: string }).text === "1" ? "1/2" : (got as { text: string }).text,
              },
            );
            if (many.proved) assert.deepEqual(many.answer, { number: others });
            else assert.ok(many.candidates.length !== 1);
          }
});

test("a sharing that cannot be, or is told twice, is refused", () => {
  const split = { ask: "best-split", want: "chance" };
  const two = jar({ red: 3, blue: 2 });
  const cases: [unknown, unknown, unknown, string][] = [
    [
      two,
      split,
      { boxes: 2 },
      "question.of: best-split reads which of the two sorts is the lucky one",
    ],
    [
      two,
      { ...split, of: ball("pink") },
      { boxes: 2 },
      "question.of: the jar shows pink ball nowhere",
    ],
    [two, { ...split, of: ball("red") }, undefined, 'givens: must name the boxes, as {"boxes": 2}'],
    [two, { ...split, of: ball("red") }, { boxes: 4 }, "givens.boxes: must be from 2 to 3"],
    [
      two,
      { ...split, of: ball("red") },
      { boxes: 2, lucky: 3 },
      "givens.lucky: not a member of the givens of best-split for chance with a scene",
    ],
    [
      two,
      { ...split, of: ball("red") },
      { boxes: 2, each: 3 },
      "givens.boxes: 5 things cannot fill 2 boxes with at least 3 in each",
    ],
    [
      two,
      { ...split, of: ball("red"), want: "others" },
      { boxes: 2 },
      "scene: the jar shows how many others there are; ask it with no scene",
    ],
    [
      jar({ red: 1, blue: 1, green: 1 }),
      { ...split, of: ball("red") },
      { boxes: 2 },
      "bags: best-split reads one jar of two sorts of things",
    ],
    [
      undefined,
      { ...split, of: ball("red") },
      { boxes: 2, lucky: 1, others: 2 },
      "question.of: lucky and others tell the two sorts apart; leave of out",
    ],
    [undefined, split, { boxes: 2, lucky: 1, others: 13 }, "givens.others: must be from 1 to 12"],
    [
      undefined,
      { ...split, want: "others" },
      { boxes: 2, lucky: 9, chance: "6/5" },
      'givens.chance: must be a chance more than 0 and less than 1, as "1/2"',
    ],
    [
      undefined,
      { ...split, want: "most" },
      { boxes: 2, lucky: 9, others: 2 },
      "question.want: must be one of chance, fullest, others",
    ],
  ];
  for (const [scene, question, givens, want] of cases) {
    const problems = refuse(scene, question, givens);
    assert.ok(problems.includes(want), `${want}\n${problems.join("\n")}`);
  }
});

test("full tasks of steps and of sharings prove their keys", () => {
  const five = (...all: string[]) => all.map((t) => text(t));
  assert.deepEqual(
    checkTask({
      solver: "spinner",
      scene: three,
      question: { ask: "chance-steps", ...green, come: "some" },
      options: five("3/11", "3/10", "1/2", "7/10", "19/20"),
      key: 3,
    }),
    [],
  );
  assert.deepEqual(
    checkTask({
      solver: "spinner",
      scene: jar({ red: 8, blue: 8 }),
      question: { ask: "best-split", of: ball("red"), want: "chance" },
      givens: { boxes: 3 },
      options: five("3/7", "1/2", "2/3", "7/9", "17/21"),
      key: 4,
    }),
    [],
  );
});

test("more of the others never better the chance, and a chance that stays once stays for good", () => {
  // So the number of others past the most a question holds tells of every larger one.
  for (const boxes of [2, 3])
    for (const each of [1, 3, 6, 8])
      for (const lucky of [1, 4, 7, 12])
        for (const least of [false, true]) {
          let [before, flat] = [2, false];
          for (let others = Math.max(1, boxes * each - lucky); others <= 30 / boxes; others++) {
            const { p, q } = bestOf({ lucky, others, boxes, each }, least)!.chance;
            const what = JSON.stringify({ boxes, each, lucky, least, others });
            assert.ok(p / q <= before, what);
            if (flat) assert.equal(p / q, before, what);
            flat = p / q === before;
            before = p / q;
          }
        }
});
