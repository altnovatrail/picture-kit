import assert from "node:assert/strict";
import { test } from "node:test";
import { angles } from "../src/kinds/angles.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";

type P = { x: number; y: number };

const refuse = (scene: Obj): string[] => {
  const problems: string[] = [];
  angles.check(scene, problems);
  return problems;
};

const svgOf = (scene: Obj): string => {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  angles.draw(scene, pen);
  return pen.markup();
};

/** strokesOf reads the straight strokes of a class from the markup, each from end to end. */
const strokesOf = (svg: string, what: string): [P, P][] =>
  [
    ...svg.matchAll(
      new RegExp(`class="${what}" d="M([\\d.]+) ([\\d.]+)L([\\d.]+) ([\\d.]+)"`, "g"),
    ),
  ].map((m) => [
    { x: Number(m[1]), y: Number(m[2]) },
    { x: Number(m[3]), y: Number(m[4]) },
  ]);
const middle = ([a, b]: [P, P]): P => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const lettersOf = (svg: string) =>
  new Map(
    [...svg.matchAll(/<text x="([\d.]+)" y="([\d.]+)"[^>]*>([^<]+)</g)].map((m) => [
      m[3]!,
      { x: Number(m[1]), y: Number(m[2]) },
    ]),
  );
/** dotsOf are the points of the figure in the order the scene gives them. */
const dotsOf = (svg: string): P[] =>
  [...svg.matchAll(/class="dot" cx="([\d.]+)" cy="([\d.]+)"/g)].map((m) => ({
    x: Number(m[1]),
    y: Number(m[2]),
  }));
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) <= 0.2, `${a} is not ${b}`);

/** A triangle ABC with its median CM and its height CH on the side AB. */
const median: Obj = {
  kind: "angles",
  points: { A: [0, 8], M: [6, 8], H: [8, 8], B: [12, 8], C: [5, 0] },
  lines: [
    ["A", "M", "H", "B"],
    ["A", "C"],
    ["B", "C"],
    ["C", "M"],
    ["C", "H"],
  ],
  equal: [
    [
      ["A", "M"],
      ["M", "B"],
    ],
  ],
};

test("the tick of a segment with a lettered point on it stands on a line beside the whole of it", () => {
  const svg = svgOf(median);
  const [a, m, h, b] = dotsOf(svg) as [P, P, P, P];
  const [along, ...ends] = strokesOf(svg, "measure");
  assert.equal(ends.length, 2);
  // The line runs from M to B, beside them.
  near(along![0].x, m.x);
  near(along![1].x, b.x);
  assert.ok(Math.abs(along![0].y - m.y) >= 15 - 0.2);
  const ticks = strokesOf(svg, "tick").map(middle);
  assert.equal(ticks.length, 2);
  // A whole piece carries its tick itself; the other tick is on the line, in the middle of MB and not of HB.
  near(ticks[0]!.y, a.y);
  near(ticks[0]!.x, (a.x + m.x) / 2);
  near(ticks[1]!.y, along![0].y);
  near(ticks[1]!.x, (m.x + b.x) / 2);
  assert.ok(Math.abs(ticks[1]!.x - (h.x + b.x) / 2) > 20);
});

test("the ticks of two equal diagonals are seen beside the other diagonal, not on it", () => {
  const svg = svgOf({
    kind: "angles",
    points: { A: [0, 12], B: [12, 12], C: [12, 0], D: [0, 0], O: [6, 6] },
    lines: [
      ["A", "O", "C"],
      ["B", "O", "D"],
      ["A", "B"],
      ["B", "C"],
      ["C", "D"],
      ["D", "A"],
    ],
    equal: [
      [
        ["A", "C"],
        ["B", "D"],
      ],
    ],
  });
  const [a, b, c, d] = dotsOf(svg) as [P, P, P, P];
  const off = (p: P, [from, to]: [P, P]) =>
    Math.abs((to.x - from.x) * (p.y - from.y) - (to.y - from.y) * (p.x - from.x)) /
    Math.hypot(to.x - from.x, to.y - from.y);
  const ticks = strokesOf(svg, "tick");
  assert.equal(ticks.length, 2);
  for (const tick of ticks)
    for (const way of [
      [a, c],
      [b, d],
    ] as [P, P][])
      assert.ok(off(middle(tick), way) > 10);
});

test("a line with ticks leaves room for the length of a short piece and for the letters", () => {
  const svg = svgOf({
    kind: "angles",
    points: { A: [20, 20], M: [22, 20], B: [32, 20], C: [26.88, 10.17] },
    lines: [
      ["A", "M", "B"],
      ["A", "C"],
      ["B", "C"],
      ["C", "M"],
    ],
    equal: [
      [
        ["A", "B"],
        ["A", "C"],
      ],
    ],
    angles: [
      { at: ["B", "A", "C"], label: "55°" },
      { at: ["A", "B", "C"], label: "?", arcs: 2 },
    ],
    lengths: [{ of: ["A", "M"], label: "5 cm" }],
  });
  assert.ok(lettersOf(svg).has("5 cm"));
  assert.equal(strokesOf(svg, "tick").length, 2);
});

test("the length of such a segment stands by the line that carries its ticks", () => {
  const svg = svgOf({ ...median, lengths: [{ of: ["M", "B"], label: "9 cm" }] });
  const lines = strokesOf(svg, "measure");
  assert.equal(lines.length, 3);
  assert.equal(strokesOf(svg, "tick").length, 2);
  const label = lettersOf(svg).get("9 cm")!;
  assert.ok(label.y > lines[0]![0].y);
});

test("a side whose ticks find no line beside it is refused with the reason", () => {
  const crossing = (arcs: Obj[]): Obj => ({
    kind: "angles",
    points: { M: [6, 4], P: [3, 0], Q: [9, 0], R: [3, 8], S: [9, 8] },
    lines: [
      ["P", "M", "S"],
      ["Q", "M", "R"],
    ],
    equal: [
      [
        ["P", "S"],
        ["Q", "R"],
      ],
    ],
    ...(arcs.length > 0 ? { angles: arcs } : {}),
  });
  assert.deepEqual(refuse(crossing([])), []);
  const problems = refuse(
    crossing([
      { at: ["P", "M", "Q"], arcs: 3 },
      { at: ["R", "M", "S"], arcs: 3 },
    ]),
  );
  assert.equal(problems.length, 2);
  assert.match(problems[0]!, /^equal\[0\]\[0\]: no room beside PS for a line with its ticks/);
});

/** A trapezium whose upper side DC carries the point E. */
const sheet = (lengths: Obj[]): Obj => ({
  kind: "angles",
  points: { D: [0, 0], E: [5, 0], C: [12, 0], A: [0, 6], B: [12, 6] },
  lines: [
    ["D", "E", "C"],
    ["A", "B"],
    ["A", "D"],
    ["B", "C"],
    ["A", "E"],
  ],
  parallel: [
    [
      ["D", "C"],
      ["A", "B"],
    ],
  ],
  ...(lengths.length > 0 ? { lengths } : {}),
});

test("the arrow of a side stands on a stretch with no length, or off the middle of the one it has", () => {
  const arrow = (scene: Obj, k: number) =>
    Number(
      new RegExp(`(?:class="arrow" d="M([\\d.]+) [^"]*"[^>]*>.*?){${k}}`).exec(svgOf(scene))![1],
    );
  const [d, e, c, a, b] = dotsOf(svgOf(sheet([]))) as [P, P, P, P, P];
  const within = (x: number, from: P, to: P) => x > from.x && x < to.x;
  assert.ok(within(arrow(sheet([]), 1), e, c));
  const upper = sheet([{ of: ["E", "C"], label: "7 cm" }]);
  assert.ok(within(arrow(upper, 1), d, e));
  const both = sheet([
    { of: ["E", "C"], label: "7 cm" },
    { of: ["A", "B"], label: "12 cm" },
  ]);
  const at = arrow(both, 2);
  assert.ok(within(at, a, b) && Math.abs(at - (a.x + b.x) / 2) > 40, `${at}`);
});

test("the label of an angle does not lie on the arc of that angle", () => {
  for (const turn of [0, 20, 35, 45, 60, 80, 110, 150])
    for (const open of [102, 118, 148]) {
      const ray = (deg: number) =>
        [6 + 5 * Math.cos((deg * Math.PI) / 180), 6 - 5 * Math.sin((deg * Math.PI) / 180)].map(
          (v) => Math.round(v * 100) / 100,
        );
      const svg = svgOf({
        kind: "angles",
        points: { O: [6, 6], A: ray(turn), B: ray(turn + open) },
        lines: [
          ["O", "A"],
          ["O", "B"],
        ],
        angles: [{ at: ["A", "O", "B"], label: `${open}°` }],
      });
      const o = dotsOf(svg)[0]!;
      const radius = Number(/class="arc" d="M[\d.]+ [\d.]+A([\d.]+)/.exec(svg)![1]);
      const text = new RegExp(
        `<text x="([\\d.]+)" y="([\\d.]+)" font-size="([\\d.]+)"[^>]*>${open}°`,
      ).exec(svg)!;
      const [x, y, size] = text.slice(1).map(Number) as [number, number, number];
      // The digits stand from their line up by 0.72 of the size, and each is at least 0.5 of it wide.
      const [left, right] = [x - 0.95 * size, x + 0.95 * size];
      const [top, foot] = [y - 0.72 * size, y];
      const nearest = Math.hypot(
        Math.max(left - o.x, 0, o.x - right),
        Math.max(top - o.y, 0, o.y - foot),
      );
      assert.ok(nearest > radius, `${turn}° and ${open}°: ${nearest} within ${radius}`);
    }
});
