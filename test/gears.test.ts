import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { gears } from "../src/kinds/gears.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { drawnWords, examples, latin } from "./uses.ts";

function checked(scene: Obj): string[] {
  const problems: string[] = [];
  gears.check(scene, problems);
  return problems;
}

function drawn(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(checked(scene), []);
  const pen = new Pen();
  const size = gears.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

function parts(svg: string, name: string): number {
  return svg.split(`class="${name}"`).length - 1;
}

/** teeth reads the teeth of each gear drawn, one arc of the root circle between two teeth. */
function teeth(svg: string): number[] {
  return [...svg.matchAll(/<path d="([^"]+)"[^>]*class="gear"/g)].map(
    (m) => m[1]!.split("A").length - 1,
  );
}

/** hubs reads the centre of each wheel, in the order of the scene. */
function hubs(svg: string): { x: number; y: number }[] {
  return [...svg.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)"[^>]*class="hub"/g)].map((m) => ({
    x: Number(m[1]),
    y: Number(m[2]),
  }));
}

const pair: Obj = {
  kind: "gears",
  gears: [
    { id: "A", teeth: 16, color: "red", turn: "clockwise" },
    { id: "B", teeth: 10, color: "blue", next: "A", at: "right", ask: true },
  ],
};

test("every tooth, wheel, belt and arrow is drawn once", () => {
  const { svg, width } = drawn(pair);
  assert.deepEqual(teeth(svg), [16, 10]);
  assert.equal(parts(svg, "wheel"), 0);
  assert.equal(parts(svg, "hub"), 2);
  assert.equal(parts(svg, "turn"), 1);
  assert.equal(parts(svg, "belt"), 0);
  assert.equal(svg.split(">?</text>").length - 1, 1);
  assert.ok(width <= 640);
  const belted = drawn({
    kind: "gears",
    gears: [
      { id: "A", size: 10, turn: "anticlockwise", label: "A" },
      { id: "B", size: 10, next: "A", at: "right", gap: 8, label: "B" },
      { id: "C", size: 10, next: "B", at: "right", gap: 8, label: "C" },
    ],
    belts: [
      { from: "A", to: "B", crossed: true },
      { from: "B", to: "C" },
    ],
  }).svg;
  assert.deepEqual(teeth(belted), []);
  assert.equal(parts(belted, "wheel"), 3);
  assert.equal(parts(belted, "belt"), 2);
  assert.equal(parts(belted, "turn"), 1);
  for (const label of ["A", "B", "C"]) assert.equal(belted.split(`>${label}</text>`).length - 1, 1);
});

test("meshing gears stand exactly where their teeth fit, a gap keeps them apart", () => {
  const [a, b] = hubs(drawn(pair).svg);
  // A gear is 8 px across its pitch circle for each tooth.
  assert.ok(Math.abs(Math.hypot(b!.x - a!.x, b!.y - a!.y) - (16 + 10) * 4) < 0.2);
  assert.ok(Math.abs(b!.y - a!.y) < 0.2, "the second gear stands to the right");
  const apart = hubs(
    drawn({
      kind: "gears",
      gears: [
        { id: "A", teeth: 12 },
        { id: "B", teeth: 12, next: "A", at: "down", gap: 10 },
      ],
    }).svg,
  );
  // A gap of 1 keeps the tips 18 px apart, plainly not touching, and each more adds 8 px.
  assert.ok(
    Math.abs(apart[1]!.y - apart[0]!.y - (2 * (48 + 5.5) + 18 + 9 * 8)) < 0.2,
    "a gap of 10 keeps the tips 90 px apart",
  );
});

test("each limit refuses with its path", () => {
  const two = (b: Obj): Obj => ({
    kind: "gears",
    gears: [
      { id: "A", teeth: 12 },
      { id: "B", teeth: 12, next: "A", at: "right", ...b },
    ],
  });
  const cases: [Obj, string][] = [
    [{ kind: "gears", gears: [] }, "gears: must hold at least 1"],
    [
      { kind: "gears", gears: Array.from({ length: 11 }, (_, i) => ({ id: `G${i}`, teeth: 8 })) },
      "gears: must hold at most 10",
    ],
    [{ kind: "gears", gears: [{ id: "A", teeth: 7 }] }, "gears[0].teeth: must be from 8 to 36"],
    [{ kind: "gears", gears: [{ id: "A", size: 40 }] }, "gears[0].size: must be from 6 to 36"],
    [
      { kind: "gears", gears: [{ id: "A", teeth: 12, size: 12 }] },
      "gears[0]: give teeth for a gear or size for a smooth wheel",
    ],
    [
      { kind: "gears", gears: [{ id: "A", teeth: 12, label: "ABCD" }] },
      "gears[0].label: at most 3 characters",
    ],
    [
      { kind: "gears", gears: [{ id: "A", teeth: 12, color: "teal" }] },
      "gears[0].color: must be a colour",
    ],
    [
      { kind: "gears", gears: [{ id: "A", teeth: 12, turn: "left" }] },
      "gears[0].turn: must be one of clockwise, anticlockwise",
    ],
    [
      { kind: "gears", gears: [{ id: "A", teeth: 12, next: "A" }] },
      "gears[0].next: the first wheel stands alone",
    ],
    [two({ id: "A" }), 'gears[1].id: "A" names another wheel too'],
    [two({ next: "C" }), "gears[1].next: must name an earlier wheel it stands beside"],
    [two({ at: 400 }), "gears[1].at: must be from 0 to 359"],
    [two({ at: "north" }), "gears[1].at: must be one of up, up-right"],
    [two({ gap: 21 }), "gears[1].gap: must be from 0 to 20"],
    [two({ teeth: undefined, size: 12 }), "gears[1].gap: a smooth wheel does not mesh"],
    [two({ ask: true, turn: "clockwise" }), "gears[1].ask: an asked wheel has no arrow"],
    [two({ ask: true, label: "B" }), 'gears[1].ask: an asked wheel shows "?" on its hub'],
    [two({ ask: "yes" }), "gears[1].ask: must be true, or left out"],
    [{ ...pair, belts: [] }, "belts: must hold at least 1"],
    [{ ...pair, belts: [{ from: "A", to: "Z" }] }, "belts[0].to: must name a wheel"],
    [
      { ...pair, belts: [{ from: "A", to: "A" }] },
      "belts[0].to: a belt joins two different wheels",
    ],
    [
      { ...pair, belts: [{ from: "A", to: "B" }] },
      "belts[0]: gear A and gear B mesh; a belt joins wheels that stand apart",
    ],
    [
      { ...pair, belts: [{ from: "A", to: "B", crossed: 1 }] },
      "belts[0].crossed: must be true or false",
    ],
    [{ ...pair, size: 2 }, "scene.size: not a member of this kind"],
    [
      {
        kind: "gears",
        gears: [
          { id: "A", teeth: 16 },
          { id: "B", teeth: 10, next: "A", at: "right" },
          { id: "C", teeth: 12, next: "B", at: "left" },
        ],
      },
      "gears[2]: overlaps gear A without meshing; move it, or give it a gap",
    ],
    [
      {
        kind: "gears",
        gears: [
          { id: "A", teeth: 16, turn: "clockwise" },
          { id: "B", teeth: 10, next: "A", at: "right", turn: "clockwise" },
        ],
      },
      "gears[1].turn: gear B turns anticlockwise, as gear A turns clockwise",
    ],
    [
      {
        kind: "gears",
        gears: [
          { id: "A", size: 10 },
          { id: "B", size: 10, next: "A", at: "right", gap: 8 },
          { id: "C", size: 10, next: "B", at: "right", gap: 8 },
        ],
        belts: [{ from: "A", to: "C" }],
      },
      "belts[0]: runs over wheel B",
    ],
    [
      {
        kind: "gears",
        gears: [
          { id: "A", teeth: 36 },
          { id: "B", teeth: 36, next: "A", at: "right" },
          { id: "C", teeth: 36, next: "B", at: "right" },
        ],
      },
      "gears: the picture would be 904 px wide, at most 640 fit",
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

test("the words give every wheel, arrow and belt, and never the way an asked wheel turns", () => {
  assert.equal(
    gears.describe(pair),
    "2 gears. Gear A: red, with 16 teeth; an arrow shows it turning clockwise. Gear B: blue, with 10 teeth, to the right of gear A, meshing with it; a question mark is on it.",
  );
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/gears.json"), "utf8"),
  ) as Obj[];
  for (const s of scenes) {
    const words = gears.describe(s);
    // The only turning told is an arrow's; a "?" wheel gets no direction, and no ratio is worked out.
    assert.equal(
      (words.match(/clockwise/g) ?? []).length,
      (s.gears as Obj[]).filter((w) => w.turn !== undefined).length,
      words,
    );
    assert.doesNotMatch(words, /\b(times|faster|slower|same way|opposite)\b/);
    for (const w of s.gears as Obj[]) assert.ok(words.includes(` ${w.id}`), `${w.id} in ${words}`);
  }
});

test("every example passes, keeps to its width and draws the same bytes twice", () => {
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/gears.json"), "utf8"),
  ) as Obj[];
  const grades = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/grades/gears.json"), "utf8"),
  ) as { grade: number; why: string }[];
  assert.ok(scenes.length >= 11);
  assert.equal(grades.length, scenes.length);
  for (const [i, scene] of scenes.entries()) {
    const a = drawn(scene);
    assert.ok(a.width <= 640, `example ${i + 1}: ${a.width} wide`);
    assert.equal(a.svg, drawn(structuredClone(scene)).svg, `example ${i + 1}`);
    const toothed = (scene.gears as Obj[]).filter((w) => w.teeth !== undefined);
    assert.deepEqual(
      teeth(a.svg),
      toothed.map((w) => w.teeth),
      `example ${i + 1}`,
    );
    assert.equal(parts(a.svg, "belt"), ((scene.belts as Obj[] | undefined) ?? []).length);
    for (const m of a.svg.matchAll(/font-size="([\d.]+)"/g))
      assert.ok(Number(m[1]) >= 14, `example ${i + 1}: text of ${m[1]} px`);
    const g = grades[i]!;
    assert.ok(Number.isInteger(g.grade) && g.grade >= 1 && g.grade <= 6, `example ${i + 1}`);
    assert.ok(g.why.split(" ").length <= 12, `example ${i + 1}: ${g.why}`);
  }
});

test("a ring that locks is drawn with every tooth in place, and its words name the meshes, not the lock", () => {
  const triangle: Obj = {
    kind: "gears",
    gears: [
      { id: "A", teeth: 12, turn: "clockwise" },
      { id: "B", teeth: 12, next: "A", at: "right" },
      { id: "C", teeth: 12, next: "A", at: 150 },
    ],
  };
  const pentagon = (t: number): Obj => ({
    kind: "gears",
    gears: [
      { id: "A", teeth: t },
      { id: "B", teeth: t, next: "A", at: 54 },
      { id: "C", teeth: t, next: "B", at: 126 },
      { id: "D", teeth: t, next: "C", at: 198 },
      { id: "E", teeth: t, next: "D", at: 270 },
    ],
  });
  for (const scene of [triangle, pentagon(10), pentagon(12), pentagon(9)]) {
    const { svg } = drawn(scene);
    assert.equal(parts(svg, "gear"), (scene.gears as unknown[]).length);
    const words = gears.describe(scene);
    assert.doesNotMatch(words, /\block|cannot|can't|\bturns (?:anti)?clockwise/);
  }
  assert.equal(
    gears.describe(triangle),
    "3 gears. Gear A: orange, with 12 teeth; an arrow shows it turning clockwise. Gear B: blue, with 12 teeth, to the right of gear A, meshing with it. Gear C: green, with 12 teeth, down and to the right of gear A, meshing with it. Gear C also meshes with gear B.",
  );
  assert.match(gears.describe(pentagon(10)), / Gear E also meshes with gear A\.$/);
  // The first gear is turned to fit the ring; a scene whose teeth fit as placed keeps its turn.
  const first = (svg: string) => /<path d="M([-\d.]+) ([-\d.]+)/.exec(svg)!.slice(1).join(" ");
  const open: Obj = { kind: "gears", gears: (triangle.gears as Obj[]).slice(0, 2) };
  assert.notEqual(
    first(drawn(triangle).svg),
    first(
      drawn({
        ...open,
        gears: [{ id: "A", teeth: 12, turn: "clockwise" }, (open.gears as Obj[])[1]!],
      }).svg,
    ),
  );
  // A second arrow in a train that locks cannot agree with the first.
  assert.deepEqual(
    checked({
      ...triangle,
      gears: [
        { id: "A", teeth: 12, turn: "clockwise" },
        { id: "B", teeth: 12, next: "A", at: "right", turn: "anticlockwise" },
        { id: "C", teeth: 12, next: "A", at: 150 },
      ],
    }),
    [
      "gears[1].turn: gear B is in a train with a ring that locks, as gear A is, so no second arrow can agree with the first; leave it out",
    ],
  );
});

test("teeth that cannot fit in a ring of an even count are still refused", () => {
  // Four gears round a ring, unlike in size, so that the last one meets the first between teeth.
  const found: string[] = [];
  for (let t = 8; t <= 20 && found.length === 0; t++) {
    const problems = checked({
      kind: "gears",
      gears: [
        { id: "A", teeth: 12 },
        { id: "B", teeth: t, next: "A", at: "right" },
        { id: "C", teeth: 12, next: "B", at: "down" },
        { id: "D", teeth: t, next: "C", at: "left" },
      ],
    });
    found.push(...problems.filter((p) => p.includes("their teeth do not fit there")));
  }
  assert.ok(found.length > 0);
  assert.match(found[0]!, /^gears\[3\]: meets gear A too, but their teeth do not fit there/);
});

test("gears set apart stand plainly apart, at the least gap too, and meshing gears touch", () => {
  for (const [a, b] of [
    [8, 20],
    [12, 12],
    [9, 36],
  ] as const) {
    const [p, q] = hubs(
      drawn({
        kind: "gears",
        gears: [
          { id: "A", teeth: a },
          { id: "B", teeth: b, next: "A", at: "right", gap: 1 },
        ],
      }).svg,
    );
    // A gear's tips stand 4 px a tooth and the addendum from its hub.
    const room = Math.hypot(q!.x - p!.x, q!.y - p!.y) - (a + b) * 4 - 2 * 5.5;
    assert.ok(Math.abs(room - 18) < 0.2, `${a} and ${b}: ${room}`);
  }
  const [p, q] = hubs(
    drawn({
      kind: "gears",
      gears: [
        { id: "A", teeth: 12 },
        { id: "B", teeth: 12, next: "A", at: "right" },
      ],
    }).svg,
  );
  // Meshing: the pitch circles meet, so the teeth of each reach into the other.
  assert.ok(Math.abs(Math.hypot(q!.x - p!.x, q!.y - p!.y) - 2 * 12 * 4) < 0.2);
});

test("the words of gears in Russian: gears and wheels, where each stands, belts and labels", () => {
  const scene = {
    kind: "gears",
    gears: [
      { id: "A", teeth: 12, label: "Tom", turn: "clockwise" },
      { id: "B", size: 8, next: "A", at: "up", gap: 2, turn: "anticlockwise" },
      { id: "C", size: 8, next: "B", at: 90, gap: 5, ask: true },
      { id: "D", teeth: 10, next: "A", at: "down-left" },
    ],
    belts: [{ from: "B", to: "C", color: "blue", crossed: true }],
  };
  assert.equal(
    gears.describe(scene, new Tongue("ru")),
    "2 шестерёнки и 2 гладких колеса без зубцов. Шестерёнка A: оранжевая, 12 зубцов, с надписью Том; стрелка показывает, что она крутится по часовой стрелке. Колесо B: синее, размер 8, над шестерёнкой A, стоит отдельно и не касается её; стрелка показывает, что оно крутится против часовой стрелки. Колесо C: зелёное, размер 8, справа от колеса B, стоит отдельно и не касается его; на нём знак вопроса. Шестерёнка D: красная, 10 зубцов, слева снизу от шестерёнки A, сцеплена с ней. Синий ремень надет на колесо B и колесо C, между ними он перекрещён восьмёркой.",
  );
  // The label on a hub is drawn in Russian too: a name by the table of names.
  const ru = render(scene, noto, { lang: "ru" });
  assert.deepEqual(drawnWords(ru.svg), ["Том", "?"]);
  assert.deepEqual(drawnWords(render(scene, noto).svg), ["Tom", "?"]);
  // A label whose Russian is too wide for its hub is refused, as an English one would be.
  const small = { kind: "gears", gears: [{ id: "A", teeth: 10, label: "ab" }] };
  assert.deepEqual(checked(small), []);
  assert.throws(
    () => render(small, noto, { lang: "ru", texts: { ab: "очень длинная надпись" } }),
    /does not fit on the hub of gear A/,
  );
});

test("every example of gears has its words in Russian, in the picture and in its text", () => {
  const all = examples("gears");
  for (const [i, scene] of all.entries()) {
    const ru = render(scene, noto, { lang: "ru" });
    assert.deepEqual(latin(ru.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(ru.svg).join(" ")), [], `example ${i + 1}`);
  }
  const ru = (i: number) => render(all[i], noto, { lang: "ru" }).alt;
  assert.match(ru(9), / Шестерёнка D сцеплена ещё и с шестерёнкой A\.$/);
  assert.match(ru(3), / Серый ремень надет на колесо A и колесо B, не перекрещён\.$/);
  assert.match(ru(2), /, справа сверху от шестерёнки B, /);
  assert.match(ru(9), /, под шестерёнкой B, /);
});
