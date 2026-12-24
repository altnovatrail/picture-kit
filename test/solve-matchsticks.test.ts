import assert from "node:assert/strict";
import { test } from "node:test";
import type { MatchsticksScene } from "../src/kinds/matchsticks.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { matchsticksSolver } from "../src/solve/matchsticks.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("matchsticks") as MatchsticksScene[];
const numbers = (list: number[]) => list.map((number) => ({ number }));
const texts = (list: string[]) => list.map((text) => ({ text }));
/** options, when given, are what the task offers. */
const answer = (scene: unknown, ask: string, givens?: unknown, options?: unknown[]) => {
  const proof = prove("matchsticks", scene, { ask }, givens, options && { options });
  return proof.proved ? proof.answer : { why: proof.why, candidates: proof.candidates };
};
const refused = (scene: unknown, question: unknown, givens?: unknown, options?: unknown[]) => {
  try {
    prove("matchsticks", scene, question, givens, options && { options });
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const text = (t: string) => ({ kind: "matchsticks", text: t });

test("the topic's examples prove their keys under every order of the options", () => {
  const twoSquares = {
    kind: "matchsticks",
    sticks: [
      [0, 0, 1, 0],
      [1, 0, 2, 0],
      [0, 1, 1, 1],
      [1, 1, 2, 1],
      [0, 0, 0, 1],
      [1, 0, 1, 1],
      [2, 0, 2, 1],
    ],
  };
  const oneGone = {
    kind: "matchsticks",
    sticks: [
      [0, 0, 1, 0],
      [1, 0, 2, 0],
      [2, 0, 3, 0],
      [0, 1, 1, 1],
      [1, 1, 2, 1],
      [2, 1, 3, 1],
      [0, 0, 0, 1],
      { at: [1, 0, 1, 1], mark: "ghost" },
      [2, 0, 2, 1],
      [3, 0, 3, 1],
    ],
  };
  const digits = numbers([2, 5, 7, 8, 9]);
  const sums = texts(["5 + 2 = 7", "5 + 3 = 8", "4 + 3 = 7", "6 + 1 = 7", "5 − 3 = 2"]);
  const tasks = [
    {
      scene: text("14"),
      question: { ask: "how-many-matches" },
      options: numbers([2, 4, 5, 6, 14]),
      key: 3,
    },
    {
      scene: twoSquares,
      question: { ask: "how-many-matches" },
      givens: { length: 3 },
      options: numbers([7, 9, 10, 11, 12]),
      key: 2,
    },
    {
      scene: oneGone,
      question: { ask: "count-squares" },
      options: numbers([0, 1, 2, 3, 4]),
      key: 1,
    },
    {
      scene: text("6"),
      question: { ask: "move-one" },
      options: digits,
      key: 4,
    },
    {
      scene: text("5+3=7"),
      question: { ask: "move-one" },
      options: sums,
      key: 0,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "matchsticks", ...task }))
      assert.deepEqual(checkTask(turned), []);
});

test("how-many-matches counts the matches of each digit and sign", () => {
  const counts = [6, 2, 5, 5, 4, 5, 6, 3, 7, 6];
  for (const digit of "0123456789")
    assert.deepEqual(
      answer(text(digit), "how-many-matches"),
      { number: counts[Number(digit)] },
      digit,
    );
  assert.deepEqual(answer(text("1+1=2"), "how-many-matches"), { number: 13 });
  assert.deepEqual(answer(text("9−3 = 6"), "how-many-matches"), { number: 20 });
});

test("how-many-matches and count-squares on the gallery's pictures", () => {
  assert.deepEqual(answer(gallery[0], "how-many-matches"), { number: 15 });
  assert.deepEqual(answer(gallery[1], "how-many-matches"), { number: 10 });
  assert.deepEqual(answer(gallery[1], "how-many-matches", { length: 5 }), { number: 16 });
  assert.deepEqual(answer(gallery[1], "count-squares"), { number: 3 });
  assert.deepEqual(answer(gallery[5], "count-squares"), { number: 5 });
  assert.deepEqual(answer(gallery[10], "count-squares"), { number: 14 });
  assert.deepEqual(answer(gallery[7], "how-many-matches"), { number: 9 });
  const ghosts = prove("matchsticks", gallery[9], { ask: "how-many-matches" });
  assert.deepEqual(ghosts.proved && ghosts.answer, { number: 10 });
  assert.equal(ghosts.reads.length, 10);
  const squares = prove("matchsticks", gallery[1], { ask: "count-squares" });
  assert.deepEqual(squares.reads, matchsticksSolver.facts(gallery[1]!));
});

test("a mark on a text, and an empty place a count leaves out, are facts it does not read", () => {
  const task = {
    solver: "matchsticks",
    scene: gallery[3],
    question: { ask: "how-many-matches" },
    options: numbers([16, 17, 18, 19, 20]),
    key: 2,
  };
  assert.deepEqual(checkTask(task), [
    "scene: marks[0] is a fact the solver did not read; the task does not need it",
    "scene: marks[1] is a fact the solver did not read; the task does not need it",
  ]);
  const ghosts = {
    solver: "matchsticks",
    scene: gallery[9],
    question: { ask: "how-many-matches" },
    options: numbers([10, 11, 12, 13, 14]),
    key: 0,
  };
  assert.deepEqual(checkTask(ghosts), [
    "scene: sticks[6] is a fact the solver did not read; the task does not need it",
    "scene: sticks[9] is a fact the solver did not read; the task does not need it",
  ]);
});

test("move-one names the one offered option one match moved reaches", () => {
  assert.deepEqual(answer(gallery[2], "move-one", undefined, texts(["0+4=4", "8+4=4", "6-4=2"])), {
    text: "0+4=4",
  });
  // Both 9 and 0 can be made of a 6: offered together, it cannot be told which is meant.
  assert.deepEqual(answer(text("6"), "move-one", undefined, numbers([0, 9])), {
    why: "more than one option offered is reached by moving one match",
    candidates: numbers([0, 9]),
  });
  assert.deepEqual(answer(text("6"), "move-one", undefined, numbers([5, 8])), {
    why: "no option offered is reached by moving one match",
    candidates: [],
  });
  // A false sum reached is no answer.
  assert.deepEqual(answer(text("5+3=7"), "move-one", undefined, texts(["5+3=9", "6+3=8"])), {
    why: "no option offered is reached by moving one match to a true sum",
    candidates: [],
  });
  // The top of the 7 laid on the 1 makes 1 7: a move between two numbers proves nothing.
  assert.deepEqual(answer(text("7 1"), "move-one", undefined, numbers([17, 77])), {
    why: "only a match moved between two numbers, or between a number and a sign, reaches it",
    candidates: [],
  });
});

test("a question of matches is refused where its picture or its givens do not fit it", () => {
  assert.deepEqual(refused(text("6"), { ask: "count-squares" }), [
    "question.ask: count-squares counts the squares of sticks on a square grid",
  ]);
  assert.deepEqual(refused(gallery[7], { ask: "count-squares" }), [
    "question.ask: count-squares counts the squares of sticks on a square grid",
  ]);
  assert.deepEqual(refused(gallery[1], { ask: "count-squares" }, { length: 4 }), [
    "givens.length: not a member of the givens of count-squares",
  ]);
  assert.deepEqual(refused(gallery[1], { ask: "how-many-matches" }, { length: 3 }), [
    "givens.length: the row drawn has 3 squares already; ask a longer one",
  ]);
  assert.deepEqual(refused(gallery[5], { ask: "how-many-matches" }, { length: 4 }), [
    "givens.length: a longer row is counted from a row of squares side by side, and the picture is none",
  ]);
  assert.deepEqual(refused(text("14"), { ask: "how-many-matches" }, { length: 4 }), [
    "givens.length: a longer row is counted from a row of squares side by side, and the picture is none",
  ]);
  assert.deepEqual(refused(gallery[1], { ask: "how-many-matches" }, { length: 1.5 }), [
    "givens.length: must be a whole number",
  ]);
  assert.deepEqual(refused(gallery[1], { ask: "how-many-matches" }, { options: [] }), [
    "givens.options: not a member of the givens of how-many-matches",
  ]);
  assert.deepEqual(refused(gallery[1], { ask: "move-one" }, undefined, numbers([1, 2])), [
    "question.ask: move-one moves a match of a text of digits",
  ]);
  assert.deepEqual(refused(text("6"), { ask: "move-one" }), [
    "options: move-one asks which option one match moved reaches; offer them",
  ]);
  assert.deepEqual(
    refused(text("5+3=7"), { ask: "move-one" }, undefined, [
      { number: 8 },
      { text: "5 + 2 = 7" },
      { text: "5+2=7" },
      { truth: true },
    ]),
    [
      'options[0]: a sum\'s options are texts, as {"text": "5 + 2 = 7"}',
      "options[2]: is the same as options[1]",
      "options[3]: move-one offers a number or a text",
    ],
  );
  assert.deepEqual(refused(text("6"), { ask: "move-one" }, undefined, numbers([9, 1.5])), [
    "options[1].number: must be a whole number, as a text of digits shows",
  ]);
  assert.deepEqual(refused(text("6"), { ask: "move-one" }, { options: [] }, numbers([9, 0])), [
    "givens.options: not a member of the givens of move-one",
  ]);
  assert.deepEqual(refused(text("6"), { ask: "move-one" }, 9), ["givens: must be an object"]);
  assert.deepEqual(refused(text("6"), { ask: "burn" }), [
    "question.ask: must be one of how-many-matches, count-squares, move-one, fewest-taken",
  ]);
  assert.deepEqual(refused(undefined, { ask: "move-one" }, undefined, numbers([1, 2])), [
    "scene: move-one reads a scene of matchsticks, and the task has none",
  ]);
  assert.equal(matchsticksSolver.solve(undefined, { ask: "count-squares" }, {}).proved, false);
});

/** moved asks move-one across the signs, of texts. */
const moved = (t: string, ...options: string[]) => {
  const across = { ask: "move-one", across: true };
  const proof = prove("matchsticks", text(t), across, undefined, { options: texts(options) });
  return proof.proved ? proof.answer : { why: proof.why, candidates: proof.candidates };
};

test("move-one across moves a match between digits and signs, and = keeps its two", () => {
  const task = {
    solver: "matchsticks",
    scene: text("13 + 7 = 5"),
    question: { ask: "move-one", across: true },
    options: texts(["13 − 7 = 6", "13 − 8 = 5", "12 − 7 = 5", "13 − 7 = 9", "3 + 2 = 5"]),
    key: 0,
  };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
  // Reached and false is a wrong option, no reason to refuse.
  assert.deepEqual(moved("13 + 7 = 5", "13 − 7 = 9", "13 − 7 = 6"), { text: "13 − 7 = 6" });
  assert.deepEqual(moved("9 − 2 = 8", "8 − 2 = 6", "9 − 2 = 7"), { text: "8 − 2 = 6" });
  assert.deepEqual(moved("5 + 5 = 4", "9 − 5 = 4", "5 + 5 = 10"), { text: "9 − 5 = 4" });
  // Without the member such a move proves nothing, as ever.
  assert.deepEqual(
    answer(text("9 − 2 = 8"), "move-one", undefined, texts(["8 − 2 = 6", "1+1=2"])),
    {
      why: "only a match moved between two numbers, or between a number and a sign, reaches it",
      candidates: [],
    },
  );
  assert.deepEqual(moved("13 + 7 = 5", "13 − 7 = 9", "13 − 8 = 5"), {
    why: "no option offered is reached by moving one match to a true sum",
    candidates: [],
  });
});

/** everyMove lists the true sums one match moved makes, by comparing the matches of every text of the same signs. */
function everyMove(t: string): string[] {
  const has: Record<string, string> = {
    "0": "abcefg",
    "1": "cf",
    "2": "acdeg",
    "3": "acdfg",
    "4": "bcdf",
    "5": "abdfg",
    "6": "abdefg",
    "7": "acf",
    "8": "abcdefg",
    "9": "abcdfg",
    "+": "hv",
    "-": "h",
  };
  const was = [...t];
  const digits = [..."0123456789"];
  const out: string[] = [];
  const go = (i: number, made: string, gone: number, come: number) => {
    if (gone > 1 || come > 1) return;
    if (i === was.length) {
      const [left, right] = made.split("=") as [string, string];
      const value = (s: string) =>
        [...s.matchAll(/([+-]?)([0-9]+)/g)].reduce(
          (sum, [, sign, n]) => sum + (sign === "-" ? -1 : 1) * Number.parseInt(n!, 10),
          0,
        );
      if (gone === 1 && come === 1 && value(left) === value(right)) out.push(made);
      return;
    }
    const c = was[i]!;
    if (c === "=") return go(i + 1, `${made}=`, gone, come);
    for (const d of digits.includes(c) ? digits : ["+", "-"]) {
      const lost = [...has[c]!].filter((p) => !has[d]!.includes(p)).length;
      const won = [...has[d]!].filter((p) => !has[c]!.includes(p)).length;
      go(i + 1, made + d, gone + lost, come + won);
    }
  };
  go(0, "", 0, 0);
  return out;
}

test("move-one across agrees with trying every text of the same signs", () => {
  const seen = new Set<number>();
  const written = /(?<![0-9])0[0-9]/;
  for (const sign of ["+", "-"])
    for (const a of [1, 3, 5, 6, 8, 9, 13, 16])
      for (const b of [0, 2, 3, 5, 7, 9])
        for (const c of [2, 4, 5, 6, 8, 10]) {
          const t = `${a}${sign}${b}=${c}`;
          const want = everyMove(t);
          seen.add(Math.min(want.length, 2));
          const wrong = "1+1=1";
          const got = moved(t, wrong, ...want.filter((w) => !written.test(w)).slice(0, 3));
          if (want.length === 1 && !written.test(want[0]!))
            assert.deepEqual(got, { text: want[0] }, t);
          else assert.ok("why" in got, `${t}: ${want.join(" ")}`);
          // With another true sum left out of the options, the one offered is no answer.
          if (want.length >= 2 && !written.test(want[0]!)) {
            const one = moved(t, wrong, want[0]!);
            assert.match("why" in one ? one.why : "", /^one match moved also makes /, t);
            assert.deepEqual("why" in one && one.candidates, []);
          }
        }
  assert.deepEqual([...seen].sort(), [0, 1, 2]);
});

test("move-one across is refused for a text with no sum, or a number written with a 0 before it", () => {
  const across = { ask: "move-one", across: true };
  assert.deepEqual(refused(text("6"), across, undefined, numbers([9, 0])), [
    'question.across: is for a sum, a text with "="',
  ]);
  assert.deepEqual(
    refused(text("07+1=9"), across, undefined, texts(["7+1=8", "1+07=8", "10+0=10"])),
    [
      "text: writes the number 07, with a 0 before it",
      "options[1]: writes the number 07, with a 0 before it",
    ],
  );
  assert.deepEqual(
    refused(
      text("5+3=7"),
      { ask: "move-one", across: "yes" },
      undefined,
      texts(["5+2=7", "1+1=2"]),
    ),
    ["question.across: must be true or false"],
  );
  assert.deepEqual(refused(gallery[1], { ask: "count-squares", across: true }), [
    "question.across: not a member of a question count-squares",
  ]);
});

/** board is a grid of squares of matches, so many across and down. */
const board = (across: number, down: number) => {
  const sticks: number[][] = [];
  for (let y = 0; y <= down; y++) for (let x = 0; x < across; x++) sticks.push([x, y, x + 1, y]);
  for (let x = 0; x <= across; x++) for (let y = 0; y < down; y++) sticks.push([x, y + 1, x, y]);
  return { kind: "matchsticks", sticks };
};

test("fewest-taken proves its keys under every order of the options, reading every match", () => {
  for (const [scene, left, options] of [
    [board(2, 2), 2, [2, 1, 3, 4, 5]],
    [board(3, 2), 0, [4, 2, 3, 5, 6]],
  ] as const) {
    const task = {
      solver: "matchsticks",
      scene,
      question: { ask: "fewest-taken" },
      givens: { left },
      options: numbers([...options]),
      key: 0,
    };
    for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
  }
  assert.deepEqual(answer(board(3, 3), "fewest-taken", { left: 0 }), {
    why: "5 matches taken away never leave 0 squares",
    candidates: [],
  });
});

test("fewest-taken is what counting the squares after every set of matches is taken gives", () => {
  const loose = {
    kind: "matchsticks",
    sticks: [...board(2, 2).sticks.filter((_, i) => i !== 2), [2, 1, 3, 1], [3, 1, 4, 1]],
  };
  const colour = {
    kind: "matchsticks",
    sticks: board(3, 1).sticks.map((at, i) => (i === 0 ? { at, mark: "red" } : at)),
  };
  for (const scene of [board(1, 1), board(2, 2), loose, colour]) {
    const all = scene.sticks as unknown[];
    const best = new Map<number, number>();
    for (let taken = 0; taken < 1 << all.length; taken++) {
      const size = taken.toString(2).replace(/0/g, "").length;
      if (size > 5 || size === all.length) continue;
      const sticks = all.filter((_, i) => !((taken >> i) & 1));
      const left = answer({ ...scene, sticks }, "count-squares") as { number: number };
      best.set(left.number, Math.min(best.get(left.number) ?? 9, size));
    }
    const whole = [...best].find(([, size]) => size === 0)![0];
    for (let left = 0; left < whole; left++) {
      const want = best.get(left);
      const got = answer(scene, "fewest-taken", { left });
      if (want === undefined) assert.ok("why" in got, `${left} left`);
      else assert.deepEqual(got, { number: want }, `${left} left`);
    }
  }
});

test("fewest-taken is refused for a picture or givens that are not its own", () => {
  const ask = { ask: "fewest-taken" };
  for (const scene of [text("6"), gallery[7]])
    assert.deepEqual(refused(scene, ask, { left: 0 }), [
      "question.ask: fewest-taken counts the squares of sticks on a square grid",
    ]);
  const two = board(2, 1);
  assert.deepEqual(refused(two, ask), [
    'givens.left: say how many squares are to be left, as {"left": 2}',
  ]);
  assert.deepEqual(refused(two, ask, { left: -1 }), ["givens.left: must be from 0 to 100"]);
  assert.deepEqual(refused(two, ask, { left: 0, length: 4 }), [
    "givens.length: not a member of the givens of fewest-taken",
  ]);
  for (const left of [2, 3])
    assert.deepEqual(refused(two, ask, { left }), [
      "givens.left: the picture has 2 squares; ask for fewer to be left",
    ]);
  const ghost = {
    ...two,
    sticks: two.sticks.map((at, i) => (i === 1 ? { at, mark: "ghost" } : at)),
  };
  assert.deepEqual(refused(ghost, ask, { left: 0 }), [
    "sticks[1]: is an empty place; fewest-taken takes matches that lie",
  ]);
  assert.deepEqual(refused(board(4, 3), ask, { left: 0 }), [
    "sticks: fewest-taken reads at most 24 matches, not 31",
  ]);
});
