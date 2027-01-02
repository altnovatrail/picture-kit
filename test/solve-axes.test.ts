import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import type { Value } from "../src/solve/proof.ts";
import { examples, turns } from "./uses.ts";

type P = [number, number];
/** way reads points written as "0,0 10,500". */
const way = (words: string) => words.split(" ").map((p) => p.split(",").map(Number) as P);
const gallery = examples("axes");
const proofOf = (question: unknown, givens?: unknown, scene?: unknown) =>
  prove("axes", scene, question, givens);
/** The answer's bare value, or why there is none. */
const answer = (question: unknown, givens?: unknown, scene?: unknown): unknown => {
  const proof = proofOf(question, givens, scene);
  return proof.proved ? Object.values(proof.answer as Value)[0] : `none: ${proof.why}`;
};
const refused = (question: unknown, givens?: unknown, scene?: unknown): string => {
  try {
    proofOf(question, givens, scene);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return error.problems.join("\n");
  }
  assert.fail(`${JSON.stringify([question, givens])} was not refused`);
};
const graph = (title: string, lines: (P[] | object)[], more: object = {}, time = "minutes") => {
  const given = lines.map((l) => (Array.isArray(l) ? { points: l } : (l as { points: P[] })));
  const all = given.flatMap((l) => l.points as P[]);
  const axis = (i: 0 | 1, name: string) => {
    const top = Math.max(1, ...all.map((p) => p[i]));
    const step = [1, 2, 5, 10, 20, 50, 100, 150, 200, 300, 400, 500, 1000].find(
      (s) => top / s <= 15 && all.every((p) => Number.isInteger((2 * p[i]) / s)),
    )!;
    return { from: 0, to: Math.max(2, Math.ceil(top / step)) * step, step, title: name };
  };
  return { kind: "axes", across: axis(0, time), up: axis(1, title), lines: given, ...more };
};
const home = (...lines: (P[] | object)[]) => graph("metres from home", lines);
const speeds = (...lines: (P[] | object)[]) => graph("metres each second", lines, {}, "seconds");
const apart = (line: P[]) => graph("metres apart", [line]);

/** A small generator of numbers, the same in every run. */
const dice = (seed: number) => {
  let s = seed;
  return (to: number) => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return Math.floor((s / 2147483648) * to);
  };
};

test("halfway: the centre, where a point goes, and the unknown numbers of two pairs", () => {
  const pair = { pairs: [["A", "B"]] };
  assert.deepEqual(proofOf({ ask: "halfway", want: "centre" }, pair, gallery[0]), {
    proved: true,
    answer: { text: "(−2, 3)" },
    reads: ["points[0]", "points[1]"],
  });
  const card = { pairs: [["A", "C"]] };
  const image = { ask: "halfway", want: "image", of: "B" };
  assert.equal(answer(image, card, gallery[1]), "(2, −1)");
  const two = {
    pairs: [
      [
        [3, "y"],
        [-7, 4],
      ],
      [
        ["x", -2],
        [1, 8],
      ],
    ],
  };
  const want = (w: string) => answer({ ask: "halfway", want: w }, two);
  assert.deepEqual([want("x"), want("y"), want("x + y"), want("centre")], [-5, 2, -3, "(−2, 3)"]);
  // One unknown in two places, and a half.
  assert.equal(
    answer(
      { ask: "halfway", want: "x" },
      {
        pairs: [
          [
            ["x", 0],
            ["x", 2],
          ],
          way("1,1 2,1"),
        ],
      },
    ),
    1.5,
  );
  // A point told by its numbers is the scene's point there.
  const told = proofOf({ ask: "halfway", want: "centre" }, { pairs: [[[-6, 1], "B"]] }, gallery[0]);
  assert.deepEqual(told.reads, ["points[0]", "points[1]"]);
});

test("halfway reads a figure by its corner or by the half turn, and refuses two that do not match", () => {
  const ask = { ask: "halfway", want: "centre" };
  const proof = proofOf(
    ask,
    {
      pairs: [way("5,4 -5,-3")],
    },
    gallery[2],
  );
  assert.deepEqual(proof.reads, ["shapes[0]", "shapes[1]"]);
  assert.match(
    refused(
      ask,
      {
        pairs: [way("5,4 -5,0")],
      },
      gallery[2],
    ),
    /^shapes: the half turn about the centre does not lay one figure on the other/,
  );
  const one = {
    ...(gallery[2] as object),
    points: undefined,
    shapes: [
      {
        corners: way("0,0 2,0 3,2 1,2"),
      },
    ],
  };
  const scene = JSON.parse(JSON.stringify(one));
  assert.deepEqual(
    proofOf(
      ask,
      {
        pairs: [way("1,0 2,2")],
      },
      scene,
    ).reads,
    ["shapes[0]"],
  );
  assert.deepEqual(
    proofOf(
      ask,
      {
        pairs: [way("3,1 1,1")],
      },
      scene,
    ).reads,
    [],
  );
});

test("halfway refuses two centres, what is left open and what is not asked well", () => {
  const ask = (want: string, more = {}) => ({ ask: "halfway", want, ...more });
  const cases: [object, unknown, RegExp][] = [
    [
      ask("centre"),
      {
        pairs: [way("0,0 2,2"), way("0,0 2,3")],
      },
      /two pairs have two centres/,
    ],
    [
      ask("centre"),
      {
        pairs: [way("1,1 1,1")],
      },
      /its two points are one/,
    ],
    [
      ask("centre"),
      {
        pairs: [
          [
            [1, "x"],
            [1, 3],
          ],
        ],
      },
      /do not fix the centre/,
    ],
    [
      ask("x"),
      {
        pairs: [
          [
            ["x", 1],
            [1, 3],
          ],
        ],
      },
      /do not fix x; give one more pair/,
    ],
    [
      ask("y"),
      {
        pairs: [
          [
            ["x", 1],
            [1, 3],
          ],
        ],
      },
      /no number is y, which is asked/,
    ],
    [
      ask("x"),
      {
        pairs: [
          [
            ["x", "y"],
            ["x", 3],
          ],
        ],
      },
      /at most two of the numbers/,
    ],
    [
      ask("image"),
      {
        pairs: [way("0,0 2,2")],
      },
      /^question\.of: must be the letter/,
    ],
    [
      ask("centre", { of: [1, 1] }),
      {
        pairs: [way("0,0 2,2")],
      },
      /^question\.of: only image/,
    ],
    [ask("centre"), { pairs: [["A", [2, 2]]] }, /no point of the scene is labelled A/],
    [
      ask("centre"),
      {
        pairs: [way("0,0.3 2,2")],
      },
      /must be a whole number or a half/,
    ],
    [
      ask("centre"),
      {
        pairs: [way("0,10001 2,2")],
      },
      /must be from -10000 to 10000/,
    ],
    [
      ask("centre"),
      {
        pairs: [way("0,0.5 2,2")],
      },
      /the answer would be \(1, 5\/4\); axes answers whole/,
    ],
    [
      ask("middle"),
      {
        pairs: [way("0,0 2,2")],
      },
      /^question\.want: must be one of centre/,
    ],
    [ask("centre"), 3, /^givens: must be an object/],
    [
      ask("centre"),
      {
        pairs: [way("0,0 2,2")],
        times: 2,
      },
      /^givens\.times: not a member/,
    ],
    [ask("centre"), undefined, /^givens\.pairs: must be a list/],
  ];
  for (const [question, givens, why] of cases) assert.match(refused(question, givens), why);
  assert.match(
    refused(
      ask("centre"),
      {
        pairs: [way("0,0 2,2")],
      },
      gallery[3],
    ),
    /^scene: halfway reads a paper of points/,
  );
});

test("turns-about: after so many half turns, and home again, as walking them one by one says", () => {
  const frog = {
    start: [3, 1],
    centres: way("0,0 2,3 5,1"),
  };
  const ask = { ask: "turns-about" };
  assert.equal(answer(ask, { ...frog, times: 2027 }), "(7, 1)");
  assert.equal(answer({ ...ask, want: "home" }, frog), 6);
  assert.equal(
    answer(ask, {
      start: [1, 2],
      centres: way("0,-1 4,1"),
      times: 2,
    }),
    "(9, 6)",
  );
  const roll = dice(7);
  const point = (): P => [roll(13) / 2 - 3, roll(13) / 2 - 3];
  let never = 0;
  for (let round = 0; round < 300; round++) {
    const start = point();
    const centres = Array.from({ length: 1 + roll(4) }, point);
    const times = 1 + roll(60);
    const at: P[] = [start];
    for (let j = 0; j < 400; j++) {
      const c = centres[j % centres.length]!;
      const [x, y] = at[j]!;
      at.push([2 * c[0] - x, 2 * c[1] - y]);
    }
    const words = (p: P) =>
      `(${p.map((v) => String(v).replace("-", "−")).join(", ")})`.replace("−0,", "0,");
    const [x, y] = at[times]!;
    assert.equal(answer(ask, { start, centres, times }), words([x + 0, y + 0]));
    if (start[0] === centres[0]![0] && start[1] === centres[0]![1]) continue;
    const back = at.findIndex((p, j) => j > 0 && p[0] === start[0] && p[1] === start[1]);
    const found = answer({ ...ask, want: "home" }, { start, centres });
    if (back < 0) never++;
    assert.equal(found, back < 0 ? "none: the point never comes back" : back);
  }
  assert.ok(never > 20 && never < 200, `${never}`);
});

test("turns-about refuses a start on the first centre, no times and times for home", () => {
  const home = { ask: "turns-about", want: "home" };
  assert.match(refused(home, { start: [1, 1], centres: [[1, 1]] }), /is the first centre/);
  assert.match(
    refused(home, { start: [1, 1], centres: [[2, 1]], times: 3 }),
    /^givens\.times: home/,
  );
  const ask = { ask: "turns-about" };
  assert.match(
    refused(ask, { start: [1, 1], centres: [[2, 1]] }),
    /^givens\.times: must be a whole/,
  );
  assert.match(
    refused(ask, { start: [1, 1], centres: [], times: 1 }),
    /^givens\.centres: must hold/,
  );
});

test("walk: fastest, slowest, the whole way, the rest, and the time saved without it", () => {
  const hana = gallery[3];
  const ask = (want: string, scene: unknown = hana) =>
    answer({ ask: "walk", want }, undefined, scene);
  assert.deepEqual(
    ["fastest", "slowest", "way", "rest"].map((w) => ask(w)),
    [80, 50, 2300, 10],
  );
  // 1500 m at 50 m each minute take 30 minutes, not 40.
  assert.equal(ask("without-rest", home(way("0,0 10,500 20,500 40,1500"))), 10);
  const no = (want: string, ...lines: P[][]) =>
    refused({ ask: "walk", want }, undefined, home(...lines));
  assert.match(no("rest", way("0,0 10,500")), /is never level/);
  assert.match(no("fastest", way("0,100 10,100")), /level all along/);
  assert.match(no("without-rest", way("0,100 10,100 20,200")), /the first piece is level/);
  assert.match(no("without-rest", way("0,0 10,100 20,300")), /would come no earlier/);
  assert.match(no("fastest", way("0,0 15,500")), /the answer would be 100\/3/);
  assert.match(
    no("fastest", way("0,0 10,500"), way("0,0 20,500")),
    /reads one line, and the scene has 2/,
  );
  const walk = { ask: "walk", want: "way" };
  assert.match(
    refused(walk, undefined, gallery[5]),
    /^up\.title: walk reads a graph whose line up shows a distance/,
  );
  assert.match(refused(walk, undefined, gallery[0]), /^up\.title: walk reads/);
  assert.match(refused(walk, { start: 3 }, hana), /^givens\.start: not a member/);
  assert.match(refused(walk), /^scene: walk reads a graph of axes, and the task has none/);
  const only = {
    ...home(way("0,0 10,500")),
    lines: undefined,
    points: [{ at: [0, 0] }],
  };
  assert.match(refused(walk, undefined, JSON.parse(JSON.stringify(only))), /the scene has 0/);
  const ask0 = {
    ...home(way("0,0 10,500")),
    ask: "lines[0].points[1]",
  };
  assert.match(refused(walk, undefined, ask0), /^ask: walk reads every height/);
});

test("two-walks: when they meet first after the start, and when they are farthest apart", () => {
  const ask = (want: string, ...lines: P[][]) =>
    answer({ ask: "two-walks", want }, undefined, home(...lines));
  const a: P[] = way("0,0 20,2000 30,2000 50,0");
  const b: P[] = way("0,0 50,2500");
  assert.equal(ask("farthest", a, b), 50);
  assert.equal(ask("meet", way("0,0 10,1000 40,1000"), way("0,0 20,1000 40,2000")), 20);
  // Together for a while, then apart, then together: the start together is not the meeting.
  assert.equal(ask("meet", way("0,0 10,100 20,300 30,300"), way("0,0 10,100 30,300")), 30);
  assert.equal(
    ask("meet", way("0,0 10,100"), way("0,50 10,150")),
    "none: the two never meet after the start",
  );
  // One who sets off later is at home until then.
  assert.equal(ask("meet", way("0,0 30,600 40,600"), way("10,0 40,900")), 30);
  const no = (want: string, ...lines: P[][]) =>
    refused({ ask: "two-walks", want }, undefined, home(...lines));
  assert.match(
    no("farthest", way("0,0 10,100 20,0 30,100"), way("0,0 30,0")),
    /farthest apart at 2 bends, at 10 and 30/,
  );
  assert.match(no("farthest", way("0,0 10,100"), way("0,0 10,100")), /never apart/);
  // The first is home again before the other leaves, and out of sight of the second's line.
  assert.match(
    no("farthest", way("0,0 10,900 20,0 40,100"), way("20,0 40,400")),
    /draw both from 0 to 40/,
  );
  assert.match(
    no("meet", way("0,0 10,900 20,0 40,100"), way("30,0 40,400")),
    /draw both from 0 to 40/,
  );
  assert.match(no("meet", way("0,0 10,900"), way("10,0 40,400")), /never drawn at one time/);
  assert.match(
    refused({ ask: "two-walks", want: "meet" }, { start: 3 }, gallery[4]),
    /^givens\.start: meet reads two lines/,
  );
});

test("two-walks: the least and the most speed to come to somebody while they rest", () => {
  const walk = home(way("0,0 20,1200 30,1200 45,1500"));
  const ask = (want: string, start: unknown, scene: unknown = walk) =>
    answer({ ask: "two-walks", want }, { start }, scene);
  assert.deepEqual([ask("least-speed", 10), ask("most-speed", 10)], [60, 120]);
  assert.equal(ask("least-speed", 24), 200);
  const no = (want: string, start: unknown, scene: unknown = walk) =>
    refused({ ask: "two-walks", want }, { start }, scene);
  assert.match(no("most-speed", 20), /must be before 20, the beginning of the level piece/);
  assert.match(no("least-speed", 30), /must be before 30, the end of the level piece/);
  assert.match(no("least-speed", undefined), /^givens\.start: must be a whole number or a half/);
  assert.match(no("least-speed", 10, home(way("0,0 20,1200"))), /no level piece away from home/);
  // The one who walks goes home once more, and would be met there on the way.
  const back = home(way("0,0 10,400 20,100 30,1200 40,1200"));
  assert.match(no("least-speed", 5, back), /the two meet before the level piece/);
  // Both from home at one time and one speed go together all the way.
  assert.match(no("most-speed", 0), /the two meet before the level piece/);
});

test("under: the way, a part of it, the height hidden, and the time lost", () => {
  const ride = speeds(way("0,0 20,10 35,10 45,0"));
  const ask = (q: object, givens?: unknown, scene: unknown = ride) =>
    answer({ ask: "under", ...q }, givens, scene);
  assert.equal(ask({ want: "way" }), 300);
  assert.equal(ask({ want: "way", from: 10, until: 20 }), 75);
  assert.equal(ask({ want: "when" }, { part: "1/2" }), 25);
  assert.equal(ask({ want: "when" }, { part: "1/12" }), 10);
  assert.equal(ask({ want: "height" }, { way: 280 }, gallery[7]), 8);
  assert.equal(ask({ want: "lost" }, undefined, speeds(way("0,10 10,10 20,5 30,5 40,10"))), 10);
  const no = (q: object, givens?: unknown, scene: unknown = ride) =>
    refused({ ask: "under", ...q }, givens, scene);
  assert.match(
    no({ want: "height" }, { way: 350 }, gallery[7]),
    /makes the height 10, and the scene draws it at 8/,
  );
  assert.match(no({ want: "height" }, { way: 280 }), /and it has none/);
  assert.match(no({ want: "way" }, undefined, gallery[7]), /^ask: under reads every height/);
  assert.match(
    no({ want: "way", from: 20, until: 10 }),
    /^question\.from: from and until must be two times/,
  );
  assert.match(no({ want: "way", until: 50 }), /^question\.from/);
  assert.match(no({ want: "way", from: 1.2 }), /^question\.from: must be a whole number or a half/);
  assert.match(no({ want: "when" }, { part: "2/2" }), /^givens\.part: must be a part of the way/);
  assert.match(
    no({ want: "when" }, { part: "1/3", way: 2 }),
    /^givens\.way: when does not take it/,
  );
  assert.match(
    no({ want: "when", from: 2 }, { part: "1/3" }),
    /^question\.from: when does not take it/,
  );
  assert.match(no({ want: "when" }, { part: "1/5" }), /the time is no fraction/);
  assert.equal(ask({ want: "when" }, { part: "2/5" }), 22);
  assert.match(
    no({ want: "when" }, { part: "1/2" }, speeds(way("0,4 10,0 20,0 30,4"))),
    /as it stands still, at no one time/,
  );
  assert.match(no({ want: "when" }, { part: "1/2" }, speeds(way("0,0 10,0"))), /at 0 all along/);
  for (const line of [way("0,0 10,5"), way("0,5 10,8 20,5"), way("0,5 10,3")] as P[][])
    assert.match(
      no({ want: "lost" }, undefined, speeds(line)),
      /lost reads a line that begins above 0/,
    );
  assert.match(no({ want: "lost" }, undefined, speeds(way("0,5 10,5"))), /nothing is lost/);
  const minutes = graph("metres each second", [way("0,0 10,5") as P[]]);
  assert.match(no({ want: "way" }, undefined, minutes), /metres each second over minutes is none/);
  assert.match(
    no({ want: "way" }, undefined, gallery[5]),
    /^question\.of: the scene has 2 lines; name/,
  );
  assert.equal(ask({ want: "way", of: "Tram" }, undefined, gallery[5]), 270);
  assert.match(
    no({ want: "way", of: "Bus" }, undefined, gallery[5]),
    /none of lines is labelled Bus/,
  );
});

test("under: when the ways of two are equal first after the start", () => {
  const level = { ask: "under", want: "level" };
  assert.equal(answer({ ...level, of: ["Tram", "Bicycle"] }, undefined, gallery[5]), 20);
  assert.equal(answer(level, undefined, gallery[5]), 20);
  const ask = (...lines: P[][]) => answer(level, undefined, speeds(...lines));
  assert.equal(ask(way("0,4 30,4"), way("0,0 5,0 10,8 30,8")), 15);
  assert.match(
    String(ask(way("0,4 30,4"), way("0,0 30,4"))),
    /^none: the two ways are never equal/,
  );
  const no = (q: object, ...lines: P[][]) =>
    refused({ ...level, ...q }, undefined, speeds(...lines));
  const [a, b]: P[][] = [way("0,4 30,4"), way("0,0 10,8 30,8")];
  assert.match(no({ of: [0, 0] }, a!, b!), /names one line twice/);
  assert.match(no({}, a!), /must name two lines/);
  assert.match(no({}, a!, way("10,0 30,8")), /must begin when lines\[0\] does/);
  assert.match(no({}, way("0,1 20,1"), way("0,0 10,1 20,4")), /the time is no fraction/);
  assert.match(no({}, way("0,3 20,3"), way("0,0 5,5 20,5")), /the answer would be 25\/4/);
});

test("under agrees with adding the ways up in small steps", () => {
  const roll = dice(11);
  let met = 0;
  for (let round = 0; round < 200; round++) {
    const line = (): P[] => [0, 4, 8, 12, 16].map((t) => [t, roll(9)]);
    const [a, b] = [line(), line()];
    const at = (l: P[], t: number) => {
      const k = Math.min(3, Math.floor(t / 4));
      return l[k]![1] + ((l[k + 1]![1] - l[k]![1]) * (t - 4 * k)) / 4;
    };
    // Every quarter of a second the trapezium under a straight piece is exact.
    const sums = (l: P[]) => {
      const out = [0];
      for (let t = 0; t < 16; t += 0.25) out.push(out.at(-1)! + (at(l, t) + at(l, t + 0.25)) / 8);
      return out;
    };
    const [sa, sb] = [sums(a), sums(b)];
    const scene = speeds(a, b);
    assert.equal(answer({ ask: "under", want: "way", of: 0 }, undefined, scene), sa.at(-1));
    const diffs = sa.map((v, i) => v - sb[i]!);
    const parted = diffs.findIndex((d) => d !== 0);
    const sign = Math.sign(diffs[parted] ?? 0);
    const first = diffs.findIndex((d, i) => i > parted && Math.sign(d) !== sign);
    let found: unknown;
    try {
      found = answer({ ask: "under", want: "level", of: [0, 1] }, undefined, scene);
    } catch (error) {
      assert.match(String((error as SceneError).problems), /axes answers whole numbers and halves/);
      assert.ok(first > 0);
      continue;
    }
    if (typeof found === "number") {
      met++;
      assert.equal(first, found * 4, JSON.stringify([a, b]));
      assert.equal(diffs[first], 0);
    } else assert.ok(parted < 0 || first < 0, JSON.stringify([a, b]));
  }
  assert.ok(met > 3, `${met}`);
});

test("gap: the speeds of two from how far apart they are", () => {
  const ask = (q: object, givens: unknown, line: P[]) =>
    answer({ ask: "gap", ...q }, givens, apart(line));
  const speed = (of: number, more = {}) => ({ want: "speed", of, ...more });
  const lake: P[] = way("0,0 10,600 15,0 20,600 30,0");
  const moves = {
    moves: [
      [1, 1, 1, 1],
      [0, 1, 1, 0],
    ],
  };
  assert.deepEqual(
    [0, 1].map((of) => ask(speed(of), moves, lake)),
    [60, 180],
  );
  assert.equal(ask({ want: "road" }, moves, lake), 1800);
  assert.equal(ask({ want: "faster-by" }, moves, lake), 120);
  const ends: P[] = way("0,2400 15,0 20,800 60,2400");
  const meet = {
    start: 2400,
    moves: [
      [1, 1, 0],
      [-1, -1, -1],
    ],
  };
  assert.deepEqual(
    [0, 1].map((of) => ask(speed(of), meet, ends)),
    [120, 40],
  );
  assert.equal(ask({ want: "road" }, meet, ends), 2400);
  const bicycle: P[] = way("0,0 10,0 20,1200 25,1500 35,0");
  const back = {
    moves: [
      [1, 1, 1, 1],
      [1, -1, 0, 2],
    ],
  };
  assert.equal(ask(speed(1, { second: true }), back, bicycle), 210);
  assert.deepEqual(
    [0, 1].map((of) => ask(speed(of), back, bicycle)),
    [60, 60],
  );
  const told = { start: 1200, moves: [[1], [-1]], told: [70, null] };
  assert.equal(ask(speed(1), told, way("0,1200 10,0")), 50);
  assert.equal(
    ask(
      speed(1),
      {
        moves: [
          [1, 1],
          [0, 1],
        ],
      },
      way("0,0 10,600 25,0"),
    ),
    100,
  );
});

test("gap refuses speeds that no pair or more than one pair fits, and givens that do not fit the line", () => {
  const no = (q: object, givens: unknown, line: P[]) =>
    refused({ ask: "gap", ...q }, givens, apart(line));
  const first = { want: "speed", of: 0 };
  const near: P[] = way("0,1200 10,0");
  assert.match(
    no(first, { start: 1200, moves: [[1], [-1]] }, near),
    /more than one pair of speeds fits/,
  );
  // Behind or ahead after they set off together: either pair fits.
  assert.match(
    no({ want: "speed", of: 1 }, { moves: [[1], [1]], told: [70, null] }, way("0,0 10,100")),
    /two pairs of speeds fit the line, and the answer would be 60 or 80/,
  );
  assert.match(no(first, { start: 1200, moves: [[-1], [1]] }, near), /no two steady speeds fit/);
  assert.match(
    no(first, { moves: [[1], [-1]] }, near),
    /^givens\.start: is 0, and the line begins at 1200/,
  );
  assert.match(
    no(first, { start: 1200, moves: [[1, 1], [-1]] }, near),
    /has 2 moves, and the line has 1 pieces/,
  );
  assert.match(no(first, { start: 1200, moves: [[3], [-1]] }, near), /must be from -2 to 2/);
  assert.match(
    no(first, { start: 1200, moves: [[0], [-1]] }, near),
    /never goes at the speed the question asks/,
  );
  assert.match(
    no(first, { start: 1200, moves: [[1], [0]], told: [null, 60] }, near),
    /^givens\.told\[1\]: this person never/,
  );
  assert.match(
    no({ ...first, second: false }, { start: 1200, moves: [[1], [0]] }, near),
    /^question\.second/,
  );
  assert.match(
    no({ want: "road", of: 1 }, { start: 1200, moves: [[1], [0]] }, near),
    /^question\.of: only speed/,
  );
  const level: P[] = way("0,0 10,0 20,600");
  assert.match(
    no(
      { want: "faster-by" },
      {
        moves: [
          [1, 1],
          [1, 0],
        ],
      },
      level,
    ),
    /neither is faster/,
  );
});

test("gap agrees with trying every pair of speeds", () => {
  const roll = dice(5);
  let proved = 0;
  let several = 0;
  for (let round = 0; round < 250; round++) {
    const count = 2 + roll(3);
    const move = () => Array.from({ length: count }, () => roll(3) - 1);
    const moves = [move(), move()];
    const real = [10 * (1 + roll(4)), 10 * (1 + roll(4))];
    const long = Array.from({ length: count }, () => 5 * (1 + roll(2)));
    const start = 100 * roll(4);
    /** The line of a pair of speeds, or none when somebody passes the other between two bends. */
    const lineOf = (pair: number[]): P[] | undefined => {
      let [t, at] = [0, start];
      const out: P[] = [[0, start]];
      for (let k = 0; k < count; k++) {
        const to = at + long[k]! * (moves[1]![k]! * pair[1]! - moves[0]![k]! * pair[0]!);
        if (at * to < 0) return undefined;
        [t, at] = [t + long[k]!, to];
        out.push([t, Math.abs(at)]);
      }
      return out;
    };
    const line = lineOf(real);
    if (!line || moves.some((m) => m.every((v) => v === 0))) continue;
    const top = Math.max(...line.map((p) => p[1]));
    if (top === 0 || top > 800) continue;
    const fits = [];
    for (let a = 1; a <= 100; a++)
      for (let b = 1; b <= 100; b++)
        if (JSON.stringify(lineOf([a, b])) === JSON.stringify(line)) fits.push([a, b]);
    const scene = { ...apart(line), up: { from: 0, to: 800, step: 50, title: "metres apart" } };
    for (const who of [0, 1]) {
      const values = new Set(fits.map((f) => f[who]));
      const question = { ask: "gap", want: "speed", of: who };
      const givens = { start, moves };
      if (values.size === 1) {
        proved++;
        assert.equal(answer(question, givens, scene), real[who], JSON.stringify([moves, line]));
      } else {
        several++;
        assert.match(refused(question, givens, scene), /pairs? of speeds fit/);
      }
    }
  }
  assert.ok(proved > 5 && several > 5, `${proved} ${several}`);
});

test("steps-apart: the end, the places, the least steps, the farthest and whether one can", () => {
  const ask = (want: string, givens: object) =>
    answer({ ask: "steps-apart", want }, { first: 1, add: 1, ...givens });
  assert.equal(ask("end", { steps: 10, turns: "zigzag" }), "(25, 30)");
  assert.equal(ask("end", { steps: 10, turns: "left" }), "(5, 6)");
  assert.equal(ask("end", { steps: 10, turns: "right" }), "(5, −6)");
  assert.equal(ask("places", { steps: 5 }), 16);
  assert.equal(ask("across", { steps: 9, up: 0 }), 25);
  assert.match(
    String(ask("across", { steps: 9, up: 1 })),
    /^none: no way of 9 steps ends at the height 1/,
  );
  assert.equal(ask("can", { steps: 10, at: [0, 0] }), false);
  assert.equal(ask("can", { steps: 6, at: [0, 0] }), false);
  assert.equal(ask("can", { steps: 8, at: [0, 0] }), true);
  assert.equal(ask("least", { first: 2, at: [0, 0] }), 8);
  assert.match(
    String(ask("least", { first: 1, add: 0, at: [41, 0] })),
    /^none: no way of up to 40 steps/,
  );
  assert.equal(ask("least", { first: 2, add: 0, turns: "left", at: [0, 0] }), 4);
  assert.equal(ask("end", { steps: 1, turns: "left", start: [0.5, -3] }), "(1.5, −3)");
});

test("steps-apart agrees with walking every way of free turns", () => {
  for (const [first, add] of way("1,1 2,1 0,1 3,0 1,2") as P[]) {
    /** Every place after so many steps, each at a quarter turn to the last. */
    const ends = (steps: number): P[] => {
      const out: P[] = [];
      for (let ways = 0; ways < 2 ** (steps - 1); ways++) {
        let [x, y, dx, dy] = [0, 0, 1, 0];
        for (let k = 0; k < steps; k++) {
          if (k > 0) [dx, dy] = (ways >> (k - 1)) & 1 ? [-dy, dx] : [dy, -dx];
          x += dx * (first + k * add);
          y += dy * (first + k * add);
        }
        out.push([x + 0, y + 0]);
      }
      return out;
    };
    const all = Array.from({ length: 11 }, (_, i) => ends(i + 1));
    const ask = (want: string, givens: object) =>
      answer({ ask: "steps-apart", want }, { first, add, ...givens });
    all.forEach((places, i) => {
      const steps = i + 1;
      assert.equal(ask("places", { steps }), new Set(places.map(String)).size);
      const level = places.filter((p) => p[1] === 0).map((p) => p[0]);
      if (level.length > 0) assert.equal(ask("across", { steps, up: 0 }), Math.max(...level));
      assert.equal(
        ask("can", { steps, at: [1, 2] }),
        places.some((p) => p[0] === 1 && p[1] === 2),
      );
    });
    for (const at of way("0,0 1,2 4,-2 5,5") as P[]) {
      const least = all.findIndex((places) => places.some((p) => String(p) === String(at))) + 1;
      if (least > 0) assert.equal(ask("least", { at }), least);
    }
  }
});

test("steps-apart reads the start, the goal and the first steps drawn, which must go by the rule", () => {
  const robot = gallery[12] as { lines: [{ points: P[] }] };
  const givens = { first: 1, add: 1, start: "Start", at: "Goal" };
  const proof = proofOf({ ask: "steps-apart", want: "least" }, givens, robot);
  assert.ok(proof.proved);
  assert.deepEqual([...proof.reads].sort(), ["lines[0]", "points[0]", "points[1]"]);
  const drawn = (points: P[], more: object = {}) =>
    refused(
      { ask: "steps-apart", want: "least" },
      { ...givens, ...more },
      { ...robot, lines: [{ points }] },
    );
  assert.match(drawn(way("0,0 1,0")), /does not begin at the start/);
  assert.match(
    drawn(way("-2,-1 -1,-1 -1,2")),
    /^lines\[0\]\.points\[2\]: is not where step 2 ends/,
  );
  assert.match(drawn(way("-2,-1 -3,-1")), /^lines\[0\]\.points\[1\]/);
  assert.match(drawn(way("-2,-1 -1,-1 -1,1 2,1"), { turns: "left" }), /^lines\[0\]\.points\[3\]/);
  const can = { ask: "steps-apart", want: "can" };
  assert.match(refused(can, { ...givens, steps: 2 }, robot), /shows more than 2 steps/);
  assert.match(
    refused(can, { ...givens, steps: 3 }, { ...robot, lines: [...robot.lines, ...robot.lines] }),
    /reads one way at most/,
  );
});

test("steps-apart refuses turns that do not fit what is asked, and steps with no length", () => {
  const no = (want: string, givens: object) =>
    refused({ ask: "steps-apart", want }, { first: 1, add: 1, ...givens });
  assert.match(no("end", { steps: 3 }), /^givens\.turns: free turns have many ends/);
  assert.match(
    no("places", { steps: 3, turns: "left" }),
    /^givens\.turns: places is asked of free turns/,
  );
  assert.match(no("places", { steps: 41 }), /^givens\.steps: must be from 1 to 40/);
  assert.match(no("places", { steps: 3, add: 101 }), /^givens\.add: must be from 0 to 100/);
  assert.match(no("places", { steps: 3, first: 0, add: 0 }), /every step is 0 long/);
  assert.match(no("least", { at: [0, 0], steps: 3 }), /^givens\.steps: least does not take it/);
  assert.match(no("across", { steps: 3 }), /^givens\.up: must be a whole number/);
  assert.match(no("nowhere", {}), /^question\.want/);
});

test("the gate holds a task's options to the answer, and refuses a point written another way", () => {
  const options = ["(−4, 6)", "(−2, 3)", "(3, −2)", "(4, 2)", "(10, 9)"].map((text) => ({ text }));
  const task = {
    solver: "axes",
    scene: gallery[0],
    question: { ask: "halfway", want: "centre" },
    givens: { pairs: [["A", "B"]] },
    options,
    key: 1,
  };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
  const hyphen = { ...task, options: options.with(1, { text: "(-2; 3)" }) };
  assert.deepEqual(checkTask(hyphen), ["options[1].text: a point is written (−2, 3)"]);
  // A point the question does not name may stand in the picture, but not where the answer is.
  const drawn = task.scene as { points: object[] };
  const more = (at: P) => ({ ...drawn, points: [...drawn.points, { at, label: "C" }] });
  assert.deepEqual(checkTask({ ...task, scene: more([0, 6]) }), []);
  assert.match(
    checkTask({ ...task, scene: more([-2, 3]) })[0]!,
    /^scene: points\[2\] is a fact the solver did/,
  );
});

test("halfway reads what else the figure draws, unless it shows the answer", () => {
  // A fence of six posts that half a turn lays on itself: A, C and D stand, and the piece from C to D.
  const fence = (points: Record<string, P>, lines: P[][] = []) => ({
    kind: "axes",
    across: { from: -7, to: 8, step: 1 },
    up: { from: -7, to: 7, step: 1 },
    points: Object.entries(points).map(([label, at]) => ({ at, label })),
    ...(lines.length > 0 ? { lines: lines.map((p) => ({ points: p })) } : {}),
  });
  const posts: Record<string, P> = { A: [-4, 1], C: [4, 3], D: [6, -3] };
  const image = { ask: "halfway", want: "image", of: "C" };
  const pairs = { pairs: [["A", "D"]] };
  const all = ["points[0]", "points[1]", "points[2]"];
  const reads = (scene: unknown, question: object = image, givens: object = pairs) =>
    [...proofOf(question, givens, scene).reads].sort();
  assert.deepEqual(reads(fence(posts, [[posts.C!, posts.D!]])), ["lines[0]", ...all]);
  assert.deepEqual(reads(fence({ ...posts, B: [0, 4] })), [...all, "points[3]"]);
  // The place of F is the answer, and so is a line that leads there.
  assert.deepEqual(reads(fence({ ...posts, F: [-2, -5] }, [[posts.C!, [-2, -5]]])), all);
  // Two lines that cross at the centre show it, where it is asked; one does not, nor do they where F is.
  const square: Record<string, P> = { ...posts, F: [-2, -5] };
  const centre = { ask: "halfway", want: "centre" };
  const both = {
    pairs: [
      ["A", "D"],
      ["C", "F"],
    ],
  };
  const ways: P[][] = [
    [posts.A!, posts.D!],
    [posts.C!, [-2, -5]],
  ];
  assert.deepEqual(reads(fence(square, ways), centre, both), [...all, "points[3]"]);
  assert.deepEqual(reads(fence(square, ways.slice(0, 1)), centre, both), [
    "lines[0]",
    ...all,
    "points[3]",
  ]);
  assert.deepEqual(
    reads(
      fence({ ...posts, B: [0, 4] }, [
        ways[0]!,
        [
          [4, 3],
          [0, 4],
        ],
      ]),
    ),
    ["lines[0]", "lines[1]", ...all, "points[3]"],
  );
  // The unknown number of a pair would be seen in a point at its place.
  const unknown = {
    pairs: [
      ["A", "D"],
      ["C", [-2, "y"]],
    ],
  };
  const y = { ask: "halfway", want: "y" };
  assert.deepEqual(reads(fence({ ...posts, F: [-2, -5] }), y, unknown), all);
  assert.deepEqual(reads(fence({ ...posts, E: [2, -6] }), y, unknown), [...all, "points[3]"]);
});

test("halfway refuses a pair told twice, one that comes out one point, and a point a pair carries", () => {
  const ask = (want: string, pairs: unknown[], more: object = {}) =>
    refused({ ask: "halfway", want, ...more }, { pairs });
  const [a, b] = [
    [1, 2],
    [5, 4],
  ];
  assert.match(
    ask("centre", [
      [a, b],
      [a, b],
    ]),
    /^givens\.pairs\[1\]: is pairs\[0\] again/,
  );
  assert.match(
    ask("centre", [
      [a, b],
      [b, a],
    ]),
    /^givens\.pairs\[1\]: is pairs\[0\] again/,
  );
  assert.match(
    ask("y", [
      [
        [3, "y"],
        [3, 3],
      ],
      [a, b],
    ]),
    /^givens\.pairs\[0\]: its two points come out one/,
  );
  assert.match(
    ask("x", [
      [
        ["x", 2],
        ["x", 2],
      ],
      [a, b],
    ]),
    /^givens\.pairs\[0\]: its two points are one/,
  );
  for (const point of [a, b])
    assert.match(ask("image", [[a, b]], { of: point }), /^question\.of: pairs\[0\] tells already/);
  assert.equal(
    answer({ ask: "halfway", want: "image", of: [0, 0] }, { pairs: [[a, b]] }),
    "(6, 6)",
  );
});

test("steps-apart refuses a start that is null", () => {
  assert.match(
    refused(
      { ask: "steps-apart", want: "end" },
      { first: 1, add: 1, steps: 3, turns: "left", start: null },
    ),
    /^givens\.start: /,
  );
});
