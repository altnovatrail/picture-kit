import assert from "node:assert/strict";
import { test } from "node:test";
import { build, clip, cornerPlane, countsOf, rat } from "../src/kinds/sections-parts.ts";
import type { SolidsScene } from "../src/kinds/solids.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { unread } from "../src/solve/proof.ts";
import { solidsSolver } from "../src/solve/solids.ts";
import { examples, pictures, turns } from "./uses.ts";

const gallery = examples("solids") as SolidsScene[];
const refused = (scene: unknown, question: unknown, choices?: unknown[], givens?: unknown) => {
  try {
    prove("solids", scene, question, givens, choices && pictures(choices));
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail(`${JSON.stringify(question)} was not refused`);
};
const answer = (scene: unknown, question: unknown, choices?: unknown[]) => {
  const proof = prove("solids", scene, question, undefined, choices && pictures(choices));
  return proof.proved ? proof.answer : proof;
};
const solids = (list: unknown[], more: object = {}) => ({ kind: "solids", solids: list, ...more });
const top = (list: unknown[]) => solids(list, { viewsOnly: true, views: [{ from: "top" }] });
const towers = [
  solids([
    { shape: "cube", size: 3, color: "red" },
    { shape: "cylinder", size: [2, 3], color: "blue", on: 1 },
  ]),
  solids([
    { shape: "cube", size: 3 },
    { shape: "cone", size: [2, 3], on: 1 },
  ]),
  solids([
    { shape: "cube", size: 3 },
    { shape: "cube", size: 2, on: 1 },
  ]),
];
const tops = [
  top([
    { shape: "cube", size: 3 },
    { shape: "cube", size: 2, on: 1 },
  ]),
  top([
    { shape: "cube", size: 3, color: "red" },
    { shape: "cylinder", size: [2, 3], on: 1 },
  ]),
  top([
    { shape: "cube", size: 3 },
    { shape: "cone", size: [3, 3], on: 1 },
  ]),
];
const asked = solids(
  [
    { shape: "cube", size: 3 },
    { shape: "cylinder", size: [2, 3], on: 1 },
  ],
  { views: [{ from: "top", ask: true }] },
);

test("the topic's solids prove their keys under every order of the options", () => {
  const tasks = [
    {
      scene: gallery[13],
      question: { ask: "which-solid", from: "front" },
      options: ["A", "B", "C", "D"].map((text) => ({ text })),
    },
    {
      scene: gallery[11],
      question: { ask: "flat-faces" },
      options: [5, 4, 6, 8].map((number) => ({ number })),
    },
    { scene: gallery[12], question: { ask: "which-tower" }, ...pictures(towers) },
    { scene: asked, question: { ask: "which-view" }, ...pictures([tops[1], tops[0], tops[2]]) },
  ];
  for (const t of tasks)
    for (const turned of turns({ solver: "solids", ...t, key: 0 }))
      assert.deepEqual(checkTask(turned), []);
  const proof = prove("solids", gallery[13], { ask: "which-solid", from: "front" });
  assert.deepEqual(unread(solidsSolver.facts(gallery[13]!), proof.reads), []);
});

test("the solids answer by their outlines, their views and their faces", () => {
  assert.deepEqual(answer(gallery[13], { ask: "which-solid", from: "front", view: 0 }), {
    text: "A",
  });
  assert.deepEqual(answer(gallery[12], { ask: "which-tower" }, towers), { letter: "A" });
  assert.deepEqual(answer(asked, { ask: "which-view" }, tops), { letter: "B" });
  const labelled = solids([
    { shape: "prism", sides: 5, label: "A" },
    { shape: "cone", label: "B" },
  ]);
  const a = prove("solids", labelled, { ask: "flat-faces", of: "A" });
  assert.deepEqual(a.proved && a.answer, { number: 7 });
  assert.deepEqual(unread(solidsSolver.facts(labelled as SolidsScene), a.reads), ["solids[1]"]);
  assert.deepEqual(answer(labelled, { ask: "flat-faces", of: 1 }), { number: 1 });
  const all = solids([
    { shape: "prism" },
    { shape: "cylinder" },
    { shape: "sphere" },
    { shape: "cuboid" },
  ]);
  assert.deepEqual(answer(all, { ask: "flat-faces" }), { number: 13 });
});

test("a scene the question does not fit, or options that do not tell, are refused", () => {
  assert.deepEqual(refused(gallery[13], { ask: "which-solid", from: "top" }), [
    "views[0].shape: no solid shows it from the top; one solid does",
  ]);
  const twins = solids(
    [
      { shape: "cube", label: "A" },
      { shape: "cube", size: 2, label: "B" },
    ],
    { views: [{ shape: "square", label: "P" }] },
  );
  assert.deepEqual(refused(twins, { ask: "which-solid", from: "front" }), [
    "views[0].shape: solids A and B all show it from the front; one solid does",
  ]);
  assert.deepEqual(refused(twins, { ask: "which-solid", from: "front", view: "Q" }), [
    "question.view: none of views is labelled Q",
  ]);
  assert.deepEqual(refused(twins, { ask: "which-solid", from: "under" }), [
    "question.from: must be one of front, back, left, right, top",
  ]);
  assert.deepEqual(
    refused(solids([{ shape: "cube", label: "A" }], { views: [{ from: "front" }] }), {
      ask: "which-solid",
      from: "front",
    }),
    [
      "views: which-solid reads one panel, an outline by name",
      "solids: which-solid chooses among two solids or more",
    ],
  );
  assert.deepEqual(
    refused(
      solids(
        [
          { shape: "cube", label: "A" },
          { shape: "cube", size: 2, on: 1 },
          { shape: "cuboid", label: "A" },
        ],
        { views: [{ shape: "square" }] },
      ),
      { ask: "which-solid", from: "front" },
    ),
    [
      "solids[1].on: which-solid reads solids that stand alone on the table",
      "solids[1].label: which-solid names a solid by its label; give it one",
      "solids: two solids share a label",
    ],
  );
  assert.deepEqual(refused(asked, { ask: "which-view" }, [tops[1], tops[1]]), [
    "choices[1]: looks the same as choices[0]",
  ]);
  assert.deepEqual(
    refused(asked, { ask: "which-view" }, [
      tops[1],
      solids([{ shape: "cube" }], { views: [{ from: "front" }], viewsOnly: true }),
      solids([{ shape: "cube" }]),
    ]),
    [
      "choices[1]: a picture option draws one panel from the top alone, with viewsOnly",
      "choices[2]: a picture option draws one panel from the top alone, with viewsOnly",
    ],
  );
  assert.deepEqual(refused(tops[0], { ask: "which-view" }, tops), [
    "views: which-view reads one panel, asked from a side, {from, ask: true}",
    "viewsOnly: which-view reads the solids, and the scene draws them",
  ]);
  assert.deepEqual(refused(gallery[12], { ask: "which-tower" }, [towers[0], towers[0]]), [
    "choices[1]: looks the same as choices[0]",
  ]);
  assert.deepEqual(
    refused(gallery[12], { ask: "which-tower" }, [
      towers[0],
      solids([{ shape: "cube" }], { views: [{ from: "top" }] }),
    ]),
    ["choices[1].views: a picture option has no panels"],
  );
  assert.deepEqual(
    refused(
      solids([{ shape: "cube" }], {
        views: [{ from: "left" }, { from: "top", ask: true }, { from: "front" }],
      }),
      { ask: "which-tower" },
      towers,
    ),
    [
      "viewsOnly: which-tower reads a scene drawn by its panels alone",
      "views: which-tower reads one or two panels",
      "views[0]: which-tower reads a view from the front, the back or the top",
      "views[1]: which-tower reads a view from the front, the back or the top",
    ],
  );
  assert.deepEqual(
    refused(solids([{ shape: "prism" }], { views: [{ from: "front" }] }), { ask: "flat-faces" }),
    ["views: flat-faces reads the solids alone; leave the panels out"],
  );
  assert.deepEqual(refused(solids([{ shape: "prism" }]), { ask: "flat-faces", of: "Z" }), [
    "question.of: none of solids is labelled Z",
  ]);
  assert.deepEqual(refused(gallery[11], { ask: "flat-faces" }, undefined, { x: 1 }), [
    "givens.x: not a member of the givens of this solver, which takes none",
  ]);
  assert.deepEqual(refused(undefined, { ask: "flat-faces" }), [
    "scene: flat-faces reads a scene of solids, and the task has none",
  ]);
  assert.equal(solidsSolver.solve(undefined, { ask: "flat-faces" }, {}).proved, false);
});

test("from-faces counts edges, corners and the faces left out of a solid told by its faces", () => {
  const ask = (want: string, givens: object) => {
    const proof = prove("solids", undefined, { ask: "from-faces", want }, givens);
    return proof.proved ? proof.answer : proof;
  };
  const twenty = { faces: [{ sides: 3, count: 20 }] };
  assert.deepEqual(ask("edges", twenty), { number: 30 });
  assert.deepEqual(ask("edges", { ...twenty, meet: 5 }), { number: 30 });
  assert.deepEqual(ask("corners", { ...twenty, meet: 5 }), { number: 12 });
  assert.deepEqual(ask("faces", { faces: [{ sides: 5, count: 12 }, { sides: 3 }], edges: 60 }), {
    number: 20,
  });
  assert.deepEqual(
    ask("faces", { faces: [{ sides: 4, count: 6 }, { sides: 6 }], meet: 3, corners: 24 }),
    { number: 8 },
  );
  assert.deepEqual(
    ask("edges", {
      faces: [
        { sides: 8, count: 6 },
        { sides: 3, count: 8 },
      ],
    }),
    {
      number: 36,
    },
  );
  // Solids built and counted face by face agree, whole or with every corner cut off.
  for (const [shape, sides] of [
    ["cube", 4],
    ["prism", 3],
    ["prism", 6],
    ["pyramid", 3],
    ["pyramid", 4],
  ] as const)
    for (const at of [undefined, rat(1, 3)]) {
      const whole = build(shape, sides, shape === "cube" ? [4] : [4, 4]);
      let solid = whole;
      if (at)
        for (const plane of whole.points.map((_, i) => cornerPlane(whole, i, at)!))
          solid = clip(solid, plane).piece;
      const sorts = [...new Set(solid.faces.map((f) => f.length))];
      if (sorts.length > 3) continue;
      const faces = sorts.map((n) => ({
        sides: n,
        count: solid.faces.filter((f) => f.length === n).length,
      }));
      const { edges, corners } = countsOf(solid);
      const meet = (2 * edges) / corners;
      const even = Number.isInteger(meet) ? { meet } : {};
      assert.deepEqual(ask("edges", { faces, ...even }), { number: edges });
      if (even.meet) assert.deepEqual(ask("corners", { faces, meet }), { number: corners });
      faces.forEach(({ count }, i) => {
        const open = faces.map((f, j) => (i === j ? { sides: f.sides } : f));
        assert.deepEqual(ask("faces", { faces: open, edges }), { number: count });
        if (even.meet)
          assert.deepEqual(ask("faces", { faces: open, meet, corners }), { number: count });
      });
    }
});

test("from-faces refuses faces that make no whole count or no closed solid", () => {
  const no = (want: unknown, givens?: unknown, scene?: unknown) =>
    refused(scene, { ask: "from-faces", want }, undefined, givens);
  const cube = { faces: [{ sides: 4, count: 6 }] };
  assert.deepEqual(no("edges", cube, towers[0]), [
    "scene: from-faces reads no scene; the givens tell the faces",
  ]);
  assert.deepEqual(no("edges"), [
    'givens: must tell the faces, as {"faces": [{"sides": 3, "count": 8}]}',
  ]);
  assert.match(no("sides", cube)[0]!, /^question\.want: must be one of edges, corners, faces$/);
  assert.deepEqual(no("edges", { faces: [{ sides: 3, count: 7 }] }), [
    "givens: the edges come out 10.5, and a solid has a whole number of them",
  ]);
  assert.deepEqual(no("corners", { faces: [{ sides: 3, count: 20 }], meet: 4.5 }), [
    "givens.meet: must be a whole number",
  ]);
  assert.deepEqual(no("corners", { faces: [{ sides: 3, count: 8 }], meet: 5 }), [
    "givens: the corners come out 4.8, and a solid has a whole number of them",
  ]);
  const open = [{ sides: 5, count: 12 }, { sides: 3 }];
  assert.deepEqual(no("faces", { faces: open, edges: 61 }), [
    "givens: the faces asked come out 20.67, and a solid has a whole number of them",
  ]);
  assert.match(no("faces", { faces: open, edges: 30 })[0]!, /the faces asked come out 0,/);
  // Ten triangles, five at a corner: 15 edges and 6 corners, where a closed solid has 7.
  assert.deepEqual(no("corners", { faces: [{ sides: 3, count: 10 }], meet: 5 }), [
    "givens: 10 faces, 15 edges and 6 corners are of no closed solid; with so many faces and edges it has 7 corners",
  ]);
  assert.deepEqual(no("edges", { faces: [{ sides: 3, count: 2 }] }), [
    "givens: no closed solid has 2 faces and 3 edges",
  ]);
  assert.deepEqual(no("corners", cube), [
    "givens.meet: how many faces meet at every corner is needed for the corners",
  ]);
  assert.deepEqual(no("faces", { faces: open, corners: 20 }), [
    "givens.meet: how many faces meet at every corner is needed for the corners",
  ]);
  assert.deepEqual(no("faces", { faces: open, meet: 3, edges: 30, corners: 20 }), [
    "givens: give one of edges and corners",
  ]);
  assert.deepEqual(no("faces", { ...cube, edges: 12 }), [
    "givens.faces: want faces asks the one count left out; leave out exactly one",
  ]);
  assert.deepEqual(no("edges", { faces: open, edges: 60 }), [
    "givens.edges: not a member of the givens of from-faces, edges",
    "givens.faces[1].count: want edges reads every count; give it",
  ]);
  assert.deepEqual(
    no("edges", { faces: [7, { sides: 13, count: 201 }, { sides: 2, count: 0, n: 1 }] }),
    [
      'givens.faces[0]: must be a sort of faces, as {"sides": 3, "count": 8}',
      "givens.faces[1].sides: must be from 3 to 12",
      "givens.faces[1].count: must be from 1 to 200",
      "givens.faces[2].n: not a member of a sort of faces",
      "givens.faces[2].sides: must be from 3 to 12",
      "givens.faces[2].count: must be from 1 to 200",
    ],
  );
});

test("from-faces refuses one sort of faces told as two", () => {
  const faces = [
    { sides: 3, count: 4 },
    { sides: 3, count: 4 },
  ];
  assert.deepEqual(refused(undefined, { ask: "from-faces", want: "edges" }, undefined, { faces }), [
    "givens.faces[1].sides: faces[0] are of as many sides; tell one sort once",
  ]);
});
