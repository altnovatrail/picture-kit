import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { type Board, dartOutline, radiusOf, roundOf, sumOf, target } from "../src/kinds/target.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import "./core.test.ts";
import { drawnWords, examples, latin } from "./uses.ts";

function problems(scene: Obj): string[] {
  const out: string[] = [];
  target.check(scene, out);
  return out;
}

function draw(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(problems(scene), []);
  const pen = new Pen();
  const size = target.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

function parts(svg: string, name: string): number {
  return svg.split(`class="${name}"`).length - 1;
}

function asks(svg: string): number {
  return svg.split('stroke-dasharray="5 4"').length - 1;
}

/** written counts how many times a picture writes a text. */
function written(svg: string, words: string): number {
  return svg.split(`>${words}</text>`).length - 1;
}

type P = { x: number; y: number };

/** tips reads where each dart's tip is, in the order of the hits, from the centre of its board. */
function tips(svg: string): P[] {
  return [
    ...svg.matchAll(
      /<g class="dart">.*?<circle cx="([\d.-]+)" cy="([\d.-]+)" r="[\d.]+" fill="#1d2433" stroke="#ffffff" stroke-width="1"\/><\/g>/g,
    ),
  ].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }));
}

/** scores reads the middle of each score written on a board. */
function scores(svg: string): (P & { size: number })[] {
  return [
    ...svg.matchAll(/<text x="([\d.-]+)" y="([\d.-]+)" font-size="(\d+)"[^>]*>\d+<\/text>/g),
  ].map((m) => ({ x: Number(m[1]), y: Number(m[2]) - 0.36 * Number(m[3]), size: Number(m[3]) }));
}

/** apart is how far a point is from a dart, its tip to the end of its flights, leaning up and right. */
function apart(p: P, tip: P): number {
  const lean = { x: Math.sin((40 * Math.PI) / 180), y: -Math.cos((40 * Math.PI) / 180) };
  const t = Math.max(0, Math.min(40, (p.x - tip.x) * lean.x + (p.y - tip.y) * lean.y));
  return Math.hypot(p.x - tip.x - t * lean.x, p.y - tip.y - t * lean.y);
}

const one = (board: Board): Obj => ({ kind: "target", targets: [board] });

test("rings are drawn from the centre out, each dart well inside the ring it hit, none over a score", () => {
  const scene = one({ rings: [10, 5, 2], hits: [1, 2, 3, 3] });
  const { svg, width } = draw(scene);
  assert.ok(width <= 640);
  assert.equal(parts(svg, "ring"), 3);
  assert.equal(parts(svg, "dart"), 4);
  for (const s of ["10", "5", "2"]) assert.equal(written(svg, s), 1, s);
  const band = 150 / 3;
  const found = tips(svg);
  assert.equal(found.length, 4);
  for (const [i, ring] of [1, 2, 3, 3].entries()) {
    const r = Math.hypot(found[i]!.x, found[i]!.y);
    assert.ok(
      r >= (ring - 1) * band + (ring === 1 ? 0 : 4) && r <= ring * band - 4,
      `dart ${i + 1}: ${r}`,
    );
  }
  for (const [i, a] of found.entries())
    for (const b of found.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 9);
  for (const s of scores(svg)) for (const tip of found) assert.ok(apart(s, tip) >= s.size / 2 + 4);
  assert.equal(
    target.describe(scene),
    "A target of 3 rings; from the centre out: a yellow centre worth 10, a red ring worth 5 and a blue ring worth 2. 4 green darts have hit it: 1 in the yellow centre (10), 1 in the red ring (5) and 2 in the blue ring (2).",
  );
});

test("a board of parts with a bull's-eye puts each dart in its part, clockwise from the top", () => {
  const scene = one({
    zones: [1, 2, 3, 4, 5, 6],
    bull: 10,
    hits: ["bull", 2, 5, 5],
    color: "blue",
  });
  const { svg } = draw(scene);
  assert.equal(parts(svg, "zone"), 6);
  assert.equal(parts(svg, "bull"), 1);
  assert.equal(parts(svg, "dart"), 4);
  for (const s of ["1", "2", "3", "4", "5", "6", "10"]) assert.equal(written(svg, s), 1, s);
  const bullR = 150 * 0.28;
  const found = tips(svg);
  assert.ok(Math.hypot(found[0]!.x, found[0]!.y) <= bullR - 4);
  for (const [i, zone] of [2, 5, 5].entries()) {
    const p = found[i + 1]!;
    const r = Math.hypot(p.x, p.y);
    const a = ((((Math.atan2(p.y, p.x) * 180) / Math.PI + 90) % 360) + 360) % 360;
    assert.ok(r >= bullR + 4 && r <= 150 - 4, `dart ${i + 2}: ${r}`);
    assert.ok(a > (zone - 1) * 60 && a < zone * 60, `dart ${i + 2}: ${a} degrees`);
  }
  for (const s of scores(svg)) for (const tip of found) assert.ok(apart(s, tip) >= s.size / 2 + 4);
  assert.equal(
    target.describe(scene),
    "A round target cut into 6 equal parts; clockwise from the top: a red part worth 1, a blue part worth 2, a green part worth 3, an orange part worth 4, a purple part worth 5 and a pink part worth 6. In the middle, a yellow circle worth 10. 4 blue darts have hit it: 1 in the middle circle (10), 1 in the blue part (2) and 2 in the purple part (5).",
  );
});

test("a ring toss board counts the hoops on each peg, and an asked score shows a question mark", () => {
  const scene = one({
    pegs: [{ score: 5, hoops: 2 }, { score: 3 }, { ask: true, hoops: 1 }],
    total: "ask",
    label: "Tom",
  });
  const { svg } = draw(scene);
  assert.equal(parts(svg, "peg"), 3);
  assert.equal(parts(svg, "hoop"), 3);
  assert.equal(asks(svg), 2);
  assert.equal(written(svg, "Tom"), 1);
  assert.equal(written(svg, "5"), 1);
  assert.equal(written(svg, "3"), 1);
  assert.equal(
    target.describe(scene),
    '"Tom": A ring toss board with 3 pegs in a row, worth from the left 5, 3 and ?. 3 red hoops are on the pegs: 2 on the 1st peg (5) and 1 on the 3rd peg (?); the other pegs have none. Under it, a question mark for its score.',
  );
});

test("boards stand side by side with their names and scores, and the words never give the score asked", () => {
  const scene: Obj = {
    kind: "target",
    targets: [
      { rings: [10, 5, 2], hits: [1, 3], label: "Ann", total: 12 },
      { rings: [10, 5, 2], hits: [2, 2], label: "Ben", total: 10 },
      { rings: [10, 5, 2], hits: [1, 1], label: "Kim", total: "ask" },
    ],
  };
  const { svg, width } = draw(scene);
  assert.ok(width <= 640, `${width}`);
  assert.equal(parts(svg, "ring"), 9);
  assert.equal(parts(svg, "dart"), 6);
  assert.equal(parts(svg, "total"), 2);
  assert.equal(asks(svg), 1);
  for (const name of ["Ann", "Ben", "Kim"]) assert.equal(written(svg, name), 1, name);
  const words = target.describe(scene);
  assert.equal(
    words,
    '3 boards side by side. Board 1, "Ann": a target of 3 rings; from the centre out: a yellow centre worth 10, a red ring worth 5 and a blue ring worth 2. 2 green darts have hit it: 1 in the yellow centre (10) and 1 in the blue ring (2). Under it, the score 12. Board 2, "Ben": a target of 3 rings; from the centre out: a yellow centre worth 10, a red ring worth 5 and a blue ring worth 2. 2 green darts have hit it: 2 in the red ring (5). Under it, the score 10. Board 3, "Kim": a target of 3 rings; from the centre out: a yellow centre worth 10, a red ring worth 5 and a blue ring worth 2. 2 green darts have hit it: 2 in the yellow centre (10). Under it, a question mark for its score.',
  );
  assert.doesNotMatch(words, /\b20\b/);
});

test("four boards stand in two rows of two, six pegs each, within 640 pixels", () => {
  const board = (i: number): Board => ({
    pegs: Array.from({ length: 6 }, (_, j) => ({ score: j + 1, hoops: (i + j) % 3 })),
    label: `P${i + 1}`,
  });
  const scene: Obj = { kind: "target", targets: [0, 1, 2, 3].map(board) };
  const { svg, width, height } = draw(scene);
  assert.ok(width <= 640, `${width}`);
  assert.ok(height > 1.8 * draw(one(board(0))).height);
  assert.equal(parts(svg, "peg"), 24);
  assert.equal(parts(svg, "hoop"), 24);
  assert.match(
    target.describe(scene),
    /^4 boards in two rows of two\. Board 1, "P1": a ring toss board/,
  );
});

test("sumOf adds what the darts or the hoops score, unless a score they need is asked", () => {
  assert.equal(sumOf({ rings: [10, 5, 2], hits: [1, 2, 3, 3] }), 19);
  assert.equal(sumOf({ zones: [1, 2, 3, 4, 5, 6], bull: 10, hits: ["bull", 2, 5, 5] }), 22);
  assert.equal(sumOf({ rings: [{ ask: true }, 5, 2], hits: [3] }), 2);
  assert.equal(sumOf({ rings: [{ ask: true }, 5, 2], hits: [1, 3] }), undefined);
  assert.equal(sumOf({ pegs: [{ score: 5, hoops: 2 }, { ask: true }] }), 10);
  assert.equal(
    sumOf({
      pegs: [
        { score: 5, hoops: 2 },
        { ask: true, hoops: 1 },
      ],
    }),
    undefined,
  );
  assert.deepEqual(problems(one({ rings: [10, 5, 2], hits: [1, 3], total: 13 })), [
    "targets[0].total: the darts score 12, not 13",
  ]);
  assert.deepEqual(
    problems(
      one({
        pegs: [
          { score: 5, hoops: 2 },
          { score: 3, hoops: 1 },
        ],
        total: 12,
      }),
    ),
    ["targets[0].total: the hoops score 13, not 12"],
  );
  assert.deepEqual(problems(one({ rings: [{ ask: true }, 5, 2], hits: [1, 3], total: 13 })), []);
});

test("darts that do not fit are refused, and as many as the refusal names do fit", () => {
  // A board stands alone, or with boards of no darts beside it, which make it smaller.
  const boards: [Board, number | "bull", string, number][] = [
    [{ rings: [10, 5, 2], hits: Array(12).fill(1) }, 1, "ring 1", 3],
    [{ rings: [10, 5, 2, 1, 0, 0], hits: [3, 1, 1, 1, 6] }, 1, "ring 1", 1],
    [{ zones: [1, 2, 3, 4, 5, 6, 7, 8], hits: [2, ...Array(11).fill(1)] }, 1, "zone 1", 2],
    [{ zones: [1, 2, 3, 4], bull: 5, hits: Array(12).fill("bull") }, "bull", "the bull's-eye", 1],
  ];
  const with_ = (board: Board, t: number): Obj => ({
    kind: "target",
    targets: [board, ...Array(t - 1).fill({ rings: [1, 2] })],
  });
  const refusal =
    /^targets\[0\]\.hits: (\d+) darts do not fit in (.+); (?:at most (\d+) fit|only (1) fits) there at this size$/;
  for (const [board, region, where, t] of boards) {
    const found = problems(with_(board, t));
    assert.equal(found.length, 1, JSON.stringify(found));
    const m = refusal.exec(found[0]!);
    assert.ok(m, found[0]);
    assert.equal(m[2], where);
    const most = Number(m[3] ?? m[4]);
    const others = board.hits!.filter((h) => h !== region);
    const hits = (k: number) => [...others, ...Array(k).fill(region)];
    assert.deepEqual(problems(with_({ ...board, hits: hits(most) }, t)), [], `${where}: ${most}`);
    assert.equal(
      problems(with_({ ...board, hits: hits(most + 1) }, t)).length,
      1,
      `${where}: ${most + 1}`,
    );
  }
});

test("each limit refuses with its path", () => {
  const rings = { rings: [10, 5, 2] };
  const cases: [Obj, string][] = [
    [{ kind: "target" }, "targets: must be a list"],
    [{ kind: "target", targets: [] }, "targets: must hold at least 1"],
    [{ kind: "target", targets: Array(5).fill(rings) }, "targets: must hold at most 4"],
    [{ kind: "target", targets: [rings], size: 2 }, "scene.size: not a member of this kind"],
    [one(5 as never), "targets[0]: must be a board: rings, zones or pegs"],
    [one({}), "targets[0]: has exactly one of rings, zones and pegs"],
    [
      one({ rings: [5, 3], zones: [1, 2] }),
      "targets[0]: has exactly one of rings, zones and pegs, not rings and zones",
    ],
    [one({ ...rings, arrows: 3 } as never), "targets[0].arrows: not a member of this kind"],
    [one({ rings: [5] }), "targets[0].rings: must hold at least 2"],
    [one({ rings: [7, 6, 5, 4, 3, 2, 1] }), "targets[0].rings: must hold at most 6"],
    [
      { kind: "target", targets: [{ rings: [5, 4, 3, 2, 1] }, rings, rings] },
      "targets[0].rings: 5 rings are too thin when 3 boards stand together; at most 4",
    ],
    [one({ rings: [10, 10001] }), "targets[0].rings[1]: must be from 0 to 10000"],
    [one({ rings: [10, 2.5] }), "targets[0].rings[1]: must be a whole number"],
    [
      one({ rings: ["ten", 5] as never }),
      'targets[0].rings[0]: must be a score, a whole number, or {"score", "color"}, or {"ask": true}',
    ],
    [
      one({ rings: [{ score: 3, ask: false as never }, 5] }),
      "targets[0].rings[0].ask: must be true, or left out",
    ],
    [
      one({ rings: [{ score: 3, ask: true }, 5] }),
      "targets[0].rings[0].score: an asked score shows none; leave it out",
    ],
    [
      one({ rings: [{ score: 3, color: "teal" as never }, 5] }),
      "targets[0].rings[0].color: must be a colour",
    ],
    [
      one({ rings: [{ score: 3, size: 2 } as never, 5] }),
      "targets[0].rings[0].size: not a member of this kind",
    ],
    [one({ zones: [5] }), "targets[0].zones: must hold at least 2"],
    [one({ zones: [1, 2, 3, 4, 5, 6, 7, 8, 9] }), "targets[0].zones: must hold at most 8"],
    [one({ ...rings, bull: 10 }), "targets[0].bull: only a board of zones has a bull's-eye"],
    [one({ zones: [1, 2], bull: -1 }), "targets[0].bull: must be from 0 to 10000"],
    [one({ ...rings, hits: [] }), "targets[0].hits: must hold at least 1"],
    [one({ ...rings, hits: Array(13).fill(3) }), "targets[0].hits: must hold at most 12"],
    [one({ ...rings, hits: [4] }), "targets[0].hits[0]: must be from 1 to 3"],
    [one({ zones: [1, 2, 3], hits: ["bull"] }), "targets[0].hits[0]: the board has no bull's-eye"],
    [one({ pegs: [{ score: 1 }] }), "targets[0].pegs: must hold at least 2"],
    [one({ pegs: Array(7).fill({ score: 1 }) }), "targets[0].pegs: must hold at most 6"],
    [
      { kind: "target", targets: [{ pegs: Array(4).fill({ score: 1 }) }, rings, rings] },
      "targets[0].pegs: 4 pegs do not fit when 3 boards stand together; at most 3",
    ],
    [
      one({ pegs: [4, { score: 1 }] as never }),
      "targets[0].pegs[0]: must be a peg: a score, and the hoops on it",
    ],
    [
      one({ pegs: [{ hoops: 1 }, { score: 1 }] }),
      "targets[0].pegs[0].score: must be a whole number",
    ],
    [
      one({ pegs: [{ score: 1, hoops: 5 }, { score: 1 }] }),
      "targets[0].pegs[0].hoops: must be from 0 to 4",
    ],
    [
      one({ pegs: [{ ask: true, score: 2 }, { score: 1 }] }),
      "targets[0].pegs[0].score: an asked score shows none; leave it out",
    ],
    [
      one({ pegs: [{ score: 1, color: "red" } as never, { score: 1 }] }),
      "targets[0].pegs[0].color: not a member of this kind",
    ],
    [
      one({ pegs: [{ score: 1 }, { score: 2 }], hits: [1] }),
      "targets[0].hits: a ring toss board counts hoops on its pegs, not hits",
    ],
    [one({ ...rings, color: "teal" as never }), "targets[0].color: must be a colour"],
    [one({ ...rings, label: "Alexandra" }), "targets[0].label: at most 8 characters"],
    [one({ ...rings, total: 100000 }), "targets[0].total: must be from 0 to 99999"],
    [one({ ...rings, total: "seven" as never }), "targets[0].total: must be a whole number"],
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
      readFileSync(resolve(import.meta.dirname, `../examples/${folder}/target.json`), "utf8"),
    ) as Obj[];
  const scenes = read("scenes");
  const grades = read("grades");
  assert.ok(scenes.length >= 11);
  assert.equal(grades.length, scenes.length);
  for (const [i, scene] of scenes.entries()) {
    const { svg, width } = draw(scene);
    assert.ok(width <= 640, `example ${i + 1}: ${width} wide`);
    assert.equal(svg, draw(structuredClone(scene)).svg, `example ${i + 1}`);
    assert.ok(target.describe(scene).length > 40);
    const g = grades[i]!;
    assert.ok(Number.isInteger(g.grade) && (g.grade as number) >= 1 && (g.grade as number) <= 6);
    assert.ok(String(g.why).split(" ").length <= 12, `grade ${i + 1}: why too long`);
  }
});

/** distance is how far a point lies from a segment. */
function distance(p: { x: number; y: number }, a: typeof p, b: typeof p): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

test("every dart lies whole inside the ring or part it scores, none past the board's edge", () => {
  const stress: Board[] = [
    { rings: [10, 5, 2, 1], hits: [1, 1, 2, 2, 3, 3, 4, 4, 4, 4] },
    { rings: [10, 5], hits: [1, 1, 1, 2, 2, 2, 2, 2] },
    { zones: [1, 2, 3, 4, 5, 6, 7, 8], bull: 9, hits: [1, 2, 3, 4, 5, 6, 7, 8, "bull", "bull"] },
    { zones: [1, 2], hits: [1, 1, 2, 2] },
  ];
  const gallery = examples("target");
  const scenes = [
    ...gallery,
    ...[1, 2, 3, 4].flatMap((t) =>
      stress.map((b) => ({ kind: "target", targets: Array(t).fill(b) })),
    ),
  ] as { targets: Board[] }[];
  let darts = 0;
  for (const [n, scene] of scenes.entries()) {
    const R = radiusOf(scene.targets.length);
    for (const board of scene.targets) {
      if (!board.hits) continue;
      const round = roundOf(board, R);
      // Darts that cannot all lie inside their rings are refused, never drawn across a line.
      if (round.short !== undefined) {
        assert.ok(
          n >= gallery.length && problems(scene as unknown as Obj).length > 0,
          `scene ${n + 1}`,
        );
        continue;
      }
      round.darts.forEach((dart, i) => {
        const hit = board.hits![i]!;
        const out = dartOutline(dart);
        const at = `scene ${n + 1}, dart ${i + 1} in ${hit}`;
        let r0: number;
        let r1: number;
        if (board.rings) {
          const band = R / board.rings.length;
          r0 = ((hit as number) - 1) * band;
          r1 = (hit as number) * band;
        } else {
          const bullR = board.bull === undefined ? 0 : R * 0.28;
          [r0, r1] = hit === "bull" ? [0, bullR] : [bullR, R];
          if (hit !== "bull") {
            const span = (2 * Math.PI) / board.zones!.length;
            const from = -Math.PI / 2 + ((hit as number) - 1) * span;
            for (const p of out) {
              const a =
                (((Math.atan2(p.y, p.x) - from) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
              assert.ok(a > 0 && a < span, `${at}: within its part`);
            }
          }
        }
        for (const p of out)
          assert.ok(Math.hypot(p.x, p.y) < r1 - 1, `${at}: inside the outer line`);
        if (r0 > 0)
          out.forEach((p, j) => {
            const q = out[(j + 1) % out.length]!;
            assert.ok(distance({ x: 0, y: 0 }, p, q) > r0 + 1, `${at}: clear of the inner line`);
          });
        darts++;
      });
    }
  }
  assert.ok(darts > 150);
});

const ru = new Tongue("ru");

test("the words of a round target in Russian say its rings or parts, its darts and its score", () => {
  assert.equal(
    target.describe(
      {
        kind: "target",
        targets: [{ rings: [4, { ask: true }, 1], hits: [1, 3, 3], label: "Ann", total: 6 }],
      },
      ru,
    ),
    "«Энн»: Мишень из 3 колец; от центра наружу: жёлтый центр — 4 очка, красное кольцо — «?» и синее кольцо — 1 очко. В мишень попали 3 зелёных дротика: 1 — в жёлтый центр (4) и 2 — в синее кольцо (1). Внизу счёт: 6.",
  );
  assert.equal(
    target.describe(
      {
        kind: "target",
        targets: [
          {
            zones: [2, 4, { score: 6, color: "white" }],
            bull: 10,
            hits: ["bull"],
            color: "blue",
            total: "ask",
          },
        ],
      },
      ru,
    ),
    "Круглая мишень, разделённая на 3 равные части; по часовой стрелке от верха: красная часть — 2 очка, синяя часть — 4 очка и белая часть — 6 очков. В середине жёлтый круг — 10 очков. В мишень попал 1 синий дротик: 1 — в средний круг (10). Внизу знак вопроса вместо счёта.",
  );
});

test("the words of boards in Russian name each board, a ring toss's pegs and hoops", () => {
  assert.equal(
    target.describe(
      {
        kind: "target",
        targets: [
          { rings: [3, 1], hits: [2], label: "Tom" },
          { zones: [1, 2, 3, 4, 5], hits: [5] },
          { rings: [3, 1] },
          { rings: [3, 1] },
        ],
      },
      ru,
    ),
    "4 мишени в два ряда по две. Мишень 1, «Том»: 2 кольца; от центра наружу: жёлтый центр — 3 очка и красное кольцо — 1 очко. В мишень попал 1 зелёный дротик: 1 — в красное кольцо (1). Мишень 2: 5 равных частей; по часовой стрелке от верха: красная часть — 1 очко, синяя часть — 2 очка, зелёная часть — 3 очка, оранжевая часть — 4 очка и фиолетовая часть — 5 очков. В мишень попал 1 зелёный дротик: 1 — в фиолетовую часть (5). Мишень 3: 2 кольца; от центра наружу: жёлтый центр — 3 очка и красное кольцо — 1 очко. Мишень 4: 2 кольца; от центра наружу: жёлтый центр — 3 очка и красное кольцо — 1 очко.",
  );
  assert.equal(
    target.describe(
      {
        kind: "target",
        targets: [
          { pegs: [{ score: 1 }, { score: 2, hoops: 1 }, { ask: true, hoops: 1 }], label: "A" },
          { pegs: [{ score: 1 }, { score: 2 }] },
          { rings: [2, 1] },
          { rings: [2, 1] },
        ],
      },
      ru,
    ),
    "4 поля в два ряда по два. Поле 1, «A»: кольцеброс: 3 колышка в ряд, очки слева направо: 1, 2 и ?. На колышках 2 красных кольца: 1 — на втором колышке (2) и 1 — на третьем колышке (?); на остальных колышках колец нет. Поле 2: кольцеброс: 2 колышка в ряд, очки слева направо: 1 и 2. На колышках нет колец. Поле 3: мишень из 2 колец; от центра наружу: жёлтый центр — 2 очка и красное кольцо — 1 очко. Поле 4: мишень из 2 колец; от центра наружу: жёлтый центр — 2 очка и красное кольцо — 1 очко.",
  );
  assert.match(
    target.describe(
      {
        kind: "target",
        targets: [
          {
            pegs: [
              { score: 1, hoops: 1 },
              { score: 2, hoops: 1 },
            ],
          },
          { rings: [2, 1] },
        ],
      },
      ru,
    ),
    /^2 поля рядом\. .*На колышках 2 красных кольца: 1 — на первом колышке \(1\) и 1 — на втором колышке \(2\)\./,
  );
});

test("every example of targets has its words in Russian, in the picture and in its text", () => {
  const texts = { Cora: "Кора", Cat: "Кэт" };
  for (const [i, scene] of examples("target").entries()) {
    const said = render(scene, noto, { lang: "ru", texts });
    assert.deepEqual(latin(said.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(said.svg).join(" ")), [], `example ${i + 1}`);
  }
  const named = render(examples("target")[2], noto, { lang: "ru" }).svg;
  assert.ok(drawnWords(named).includes("Энн") && drawnWords(named).includes("Бен"));
});
