import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { type LanesScene, lanes, traceOf } from "../src/kinds/lanes.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";

function checked(scene: Obj): string[] {
  const problems: string[] = [];
  lanes.check(scene, problems);
  return problems;
}

function drawn(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(checked(scene), []);
  const pen = new Pen();
  const size = lanes.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

function parts(svg: string, name: string): number {
  return svg.split(`class="${name}"`).length - 1;
}

function uses(svg: string, code: string): number {
  return svg.split(`href="#e${code}"`).length - 1;
}

/** stairs is a ladder of k lanes with a rung between every two neighbours, levels apart. */
function stairs(k: number, rounds: number): Obj {
  const rungs: { between: [number, number]; at: number }[] = [];
  for (let r = 0; r < rounds; r++)
    for (let a = 1; a < k; a++)
      rungs.push({ between: [a, a + 1], at: 1 + ((r * (k - 1) + a - 1) % 12) });
  return {
    kind: "lanes",
    tops: Array.from({ length: k }, () => "animal.cat"),
    bottoms: Array.from({ length: k }, (_, i) => ({ card: String(i + 1) })),
    rungs: rungs.filter(
      (r, i) =>
        !rungs
          .slice(0, i)
          .some(
            (o) =>
              o.at === r.at &&
              Math.max(o.between[0], r.between[0]) <= Math.min(o.between[1], r.between[1]),
          ),
    ),
  };
}

test("a ladder draws every lane, rung and end once", () => {
  for (const [k, rounds] of [
    [2, 1],
    [3, 2],
    [5, 2],
    [8, 1],
  ] as const) {
    const scene = stairs(k, rounds);
    const { svg, width, height } = drawn(scene);
    assert.equal(parts(svg, "lane"), k);
    assert.equal(parts(svg, "rung"), (scene.rungs as unknown[]).length);
    assert.equal(parts(svg, "top"), k);
    assert.equal(parts(svg, "bottom"), k);
    assert.equal(uses(svg, "1f408"), k);
    assert.ok(width <= 640 && height <= 640, `${k} lanes: ${width} × ${height}`);
  }
  const { svg } = drawn({
    kind: "lanes",
    tops: ["animal.cat", { ball: "red" }, { ask: true }],
    rungs: [{ between: [1, 2], at: 12 }],
  });
  assert.equal(parts(svg, "bottom"), 0);
  assert.equal(svg.split(">?</text>").length - 1, 1);
});

test("a network draws a dot at both ends of every bar, and a bar passes over the lanes it crosses", () => {
  const scene = {
    kind: "lanes",
    style: "network",
    tops: [{ card: "4" }, { card: "1" }, { card: "3" }, { card: "2" }],
    bottoms: [{ ask: true }, { ask: true }, { ask: true }, { ask: true }],
    rungs: [
      { between: [1, 2], at: 1 },
      { between: [3, 4], at: 1 },
      { between: [1, 4], at: 2 },
      { between: [2, 3], at: 3 },
    ],
  };
  const { svg } = drawn(scene);
  assert.equal(parts(svg, "rung"), 4);
  assert.equal(svg.split('r="6.5"').length - 1, 8);
  assert.equal(svg.split('stroke="#ffffff" stroke-width="10"').length - 1, 1);
});

test("a trace follows the rungs down to its lane", () => {
  const ladder = {
    kind: "lanes",
    tops: ["animal.cat", "animal.dog", "animal.hen", "animal.frog"],
    rungs: [
      { between: [1, 2], at: 1 },
      { between: [3, 4], at: 1 },
      { between: [2, 3], at: 2 },
      { between: [1, 2], at: 3 },
      { between: [3, 4], at: 4 },
    ],
  } as const;
  const s = ladder as unknown as LanesScene;
  assert.deepEqual(
    [1, 2, 3, 4].map((from) => traceOf(s, from).end),
    [4, 2, 3, 1],
  );
  const { svg } = drawn({ ...ladder, trace: { from: 1 } });
  assert.equal(parts(svg, "trace"), 1);
  const d = /d="([^"]+)"[^>]*class="trace"/.exec(svg)![1]!;
  assert.equal(d.split("L").length - 1, 7);
});

test("each limit refuses with its path", () => {
  const three = (extra: Obj): Obj => ({
    kind: "lanes",
    tops: ["animal.cat", "animal.dog", "animal.hen"],
    rungs: [{ between: [1, 2], at: 1 }],
    ...extra,
  });
  const cases: [Obj, string][] = [
    [three({ tops: ["animal.cat"] }), "tops: must hold at least 2"],
    [three({ tops: Array.from({ length: 9 }, () => "animal.cat") }), "tops: must hold at most 8"],
    [
      three({ tops: ["animal.cat", "animal.yeti", "animal.hen"] }),
      'tops[1]: "animal.yeti" is not an object of the list',
    ],
    [
      three({ bottoms: ["veg.carrot", "veg.carrot"] }),
      "bottoms: must hold one thing for each lane, 3, as tops does",
    ],
    [three({ rungs: [] }), "rungs: must hold at least 1"],
    [
      three({
        rungs: Array.from({ length: 41 }, (_, i) => ({ between: [1, 2], at: 1 + (i % 12) })),
      }),
      "rungs: must hold at most 40",
    ],
    [three({ rungs: [{ between: [1, 2], at: 13 }] }), "rungs[0].at: must be from 1 to 12"],
    [
      three({ rungs: [{ between: [1], at: 1 }] }),
      "rungs[0].between: must be two lanes, [left, right], counted from 1 at the left",
    ],
    [three({ rungs: [{ between: [2, 4], at: 1 }] }), "rungs[0].between[1]: must be from 1 to 3"],
    [
      three({ rungs: [{ between: [2, 1], at: 1 }] }),
      "rungs[0].between: the left lane comes first, and the two differ: [1, 2]",
    ],
    [
      three({ rungs: [{ between: [1, 3], at: 1 }] }),
      "rungs[0].between: a rung joins two lanes side by side, such as [1, 2]",
    ],
    [
      three({
        rungs: [
          { between: [1, 2], at: 1 },
          { between: [2, 3], at: 1 },
        ],
      }),
      "rungs[1]: meets rungs[0] at level 1; two rungs at one level share no lane, so move one to another level",
    ],
    [
      three({
        style: "network",
        rungs: [
          { between: [1, 3], at: 2 },
          { between: [2, 3], at: 2 },
        ],
      }),
      "rungs[1]: meets rungs[0] at level 2; two bars at one level share no lane",
    ],
    [
      three({ rungs: [{ between: [1, 2], at: 1, side: "left" }] }),
      "rungs[0].side: not a member of this kind",
    ],
    [three({ style: "maze" }), "style: must be one of ladder, network"],
    [three({ style: "network", trace: { from: 1 } }), "trace: only a ladder traces a way down"],
    [three({ trace: { from: 4 } }), "trace.from: must be from 1 to 3"],
    [three({ trace: { from: 1, color: "teal" } }), "trace.color: must be a colour"],
    [three({ levels: 5 }), "scene.levels: not a member of this kind"],
    [
      three({ tops: ["animal.cat", { shape: "moon", color: "yellow", label: "A" }, "animal.hen"] }),
      "tops[1].label: its text would be 11.4 px, less than 14; write it on a card instead",
    ],
    [
      three({ bottoms: [{ weight: "10 kg" }, "veg.carrot", "veg.carrot"] }),
      "bottoms[0].weight: its text would be 12.9 px, less than 14",
    ],
  ];
  for (const [scene, problem] of cases) {
    const found = checked(scene);
    assert.ok(
      found.some((p) => p.startsWith(problem)),
      `expected "${problem}", got ${JSON.stringify(found)}`,
    );
  }
});

test("the words give the ends and every rung from the top down, and never where a lane comes out", () => {
  const ladder = {
    kind: "lanes",
    tops: ["animal.rabbit", "animal.monkey", "animal.mouse"],
    bottoms: ["fruit.banana", { ask: true }, "food.cheese"],
    rungs: [
      { between: [2, 3], at: 4 },
      { between: [1, 2], at: 1 },
      { between: [1, 2], at: 3 },
    ],
  };
  const words = lanes.describe(ladder);
  assert.equal(
    words,
    "A ladder of 3 lanes going down, numbered 1 to 3 from the left. At the top, from the left: rabbit, monkey, mouse. At the bottom, from the left: banana, question mark, piece of cheese. Rungs join, from the top down: lanes 1 and 2; then lanes 1 and 2; then lanes 2 and 3.",
  );
  assert.doesNotMatch(words, /comes out|ends|reaches/);
  assert.equal(
    lanes.describe({
      kind: "lanes",
      style: "network",
      tops: [{ card: "4" }, { card: "1" }, { card: "3" }, { card: "2" }],
      rungs: [
        { between: [3, 4], at: 1 },
        { between: [1, 2], at: 1 },
        { between: [1, 4], at: 2 },
      ],
    }),
    'A sorting network of 4 lanes going down, numbered 1 to 4 from the left. At the top, from the left: card "4", card "1", card "3", card "2". Bars with a dot at each end join, from the top down: lanes 1 and 2, and lanes 3 and 4, at the same height; then lanes 1 and 4.',
  );
  assert.match(
    lanes.describe({ ...ladder, trace: { from: 1, color: "red" } }),
    /A red line traces the way down from the rabbit at the top of lane 1 to the bottom of lane 1, at the banana\.$/,
  );
});

test("every example passes, keeps to its width and draws the same bytes twice", () => {
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/lanes.json"), "utf8"),
  ) as Obj[];
  const grades = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/grades/lanes.json"), "utf8"),
  ) as { grade: number; why: string }[];
  assert.ok(scenes.length >= 11);
  assert.equal(grades.length, scenes.length);
  for (const [i, scene] of scenes.entries()) {
    const a = drawn(scene);
    assert.ok(a.width <= 640, `example ${i + 1}: ${a.width} wide`);
    assert.equal(a.svg, drawn(structuredClone(scene)).svg, `example ${i + 1}`);
    assert.ok(lanes.describe(scene).length > 40, `example ${i + 1}`);
    for (const m of a.svg.matchAll(/font-size="([\d.]+)"/g))
      assert.ok(Number(m[1]) >= 14, `example ${i + 1}: text of ${m[1]} px`);
    const g = grades[i]!;
    assert.ok(Number.isInteger(g.grade) && g.grade >= 1 && g.grade <= 6, `example ${i + 1}`);
    assert.ok(g.why.split(" ").length <= 12, `example ${i + 1}: ${g.why}`);
  }
});
