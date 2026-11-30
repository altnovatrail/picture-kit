import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { venn } from "../src/kinds/venn.ts";
import { objects } from "../src/objects.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { uses } from "./uses.ts";

function problems(scene: Obj): string[] {
  const out: string[] = [];
  venn.check(scene, out);
  return out;
}

function draw(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(problems(scene), []);
  const pen = new Pen();
  const size = venn.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

type Circle = { x: number; y: number; r: number };

function circles(svg: string): Circle[] {
  return [
    ...svg.matchAll(
      /<circle cx="([\d.-]+)" cy="([\d.-]+)" r="([\d.]+)" fill="none" stroke="[^"]+" stroke-width="[^"]+" class="set"/g,
    ),
  ].map((m) => ({ x: Number(m[1]), y: Number(m[2]), r: Number(m[3]) }));
}

/** placed reads every emoji a picture places: its box. */
function placed(svg: string): { code: string; x: number; y: number; s: number }[] {
  return [
    ...svg.matchAll(/<use href="#e([0-9a-f_]+)" x="([\d.-]+)" y="([\d.-]+)" width="([\d.]+)"/g),
  ].map((m) => ({ code: m[1]!, x: Number(m[2]), y: Number(m[3]), s: Number(m[4]) }));
}

/** insideOnly tells whether a box lies whole inside exactly the circles of a set, clear of every line. */
function insideOnly(
  box: { x: number; y: number; s: number },
  all: readonly Circle[],
  sets: readonly number[],
): boolean {
  return all.every((c, i) => {
    const corners = [
      [box.x, box.y],
      [box.x + box.s, box.y],
      [box.x, box.y + box.s],
      [box.x + box.s, box.y + box.s],
    ];
    if (sets.includes(i + 1))
      return corners.every(([x, y]) => Math.hypot(x! - c.x, y! - c.y) < c.r);
    const nx = Math.min(Math.max(c.x, box.x), box.x + box.s);
    const ny = Math.min(Math.max(c.y, box.y), box.y + box.s);
    return Math.hypot(nx - c.x, ny - c.y) > c.r;
  });
}

const code = (id: string) => objects[id]!.code;

test("each part holds exactly its things, each whole inside it and clear of every line", () => {
  const scene = {
    kind: "venn",
    sets: [
      { label: "cat", color: "orange" },
      { label: "dog", color: "blue" },
    ],
    regions: [
      {
        in: [1],
        things: ["person.girl", "person.girl", "person.girl", "person.girl", "person.girl"],
      },
      { in: [1, 2], things: ["person.boy", "person.boy", "person.boy"] },
      { in: [2], things: ["person.baby", "person.baby", "person.baby", "person.baby"] },
    ],
  };
  const { svg } = draw(scene);
  const all = circles(svg);
  assert.equal(all.length, 2);
  const items = placed(svg);
  assert.equal(uses(svg, code("person.girl")), 5);
  assert.equal(uses(svg, code("person.boy")), 3);
  assert.equal(uses(svg, code("person.baby")), 4);
  for (const item of items) {
    const sets =
      item.code === code("person.girl") ? [1] : item.code === code("person.boy") ? [1, 2] : [2];
    assert.ok(insideOnly(item, all, sets), `${item.code} at ${item.x}, ${item.y}`);
  }
  for (const [i, a] of items.entries())
    for (const b of items.slice(i + 1))
      assert.ok(
        Math.abs(a.x - b.x) >= a.s || Math.abs(a.y - b.y) >= a.s,
        `two things overlap at ${a.x}, ${a.y}`,
      );
  assert.equal(
    venn.describe(scene),
    'A diagram of 2 circles: an orange circle "cat" and a blue circle "dog", overlapping. In "cat" but outside "dog": 5 girls. In both "cat" and "dog": 3 boys. In "dog" but outside "cat": 4 babies.',
  );
});

test("three overlapping circles hold their numbers, and the asked part only a question mark", () => {
  const counts = [
    [[1], 4],
    [[1, 2], 2],
    [[2], 3],
    [[1, 3], 1],
    [[2, 3], 6],
    [[3], 5],
    [[], 7],
  ] as const;
  const scene = {
    kind: "venn",
    box: "Class 4A",
    sets: [{ label: "football" }, { label: "chess" }, { label: "swimming" }],
    regions: [
      ...counts.map(([sets, count]) => ({ in: [...sets], count })),
      { in: [1, 2, 3], ask: true },
    ],
  };
  const { svg } = draw(scene);
  assert.equal(circles(svg).length, 3);
  for (const [, count] of counts)
    assert.equal(svg.split(`>${count}</text>`).length - 1, 1, `${count}`);
  assert.equal(svg.split('stroke-dasharray="5 4"').length - 1, 1);
  assert.equal(svg.split('class="box"').length - 1, 1);
  assert.ok(svg.includes(">Class 4A</text>"));
  const words = venn.describe(scene);
  assert.match(words, /in a box labelled "Class 4A"/);
  assert.match(words, /In "football" and "chess" but outside "swimming": the number 2\./);
  assert.match(words, /In all three circles: a question mark\./);
  assert.match(words, /Outside every circle, in the box: the number 7\./);
});

test("texts are written once each, and what stands outside every circle stands in the box", () => {
  const scene = {
    kind: "venn",
    box: true,
    sets: [{ label: "even" }, { label: "more than 10" }],
    regions: [
      { in: [1], texts: ["2", "4", "6", "8"] },
      { in: [1, 2], texts: ["12", "14", { ask: true }] },
      { in: [], things: ["toy.kite", "toy.kite", "toy.robot"] },
    ],
  };
  const { svg } = draw(scene);
  for (const t of ["2", "4", "6", "8", "12", "14"])
    assert.equal(svg.split(`>${t}</text>`).length - 1, 1, t);
  assert.equal(svg.split('stroke-dasharray="5 4"').length - 1, 1);
  const box = /<rect x="([\d.-]+)" y="([\d.-]+)" width="([\d.]+)" height="([\d.]+)" rx="16"/.exec(
    svg,
  )!;
  const [bx, by, bw, bh] = [1, 2, 3, 4].map((i) => Number(box[i]));
  const all = circles(svg);
  const outside = placed(svg);
  assert.equal(outside.length, 3);
  for (const item of outside) {
    assert.ok(insideOnly(item, all, []));
    assert.ok(
      item.x > bx! && item.y > by! && item.x + item.s < bx! + bw! && item.y + item.s < by! + bh!,
    );
  }
  assert.match(
    venn.describe(scene),
    /In both "even" and "more than 10": 12, 14 and a question mark\./,
  );
  assert.match(venn.describe(scene), /Outside every circle, in the box: 2 kites and 1 robot\./);
});

test("each layout places its circles as it says", () => {
  const sets3 = [{ label: "a" }, { label: "b" }, { label: "c" }];
  const sets2 = sets3.slice(0, 2);
  const apart = (a: Circle, b: Circle) => Math.hypot(a.x - b.x, a.y - b.y) > a.r + b.r;
  const within = (a: Circle, b: Circle) => Math.hypot(a.x - b.x, a.y - b.y) + b.r < a.r;
  const meet = (a: Circle, b: Circle) => !apart(a, b) && !within(a, b) && !within(b, a);
  const of = (scene: Obj) => circles(draw(scene).svg);
  const [o1, o2] = of({ kind: "venn", sets: sets2 }) as [Circle, Circle];
  assert.ok(meet(o1, o2));
  const [i1, i2] = of({ kind: "venn", layout: "inside", sets: sets2 }) as [Circle, Circle];
  assert.ok(within(i1, i2));
  const [a1, a2] = of({ kind: "venn", layout: "apart", sets: sets2 }) as [Circle, Circle];
  assert.ok(apart(a1, a2));
  const [c1, c2, c3] = of({ kind: "venn", layout: "chain", sets: sets3 }) as [
    Circle,
    Circle,
    Circle,
  ];
  assert.ok(meet(c1, c2) && meet(c2, c3) && apart(c1, c3));
  const [n1, n2, n3] = of({ kind: "venn", layout: "nested", sets: sets3 }) as [
    Circle,
    Circle,
    Circle,
  ];
  assert.ok(within(n1, n2) && within(n2, n3));
  const [s1, s2, s3] = of({ kind: "venn", layout: "inside", sets: sets3 }) as [
    Circle,
    Circle,
    Circle,
  ];
  assert.ok(within(s1, s2) && within(s1, s3) && apart(s2, s3));
  const [t1, t2, t3] = of({ kind: "venn", sets: sets3 }) as [Circle, Circle, Circle];
  assert.ok(meet(t1, t2) && meet(t2, t3) && meet(t1, t3));
  const [p1, p2, p3] = of({ kind: "venn", layout: "apart", sets: sets3 }) as [
    Circle,
    Circle,
    Circle,
  ];
  assert.ok(apart(p1, p2) && apart(p2, p3) && apart(p1, p3));
  assert.match(
    venn.describe({ kind: "venn", layout: "nested", sets: sets3 }),
    /a blue circle "a"; inside it a yellow circle "b"; and inside that a red circle "c"\. Every part is empty\./,
  );
});

test("a full part says how many it holds at most", () => {
  const many = Array.from({ length: 12 }, () => "fruit.cherries");
  const found = problems({
    kind: "venn",
    layout: "chain",
    sets: [{ label: "a" }, { label: "b" }, { label: "c" }],
    regions: [{ in: [1, 2], things: many }],
  });
  assert.equal(found.length, 1);
  assert.match(
    found[0]!,
    /^regions\[0\]\.things: 12 do not fit in that part; it holds at most \d+/,
  );
});

test("each limit refuses with its path", () => {
  const two = [{ label: "a" }, { label: "b" }];
  const cases: [Obj, string][] = [
    [{ kind: "venn", sets: [] }, "sets: must hold at least 1"],
    [{ kind: "venn", sets: [...two, ...two] }, "sets: must hold at most 3"],
    [{ kind: "venn", sets: ["a", "b"] }, "sets[0]: must be a set"],
    [
      { kind: "venn", sets: [{ label: "abcdefghijklm" }, two[1]] },
      "sets[0].label: at most 12 characters",
    ],
    [
      { kind: "venn", sets: [{ label: "a", thing: "fruit.durian" }, two[1]] },
      'sets[0].thing: "fruit.durian"',
    ],
    [
      { kind: "venn", sets: [{ label: "a", color: "teal" }, two[1]] },
      "sets[0].color: must be a colour",
    ],
    [
      {
        kind: "venn",
        sets: [
          { label: "a", color: "red" },
          { label: "b", color: "red" },
        ],
      },
      "sets[1].color: each circle has a colour of its own",
    ],
    [
      { kind: "venn", sets: [{ label: "a", size: 2 }, two[1]] },
      "sets[0].size: not a member of this kind",
    ],
    [{ kind: "venn", layout: "inside", sets: [two[0]] }, "layout: a single circle has no layout"],
    [
      { kind: "venn", layout: "chain", sets: two },
      "layout: with 2 sets it must be one of overlap, inside, apart",
    ],
    [
      { kind: "venn", layout: "spiral", sets: two },
      "layout: must be one of overlap, inside, apart, chain, nested",
    ],
    [{ kind: "venn", box: "a very long box label", sets: two }, "box: at most 16 characters"],
    [{ kind: "venn", box: false, sets: two }, "box: must be a text"],
    [{ kind: "venn", sets: two, regions: [] }, "regions: must hold at least 1"],
    [
      { kind: "venn", sets: two, regions: [{ in: [1] }] },
      "regions[0]: holds exactly one of count, texts, things and ask",
    ],
    [
      { kind: "venn", sets: two, regions: [{ in: [1], count: 2, ask: true }] },
      "regions[0]: holds exactly one of count, texts, things and ask, not count and ask",
    ],
    [
      { kind: "venn", sets: two, regions: [{ in: [3], count: 2 }] },
      "regions[0].in[0]: must be from 1 to 2",
    ],
    [
      { kind: "venn", sets: two, regions: [{ in: [1, 1], count: 2 }] },
      "regions[0].in: names a set twice",
    ],
    [
      { kind: "venn", layout: "apart", sets: two, regions: [{ in: [1, 2], count: 2 }] },
      "regions[0].in: the picture has no part inside exactly the sets 1 and 2",
    ],
    [
      { kind: "venn", layout: "inside", sets: two, regions: [{ in: [2], count: 2 }] },
      "regions[0].in: the picture has no part inside exactly the sets 2",
    ],
    [
      {
        kind: "venn",
        sets: two,
        regions: [
          { in: [2, 1], count: 2 },
          { in: [1, 2], count: 3 },
        ],
      },
      "regions[1].in: names the same part as an earlier one",
    ],
    [
      { kind: "venn", sets: two, regions: [{ in: [1], count: 10000 }] },
      "regions[0].count: must be from 0 to 9999",
    ],
    [
      { kind: "venn", sets: two, regions: [{ in: [1], ask: false }] },
      "regions[0].ask: must be true",
    ],
    [
      { kind: "venn", sets: two, regions: [{ in: [1], texts: ["12345"] }] },
      "regions[0].texts[0]: at most 4 characters",
    ],
    [
      { kind: "venn", sets: two, regions: [{ in: [1], texts: ["?"] }] },
      'regions[0].texts[0]: write {"ask": true}',
    ],
    [
      { kind: "venn", sets: two, regions: [{ in: [1], texts: [{ ask: true, n: 1 }] }] },
      'regions[0].texts[0]: must be a text or {"ask": true}',
    ],
    [
      { kind: "venn", sets: two, regions: [{ in: [1], things: ["fruit.durian"] }] },
      'regions[0].things[0]: "fruit.durian"',
    ],
    [
      { kind: "venn", sets: two, regions: [{ in: [1], things: [{ empty: true }] }] },
      "regions[0].things[0]: an empty place is not drawn",
    ],
    [
      {
        kind: "venn",
        sets: two,
        regions: [{ in: [1], things: Array.from({ length: 13 }, () => "toy.kite") }],
      },
      "regions[0].things: must hold at most 12",
    ],
    [
      { kind: "venn", sets: two, regions: [{ in: [], count: 3 }] },
      "regions[0]: what stands outside every circle needs the box",
    ],
    [
      { kind: "venn", sets: two, regions: [{ in: [1], count: 1, size: 2 }] },
      "regions[0].size: not a member of this kind",
    ],
    [{ kind: "venn", sets: two, title: "x" }, "scene.title: not a member of this kind"],
  ];
  for (const [scene, problem] of cases) {
    const found = problems(scene);
    assert.ok(
      found.some((p) => p.startsWith(problem)),
      `${JSON.stringify(scene)}: expected "${problem}", got ${JSON.stringify(found)}`,
    );
  }
});

test("every example passes check, keeps within 640 pixels, and gives the same bytes twice", () => {
  const read = (folder: string) =>
    JSON.parse(
      readFileSync(resolve(import.meta.dirname, `../examples/${folder}/venn.json`), "utf8"),
    ) as Obj[];
  const scenes = read("scenes");
  const grades = read("grades");
  assert.equal(scenes.length, 11);
  assert.equal(grades.length, scenes.length);
  for (const [i, scene] of scenes.entries()) {
    const { svg, width } = draw(scene);
    assert.ok(width <= 640, `example ${i + 1}: ${width} wide`);
    assert.equal(svg, draw(structuredClone(scene)).svg, `example ${i + 1}`);
    assert.ok(venn.describe(scene).length > 40);
    const g = grades[i]!;
    assert.ok(Number.isInteger(g.grade) && (g.grade as number) >= 1 && (g.grade as number) <= 6);
    assert.ok(String(g.why).split(" ").length <= 12, `grade ${i + 1}: why too long`);
  }
});
