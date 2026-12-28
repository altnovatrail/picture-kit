import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { type CountfigScene, countfig, countShapes } from "../src/kinds/countfig.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { drawnWords, examples, latin } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  countfig.check(scene, problems);
  return problems;
}

function paint(scene: Obj): string {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const { width, height } = countfig.draw(scene, pen);
  assert.ok(width > 0 && width <= 660 && height > 0, `size ${width} × ${height}`);
  return pen.markup();
}

/** drawn counts the elements of a class: segments, dots, the highlight. */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;
const texts = (svg: string) => (svg.match(/<text /g) ?? []).length;
const pt = (name: string, x: number, y: number) => ({ name, at: [x, y] });

/** A square with both diagonals, crossing at O. */
const square = {
  kind: "countfig",
  points: [pt("A", 0, 0), pt("B", 6, 0), pt("C", 6, 6), pt("D", 0, 6), pt("O", 3, 3)],
  segments: [
    ["A", "B"],
    ["B", "C"],
    ["C", "D"],
    ["D", "A"],
    ["A", "C"],
    ["B", "D"],
  ],
};

/** A grid of squares, columns by rows, with a point at every crossing. */
function grid(columns: number, rows: number): Obj {
  const name = (x: number, y: number) => `${String.fromCharCode(65 + y)}${x}`;
  const points = [];
  for (let y = 0; y <= rows; y++)
    for (let x = 0; x <= columns; x++) points.push(pt(name(x, y), 2 * x, 2 * y));
  const segments = [];
  for (let y = 0; y <= rows; y++) segments.push([name(0, y), name(columns, y)]);
  for (let x = 0; x <= columns; x++) segments.push([name(x, 0), name(x, rows)]);
  return { kind: "countfig", points, segments };
}

test("every example scene passes the check and draws the same bytes twice", () => {
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/countfig.json"), "utf8"),
  ) as Obj[];
  assert.ok(scenes.length >= 11);
  for (const scene of scenes) assert.equal(paint(scene), paint(structuredClone(scene)));
});

test("every segment is drawn once; dots and letters only when asked, a loose point always", () => {
  const plain = paint(square);
  assert.equal(drawn(plain, "segment"), 6);
  assert.equal(drawn(plain, "dot"), 0);
  assert.equal(texts(plain), 0);
  const marked = paint({ ...square, dots: true, letters: true });
  assert.equal(drawn(marked, "segment"), 6);
  assert.equal(drawn(marked, "dot"), 5);
  for (const name of ["A", "B", "C", "D", "O"])
    assert.equal(marked.split(`>${name}</text>`).length - 1, 1, name);
  const loose = paint({ ...square, points: [...square.points, pt("E", 9, 3)] });
  assert.equal(drawn(loose, "dot"), 1);
  const g = paint(grid(4, 3));
  assert.equal(drawn(g, "segment"), 9);
});

test("the highlight is one shape under the lines, in its colour", () => {
  const svg = paint({ ...square, highlight: { corners: ["A", "B", "O"], color: "blue" } });
  assert.equal(drawn(svg, "highlight"), 1);
  assert.ok(svg.indexOf('class="highlight"') < svg.indexOf('class="segment"'));
  assert.match(svg, /class="highlight" d="[^"]+" fill="#3d7fe0"/);
});

test("the counter finds the triangles, squares, rectangles and segments along the lines", () => {
  assert.deepEqual(countShapes(square as unknown as CountfigScene), {
    triangles: 8,
    squares: 1,
    rectangles: 1,
    segments: 10,
  });
  assert.deepEqual(countShapes(grid(3, 3) as unknown as CountfigScene), {
    triangles: 0,
    squares: 14,
    rectangles: 36,
    segments: 48,
  });
  assert.equal(countShapes(grid(4, 2) as unknown as CountfigScene).rectangles, 30);
  // A fan of lines from the top of a triangle: k base points make k(k-1)/2 triangles.
  for (const k of [2, 3, 4, 6]) {
    const base = Array.from({ length: k }, (_, i) => pt(`B${i}`, i * 2, 8));
    const fan = {
      kind: "countfig",
      points: [pt("A", k - 1, 0), ...base],
      segments: [["B0", `B${k - 1}`], ...base.map((b) => ["A", b.name])],
    };
    assert.deepEqual(refuse(fan), []);
    assert.equal(
      countShapes(fan as unknown as CountfigScene).triangles,
      (k * (k - 1)) / 2,
      `fan ${k}`,
    );
  }
  // Four points on a line: six segments.
  const line = {
    kind: "countfig",
    points: [pt("A", 0, 0), pt("B", 3, 0), pt("C", 5, 0), pt("D", 9, 0)],
    segments: [["A", "D"]],
  };
  assert.equal(countShapes(line as unknown as CountfigScene).segments, 6);
});

test("the facts are counted, and a wrong count is refused", () => {
  assert.deepEqual(refuse({ ...square, facts: { triangles: 8, squares: 1, segments: 10 } }), []);
  assert.deepEqual(refuse({ ...square, facts: { triangles: 4 } }), [
    "facts.triangles: the figure holds 8 triangles, not 4",
  ]);
  assert.deepEqual(refuse({ ...grid(2, 2), facts: { squares: 4, rectangles: 9 } }), [
    "facts.squares: the figure holds 5 squares, not 4",
  ]);
});

test("the words give every point and every line, the shade, and never a count of shapes", () => {
  const words = countfig.describe({ ...square, highlight: { corners: ["A", "B", "O"] } });
  assert.match(words, /^A figure of 5 points joined by straight lines\./);
  assert.match(words, /The picture shows no letters/);
  assert.match(words, /A \(0, 0\), B \(6, 0\), C \(6, 6\), D \(0, 6\), O \(3, 3\)/);
  assert.match(
    words,
    /The straight lines: from A to B; from B to C; from D to C; from A to D; from A through O to C; from D through O to B\./,
  );
  assert.match(words, /The shape with the corners A, B and O is shaded yellow\./);
  for (const scene of [square, grid(3, 3)]) {
    const said = countfig.describe(scene);
    assert.doesNotMatch(said, /triangle|square|rectangle/i);
    assert.doesNotMatch(said, /\b(8|14|36) /);
  }
  const lettered = countfig.describe({
    kind: "countfig",
    points: [pt("A", 0, 0), pt("B", 3, 0), pt("C", 5, 0), pt("D", 9, 0), pt("E", 4, 3)],
    segments: [["A", "D"]],
    letters: true,
    dots: true,
  });
  assert.match(lettered, /each point is lettered and marked with a dot\./);
  assert.match(lettered, /from A through B and C to D\. E is a dot on no line\./);
  assert.doesNotMatch(lettered, /shows no letters/);
});

test("every limit refuses with its path", () => {
  const two = { kind: "countfig", points: [pt("A", 0, 0), pt("B", 4, 0)], segments: [["A", "B"]] };
  assert.deepEqual(refuse({ ...two, colour: "red" }), ["scene.colour: not a member of this kind"]);
  assert.deepEqual(refuse({ ...two, points: [pt("A", 0, 0)] }), [
    "points: must hold at least 2",
    "segments[0][1]: B is no point of the scene",
  ]);
  assert.deepEqual(
    refuse({
      ...two,
      points: Array.from({ length: 31 }, (_, i) => pt(`A${i % 10}`, i % 6, Math.floor(i / 6))),
    })[0],
    "points: must hold at most 30",
  );
  assert.deepEqual(refuse({ ...two, points: [pt("a", 0, 0), pt("B", 4, 0)] }), [
    'points[0].name: must be a capital letter, maybe with one digit after it, as "A" or "B1"',
    "segments[0][0]: A is no point of the scene",
  ]);
  assert.deepEqual(refuse({ ...two, points: [pt("A", 0, 0), pt("A", 4, 0)] }), [
    "points[1].name: A names points[0] already",
    "segments[0][1]: B is no point of the scene",
  ]);
  assert.deepEqual(refuse({ ...two, points: [pt("A", 0, 0), pt("B", 21, 0)] }), [
    "points[1].at[0]: must be from 0 to 20",
  ]);
  assert.deepEqual(refuse({ ...two, points: [pt("A", 0, 0), pt("B", 4.125, 0)] }), [
    "points[1].at[0]: at most 2 decimal places",
  ]);
  assert.deepEqual(refuse({ ...two, points: [pt("A", 0, 0), { name: "B", at: [4] }] }), [
    "points[1].at: must be [x, y], two numbers",
  ]);
  assert.deepEqual(refuse({ ...two, segments: [["A", "C"]] }), [
    "segments[0][1]: C is no point of the scene",
  ]);
  assert.deepEqual(refuse({ ...two, segments: [["A", "A"]] }), [
    "segments[0]: joins A to itself; a segment joins two points",
  ]);
  assert.deepEqual(
    refuse({
      ...two,
      segments: [
        ["A", "B"],
        ["B", "A"],
      ],
    }),
    ["segments[1]: joins B and A as segments[0] does"],
  );
  assert.deepEqual(refuse({ ...two, segments: [["A", "B", "C"]] }), [
    'segments[0]: must be the names of the two points it joins, as ["A", "B"]',
  ]);
  assert.deepEqual(refuse({ ...two, letters: "yes" }), ["letters: must be true or false"]);
  assert.deepEqual(refuse({ ...two, points: [pt("A", 0, 0), pt("B", 0.2, 0)] }), [
    "points[1]: B is too close to A; keep points at least 0.27 apart",
  ]);
  assert.deepEqual(
    refuse({ ...square, segments: [...square.segments.slice(0, 4), ["A", "C"], ["A", "O"]] }),
    ["segments[5]: runs along segments[4] (A–C) for a stretch; draw each stretch of a line once"],
  );
  assert.deepEqual(refuse({ ...square, points: square.points.slice(0, 4) }), [
    "segments[4] (A–C) and segments[5] (B–D) cross at [3, 3], which is no point of the scene; add a point there",
  ]);
  assert.deepEqual(refuse({ ...square, points: [...square.points.slice(0, 4), pt("O", 3.1, 3)] }), [
    "segments[4] (A–C) and segments[5] (B–D) cross at [3, 3], which is no point of the scene; add a point there",
    "points[4]: O lies close to segments[4] (A–C) but not on it; put it on that line or farther from it",
    "points[4]: O lies close to segments[5] (B–D) but not on it; put it on that line or farther from it",
  ]);
  assert.deepEqual(
    refuse({
      kind: "countfig",
      points: [pt("A", 0, 0), pt("B", 10, 0), pt("C", 10, 1)],
      segments: [
        ["A", "B"],
        ["A", "C"],
      ],
    }),
    [
      "points[0]: two lines leave A only 5.71° apart, too narrow to tell them apart; make it at least 10°",
    ],
  );
  assert.deepEqual(refuse({ ...square, highlight: { corners: ["A", "B"] } }), [
    "highlight.corners: must hold at least 3",
  ]);
  assert.deepEqual(refuse({ ...square, highlight: { corners: ["A", "B", "X"] } }), [
    "highlight.corners[2]: must be the name of a point of the scene",
  ]);
  assert.deepEqual(
    refuse({ ...square, highlight: { corners: ["A", "B", "O"], color: "teal" } })[0]?.startsWith(
      "highlight.color: must be a colour:",
    ),
    true,
  );
  // E lies on the side A–B; nothing joins O to E.
  const withE = { ...square, points: [...square.points, pt("E", 3, 0)] };
  assert.deepEqual(refuse({ ...withE, highlight: { corners: ["E", "B", "O"] } }), [
    "highlight.corners: its side from O to E does not run along the lines of the figure",
  ]);
  assert.deepEqual(refuse({ ...withE, highlight: { corners: ["A", "B", "C", "O"] } }), []);
  assert.deepEqual(refuse({ ...square, highlight: { corners: ["A", "C", "B", "D"] } }), [
    "highlight.corners: its sides cross; list the corners in order round the shape",
  ]);
  assert.deepEqual(refuse({ ...square, facts: { pentagons: 1 } }), [
    "facts.pentagons: not a member of this kind",
  ]);
  assert.deepEqual(refuse({ ...square, facts: { triangles: -1 } }), [
    "facts.triangles: must be from 0 to 100000",
  ]);
});

/** Triangle paper, its rows at the heights given, a line of it one segment or a stretch after a stretch. */
function paper(heights: number[], stretches = false): Obj {
  const n = heights.length - 1;
  const name = (r: number, k: number) => `${"ABCDEFG"[r]}${k}`;
  const points = heights.flatMap((y, r) =>
    Array.from({ length: r + 1 }, (_, k) => pt(name(r, k), 1.5 * (n - r) + 3 * k, y)),
  );
  const lines: string[][] = [];
  for (let r = 1; r <= n; r++) lines.push(Array.from({ length: r + 1 }, (_, k) => name(r, k)));
  for (let k = 0; k < n; k++) {
    const along = Array.from({ length: n - k + 1 }, (_, i) => i);
    lines.push(along.map((i) => name(k + i, k)));
    lines.push(along.map((i) => name(k + i, i)));
  }
  const segments = lines.flatMap((line) =>
    stretches ? line.slice(1).map((p, i) => [line[i], p]) : [[line[0], line[line.length - 1]]],
  );
  return { kind: "countfig", points, segments };
}

test("points rounded off their line are refused, whatever the shapes along it would come to", () => {
  const side3 = [0, 2.6, 5.2, 7.8];
  const triangles = (scene: Obj) => countShapes(scene as unknown as CountfigScene).triangles;
  assert.deepEqual(refuse(paper(side3)), []);
  assert.equal(triangles(paper(side3)), 13);
  const off = paper([0, 2.6, 5.2, 7.79]);
  assert.equal(triangles(off), 11);
  assert.deepEqual(
    refuse(off).map((p) => p.split(",")[0]),
    [
      "points[3].at: C0 is rounded off the straight line from A0 to D0",
      "points[5].at: C2 is rounded off the straight line from A0 to D3",
    ],
  );
  assert.match(refuse(off)[0]!, /would be counted wrongly; give the points of a line places/);
  // Whatever two decimals make of the rows of a paper, it is counted right or refused.
  const right: Record<number, number> = { 2: 5, 3: 13, 4: 27 };
  const seen = { kept: 0, refused: 0 };
  for (const n of [2, 3, 4])
    for (const stretches of [false, true])
      for (let step = 2.5; step < 2.7; step += 0.0037) {
        const rows = Array.from({ length: n + 1 }, (_, r) => Number((step * r).toFixed(2)));
        const scene = paper(rows, stretches);
        const problems = refuse(scene);
        if (problems.length === 0) {
          assert.equal(triangles(scene), right[n], JSON.stringify([rows, stretches]));
          seen.kept++;
        } else {
          assert.ok(problems.every((p) => p.includes("is rounded off the straight line")));
          seen.refused++;
        }
      }
  assert.ok(seen.kept > 200 && seen.refused > 30, JSON.stringify(seen));
});

test("a letter with no room beside its point is refused", () => {
  // Eight lines leave the middle point in every direction: a letter has no gap to stand in.
  const star = {
    kind: "countfig",
    letters: true,
    points: [
      pt("O", 1, 1),
      pt("A", 0, 0),
      pt("B", 1, 0),
      pt("C", 2, 0),
      pt("D", 2, 1),
      pt("E", 2, 2),
      pt("F", 1, 2),
      pt("G", 0, 2),
      pt("H", 0, 1),
    ],
    segments: ["A", "B", "C", "D", "E", "F", "G", "H"].map((p) => ["O", p]),
  };
  assert.ok(
    refuse(star).includes(
      "points[0].name: no room for the letter O beside its point; move the lines near it apart, or leave the letters out",
    ),
  );
  assert.deepEqual(refuse({ ...star, letters: false }), []);
});

test("the words of a figure in Russian give its points, its lines, its lone dots and its shading", () => {
  const ru = new Tongue("ru");
  assert.equal(
    countfig.describe(
      {
        kind: "countfig",
        points: [
          { name: "A", at: [0, 0] },
          { name: "B", at: [4, 0] },
          { name: "C", at: [8, 0] },
          { name: "D", at: [4, 4] },
          { name: "E", at: [8, 8] },
        ],
        segments: [
          ["A", "C"],
          ["A", "D"],
          ["B", "D"],
          ["C", "D"],
        ],
        letters: true,
        dots: true,
        highlight: { corners: ["A", "B", "D"], color: "blue" },
      },
      ru,
    ),
    "Фигура из 5 точек, соединённых прямыми линиями; каждая точка подписана буквой и отмечена кружком. Точки с координатами (x, y), x вправо, y вниз: A (0, 0), B (4, 0), C (8, 0), D (4, 4), E (8, 8). Прямые линии: от A через B до C; от A до D; от B до D; от D до C. Точка E не лежит ни на одной линии. Фигура с вершинами A, B и D закрашена в синий цвет.",
  );
  assert.equal(
    countfig.describe(
      {
        kind: "countfig",
        points: [
          { name: "A", at: [0, 0] },
          { name: "B", at: [4, 0] },
          { name: "E", at: [8, 8] },
          { name: "F", at: [0, 8] },
        ],
        segments: [["A", "B"]],
      },
      ru,
    ),
    "Фигура из 4 точек, соединённых прямыми линиями. На картинке букв нет; здесь буквы только помогают различать точки. Точки с координатами (x, y), x вправо, y вниз: A (0, 0), B (4, 0), E (8, 8), F (0, 8). Прямые линии: от A до B. Точки E и F не лежат ни на одной линии.",
  );
});

test("every example of a figure has its words in Russian, its letters drawn as they are", () => {
  for (const [i, scene] of examples("countfig").entries()) {
    const ru = render(scene, noto, { lang: "ru" });
    assert.deepEqual(latin(ru.alt), [], `example ${i + 1}`);
    assert.deepEqual(
      drawnWords(ru.svg),
      drawnWords(render(scene, noto).svg),
      `example ${i + 1}: the letters of points are no words`,
    );
  }
});
