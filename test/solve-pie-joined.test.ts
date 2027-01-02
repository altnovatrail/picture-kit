import assert from "node:assert/strict";
import { test } from "node:test";
import type { PieChart, PiePart, PieScene } from "../src/kinds/pie.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { type JoinedQuestion, solveJoined } from "../src/solve/pie-joined.ts";
import type { ColorName } from "../src/style.ts";

const answer = (scene: unknown, question: object, givens?: unknown) => {
  const proof = prove("pie", scene, { ask: "joined", ...question }, givens);
  return proof.proved && "number" in proof.answer ? proof.answer.number : proof;
};
const why = (scene: unknown, question: object, givens?: unknown) => {
  const proof = prove("pie", scene, { ask: "joined", ...question }, givens);
  assert.ok(!proof.proved);
  return proof.why;
};
const refuse = (scene: unknown, question: object, givens?: unknown) => {
  try {
    prove("pie", scene, { ask: "joined", ...question }, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};

/** The names of every chart share one key, so each has a colour of its own. */
const shades: Record<string, ColorName> = {
  boats: "blue",
  climbing: "orange",
  painting: "green",
  girls: "red",
  boys: "yellow",
  helpers: "purple",
  cats: "pink",
  dogs: "brown",
};
type Part = [label: string, share: string, more?: Partial<PiePart>];
const chart = (parts: Part[], more: Partial<PieChart> = {}): PieChart => ({
  parts: parts.map(([label, share, own]) => ({ label, share, color: shades[label]!, ...own })),
  ...more,
});
const pies = (...charts: PieChart[]): PieScene => ({ kind: "pie", charts });

const none = { write: "none" } as const;
const count = { write: "count" } as const;
const quiet = { writeTotal: "none" } as const;
const camp = chart([
  ["boats", "40%"],
  ["climbing", "35%"],
  ["painting", "25%", none],
]);

/** Painting counted, boats in percents; how many go climbing and who they are is not drawn. */
const counted = pies(
  camp,
  chart(
    [
      ["girls", "14/30", count],
      ["boys", "16/30", count],
    ],
    { title: "painting", total: 30, ...quiet },
  ),
  chart(
    [
      ["girls", "25%"],
      ["boys", "75%"],
    ],
    { title: "boats" },
  ),
);
const half = { all: { girls: "50%" } };
/** The parts of one activity, by how many of them are girls and boys. */
const childrenOf = (title: string, girls: number, boys: number, more: Partial<PiePart> = count) =>
  chart(
    [
      ["girls", `${girls}/${girls + boys}`, more],
      ["boys", `${boys}/${girls + boys}`, more],
    ],
    { title, total: girls + boys, ...quiet },
  );

test("charts of one story tell of a part that has no chart", () => {
  // 120 children, 60 of them girls: 14 paint, 12 sail, so 34 climb.
  assert.equal(answer(counted, { of: "girls", in: "climbing" }, half), 34);
  assert.equal(answer(counted, { of: "girls", in: "climbing" }, { all: { boys: "1/2" } }), 34);
  const fromPainting = pies(camp, childrenOf("painting", 18, 12));
  assert.equal(answer(fromPainting, {}), 120);
  assert.equal(answer(fromPainting, { of: "boats" }), 48);
  assert.equal(answer(fromPainting, { of: "girls", in: "painting", as: "percent" }), 15);
  // Shares alone: 15 + 20 + 10 of 100.
  const shares = pies(
    chart([
      ["painting", "20%"],
      ["boats", "50%"],
      ["climbing", "30%"],
    ]),
    chart(
      [
        ["girls", "75%"],
        ["boys", "25%"],
      ],
      { title: "painting" },
    ),
    chart(
      [
        ["girls", "40%"],
        ["boys", "60%"],
      ],
      { title: "boats" },
    ),
  );
  const climbing = chart(
    [
      ["girls", "1/3", { write: "fraction" }],
      ["boys", "2/3", none],
    ],
    { title: "climbing" },
  );
  const bars: PieScene = { ...shares, style: "bar", charts: [...shares.charts, climbing] };
  assert.equal(answer(bars, { of: "girls", as: "percent" }), 45);
  assert.equal(answer(bars, { of: "girls" }, { total: 200 }), 90);
  assert.equal(why(bars, { of: "girls" }), "the charts do not tell how many girls are");
  // All the girls told, the last activity's girls follow: 45 less 15 less 20.
  const ten = { all: { girls: "45%" } };
  assert.equal(answer(shares, { of: "girls", in: "climbing", as: "percent" }, ten), 10);
});

test("a question of joined charts goes through the gate with its marks", () => {
  const marked = structuredClone(counted) as PieScene;
  marked.charts[0]!.parts[1]!.ask = true;
  assert.deepEqual(refuse(marked, { of: "girls", in: "climbing" }, half), [
    "charts[0].parts[1].ask: the question asks for something else",
  ]);
  const boats = structuredClone(pies(camp, childrenOf("painting", 18, 12)));
  boats.charts[0]!.total = 120;
  boats.charts[0]!.writeTotal = "ask";
  assert.equal(answer(boats, {}), 120);
  assert.deepEqual(refuse(boats, { of: "boats" }), [
    "charts[0].writeTotal: the question asks for something else",
  ]);
  const task = {
    solver: "pie",
    scene: counted,
    question: { ask: "joined", of: "girls", in: "climbing" },
    givens: half,
    options: [34, 42, 8, 26, 21].map((number) => ({ number })),
    key: 0,
  };
  assert.deepEqual(checkTask(task), []);
  assert.notDeepEqual(checkTask({ ...task, key: 1 }), []);
});

test("joined charts that do not tell one whole number prove nothing", () => {
  assert.equal(
    why(counted, { of: "girls", in: "climbing" }),
    "the charts do not tell how many girls in climbing are",
  );
  // Those who climb may be of names no chart tells, as the charts do not all name the same.
  const other = pies(
    camp,
    childrenOf("painting", 18, 12),
    chart(
      [
        ["girls", "25%"],
        ["boys", "50%"],
        ["helpers", "25%"],
      ],
      { title: "boats" },
    ),
  );
  assert.equal(
    why(other, { of: "girls", in: "climbing" }, { all: { boys: "50%" } }),
    "the charts do not tell how many girls in climbing are",
  );
  // 108 girls of 120 children: 82 of them would climb, where 42 do.
  assert.equal(
    why(counted, { of: "girls", in: "climbing" }, { all: { girls: "90%" } }),
    "some part would hold fewer than none, so the numbers cannot be",
  );
  // 14 girls and 16 boys paint, of 120 children: 6 or 114 girls in all leave fewer than none elsewhere.
  const painted = pies(camp, childrenOf("painting", 14, 16));
  for (const girls of ["5%", "95%"])
    assert.equal(
      why(painted, { of: "girls" }, { all: { girls } }),
      "some part would hold fewer than none, so the numbers cannot be",
    );
  assert.equal(answer(painted, { of: "girls" }, { all: { girls: "14/120" } }), 14);
  // The borderline: everyone who climbs is a girl.
  assert.equal(answer(counted, { of: "girls", in: "climbing" }, { all: { girls: "68/120" } }), 42);
  const odd = pies(camp, childrenOf("painting", 10, 5));
  assert.equal(answer(odd, { of: "climbing" }), 21);
  assert.equal(
    why(pies(camp, childrenOf("painting", 10, 4)), { of: "climbing" }),
    "climbing comes to 19.6, which is not whole",
  );
});

test("joined charts that are no one story are refused", () => {
  const [first, painting, boats] = counted.charts as [PieChart, PieChart, PieChart];
  const girls = { of: "girls", in: "climbing" };
  const bad = (scene: unknown, problem: string, question: object = girls, givens: unknown = half) =>
    assert.ok(
      refuse(scene, question, givens).some((p) => p.startsWith(problem)),
      `expected "${problem}", got ${JSON.stringify(refuse(scene, question, givens))}`,
    );
  bad(pies(first), "charts: joined reads two charts or more of one story");
  bad(
    {
      ...pies(
        chart([
          ["boats", "50%"],
          ["climbing", "50%"],
        ]),
        boats,
      ),
      cells: 4,
    },
    "cells: joined reads what is written on the parts",
  );
  const plain = { parts: first.parts.map(({ label: _, ...p }) => p) };
  bad(
    pies(
      plain as PieChart,
      { ...boats, parts: boats.parts.map(({ label: _, ...p }) => p) } as PieChart,
    ),
    "charts[0].parts: joined names the parts",
  );
  bad(pies(first, { ...boats, title: "swimming" }), "charts[1].title: must be the name of a part");
  const { title: _, ...untitled } = boats;
  bad(pies(first, untitled), "charts[1].title: must be the name of a part");
  bad(pies(first, boats, boats), "charts[2].title: an earlier chart shows boats already");
  bad(
    pies(
      first,
      chart(
        [
          ["boats", "25%"],
          ["boys", "75%"],
        ],
        { title: "painting" },
      ),
    ),
    "charts[1].parts[0].label: boats names a part of charts[0] too",
  );
  bad(
    pies(
      first,
      painting,
      chart(
        [
          ["girls", "25%", none],
          ["boys", "75%", none],
        ],
        { title: "boats" },
      ),
    ),
    "charts[2]: nothing is written on it",
  );
  // The chart of all with the painting drawn a quarter and told to be a third by the counts.
  bad(
    pies({ ...first, total: 100 }, painting),
    "charts: the parts as they are drawn do not agree with the numbers",
    { of: "boats" },
    undefined,
  );

  bad(counted, "question.as: must be one of count, percent", { ...girls, as: "fraction" });
  bad(counted, "question.of: ", { of: 3 });
  bad(counted, "question.in: ", { of: "girls", in: 3 });
  bad(counted, "question.in: of names whom to count there", { in: "climbing" });
  bad(counted, "question.as: all there are is 100%", { as: "percent" });
  bad(counted, "question.of: no chart has a part named dogs", { of: "dogs" });
  bad(counted, "question.in: charts[0] has no part named girls", { of: "boys", in: "girls" });
  bad(counted, "question.of: no chart after the first has no part named climbing", {
    of: "climbing",
    in: "boats",
  });
  bad(
    pies(
      first,
      painting,
      chart(
        [
          ["cats", "25%"],
          ["dogs", "75%"],
        ],
        { title: "boats" },
      ),
    ),
    "question.of: the chart of boats has no part named girls",
    { of: "girls", in: "boats" },
  );
  bad(counted, "question.to: ", { ...girls, to: "x" });

  bad(counted, "givens: must be an object", girls, 5);
  bad(counted, "givens.totals: ", girls, { totals: [1, 2, 3] });
  bad(counted, "givens.total: ", girls, { total: 0 });
  bad(counted, "givens.all: must tell of one name", girls, { all: {} });
  bad(counted, "givens.all: must tell of one name", girls, { all: { girls: "1/2", boys: "1/2" } });
  bad(counted, "givens.all: no chart has a part named dogs", girls, { all: { dogs: "1/2" } });
  for (const share of ["100%", "0%", "many", 50])
    bad(counted, "givens.all.girls: must be a part of all", girls, { all: { girls: share } });
});

test("a number the answer of joined charts holds without is refused", () => {
  const climb = { of: "girls", in: "climbing" };
  assert.deepEqual(refuse(counted, climb, { ...half, total: 120 }), [
    "charts[0].parts[0]: the answer holds without what is written there; write none",
    "charts[0].parts[1]: the answer holds without what is written there; write none",
    "charts[1].parts[0]: the answer holds without what is written there; write none",
    "charts[1].parts[1]: the answer holds without what is written there; write none",
    "givens.total: the answer holds without it; the task does not need it",
  ]);
  const boats = { of: "boats" };
  assert.deepEqual(refuse(counted, boats), [
    "charts[2].parts[0]: the answer holds without what is written there; write none",
    "charts[2].parts[1]: the answer holds without what is written there; write none",
  ]);
  assert.deepEqual(refuse(pies(camp, childrenOf("painting", 18, 12)), boats, half), [
    "givens.all: the answer holds without it; the task does not need it",
  ]);
});

test("joined answers as every story of so many children that the charts allow", () => {
  /** Every story of up to most children: in each of three activities, how many girls and boys. */
  const most = 16;
  const tables: number[][] = [];
  const fill = (row: number[], left: number) => {
    if (row.length === 6) {
      if (row[0]! + row[1]! && row[2]! + row[3]! && row[4]! + row[5]!) tables.push(row);
      return;
    }
    for (let n = 0; n <= left; n++) fill([...row, n], left - n);
  };
  fill([], most);
  const names = ["boats", "climbing", "painting"];
  const all = (t: readonly number[]) => t.reduce((a, b) => a + b, 0);
  const inPart = (t: readonly number[], i: number) => t[2 * i]! + t[2 * i + 1]!;

  let seed = 7;
  const roll = (n: number) => {
    seed = (seed * 48271) % 2147483647;
    return seed % n;
  };
  let [proved, open] = [0, 0];
  for (let round = 0; round < 300; round++) {
    const truth = Array.from({ length: 6 }, () => 1 + roll(3));
    if (all(truth) > most) continue;
    /** holds are the facts that the charts write, as a story is held to them. */
    const holds: ((t: readonly number[]) => boolean)[] = [];
    const written = (
      value: (t: readonly number[]) => number,
      whole: (t: readonly number[]) => number,
    ): Partial<PiePart> => {
      const how = (["none", "fraction", "count"] as const)[roll(3)]!;
      if (how === "count") holds.push((t) => value(t) === value(truth));
      if (how === "fraction")
        holds.push((t) => value(t) * whole(truth) === value(truth) * whole(t));
      return { write: how };
    };
    const first = chart(
      names.map((name, i) => [
        name,
        `${inPart(truth, i)}/${all(truth)}`,
        written((t) => inPart(t, i), all),
      ]),
      { total: all(truth), ...quiet },
    );
    const others = [0, 1, 2].slice(roll(2), 2 + roll(2)).map((i) =>
      chart(
        ["girls", "boys"].map((name, j) => [
          name,
          `${truth[2 * i + j]}/${inPart(truth, i)}`,
          written(
            (t) => t[2 * i + j]!,
            (t) => inPart(t, i),
          ),
        ]),
        { title: names[i]!, total: inPart(truth, i), ...quiet },
      ),
    );
    const scene = pies(first, ...others);
    const fits = tables.filter((t) => holds.every((h) => h(t)));
    const asks: [JoinedQuestion, (t: readonly number[]) => number][] = [
      [{ ask: "joined" }, all],
      [{ ask: "joined", of: "climbing" }, (t) => inPart(t, 1)],
      [{ ask: "joined", of: "girls" }, (t) => t[0]! + t[2]! + t[4]!],
      [{ ask: "joined", of: "boys", in: "painting" }, (t) => t[5]!],
      [
        { ask: "joined", of: "girls", as: "percent" },
        (t) => ((t[0]! + t[2]! + t[4]!) * 100) / all(t),
      ],
    ];
    for (const [question, value] of asks) {
      const proof = solveJoined(scene, question);
      const values = new Set(fits.map((t) => Math.round(value(t) * 1e6) / 1e6));
      if (proof.proved) {
        assert.ok("number" in proof.answer);
        assert.deepEqual([...values], [proof.answer.number], JSON.stringify([scene, question]));
        proved++;
      } else if (proof.why.startsWith("the charts do not tell")) {
        if (values.size > 1) open++;
      } else assert.match(proof.why, /which is not whole$/);
      if (values.size > 1) assert.ok(!proof.proved);
    }
  }
  assert.ok(proved > 100 && open > 100, `${proved} proved, ${open} open`);
});
