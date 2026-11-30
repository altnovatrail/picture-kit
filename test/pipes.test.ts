import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { pipes } from "../src/kinds/pipes.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";

function checked(scene: Obj): string[] {
  const problems: string[] = [];
  pipes.check(scene, problems);
  return problems;
}

function drawn(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(checked(scene), []);
  const pen = new Pen();
  const size = pipes.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

function parts(svg: string, name: string): number {
  return svg.split(`class="${name}"`).length - 1;
}

const water: Obj = {
  kind: "pipes",
  inlets: [{ id: "T", to: "J1", amount: "8 L" }],
  junctions: [
    { id: "J1", to: ["J2", "C"] },
    { id: "J2", to: ["A", { to: "B", closed: true }] },
  ],
  buckets: [
    { id: "A", label: "A" },
    { id: "B", label: "B" },
    { id: "C", label: "C", ask: true },
  ],
};

const balls: Obj = {
  kind: "pipes",
  flow: "balls",
  inlets: [{ id: "T", to: "J", balls: 5, color: "blue" }],
  junctions: [{ id: "J", rule: "turns", to: ["L", "R"] }],
  buckets: [{ id: "L", ask: true }, { id: "R" }],
};

test("every pipe, junction, bucket, mark and ball is drawn once", () => {
  const { svg, width } = drawn(water);
  assert.equal(parts(svg, "pipe"), 5);
  assert.equal(parts(svg, "junction"), 2);
  assert.equal(parts(svg, "bucket"), 3);
  assert.equal(parts(svg, "funnel"), 1);
  assert.equal(parts(svg, "closed"), 1);
  assert.equal(parts(svg, "switch"), 0);
  assert.equal(parts(svg, "ball"), 0);
  assert.equal(svg.split(">8 L</text>").length - 1, 1);
  assert.equal(svg.split(">?</text>").length - 1, 1);
  for (const label of ["A", "B", "C"]) assert.equal(svg.split(`>${label}</text>`).length - 1, 1);
  assert.ok(width <= 640);
  const b = drawn(balls).svg;
  assert.equal(parts(b, "ball"), 5);
  assert.equal(parts(b, "hopper"), 1);
  assert.equal(parts(b, "switch"), 1);
  assert.equal(parts(b, "pipe"), 3);
  assert.equal(parts(b, "bucket"), 2);
});

test("a junction stands above the middle of the places its pipes lead to", () => {
  const { svg } = drawn(water);
  const at = [...svg.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)"[^>]*class="junction"/g)].map(
    (m) => ({
      x: Number(m[1]),
      y: Number(m[2]),
    }),
  );
  assert.equal(at.length, 2);
  assert.ok(at[1]!.y > at[0]!.y, "the second junction is a row lower");
  assert.ok(at[1]!.x < at[0]!.x, "and to the left, above buckets A and B");
});

test("each limit refuses with its path", () => {
  const one = (k: Obj): Obj => ({ ...water, ...k });
  const cases: [Obj, string][] = [
    [one({ inlets: [] }), "inlets: must hold at least 1"],
    [
      one({ inlets: ["P", "Q", "R", "S"].map((id) => ({ id, to: "A" })) }),
      "inlets: must hold at most 3",
    ],
    [
      one({ buckets: Array.from({ length: 7 }, (_, i) => ({ id: `B${i}` })) }),
      "buckets: must hold at most 6",
    ],
    [one({ flow: "oil" }), "flow: must be one of water, balls"],
    [
      one({ inlets: [{ id: "T", to: "J1", amount: "8 litres" }] }),
      "inlets[0].amount: at most 6 characters",
    ],
    [
      one({ inlets: [{ id: "T", to: "J1", balls: 3 }] }),
      'inlets[0].balls: only a scene of flow "balls" pours balls',
    ],
    [
      one({ inlets: [{ id: "T", to: "J1", color: "red" }] }),
      "inlets[0].color: only balls have a colour",
    ],
    [one({ inlets: [{ id: "T", to: "Z" }] }), "inlets[0].to: must name a junction or a bucket"],
    [one({ inlets: [{ id: "TOOL", to: "J1" }] }), "inlets[0].id: at most 3 characters"],
    [
      { ...balls, inlets: [{ id: "T", to: "J", balls: 13 }] },
      "inlets[0].balls: must be from 1 to 12",
    ],
    [
      { ...balls, inlets: [{ id: "T", to: "J", balls: 3, amount: "3" }] },
      "inlets[0]: show the balls or write the amount, not both",
    ],
    [one({ junctions: [{ id: "J1", to: ["A"] }] }), "junctions[0].to: must hold at least 2"],
    [
      one({ junctions: [{ id: "J1", to: ["A", "B", "C", "J1"] }] }),
      "junctions[0].to: must hold at most 3",
    ],
    [
      one({ junctions: [{ id: "J1", rule: "turns", to: ["A", "B"] }] }),
      "junctions[0].rule: water does not take turns",
    ],
    [
      one({ junctions: [{ id: "J1", to: ["J1", "A"] }] }),
      "junctions[0].to[0]: a pipe cannot lead back to its own junction",
    ],
    [
      one({ junctions: [{ id: "J1", to: ["A", "A"] }] }),
      "junctions[0].to[1]: another pipe of the junction leads to A",
    ],
    [
      one({
        junctions: [
          {
            id: "J1",
            to: [
              { to: "A", closed: true },
              { to: "B", closed: true },
            ],
          },
        ],
      }),
      "junctions[0].to: at least one pipe must stay open",
    ],
    [
      one({
        junctions: [
          { id: "J1", to: [{ to: "A", label: "halves" }, "B"] },
          { id: "J2", to: ["B", "C"] },
        ],
      }),
      "junctions[0].to[0].label: at most 4 characters",
    ],
    [
      one({
        junctions: [
          { id: "J1", to: ["A", "B"] },
          { id: "J2", to: ["B", "C"] },
        ],
      }),
      "junctions[1]: no pipe leads into J2",
    ],
    [
      one({
        junctions: [
          { id: "J1", to: ["J2", "A"] },
          { id: "J2", to: ["J1", "B"] },
        ],
      }),
      "junctions: the pipes go round in a loop; water only runs down",
    ],
    [
      one({ buckets: [{ id: "A", label: "ABCD" }, { id: "B" }, { id: "C" }] }),
      "buckets[0].label: at most 3 characters",
    ],
    [
      one({ buckets: [{ id: "A", ask: 1 }, { id: "B" }, { id: "C" }] }),
      "buckets[0].ask: must be true, or left out",
    ],
    [
      one({ buckets: [{ id: "A", color: "teal" }, { id: "B" }, { id: "C" }] }),
      "buckets[0].color: must be a colour",
    ],
    [one({ size: 2 }), "scene.size: not a member of this kind"],
  ];
  for (const [scene, problem] of cases) {
    const found = checked(scene);
    assert.ok(
      found.some((p) => p.startsWith(problem)),
      `expected "${problem}", got ${JSON.stringify(found)}`,
    );
  }
});

test("the words follow every pipe and never say how much a bucket gets", () => {
  assert.equal(
    pipes.describe(water),
    "Pipes carry water down from a funnel at the top into 3 buckets at the bottom, from left to right: bucket A (blue), bucket B (red), bucket C (green). The funnel is marked 8 L; its pipe leads to junction 1. Junction 1 splits into 2 pipes: to junction 2; to bucket C. Junction 2 splits into 2 pipes: to bucket A; to bucket B, closed. Bucket C has a question mark.",
  );
  assert.equal(
    pipes.describe(balls),
    "Pipes carry balls down from a funnel at the top into 2 boxes at the bottom, from left to right: box 1 (blue), box 2 (red). The funnel holds 5 blue balls; its pipe leads to junction 1. Junction 1 splits into 2 pipes: to box 1; to box 2. A switch in it points to the pipe to box 1. Box 1 has a question mark.",
  );
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/pipes.json"), "utf8"),
  ) as Obj[];
  for (const s of scenes) {
    const words = pipes.describe(s);
    assert.doesNotMatch(words, /\b(gets|get|receives|most|least|fills|ends up|in all)\b/, words);
    const junctions = ((s.junctions as Obj[] | undefined) ?? []).length;
    assert.equal(words.split("splits into").length - 1, junctions, words);
  }
});

test("every example passes, keeps to its width and draws the same bytes twice", () => {
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/pipes.json"), "utf8"),
  ) as Obj[];
  const grades = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/grades/pipes.json"), "utf8"),
  ) as { grade: number; why: string }[];
  assert.equal(scenes.length, 11);
  assert.equal(grades.length, scenes.length);
  for (const [i, scene] of scenes.entries()) {
    const a = drawn(scene);
    assert.ok(a.width <= 640, `example ${i + 1}: ${a.width} wide`);
    assert.equal(a.svg, drawn(structuredClone(scene)).svg, `example ${i + 1}`);
    const junctions = (scene.junctions as Obj[] | undefined) ?? [];
    const ways = junctions.reduce((k, j) => k + (j.to as unknown[]).length, 0);
    assert.equal(parts(a.svg, "pipe"), (scene.inlets as Obj[]).length + ways, `example ${i + 1}`);
    assert.equal(parts(a.svg, "junction"), junctions.length, `example ${i + 1}`);
    assert.equal(parts(a.svg, "bucket"), (scene.buckets as Obj[]).length, `example ${i + 1}`);
    const poured = (scene.inlets as Obj[]).reduce(
      (k, t) => k + ((t.balls as number | undefined) ?? 0),
      0,
    );
    assert.equal(parts(a.svg, "ball"), poured, `example ${i + 1}`);
    for (const m of a.svg.matchAll(/font-size="([\d.]+)"/g))
      assert.ok(Number(m[1]) >= 14, `example ${i + 1}: text of ${m[1]} px`);
    const g = grades[i]!;
    assert.ok(Number.isInteger(g.grade) && g.grade >= 1 && g.grade <= 6, `example ${i + 1}`);
    assert.ok(g.why.split(" ").length <= 12, `example ${i + 1}: ${g.why}`);
  }
});
