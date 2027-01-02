import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { paritySolver } from "../src/solve/parity.ts";
import { type Proof, unread } from "../src/solve/proof.ts";
import { turns } from "./uses.ts";

const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const ask = (
  scene: unknown,
  question: unknown,
  givens: unknown,
  options: unknown[] = [],
): Proof => {
  const proof = prove("parity", scene, question, givens, { options });
  // What the picture shows is read by every question.
  if (scene !== undefined)
    assert.deepEqual(unread(paritySolver.facts(scene as never), proof.reads), []);
  return proof;
};
const answer = (...task: Parameters<typeof ask>) => {
  const proof = ask(...task);
  assert.ok(proof.proved, JSON.stringify([task, proof]));
  return proof.answer;
};
const open = (...task: Parameters<typeof ask>) => {
  const proof = ask(...task);
  assert.ok(!proof.proved, JSON.stringify([task, proof]));
  return [proof.why, proof.candidates];
};
const refused = (scene: unknown, question: unknown, givens: unknown, options: unknown[] = []) => {
  try {
    prove("parity", scene, question, givens, { options });
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail(`not refused: ${JSON.stringify([question, givens])}`);
};
const number = (n: number) => ({ number: n });
const truth = (t: boolean) => ({ truth: t });
/** random gives numbers from 0 to 1 that are the same at every run. */
function random(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

const come = (want: string) => ({ ask: "can-come", want });
/** every is a move in each order of its numbers. */
const every = (a: number, b: number, c: number) => [
  [a, b, c],
  [a, c, b],
  [c, a, b],
];
const mixed = { does: every(-1, -1, 2) };
const ball = (color: string) => ({ ball: color });
const boxOf = (...counts: [string, number][]) => ({
  kind: "groups",
  groups: [{ holder: "box", items: counts.map(([c, count]) => ({ thing: ball(c), count })) }],
});

test("can-come follows kinds that turn into one another", () => {
  const box = boxOf(["red", 4], ["blue", 6], ["green", 11]);
  assert.deepEqual(answer(box, come("can"), { ...mixed, goal: "one-kind" }), truth(false));
  assert.deepEqual(answer(box, come("most"), mixed), number(20));
  assert.deepEqual(answer(box, come("can"), { ...mixed, goal: [7, 7, 7] }), truth(false));
  const kinds = (...counts: number[]) => ({ kinds: counts, ...mixed });
  assert.deepEqual(
    answer(undefined, come("can"), { ...kinds(4, 7, 10), goal: [7, 7, 7] }),
    truth(true),
  );
  assert.deepEqual(
    answer(undefined, come("can"), { ...kinds(4, 7, 12), goal: "one-kind" }),
    truth(true),
  );
  assert.deepEqual(answer(undefined, come("most"), kinds(4, 7, 12)), number(23));
  const names = { names: ["red", "blue", "green"] };
  assert.deepEqual(answer(undefined, come("last"), { ...kinds(4, 7, 9), ...names }), {
    text: "green",
  });
  const melting = { does: every(-1, -1, 1) };
  assert.deepEqual(answer(boxOf(["red", 5], ["blue", 6], ["green", 8]), come("last"), melting), {
    thing: ball("red"),
  });
  assert.deepEqual(
    answer(undefined, come("can"), { ...kinds(4, 6, 11), goal: [null, 0, null] }),
    truth(true),
  );
  assert.deepEqual(open(undefined, come("last"), { ...kinds(4, 6, 11), ...names }), [
    "no kind can be left alone",
    [],
  ]);
  assert.deepEqual(open(undefined, come("last"), { ...kinds(3, 3, 3), ...names }), [
    "more than one kind can be left alone",
    [{ text: "red" }, { text: "blue" }, { text: "green" }],
  ]);
  const task = {
    solver: "parity",
    scene: box,
    question: come("can"),
    givens: { ...mixed, goal: "one-kind" },
    options: [truth(true), truth(false)],
    key: 1,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
});

test("three kinds that turn into one another come to one kind just where two gaps allow it", () => {
  for (let a = 1; a <= 6; a++)
    for (let b = a; b <= 6; b++)
      for (let c = b; c <= 6; c++) {
        const gaps = [b - a, c - a, c - b];
        assert.deepEqual(
          answer(undefined, come("can"), { kinds: [a, b, c], ...mixed, goal: "one-kind" }),
          truth(gaps.some((g) => g % 3 === 0)),
          `${a} ${b} ${c}`,
        );
      }
});

test("a search of too many states proves nothing, but what it has seen", () => {
  const does = [
    [-1, 1, 0, 0],
    [0, -1, 1, 0],
    [0, 0, -1, 1],
    [1, 0, 0, -1],
  ];
  const crowd = { kinds: [99, 99, 99, 98], does };
  const why = "the search stops at 200000 states";
  assert.deepEqual(open(undefined, come("most"), crowd), [why, []]);
  assert.deepEqual(open(undefined, come("can"), { ...crowd, goal: [395, 0, 0, 1] }), [why, []]);
  assert.deepEqual(open(undefined, come("last"), { ...crowd, names: ["a", "b", "c", "d"] }), [
    why,
    [],
  ]);
  assert.deepEqual(
    answer(undefined, come("can"), { ...crowd, goal: [98, 100, null, null] }),
    truth(true),
  );
});

const frogs = (count: number) => ({
  kind: "round",
  look: "lake",
  count,
  places: Array.from({ length: count }, (_, i) => ({ at: i + 1, thing: "animal.frog" })),
});

test("can-come follows things that step round a ring", () => {
  const two = { "at-once": 2 };
  assert.deepEqual(answer(frogs(10), come("most"), two), number(9));
  assert.deepEqual(answer(frogs(8), come("most"), two), number(8));
  assert.deepEqual(answer(frogs(6), come("most"), two), number(5));
  assert.deepEqual(answer(frogs(10), come("can"), { ...two, goal: "one-place" }), truth(false));
  assert.deepEqual(answer(frogs(8), come("can"), { ...two, goal: "one-place" }), truth(true));
  assert.deepEqual(
    answer(undefined, come("most"), { places: Array(10).fill(1), "at-once": 3 }),
    number(10),
  );
  assert.deepEqual(
    answer(undefined, come("most"), { places: [1, 0, 1, 0, 0, 1], ...two }),
    number(3),
  );
});

test("the most at one place agrees with every state of a plain search", () => {
  const next = random(9);
  for (let k = 0; k < 40; k++) {
    const size = 3 + (k % 4);
    const places = Array.from({ length: size }, () => Math.floor(next() * 3));
    const things = places.reduce((a, b) => a + b, 0);
    const atOnce = 1 + (k % 3);
    if (things < 2 || things > 6 || atOnce > things) continue;
    // Each thing by itself, at its place: every choice of them, each one way or the other.
    const at = places.flatMap((n, p) => Array<number>(n).fill(p));
    const seen = new Map([[at.join(), at]]);
    for (const now of seen.values()) {
      const go = (from: number, left: number, then: number[]) => {
        if (left === 0) seen.set(then.toSorted().join(), then.toSorted());
        else
          for (let i = from; i < now.length; i++)
            for (const step of [1, size - 1])
              go(i + 1, left - 1, then.with(i, (now[i]! + step) % size));
      };
      go(0, atOnce, now);
    }
    const most = Math.max(
      ...[...seen.values()].flatMap((now) =>
        places.map((_, p) => now.filter((v) => v === p).length),
      ),
    );
    assert.deepEqual(
      answer(undefined, come("most"), { places, "at-once": atOnce }),
      number(most),
      `${places} ${atOnce}`,
    );
  }
});

const lit = (count: number, ...at: number[]) =>
  Array.from({ length: count }, (_, i) => (at.includes(i + 1) ? 1 : 0));

test("can-come presses lamps side by side", () => {
  const cases: [number[], number, boolean][] = [
    [lit(9, 1), 3, false],
    [lit(8, 1, 2), 4, false],
    [lit(8, 1, 5), 4, true],
    [lit(12, 1, 5), 3, false],
    [lit(4, 1), 3, true],
    [lit(16, 1), 15, true],
  ];
  for (const [lamps, press, can] of cases)
    assert.deepEqual(
      answer(undefined, come("can"), { lamps, press, goal: "alike" }),
      truth(can),
      `${lamps} ${press}`,
    );
  const scene = {
    kind: "round",
    count: 9,
    places: lit(9, 4).map((v, i) => ({
      at: i + 1,
      thing: { shape: "circle", color: v ? "yellow" : "white" },
    })),
  };
  assert.deepEqual(answer(scene, come("can"), { press: 3, goal: "alike" }), truth(false));
  // Every press or none, which are all there is to choose, for the order of presses does not matter.
  const next = random(4);
  for (let k = 0; k < 60; k++) {
    const count = 3 + (k % 6);
    const lamps = Array.from({ length: count }, () => (next() < 0.5 ? 0 : 1));
    if (new Set(lamps).size < 2) continue;
    const press = 2 + (k % (count - 2));
    const can = Array.from({ length: 2 ** count }, (_, set) =>
      lamps.map((v, i) => {
        let now = v;
        for (let from = 0; from < count; from++)
          if ((set >> from) & 1 && (i - from + count) % count < press) now ^= 1;
        return now;
      }),
    ).some((now) => new Set(now).size === 1);
    assert.deepEqual(answer(undefined, come("can"), { lamps, press, goal: "alike" }), truth(can));
  }
});

test("can-come presses the buttons of a screen", () => {
  const screen = { number: 47, does: ["+18", "0 at the end", "reorder"] };
  assert.deepEqual(answer(undefined, come("can"), { ...screen, goal: 2468 }), truth(true));
  assert.deepEqual(answer(undefined, come("can"), { ...screen, goal: 1238 }), truth(false));
  assert.deepEqual(
    answer(undefined, come("which"), screen, numbers(1238, 1800, 2468, 3579, 4321)),
    number(2468),
  );
  const six = { number: 25, does: ["+6", "reorder", "0 at the end"] };
  assert.deepEqual(answer(undefined, come("can"), { ...six, goal: 2527 }), truth(true));
  assert.deepEqual(answer(undefined, come("can"), { ...six, goal: 2528 }), truth(false));
  const nine = { number: 4687, does: ["-9", "reorder"] };
  const task = {
    solver: "parity",
    question: come("which"),
    givens: nine,
    options: numbers(4, 5, 6, 7, 8),
    key: 3,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
  assert.deepEqual(
    answer(undefined, come("can"), { number: 12, does: ["×4", "÷2"], goal: 3 }),
    truth(true),
  );
  assert.deepEqual(
    answer(undefined, come("can"), { number: 12, does: ["×4", "÷2"], goal: 5 }),
    truth(false),
  );
  // Only ÷ is there, so that no button leads past the numbers followed, and no rest is needed.
  assert.deepEqual(
    answer(undefined, come("can"), { number: 48, does: ["÷2"], goal: 9 }),
    truth(false),
  );
  // A way past 10 000 may lead back to 3, and no divisor forbids it.
  assert.deepEqual(
    open(undefined, come("can"), { number: 1, does: ["+4999", "÷2"], goal: 3 })[1],
    [],
  );
  assert.deepEqual(open(undefined, come("which"), { number: 1, does: ["+2"] }, numbers(3, 5)), [
    "more than one number offered can be: 3, 5",
    [],
  ]);
});

test("a number that never can come is not met by a search that goes twenty times as far", () => {
  const next = random(21);
  const signs = ["+", "-", "×", "÷"];
  for (let k = 0; k < 40; k++) {
    const does = [
      ...new Set(
        Array.from({ length: 1 + (k % 3) }, () => {
          const at = Math.floor(next() * 6);
          return at > 3
            ? ["reorder", "0 at the end"][at - 4]!
            : `${signs[at]}${2 + Math.floor(next() * 9)}`;
        }),
      ),
    ];
    const start = 1 + Math.floor(next() * 200);
    const seen = new Set([start]);
    for (const now of seen)
      for (const word of does) {
        const by = Number(word.slice(1));
        const then =
          word === "reorder"
            ? [[...String(now)].reverse().join("")].filter((w) => w[0] !== "0").map(Number)
            : [
                word === "0 at the end"
                  ? now * 10
                  : word[0] === "+"
                    ? now + by
                    : word[0] === "-"
                      ? now - by
                      : word[0] === "×"
                        ? now * by
                        : now / by,
              ];
        for (const v of then) if (Number.isInteger(v) && Math.abs(v) <= 200_000) seen.add(v);
      }
    for (let goal = 1; goal <= 60; goal++) {
      if (goal === start) continue;
      const proof = ask(undefined, come("can"), { number: start, does, goal });
      if (proof.proved && "truth" in proof.answer && !proof.answer.truth)
        assert.ok(!seen.has(goal), `${start} ${does} ${goal}`);
      // Every number met on the way, none below 0 or above 10 000, is one the solver finds.
      if (!proof.proved) assert.deepEqual(proof.candidates, []);
    }
  }
});

test("can-come refuses a start, moves or a goal it does not read", () => {
  const can = come("can");
  const kinds = { kinds: [1, 2, 3], ...mixed, goal: "one-kind" };
  const cases: [unknown, unknown, unknown, string[]][] = [
    [undefined, come("least"), kinds, ["question.want: must be one of can, most, last, which"]],
    [
      undefined,
      can,
      undefined,
      [
        'givens: must be an object with the start and the moves, as {"kinds": [4, 6, 11], "does": [[-1, -1, 2]], "goal": "one-kind"}',
      ],
    ],
    [
      undefined,
      can,
      { ...mixed, goal: "one-kind" },
      [
        "givens: must tell the start by one of kinds, places, lamps and number, or a scene of groups or round shows it",
      ],
    ],
    [
      undefined,
      come("most"),
      kinds,
      ["givens.goal: not a member of can-come with kinds and want most"],
    ],
    [
      undefined,
      come("which"),
      { kinds: [1, 2, 3], ...mixed },
      ["question.want: can-come with kinds takes can or most or last, not which"],
    ],
    [
      undefined,
      come("last"),
      { kinds: [1, 2, 3], ...mixed },
      ["givens.names: want last answers with the name of a kind; tell them"],
    ],
    [undefined, can, { ...kinds, names: ["a", "a", "b"] }, ["givens.names[1]: a is there already"]],
    [
      undefined,
      can,
      {
        ...kinds,
        does: [
          [1, 0, 0],
          [0, 0, 0],
          [1, -1],
        ],
      },
      [
        "givens.does[0]: a move never leaves more things than there were",
        "givens.does[1]: changes nothing",
        "givens.does[2]: must hold at least 3",
      ],
    ],
    [
      undefined,
      can,
      { ...kinds, goal: "all" },
      ['givens.goal: must be "one-kind" or a count for each kind, null for any'],
    ],
    [undefined, can, { ...kinds, goal: [null, null, null] }, ["givens.goal: asks for no count"]],
    [
      undefined,
      can,
      { ...kinds, goal: [1, 2, null] },
      ["givens.goal: it is so at the start already"],
    ],
    [
      undefined,
      can,
      { ...kinds, kinds: [0, 0, 3] },
      ["givens.goal: it is so at the start already"],
    ],
    [
      boxOf(["red", 2]),
      can,
      { ...mixed, goal: "one-kind" },
      ["groups[0].items: can-come reads two to four kinds of things in sight"],
    ],
    [
      boxOf(["red", 2], ["red", 3]),
      can,
      { ...mixed, goal: "one-kind" },
      ["groups[0].items: a kind stands there twice"],
    ],
    [
      {
        kind: "groups",
        groups: [
          ...boxOf(["red", 2], ["blue", 1]).groups,
          ...boxOf(["red", 2], ["blue", 1]).groups,
        ],
      },
      can,
      { ...mixed, goal: "one-kind" },
      ["groups: can-come reads one group, and the scene has 2"],
    ],
    [
      { kind: "line", style: "row", things: ["fruit.pear", "fruit.pear"] },
      can,
      kinds,
      ["scene.kind: can-come reads a scene of groups or of round, not of line"],
    ],
    [
      boxOf(["red", 2], ["blue", 1]),
      { ask: "can-flip", to: ball("red") },
      { flip: 1 },
      ["scene.kind: can-flip reads a scene of line, not of groups"],
    ],
    [
      undefined,
      can,
      { places: [1, 0, 0], "at-once": 1, goal: "one-place" },
      ["givens.places: must hold 2 to 10 things in all, not 1"],
    ],
    [
      undefined,
      can,
      { places: [1, 1, 0], "at-once": 3, goal: "two" },
      ["givens.at-once: must be from 1 to 2", "givens.goal: must be one of one-place"],
    ],
    [
      undefined,
      can,
      { places: [3, 0, 0], "at-once": 2, goal: "one-place" },
      ["givens.goal: it is so at the start already"],
    ],
    [
      undefined,
      can,
      { lamps: [1, 1, 1], press: 2, goal: "alike" },
      ["givens.lamps: all are alike at the start"],
    ],
    [
      undefined,
      can,
      { lamps: [1, 0, 1], press: 3, goal: "alike" },
      ["givens.press: must be from 2 to 2"],
    ],
    [
      frogs(4),
      can,
      { press: 2, goal: "alike" },
      ["places: can-come with press reads things of two kinds, and here are 1"],
    ],
    [frogs(12), come("most"), { "at-once": 2 }, ["count: can-come reads 3 to 10 places, not 12"]],
    [
      { ...frogs(4), places: frogs(4).places.slice(1) },
      come("most"),
      { "at-once": 2 },
      ["places: can-come reads one thing at each place, and 3 of 4 hold one"],
    ],
    [
      undefined,
      can,
      { number: 47, does: ["+0", "×1", "÷101", "double"], goal: 1 },
      ["+0", "×1", "÷101", "double"].map(
        (_, i) =>
          `givens.does[${i}]: must be "+18" or "-7", with 1 to 10000, "×4" or "÷2", with 2 to 100, "reorder" or "0 at the end"`,
      ),
    ],
    [
      undefined,
      can,
      { number: 47, does: ["+1", "+1"], goal: 47 },
      ["givens.does[1]: +1 is there already", "givens.goal: it is so at the start already"],
    ],
    [
      undefined,
      come("which"),
      { number: 47, does: ["+1"] },
      ["options: can-come answers among the numbers offered; offer two or more"],
    ],
  ];
  for (const [scene, question, givens, problems] of cases)
    assert.deepEqual(
      refused(scene, question, givens),
      problems,
      JSON.stringify([question, givens]),
    );
});

const side = (want: string, more: object = {}) => ({ ask: "side-by-side", want, ...more });

test("side-by-side counts the changes there and back", () => {
  const lamps = { aa: 5, bb: 17, times: 2 };
  assert.deepEqual(answer(undefined, side("all"), lamps), number(36));
  assert.deepEqual(answer(undefined, side("ab"), lamps), number(7));
  assert.deepEqual(answer(undefined, side("same"), { all: 24, ab: 5 }), number(14));
  const row = { row: true, aa: 3, bb: 4, ab: 6 };
  assert.deepEqual(answer(undefined, side("ba", { which: "most" }), row), number(7));
  assert.deepEqual(answer(undefined, side("ba", { which: "least" }), row), number(5));
  assert.deepEqual(answer(undefined, side("ba"), { ...row, first: "A", last: "B" }), number(5));
  assert.deepEqual(open(undefined, side("ba"), row), [
    "more than one number fits: 5, 6, 7",
    numbers(5, 6, 7),
  ]);
  assert.deepEqual(open(undefined, side("all"), { aa: 5, bb: 6, times: 2 }), [
    "no places side by side are so",
    [],
  ]);
});

test("side-by-side agrees with every ring and every row of up to nine places", () => {
  type Found = Record<string, number>;
  const rings: Found[] = [];
  const rows: (Found & { ends?: never })[] = [];
  const endsOf = new Map<Found, string>();
  for (let size = 2; size <= 9; size++)
    for (let set = 0; set < 2 ** size; set++) {
      const at = Array.from({ length: size }, (_, i) => ((set >> i) & 1 ? "b" : "a"));
      const read = (next: number): Found => {
        const f: Found = { all: size, a: 0, b: 0, aa: 0, bb: 0, ab: 0, ba: 0 };
        for (const v of at) f[v]!++;
        for (let i = 0; i < next; i++) f[`${at[i]}${at[(i + 1) % size]}`]!++;
        f.same = f.aa! + f.bb!;
        return f;
      };
      if (size > 2) rings.push(read(size));
      const row = read(size - 1);
      endsOf.set(row, `${at[0]}${at.at(-1)}`.toUpperCase());
      rows.push(row);
    }
  const sets = [
    ["all", "ab"],
    ["all", "aa"],
    ["a", "bb"],
    ["a", "b"],
    ["aa", "b"],
    ["all", "a", "bb"],
    ["aa", "bb", "ab"],
    ["all", "ba"],
    ["b", "ab"],
  ];
  const next = random(13);
  let solvable = 0;
  for (let k = 0; k < 250; k++) {
    const row = k % 2 === 1;
    const pool = row ? rows : rings;
    const like = pool[Math.floor(next() * pool.length)]!;
    const facts = sets[k % sets.length]!;
    const givens: Record<string, unknown> = Object.fromEntries(facts.map((f) => [f, like[f]]));
    // The facts bound the places to those listed: what each set leaves longer is passed over.
    let fit = pool.filter((p) => facts.every((f) => p[f] === like[f]));
    if (row) {
      givens.row = true;
      if (k % 3 === 0) {
        givens.first = endsOf.get(like)![0];
        fit = fit.filter((p) => endsOf.get(p)![0] === givens.first);
      }
      if (k % 5 === 0) {
        givens.last = endsOf.get(like)![1];
        fit = fit.filter((p) => endsOf.get(p)![1] === givens.last);
      }
    }
    if (!facts.includes("all") && fit.some((p) => p.all! > 6)) continue;
    for (const want of ["all", "a", "b", "aa", "bb", "ab", "ba", "same"]) {
      if (facts.includes(want)) continue;
      const values = [...new Set(fit.map((p) => p[want]!))].sort((a, b) => a - b);
      const proof = ask(undefined, side(want), givens);
      solvable++;
      if (values.length === 1)
        assert.deepEqual(
          proof.proved && proof.answer,
          number(values[0]!),
          JSON.stringify([want, givens]),
        );
      else {
        assert.deepEqual(
          !proof.proved && proof.candidates,
          values.slice(0, 10).map(number),
          JSON.stringify([want, givens]),
        );
        assert.deepEqual(
          answer(undefined, side(want, { which: "most" }), givens),
          number(values.at(-1)!),
        );
      }
    }
  }
  assert.ok(solvable > 300, String(solvable));
});

test("side-by-side refuses what it cannot count", () => {
  const cases: [unknown, unknown, string[]][] = [
    [
      side("rows", { which: "all" }),
      { aa: 1, bb: 1 },
      [
        "question.want: must be one of all, a, b, aa, bb, ab, ba, same",
        "question.which: must be one of most, least",
      ],
    ],
    [
      side("all"),
      { aa: 1 },
      [
        "givens: side-by-side takes two to four of all, a, b, aa, bb, ab, ba, times, and this tells 1",
      ],
    ],
    [side("all"), { all: 9, aa: 1 }, ["question.want: givens.all tells it already"]],
    [
      side("all"),
      { aa: 1, bb: 2 },
      ["givens: places without end can be added, and all of it still holds; tell more"],
    ],
    [
      side("all"),
      { aa: 1, times: 2 },
      ["givens: places without end can be added, and all of it still holds; tell more"],
    ],
    [
      side("ba"),
      { all: 9, ab: 1001, first: "A", last: "C", times: 1 },
      [
        "givens.first: a ring has no first place; give row true",
        "givens.last: must be one of A, B",
        "givens.last: a ring has no last place; give row true",
        "givens.ab: must be from 0 to 1000",
        "givens.times: must be from 2 to 10",
      ],
    ],
  ];
  for (const [question, givens, problems] of cases)
    assert.deepEqual(refused(undefined, question, givens), problems, JSON.stringify(givens));
  assert.deepEqual(refused(frogs(4), side("all"), { aa: 1, bb: 1, ab: 1 }), [
    "scene: side-by-side reads no scene; the statement tells it all",
  ]);
});

const sums = { ask: "sums-can-be" };
const can = (givens: object) => answer(undefined, sums, givens);

test("sums-can-be tells whether numbers can have the sums told", () => {
  const cases: [object, boolean][] = [
    [{ numbers: 3, of: "pairs", sums: [15, 18, 22] }, false],
    [{ numbers: 3, of: "pairs", sums: [23, 15, 18] }, true],
    [{ numbers: 5, of: "ring", does: "difference", from: 1 }, false],
    [{ numbers: 5, of: "ring", does: "difference", sums: [1, 2, 3, 4, 2] }, true],
    [{ cards: 9, of: "heaps", size: 3 }, false],
    [{ cards: 12, of: "heaps", size: 3 }, true],
    [{ cards: 8, of: "heaps", size: 4 }, false],
    [{ cards: 15, of: "heaps", size: 5 }, false],
    [{ cards: 12, of: "twos", does: "difference", from: 1 }, false],
    [{ cards: 10, of: "twos", does: "difference", from: 1 }, true],
    [{ cards: 10, of: "twos", "in-a-row": true }, true],
    [{ cards: 12, of: "twos", "in-a-row": true }, false],
    [{ cards: 5, of: "ring", "in-a-row": true }, true],
    [{ cards: 4, of: "pairs", "in-a-row": true }, false],
    [{ cards: 4, of: "pairs", sums: [3, 4, 5, 5, 6, 7] }, true],
    [{ numbers: 4, of: "twos", sums: [7, 9] }, true],
    [{ numbers: 4, of: "twos", does: "difference", sums: [7, 9] }, true],
    [{ numbers: 12, of: "ring", from: 1 }, true],
    [{ numbers: 12, of: "ring", sums: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 9999] }, false],
    [{ numbers: 12, of: "pairs", from: 1 }, false],
    [{ numbers: 3, of: "pairs", "in-a-row": true }, true],
    [{ numbers: 4, of: "pairs", does: "difference", "in-a-row": true }, true],
    [{ numbers: 5, of: "pairs", does: "difference", "in-a-row": true }, false],
    [{ numbers: 4, of: "ring", does: "difference", "in-a-row": true }, true],
    // Rows and columns of two by two: the rows together are the columns together.
    [
      {
        numbers: 4,
        of: [
          [1, 2],
          [3, 4],
          [1, 3],
          [2, 4],
        ],
        sums: [3, 5, 4, 4],
      },
      true,
    ],
    [
      {
        numbers: 4,
        of: [
          [1, 2],
          [3, 4],
          [1, 3],
          [2, 4],
        ],
        sums: [3, 5, 4, 5],
      },
      false,
    ],
    [
      {
        numbers: 4,
        of: [
          [1, 2],
          [3, 4],
          [1, 3],
          [2, 4],
        ],
        "in-a-row": true,
      },
      true,
    ],
    [
      {
        cards: 9,
        of: [
          [1, 2, 3],
          [4, 5, 6],
          [7, 8, 9],
          [1, 4, 7],
          [2, 5, 8],
          [3, 6, 9],
        ],
        sums: [15, 15, 15, 15, 15, 15],
      },
      true,
    ],
    [
      {
        cards: 9,
        of: [
          [1, 2, 3],
          [4, 5, 6],
          [7, 8, 9],
          [1, 4, 7],
          [2, 5, 8],
          [3, 6, 9],
        ],
        from: 12,
      },
      false,
    ],
  ];
  for (const [givens, yes] of cases)
    assert.deepEqual(can(givens), truth(yes), JSON.stringify(givens));
  const task = {
    solver: "parity",
    question: sums,
    givens: cases[0]![0],
    options: [truth(true), truth(false)],
    key: 1,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
});

/** tuples lists every list of so many numbers from least to most. */
function tuples(count: number, least: number, most: number): number[][] {
  let out: number[][] = [[]];
  for (let k = 0; k < count; k++)
    out = out.flatMap((t) => Array.from({ length: most - least + 1 }, (_, i) => [...t, least + i]));
  return out;
}
const pairsOf = (n: number) =>
  Array.from({ length: n }, (_, i) => i).flatMap((i) =>
    Array.from({ length: n - i - 1 }, (_, k) => [i, i + k + 1]),
  );
const ringOf = (n: number) => Array.from({ length: n }, (_, i) => [i, (i + 1) % n]);

test("sums-can-be agrees with trying every number, and every order of the cards", () => {
  const next = random(17);
  const shapes: [unknown, (n: number) => number[][]][] = [
    ["pairs", pairsOf],
    ["ring", ringOf],
    [
      [
        [1, 2, 3],
        [2, 3, 4],
        [1, 4],
      ],
      () => [
        [0, 1, 2],
        [1, 2, 3],
        [0, 3],
      ],
    ],
  ];
  const made = (held: number[], places: number[], apart: boolean) =>
    apart
      ? Math.abs(held[places[0]!]! - held[places[1]!]!)
      : places.reduce((a, p) => a + held[p]!, 0);
  const keyOf = (v: number[]) => v.toSorted((a, b) => a - b).join();
  const isRow = (v: number[]) =>
    v.toSorted((a, b) => a - b).every((x, i, all) => x === all[0]! + i);
  const four = tuples(4, -6, 12);
  const orders = tuples(4, 1, 4).filter((t) => new Set(t).size === 4);
  for (const [of, groups] of shapes)
    for (const apart of [false, true]) {
      if (apart && typeof of !== "string") continue;
      const places = groups(4);
      const does = apart ? "difference" : "sum";
      for (const [pool, told, top] of [
        [four, { numbers: 4 }, 5],
        [orders, { cards: 4 }, 9],
      ] as const) {
        const all = pool.map((held) => places.map((p) => made(held, p, apart)));
        const there = new Set(all.map(keyOf));
        assert.deepEqual(
          can({ ...told, of, does, "in-a-row": true }),
          truth(all.some(isRow)),
          JSON.stringify([told, of, does]),
        );
        for (let k = 0; k < 60; k++) {
          const wanted = places.map(() => Math.floor(next() * (top + 1)));
          // Numbers that give sums so small are no smaller than -6 and no larger than 12.
          assert.deepEqual(
            can({ ...told, of, does, sums: wanted }),
            truth(there.has(keyOf(wanted))),
            JSON.stringify([told, of, does, wanted]),
          );
        }
      }
    }
  const six = (held: number[], left: number[]): number[][] =>
    left.length === 0
      ? [held]
      : left.flatMap((c) =>
          six(
            [...held, c],
            left.filter((d) => d !== c),
          ),
        );
  const rows = new Set(
    six([], [1, 2, 3, 4, 5, 6]).map((h) =>
      keyOf([0, 2, 4].map((i) => Math.abs(h[i]! - h[i + 1]!))),
    ),
  );
  for (const t of tuples(3, 1, 5))
    assert.deepEqual(
      can({ cards: 6, of: "twos", does: "difference", sums: t }),
      truth(rows.has(keyOf(t))),
    );
});

test("sums-can-be proves nothing where its search stops first", () => {
  // The total fits, but the cards 15 and 14 would stand together, and side by side with 13 as well.
  const wide = [29, 29, 3, 3, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16];
  const rest = 240 - wide.reduce((a, b) => a + b, 0);
  const proof = ask(undefined, sums, { cards: 15, of: "ring", sums: [...wide, rest] });
  assert.ok(
    proof.proved
      ? "truth" in proof.answer && !proof.answer.truth
      : proof.why === "the search stops at 1000000 steps",
  );
});

test("sums-can-be refuses sums that no numbers are told for", () => {
  const cases: [object, string[]][] = [
    [
      { of: "pairs", from: 1 },
      ["givens: must tell one of numbers, how many are hidden, and cards, 1 to so many"],
    ],
    [
      { numbers: 13, of: "rows", from: 1 },
      [
        "givens.numbers: must be from 3 to 12",
        "givens.of: must be one of pairs, ring, twos, heaps, or lists of places, as [[1, 2], [2, 3], [1, 3]]",
      ],
    ],
    [
      { numbers: 3, of: "pairs", sums: [1, 2] },
      ["givens.sums: must be 3, as many as are added, and here are 2"],
    ],
    [{ numbers: 3, of: "pairs", sums: [1, 2, -1] }, ["givens.sums[2]: must be from 0 to 10000"]],
    [{ numbers: 3, of: "pairs" }, ["givens: must tell the sums by one of sums, from and in-a-row"]],
    [
      { numbers: 3, of: "twos", size: 3, from: 10001 },
      [
        "givens.size: only heaps have a size",
        "givens.of: 3 numbers do not fall into twos",
        "givens.from: must be from 0 to 10000",
      ],
    ],
    [
      { numbers: 3, of: [[1, 2], [2, 2], [4]], does: "difference", "in-a-row": true },
      ["givens.of[1][1]: 2 is there already", "givens.of[2][0]: must be from 1 to 3"],
    ],
    [
      {
        numbers: 3,
        of: [
          [1, 2],
          [2, 3],
          [1, 3],
        ],
        does: "difference",
        "in-a-row": false,
      },
      [
        "givens.does: a difference is of two numbers, of pairs, a ring or twos",
        "givens.in-a-row: must be true, or left out",
      ],
    ],
    [
      { numbers: 9, of: "heaps", from: 1 },
      [
        "givens.from: in heaps one card is the sum of the others; leave from out",
        "givens.numbers: heaps are of cards, 1 to so many; give cards",
        "givens.size: must be a whole number",
      ],
    ],
    [{ cards: 10, of: "heaps", size: 3 }, ["givens.size: 10 cards do not fall into heaps of 3"]],
  ];
  for (const [givens, problems] of cases)
    assert.deepEqual(refused(undefined, sums, givens), problems, JSON.stringify(givens));
  assert.deepEqual(refused(frogs(4), sums, { numbers: 3, of: "pairs", from: 1 }), [
    "scene: sums-can-be reads no scene; the statement tells it all",
  ]);
});

test("can-come refuses a move told twice, and kinds that no move changes", () => {
  const does = [
    [-1, 1],
    [1, -1],
  ];
  assert.deepEqual(refused(undefined, come("most"), { kinds: [2, 3], does: [...does, [-1, 1]] }), [
    "givens.does[2]: tells what givens.does[0] tells already",
  ]);
  const stuck = {
    kinds: [1, 1],
    does: [
      [-2, 1],
      [0, -2],
    ],
  };
  const still = ["givens.does: no move can be made at the start, so nothing changes"];
  assert.deepEqual(refused(undefined, come("most"), stuck), still);
  assert.deepEqual(refused(undefined, come("can"), { ...stuck, goal: [0, null] }), still);
  assert.deepEqual(refused(undefined, come("last"), { ...stuck, names: ["a", "b"] }), still);
});

test("sums-can-be refuses the same places told twice", () => {
  const of = [
    [1, 2],
    [2, 3],
    [2, 1],
  ];
  assert.deepEqual(
    refused(undefined, { ask: "sums-can-be" }, { numbers: 3, of, sums: [3, 4, 5] }),
    ["givens.of[2]: tells what givens.of[0] tells already"],
  );
});
