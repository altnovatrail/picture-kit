import assert from "node:assert/strict";
import { test } from "node:test";
import { type MatchsticksScene, shapes } from "../src/kinds/matchsticks.ts";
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
    "question.ask: must be one of how-many-matches, count-squares, move-one, fewest-taken, largest-by-moving, fewest-laid",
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

const two = { ask: "move-one", across: true, moves: 2 };
const solveWith = (t: string, question: unknown, options?: string[]) => {
  const proof = prove(
    "matchsticks",
    text(t),
    question,
    undefined,
    options && { options: texts(options) },
  );
  return proof.proved ? proof.answer : { why: proof.why, candidates: proof.candidates };
};

/** byHand is every text that so many matches taken from a text and laid in other places make. */
function byHand(t: string, moves: number): Set<string> {
  const symbols = [...t.replace(/ /g, "")];
  const places = symbols.flatMap((c, i) =>
    (/[0-9]/.test(c) ? shapes["8"]! : c === "=" ? [] : shapes["+"]!).map((p) => `${i} ${p}`),
  );
  const lie = symbols.flatMap((c, i) => (c === "=" ? [] : shapes[c]!.map((p) => `${i} ${p}`)));
  const free = places.filter((p) => !lie.includes(p));
  const sets = (from: string[], k: number): string[][] =>
    k === 0 ? [[]] : from.flatMap((p, i) => sets(from.slice(i + 1), k - 1).map((s) => [p, ...s]));
  const names = new Map(
    Object.entries(shapes).map(([c, ps]) => [
      `${/[0-9]/.test(c) ? "digit" : "sign"} ${[...ps].sort().join(" ")}`,
      c,
    ]),
  );
  const out = new Set<string>();
  for (const gone of sets(lie, moves))
    for (const laid of sets(free, moves)) {
      const now = [...lie.filter((p) => !gone.includes(p)), ...laid];
      const made = symbols.map((c, i) => {
        if (c === "=") return c;
        const own = now.filter((p) => p.startsWith(`${i} `)).map((p) => p.slice(`${i} `.length));
        return names.get(`${/[0-9]/.test(c) ? "digit" : "sign"} ${own.sort().join(" ")}`);
      });
      if (made.every((c) => c !== undefined)) out.add(made.join(""));
    }
  return out;
}

const isTrue = (t: string) => {
  const [a, b] = t
    .split("=")
    .map((s) => (s.match(/[+-]?\d+/g) ?? []).reduce((n, x) => n + Number(x), 0));
  return a === b;
};

test("move-one with two moves takes two matches across the signs to the one true sum", () => {
  const sums = ["66 − 11 = 55", "69 − 11 = 55", "55 + 11 = 66", "55 + 10 = 65", "54 + 11 = 65"];
  assert.deepEqual(solveWith("55+11=65", two, sums), { text: "66 − 11 = 55" });
  assert.deepEqual(solveWith("37+11=40", two, ["57 - 17 = 40", "37 + 3 = 40"]), {
    text: "57 - 17 = 40",
  });
  const task = {
    solver: "matchsticks",
    scene: text("55+11=65"),
    question: two,
    options: texts(sums),
    key: 0,
  };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
  // A false text that two matches make is a wrong option, and is no reason to refuse.
  assert.ok(byHand("55+11=65", 2).has("69-11=55"));
});

test("two moves prove nothing where another sum, two options or one match alone are right as well", () => {
  assert.deepEqual(solveWith("55+11=65", two, ["55 + 11 = 66"]), {
    why: "no option offered is reached by moving two matches to a true sum",
    candidates: [],
  });
  // Every sum of two digits, by hand: what it proves, two matches make and nothing else true.
  const tally = { proved: 0, other: 0, sooner: 0, both: 0 };
  for (const t of [
    "3+5=6",
    "6+4=4",
    "5+7=2",
    "9+3=5",
    "8+3=6",
    "2+4=9",
    "6-5=9",
    "1+1=3",
    "9-5=8",
    "37+11=40",
  ]) {
    const twice = [...byHand(t, 2)].filter(isTrue);
    const once = [...byHand(t, 1)].filter(isTrue);
    for (const s of twice) {
      const got = solveWith(t, two, [s]);
      if (twice.length > 1) {
        tally.other++;
        assert.match(
          (got as { why: string }).why,
          /^two matches moved also make .* which is no option$/,
        );
      } else if (once.length > 0) {
        tally.sooner++;
        assert.deepEqual(got, {
          why: `one match moved alone makes ${once[0]}, which is true`,
          candidates: [],
        });
      } else {
        tally.proved++;
        assert.deepEqual(got, { text: s });
      }
    }
    if (twice.length > 1) {
      tally.both++;
      assert.deepEqual(solveWith(t, two, twice.slice(0, 6)), {
        why: "more than one option offered is reached by moving two matches",
        candidates: texts(twice.slice(0, 6)),
      });
    }
  }
  assert.ok(
    Object.values(tally).every((n) => n > 0),
    JSON.stringify(tally),
  );
});

test("two moves are refused for a true text, a padded number, or a move within a number", () => {
  const offer = texts(["66 − 11 = 55"]);
  assert.deepEqual(refused(text("5+2=7"), two, undefined, offer), [
    "text: is true before a match is moved",
  ]);
  assert.deepEqual(refused(text("55+11=65"), { ask: "move-one", moves: 2 }, undefined, offer), [
    "question.moves: two matches move from any symbol to any; give across true too",
  ]);
  assert.deepEqual(refused(text("55+11=65"), { ...two, moves: 1 }, undefined, offer), [
    "question.moves: must be 2, or left out for one match moved",
  ]);
  assert.deepEqual(refused(text("15+07=65"), two, undefined, texts(["55 + 01 = 66"])), [
    "text: writes the number 07, with a 0 before it",
    "options[0]: writes the number 01, with a 0 before it",
  ]);
});

test("largest-by-moving finds the largest number, or the smallest, that so many matches make", () => {
  const largest = (t: string, moves: number, least?: boolean) =>
    solveWith(t, { ask: "largest-by-moving", moves, ...(least === undefined ? {} : { least }) });
  assert.deepEqual(largest("602", 2), { number: 992 });
  assert.deepEqual(largest("5320", 2), { number: 9728 });
  assert.deepEqual(largest("602", 1), { number: 902 });
  assert.deepEqual(largest("602", 2, true), { number: 282 });
  assert.deepEqual(largest("602", 2, false), { number: 992 });
  const task = {
    solver: "matchsticks",
    scene: text("602"),
    question: { ask: "largest-by-moving", moves: 2 },
    options: numbers([902, 903, 962, 992, 999]),
    key: 3,
  };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
  assert.deepEqual(largest("88", 1), {
    why: "no number of as many digits is made by moving 1",
    candidates: [],
  });
  assert.deepEqual(largest("95", 1), {
    why: "the number as it stands is as large as any 1 moved make",
    candidates: [],
  });
});

test("largest-by-moving agrees with laying the matches by hand", () => {
  let [proved, sooner] = [0, 0];
  const list = [...Array.from({ length: 18 }, (_, i) => 10 + 5 * i), 602, 137, 940, 288, 411];
  for (const n of list)
    for (const moves of [1, 2])
      for (const least of [true, false]) {
        const best = (k: number) => {
          const made = [...byHand(String(n), k)].filter((t) => !t.startsWith("0")).map(Number);
          return made.length === 0 ? undefined : least ? Math.min(...made) : Math.max(...made);
        };
        const found = best(moves);
        const beaten = Array.from({ length: moves }, (_, k) => best(k)).some(
          (b) => b !== undefined && found !== undefined && (least ? b <= found : b >= found),
        );
        const got = solveWith(String(n), { ask: "largest-by-moving", moves, least });
        if (found === undefined || beaten) {
          sooner++;
          assert.ok("why" in got, `${n} ${moves} ${least}`);
        } else {
          proved++;
          assert.deepEqual(got, { number: found }, `${n} ${moves} ${least}`);
        }
      }
  assert.ok(proved > 30 && sooner > 10, `${proved} ${sooner}`);
});

test("largest-by-moving is refused for a sum, a 0 in front, or a number of moves not told", () => {
  const q = { ask: "largest-by-moving", moves: 2 };
  const plain =
    "text: largest-by-moving reads a number of 2 to 4 digits, no sign or space in it and no 0 in front";
  for (const t of ["6+2", "6 02", "062", "6", "60253"])
    assert.deepEqual(refused(text(t), q), [plain], t);
  assert.deepEqual(refused(text("602"), { ask: "largest-by-moving" }), [
    "question.moves: must be a whole number",
  ]);
  assert.deepEqual(refused(text("602"), { ...q, moves: 3, least: 1 }), [
    "question.moves: must be from 1 to 2",
    "question.least: must be true or false",
  ]);
  assert.deepEqual(refused(text("602"), q, { moves: 2 }), [
    "givens.moves: not a member of the givens of largest-by-moving",
  ]);
  assert.deepEqual(refused(squares([0, 0]), q), [
    "question.ask: largest-by-moving moves the matches of a text of digits",
  ]);
});

/** squares lays the four sides of each small square whose top left corner it is given, a shared one once. */
function squares(...cells: [number, number][]) {
  const sticks = new Map<string, number[]>();
  for (const [x, y] of cells)
    for (const s of [
      [x, y, x + 1, y],
      [x, y + 1, x + 1, y + 1],
      [x, y, x, y + 1],
      [x + 1, y, x + 1, y + 1],
    ])
      sticks.set(String(s), s);
  return { kind: "matchsticks", sticks: [...sticks.values()] };
}
const rowOf = (n: number) =>
  squares(...Array.from({ length: n }, (_, x) => [x, 0] as [number, number]));

test("fewest-laid gives the fewest matches of so many small squares, reading every match", () => {
  const q = { ask: "fewest-laid" };
  const row = rowOf(6);
  assert.deepEqual(prove("matchsticks", row, q), {
    proved: true,
    answer: { number: 17 },
    reads: row.sticks.map((_, i) => `sticks[${i}]`),
  });
  const laid = (n: number) => answer(row, "fewest-laid", { squares: n });
  assert.deepEqual([2, 4, 5, 9, 12, 20].map(laid), numbers([7, 12, 15, 24, 31, 49]));
  const task = {
    solver: "matchsticks",
    scene: row,
    question: q,
    options: numbers([12, 16, 17, 18, 24]),
    key: 2,
  };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
});

test("fewest-laid is what the best of every joined figure of so many squares takes", () => {
  // Every figure of n squares joined side to side, from the figures of n − 1.
  const placed = (cells: [number, number][]) => {
    const [x, y] = [0, 1].map((k) => Math.min(...cells.map((c) => c[k]!)));
    return cells
      .map(([a, b]) => `${a - x!},${b - y!}`)
      .sort()
      .join(" ");
  };
  let figures = new Map([["0,0", [[0, 0]] as [number, number][]]]);
  for (let n = 2; n <= 8; n++) {
    const next: typeof figures = new Map();
    for (const cells of figures.values())
      for (const [x, y] of cells)
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          if (cells.some(([a, b]) => a === x + dx && b === y + dy)) continue;
          const grown: [number, number][] = [...cells, [x + dx, y + dy]];
          next.set(placed(grown), grown);
        }
    figures = next;
    const least = Math.min(...[...figures.values()].map((c) => squares(...c).sticks.length));
    assert.deepEqual(answer(rowOf(10), "fewest-laid", { squares: n }), { number: least }, `${n}`);
  }
  assert.equal(figures.size, 2725);
});

test("fewest-laid is refused for a picture that is no such figure, or that shows the answer", () => {
  const q = { ask: "fewest-laid" };
  const shown = (n: number, k: number) =>
    `sticks: the ${n} squares take ${k} matches, the fewest already, so the picture shows the answer; lay them in a longer figure`;
  assert.deepEqual(refused(squares([0, 0], [1, 0], [0, 1], [1, 1]), q), [shown(4, 12)]);
  assert.deepEqual(refused(rowOf(3), q, { squares: 3 }), [shown(3, 10)]);
  // Asked for another number, a figure with the fewest shows nothing.
  assert.deepEqual(answer(rowOf(3), "fewest-laid", { squares: 9 }), { number: 24 });
  const row = rowOf(6);
  const ghost = { ...row, sticks: [...row.sticks, { at: [0, 1, 0, 2], mark: "ghost" }] };
  assert.deepEqual(refused(ghost, q), [
    "sticks[19]: is an empty place; fewest-laid takes matches that lie",
  ]);
  const loose = { ...row, sticks: [...row.sticks, [0, 1, 0, 2]] };
  assert.deepEqual(refused(loose, q), ["sticks[19]: is a side of no small square; leave it out"]);
  assert.deepEqual(refused(squares([0, 0], [1, 1]), q), [
    "sticks: the small squares do not all hold together side to side; join them",
  ]);
  assert.deepEqual(refused(squares([0, 0]), q), [
    "givens.squares: the picture has 1; say how many to lay, from 2 to 20",
  ]);
  assert.deepEqual(refused(row, q, { squares: 21 }), ["givens.squares: must be from 2 to 20"]);
  assert.deepEqual(refused(text("602"), q), [
    "question.ask: fewest-laid reads small squares of sticks on a square grid",
  ]);
  const triangle = { kind: "matchsticks", grid: "triangle", sticks: [[0, 0, 1, 0]] };
  assert.deepEqual(refused(triangle, q), [
    "question.ask: fewest-laid reads small squares of sticks on a square grid",
  ]);
});
