import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import type { AnglesScene } from "../src/kinds/angles.ts";
import { lengthOf } from "../src/kinds/angles-lengths.ts";
import { check, describe, render, SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import type { Value } from "../src/solve/proof.ts";
import { examples } from "./uses.ts";

const gallery = examples("angles") as AnglesScene[];
/** Two paths at 45° in a rectangle; the middle of a ladder; the lines that halve two angles of a triangle. */
const [garden, ladder, halving] = gallery.slice(21, 24) as [AnglesScene, AnglesScene, AnglesScene];
/** A scene to change, its members open to the change. */
type Draft = {
  points: Record<string, number[]>;
  lines: string[][];
  angles?: Record<string, unknown>[];
  lengths: Record<string, unknown>[];
};

const changed = (scene: AnglesScene, change: (s: Draft) => void): Draft => {
  const s = structuredClone(scene) as unknown as Draft;
  change(s);
  return s;
};
const answer = (scene: unknown, question: unknown, givens?: unknown): Value => {
  const proof = prove("angles", scene, question, givens);
  assert.ok(proof.proved, `${JSON.stringify(question)}: ${JSON.stringify(proof)}`);
  return proof.answer;
};
const refused = (scene: unknown, question: unknown, givens?: unknown): string[] => {
  try {
    prove("angles", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail(`${JSON.stringify(question)} was not refused`);
};
const length = { ask: "length" };
const number = (n: number): Value => ({ number: n });
const two = (v: number) => Math.round(v * 100) / 100;

/** hexagon is a park whose six angles are equal, of sides a, b, c, d going round and two that close it. */
function hexagon(a: number, b: number, c: number, d: number, told: (string | undefined)[]) {
  const sides = [a, b, c, d, a + b - d, c + d - a];
  const scale = 12 / Math.max(...sides);
  let [x, y] = [0, 0];
  const corners = sides.map((side, k) => {
    const at = [x, y] as const;
    x += side * scale * Math.cos((k * Math.PI) / 3);
    y += side * scale * Math.sin((k * Math.PI) / 3);
    return at;
  });
  const least = Math.min(...corners.map(([v]) => v));
  const names = [..."ABCDEF"];
  return {
    sides,
    scene: {
      kind: "angles",
      points: Object.fromEntries(corners.map(([v, w], k) => [names[k]!, [two(v - least), two(w)]])),
      shapes: [{ corners: names }],
      angles: names.map((p, k) => ({
        at: [names[(k + 5) % 6]!, p, names[(k + 1) % 6]!],
        arcs: 2,
      })),
      lengths: told.flatMap((label, k) =>
        label === undefined ? [] : [{ of: [names[k]!, names[(k + 1) % 6]!], label }],
      ),
    },
  };
}

test("a label of a length is a whole number to 1000 with one unit or none", () => {
  assert.deepEqual(lengthOf("4 m"), { value: 4, unit: "m" });
  assert.deepEqual(lengthOf("1000"), { value: 1000, unit: "" });
  for (const bad of ["0", "1001", "2.5 m", "4 ft", "m", "?", "-3 m"])
    assert.equal(lengthOf(bad), undefined, bad);
});

test("the labels stand beside their segments, one with points between its ends on a line of its own", () => {
  const { svg } = render(garden, noto);
  const words = [...svg.matchAll(/>([^<]+)<\/text>/g)].map((m) => m[1]);
  for (const label of ["4 m", "11 m", "?"]) assert.ok(words.includes(label), label);
  assert.equal(svg.includes('class="measure"'), false);
  const measured = render(ladder, noto).svg;
  assert.equal(measured.split('class="measure"').length - 1, 3);
  const ru = render(garden, noto, { lang: "ru" }).svg;
  assert.ok(ru.includes(">11 м<") && ru.includes(">4 м<"));
  // On a phone 390 wide no letter is under 9 px.
  for (const scene of [garden, ladder, halving]) {
    const { width, svg: drawn } = render(scene, noto, { sheet: "narrow" });
    const sizes = [...drawn.matchAll(/font-size="([\d.]+)"/g)].map((m) => Number(m[1]));
    assert.ok(Math.min(...sizes) * Math.min(1, 390 / width) >= 9);
  }
  // A side crossed by lines on both of its sides still gets its line, over them.
  const crossed = changed(ladder, (s) => {
    s.points.Q = [5.5, 0.2];
    s.points.R = [2.6, 5];
    s.lines.push(["R", "Q"]);
  });
  assert.equal(render(crossed, noto).svg.split('class="measure"').length - 1, 3);
});

test("the words say each length after the marks, in both languages", () => {
  assert.ok(
    describe(garden).endsWith(
      "Segment AB is marked 4 m; segment AD is marked 11 m; segment EF is marked a question mark.",
    ),
  );
  assert.ok(
    describe(garden, { lang: "ru" }).endsWith(
      "Отрезок от A до B подписан 4 м; отрезок от A до D подписан 11 м; отрезок от E до F подписан знаком вопроса.",
    ),
  );
});

test("the check refuses a wrong length, two units, two questions, a contradiction and a drawing off scale", () => {
  const says = (scene: AnglesScene, change: (s: Draft) => void) => check(changed(scene, change));
  const first = (change: (s: Draft) => void) => says(garden, change)[0];
  assert.equal(
    first((s) => {
      s.lengths[0] = 4 as never;
    }),
    'lengths[0]: must be a length, as {"of": ["A", "B"], "label": "4 m"}',
  );
  assert.equal(
    first((s) => {
      s.lengths[0]!.of = ["A", "C"];
    }),
    "lengths[0].of: no drawn line joins A and C",
  );
  assert.equal(
    first((s) => {
      s.lengths[0]!.size = 3;
    }),
    "lengths[0].size: not a member of a length",
  );
  assert.equal(
    first((s) => {
      s.lengths.push({ of: ["B", "A"], label: "4 m" });
    }),
    "lengths[3].of: lengths[0] says this length already",
  );
  assert.match(
    first((s) => {
      s.lengths[0]!.label = "4.5 m";
    })!,
    /^lengths\[0\]\.label: must be a whole number from 1 to 1000/,
  );
  assert.equal(
    first((s) => {
      s.lengths[0]!.label = "";
    }),
    "lengths[0].label: must be a text",
  );
  assert.equal(
    first((s) => {
      s.lengths[1]!.label = "100 cm";
    }),
    "lengths[1].label: says 100 cm, but lengths[0] says 4 m; give every length the same unit",
  );
  assert.equal(
    first((s) => {
      s.lengths[1]!.label = "?";
    }),
    "lengths[2].label: lengths[1] asks already; ask one length or one angle",
  );
  assert.equal(
    first((s) => {
      s.angles![2]!.label = "?";
    }),
    "lengths[2].label: angles[2] asks already; ask one length or one angle",
  );
  // CD is as long as AB, across from it.
  assert.match(
    first((s) => {
      s.lengths[2] = { of: ["C", "D"], label: "5 m" };
    })!,
    /^lengths: \w\w and \w\w are not equal, but \w{4} has two pairs of parallel sides/,
  );
  // EF comes to 3, and 11 m and 4 m are drawn to one measure, so 20 m is not.
  assert.match(
    first((s) => {
      s.lengths[1]!.label = "20 m";
    })!,
    /^lengths\[0\]: AB, 4, is drawn 4 long, but EF, 12, is drawn 3 long; draw every length within a tenth/,
  );
  const ticks = says(ladder, (s) => {
    s.lengths = [
      { of: ["A", "M"], label: "5 m" },
      { of: ["M", "B"], label: "6 m" },
    ];
  });
  assert.deepEqual(ticks, [
    "lengths[1].label: MB is 6 m, which the other lengths contradict; mend the marks",
  ]);
  // Sides of 6, 8 and 9 make no right angle.
  const sides = says(ladder, (s) => {
    s.lengths = [
      { of: ["A", "C"], label: "6 m" },
      { of: ["C", "B"], label: "8 m" },
      { of: ["A", "B"], label: "9 m" },
    ];
  });
  assert.match(
    sides[0]!,
    /^lengths: the sides of .* make the angle at C 78\.58°, and the marks make it 90°/,
  );
  const flat = says(ladder, (s) => {
    delete s.angles;
    s.points.C = [3, 3];
    s.lengths = [
      { of: ["A", "C"], label: "9 m" },
      { of: ["C", "B"], label: "12 m" },
      { of: ["A", "B"], label: "21 m" },
    ];
  });
  assert.match(flat[0]!, /^lengths: one side of \w+ is as long as the other two or longer/);
});

test("sides of regular shapes are equal, and equal sides on unequal angles are refused", () => {
  const square = {
    kind: "angles",
    points: { A: [0, 0], B: [5, 0] },
    shapes: [
      { regular: 4, on: ["A", "B"], names: ["C", "D"] },
      { regular: 3, on: ["D", "C"], names: ["E"] },
    ],
    lengths: [{ of: ["A", "B"], label: "5 m" }],
  };
  assert.deepEqual(answer(square, { ask: "length", of: ["E", "C"] }), number(5));
  const wrong = { ...square, lengths: [...square.lengths, { of: ["E", "C"], label: "6 m" }] };
  assert.match(
    check(wrong)[0]!,
    /^lengths\[1\]\.label: EC is 6 m, which the other lengths contradict/,
  );
  const triangle = (b: number, c: string) => ({
    kind: "angles",
    points: { A: [5, 0], B: [0, 8], C: [10, 8] },
    shapes: [{ corners: ["A", "B", "C"] }],
    angles: [
      { at: ["A", "B", "C"], label: "58°" },
      { at: ["A", "C", "B"], label: `${b}°` },
    ],
    lengths: [
      { of: ["A", "B"], label: "9 m" },
      { of: ["A", "C"], label: c },
    ],
  });
  assert.deepEqual(check(triangle(58, "9 m")), []);
  assert.deepEqual(check(triangle(62, "9 m")), [
    "angles: the angles at B and C are not equal, but AB and AC are; mend the marks",
  ]);
  assert.deepEqual(check(triangle(58, "10 m")), [
    "lengths: AB and AC are not equal, but the angles at B and C are; mend the marks",
  ]);
});

test("the length between two paths, half a ladder, and a way round whose sides alone stay open", () => {
  assert.deepEqual(answer(garden, length), number(3));
  assert.deepEqual(answer(garden, { ask: "length", of: ["B", "F"] }), number(7));
  assert.deepEqual(answer(garden, { ask: "length", of: ["D", "C"] }), number(4));
  assert.deepEqual(answer(garden, { ask: "perimeter", of: ["A", "B", "C", "D"] }), number(30));
  assert.deepEqual(answer(ladder, length), number(3));
  assert.deepEqual(answer(halving, { ask: "perimeter", of: ["A", "M", "N"] }), number(23));
  const open = prove("angles", halving, { ask: "length", of: ["A", "M"] });
  assert.ok(!open.proved);
  assert.deepEqual([open.candidates, open.why], [[], "the marks and the lengths leave it open"]);
  // The slanted ways AE and DF are equal, and no number tells them.
  assert.equal(prove("angles", garden, { ask: "length", of: ["A", "E"] }).proved, false);
});

test("a hexagon of equal angles closes, whatever its sides: three sides and the way round, or four sides", () => {
  const park = hexagon(4, 9, 5, 6, ["4 m", "9 m", "5 m", undefined, "?", undefined]);
  assert.deepEqual(answer(park.scene, length, { perimeter: 38 }), number(7));
  for (let a = 2; a <= 8; a += 3)
    for (let b = 2; b <= 8; b += 3)
      for (let c = 2; c <= 8; c += 3)
        for (let d = 2; d <= 9; d += 3) {
          if (Math.min(a + b - d, c + d - a) < 2) continue;
          const labels = [`${a} m`, `${b} m`, `${c} m`];
          const { sides, scene } = hexagon(a, b, c, d, [...labels, undefined, "?", undefined]);
          const perimeter = sides.reduce((x, y) => x + y, 0);
          const four = hexagon(a, b, c, d, [...labels, `${d} m`, undefined, "?"]).scene;
          assert.deepEqual(check(scene), [], String(sides));
          assert.deepEqual(answer(scene, length, { perimeter }), number(sides[4]!), String(sides));
          assert.deepEqual(answer(four, length), number(sides[5]!), String(sides));
        }
});

test("equal angles and a middle settle an angle too, with no ticks, and the lengths are read only then", () => {
  const gate = {
    solver: "angles",
    scene: garden,
    question: length,
    options: [3, 4, 5, 7, 8].map((n) => number(n)),
    key: 0,
  };
  assert.deepEqual(checkTask(gate), []);
  // The feet D and E of two heights, and M the middle of AB: MD, ME, MA and MB are equal.
  const heights = {
    kind: "angles",
    points: {
      A: [0, 9.39],
      B: [12, 9.39],
      C: [6.58, 0],
      D: [9, 4.2],
      E: [3.95, 3.75],
      M: [6, 9.39],
    },
    lines: [
      ["A", "M", "B"],
      ["A", "E", "C"],
      ["B", "D", "C"],
      ["A", "D"],
      ["B", "E"],
      ["M", "D"],
      ["M", "E"],
    ],
    equal: [
      [
        ["A", "M"],
        ["M", "B"],
      ],
    ],
    angles: [
      { at: ["A", "D", "B"], right: true },
      { at: ["A", "E", "B"], right: true },
      { at: ["A", "C", "B"], label: "65°" },
      { at: ["D", "M", "E"], label: "?" },
    ],
  };
  assert.deepEqual(check(heights), []);
  assert.deepEqual(answer(heights, { ask: "angle" }), number(50));
  // Two sides told equally long stand on equal angles; told otherwise they settle nothing.
  const told = (b: string) => ({
    kind: "angles",
    points: { A: [5, 0], B: [0, 8], C: [10, 8] },
    shapes: [{ corners: ["A", "B", "C"] }],
    angles: [{ at: ["A", "B", "C"], label: "58°" }],
    lengths: [
      { of: ["A", "B"], label: "9 m" },
      { of: ["A", "C"], label: b },
    ],
  });
  const at = { ask: "angle", at: ["A", "C", "B"] };
  const proof = prove("angles", told("9 m"), at);
  assert.ok(proof.proved && proof.reads.includes("lengths[1]"));
  assert.deepEqual(proof.answer, number(58));
  assert.equal(prove("angles", told("10 m"), at).proved, false);
  // Where the marks alone settle the angle the lengths are not needed, and the gate says so.
  const beside = prove("angles", garden, { ask: "angle", at: ["A", "E", "B"] });
  assert.ok(beside.proved && !beside.reads.some((r) => r.startsWith("lengths")));
});

test("a wrong question of lengths is refused with its path, and lengths that give no whole number", () => {
  const cases: [unknown, unknown, unknown, string][] = [
    [gallery[0], length, undefined, 'question.of: name the segment, or mark it "?" in lengths'],
    [
      gallery[0],
      { ask: "length", of: ["A", "O"] },
      undefined,
      "question.ask: length needs a length to start from",
    ],
    [garden, { ask: "length", of: ["A", "C"] }, undefined, "question.of: no drawn line joins"],
    [garden, length, 3, "givens: must be an object"],
    [garden, length, { x: 3 }, "givens.x: not a member of the givens of a question of lengths"],
    [garden, length, { perimeter: 0 }, "givens.perimeter: must be from 1 to 10000"],
    [garden, length, { perimeter: 31 }, "givens.perimeter: the way round shapes[0] is 31, which"],
    [ladder, length, { perimeter: 20 }, "givens.perimeter: is the way round the first shape"],
    [garden, { ask: "perimeter", of: ["A", "B"] }, undefined, "question.of: must hold at least 3"],
    [
      garden,
      { ask: "perimeter", of: ["A", "B", "A"] },
      undefined,
      "question.of: names a corner twice",
    ],
    [
      garden,
      { ask: "perimeter", of: ["A", "B", "D"] },
      undefined,
      "question.of[1]: no drawn line joins B and D",
    ],
    [
      garden,
      { ask: "perimeter", of: ["A", "B", "E", "C", "D"] },
      undefined,
      "question.of: E is no corner",
    ],
    [gallery[19], length, undefined, "scene.grid: length reads the lengths a figure tells"],
    [
      changed(ladder, (s) => {
        s.lengths[0]!.label = "7 m";
      }),
      length,
      undefined,
      "question.ask: the answer is 7/2, no whole number",
    ],
  ];
  for (const [scene, question, givens, problem] of cases) {
    const found = refused(scene, question, givens);
    assert.ok(
      found.some((p) => p.startsWith(problem)),
      `expected "${problem}", got ${JSON.stringify(found)}`,
    );
  }
  // A way round so short that a side would have to be less than nothing.
  const park = hexagon(4, 9, 5, 8, ["4 m", "9 m", "5 m", undefined, "?", undefined]).scene;
  assert.match(refused(park, length, { perimeter: 30 })[0]!, /^lengths: they make \w+ -2 long/);
});

/** zigzag lays sticks of length 1 between two rails, each from the end of the last to the other rail, farther on, as far as they go. */
function zigzag(x: number): number[] {
  const cos = Math.cos((x * Math.PI) / 180);
  // How far from the corner each stick ends: 1 on the first rail, then by the circle round its start.
  const ends = [0, 1];
  for (;;) {
    const [before, from] = ends.slice(-2) as [number, number];
    // The circle of radius 1 round the point meets the other rail at the two places whose sum is twice its foot.
    const next = 2 * from * cos - before;
    if (next <= before + 1e-9) return ends;
    ends.push(next);
  }
}

test("the sticks of a zigzag are those a compass lays, and their angles those it makes", () => {
  const sticks = (want: string, givens: object, more: object = {}) =>
    answer(undefined, { ask: "sticks", want, ...more }, givens);
  assert.deepEqual(sticks("most", { x: 20 }), number(5));
  assert.deepEqual(sticks("most", { x: 14 }), number(7));
  assert.deepEqual(sticks("angle", { x: 15 }, { stick: 3 }), number(45));
  assert.deepEqual(sticks("degrees", { count: 6 }), number(3));
  const most = new Map<number, number>();
  for (let x = 1; x < 90; x++) {
    const ends = zigzag(x);
    most.set(x, ends.length - 1);
    assert.deepEqual(sticks("most", { x }), number(ends.length - 1), `${x}°`);
    const turn = (x * Math.PI) / 180;
    for (let k = 2; k < ends.length; k++) {
      // From the end of stick k − 1, on its rail, to the next end on the other one.
      const [from, to] = [ends[k - 1]!, ends[k]!];
      const made = Math.atan2(to * Math.sin(turn), to * Math.cos(turn) - from);
      const { number: n } = sticks("angle", { x }, { stick: k }) as { number: number };
      assert.ok(Math.abs((made * 180) / Math.PI - n) < 1e-4, `${x}°, stick ${k}: ${n}`);
    }
  }
  for (let count = 2; count <= 20; count++)
    assert.deepEqual(
      sticks("degrees", { count }),
      number([...most.values()].filter((n) => n === count).length),
    );
});

test("a zigzag that is not told whole, or a stick that does not fit, is refused", () => {
  const cases: [unknown, unknown, unknown, string][] = [
    [undefined, { ask: "sticks" }, undefined, "question.want: must be one of most, angle, degrees"],
    [undefined, { ask: "sticks", want: "most" }, undefined, "givens.x: must be a whole number"],
    [undefined, { ask: "sticks", want: "most" }, { x: 90 }, "givens.x: must be from 1 to 89"],
    [undefined, { ask: "sticks", want: "most", stick: 3 }, { x: 9 }, "question.stick: only angle"],
    [undefined, { ask: "sticks", want: "degrees" }, { x: 9 }, "givens.x: not a member"],
    [
      undefined,
      { ask: "sticks", want: "angle", stick: 7 },
      { x: 15 },
      "question.stick: with 15° between the rails only 6 sticks fit",
    ],
    [gallery[0], { ask: "sticks", want: "most" }, { x: 9 }, "scene: sticks reads no scene"],
  ];
  for (const [scene, question, givens, problem] of cases)
    assert.ok(
      refused(scene, question, givens).some((p) => p.startsWith(problem)),
      problem,
    );
});
