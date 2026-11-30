import assert from "node:assert/strict";
import { test } from "node:test";
import {
  beamsOf,
  evaluate,
  type LeverScene,
  lever,
  momentOf,
  tipOf,
  unknownsOf,
  weigh,
  weightOfAll,
} from "../src/kinds/lever.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { examples, uses } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  lever.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = lever.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;
/** weights counts the weights drawn: each is a body of the weights' grey. */
const weights = (svg: string) => svg.split('fill="#5d6676"').length - 1;
/** numbers counts the hook numbers written, and asks the red question marks. */
const numbers = (svg: string) => svg.split('font-weight="600"').length - 1;
const asks = (svg: string) => svg.split('fill="#b8302a"').length - 1;

const w = (x: number | string) => ({ weight: String(x) });
const simple: Obj = {
  kind: "lever",
  beams: [
    {
      hooks: 4,
      loads: [
        { at: -2, things: [w(6)] },
        { at: 3, things: [w("?")] },
      ],
    },
  ],
};
const tipped: Obj = {
  kind: "lever",
  beams: [
    {
      hooks: 5,
      loads: [
        { at: -4, things: [w(3), w(3)] },
        { at: 5, things: ["animal.cat"] },
      ],
      tilt: "ask",
      label: "A",
    },
    { hooks: 2, loads: [{ at: -1, things: [w(4)] }], tilt: "left", label: "B", numbers: false },
  ],
};
const mobile: Obj = {
  kind: "lever",
  beams: [
    {
      hooks: 3,
      support: "string",
      loads: [
        { at: -3, things: [w("x")] },
        {
          at: 1,
          beam: {
            hooks: 2,
            loads: [
              {
                at: -1,
                beam: {
                  hooks: 1,
                  loads: [
                    { at: -1, things: [w(2)] },
                    { at: 1, things: [w(2)] },
                  ],
                },
              },
              { at: 2, things: [w("y")] },
            ],
          },
        },
      ],
    },
  ],
};

function variant(base: Obj, change: (s: Obj) => void): Obj {
  const s = structuredClone(base);
  change(s);
  return s;
}
const beam = (s: Obj, i = 0) => (s.beams as Obj[])[i]!;
const loads = (s: Obj, i = 0) => beam(s, i).loads as Obj[];

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  const scenes = examples("lever") as Obj[];
  assert.ok(scenes.length >= 12);
  for (const [i, scene] of scenes.entries()) {
    const a = paint(scene);
    assert.ok(a.width <= 640, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(scene)).svg, `example ${i}`);
  }
});

test("every beam, hook, number, thing and stand is drawn once", () => {
  const a = paint(simple).svg;
  assert.equal(drawn(a, "beam"), 1);
  assert.equal(drawn(a, "hook"), 8);
  assert.equal(numbers(a), 8);
  assert.equal(weights(a), 2);
  assert.equal(drawn(a, "stand"), 1);
  const b = paint(tipped).svg;
  assert.equal(drawn(b, "beam"), 2);
  assert.equal(drawn(b, "hook"), 14);
  assert.equal(numbers(b), 10);
  assert.equal(weights(b), 3);
  assert.equal(uses(b, "1f408"), 1);
  assert.equal(asks(b), 1);
  const c = paint(mobile).svg;
  assert.equal(drawn(c, "beam"), 3);
  assert.equal(drawn(c, "stand"), 0);
  assert.equal(weights(c), 4);
});

test("the words say every beam, hook and thing, and how each lies", () => {
  assert.equal(
    lever.describe(simple),
    "A beam stands on a stand under its middle and has 4 hooks each side, numbered from 1 at its middle: on the left, a weight of 6 hangs at hook 2; on the right, a weight marked ? hangs at hook 3; it is level.",
  );
  assert.equal(
    lever.describe(tipped),
    "Beam A stands on a stand under its middle and has 5 hooks each side, numbered from 1 at its middle: on the left, 2 weights of 3 hang at hook 4; on the right, a cat hangs at hook 5; it is drawn level with a ? over its middle: which way it tips is asked. Beam B stands on a stand under its middle and has 2 hooks each side: on the left, a weight of 4 hangs at hook 1; nothing hangs on the right; it tips to the left, its left end down.",
  );
  assert.equal(
    lever.describe(mobile),
    "A beam hangs by a string from its middle and has 3 hooks each side, numbered from 1 at its middle: on the left, a weight marked x hangs at hook 3; on the right, at hook 1 (a smaller beam hangs by its middle and has 2 hooks each side, numbered from 1 at its middle: on the left, at hook 1 (a smaller beam hangs by its middle and has 1 hook each side, numbered from 1 at its middle: on the left, a weight of 2 hangs at hook 1; on the right, a weight of 2 hangs at hook 1; it is level); on the right, a weight marked y hangs at hook 2; it is level); it is level.",
  );
  const two = variant(tipped, (s) => {
    delete beam(s, 0).label;
    loads(s, 0)[1] = {
      at: 5,
      things: ["animal.cat", "animal.cat", { shape: "star", color: "red" }],
    };
  });
  assert.match(lever.describe(two), /^Two beams side by side\. The first beam stands/);
  assert.match(lever.describe(two), /2 cats and a red star hang at hook 5/);
});

test("weights are worked out exactly from the beams drawn level", () => {
  const s = mobile as LeverScene;
  assert.deepEqual(unknownsOf(s), [w("x"), w("y")]);
  assert.deepEqual(
    beamsOf(s).map((b) => [b.path, b.depth]),
    [
      ["beams[0]", 1],
      ["beams[0].loads[1].beam", 2],
      ["beams[0].loads[1].beam.loads[0].beam", 3],
    ],
  );
  const found = weigh(s);
  assert.ok(!found.contradiction);
  assert.deepEqual(
    [...found.values.values()],
    [
      { p: 2, q: 1 },
      { p: 2, q: 1 },
    ],
  );
  assert.deepEqual(evaluate(weightOfAll(s), found), { p: 8, q: 1 });
  // A cat beside the y leaves the y open, yet fixes the x and the total, and a cat's weight fixes
  // the y.
  const open = variant(mobile, (o) => {
    ((loads(o)[1]!.beam as Obj).loads as Obj[])[1] = { at: 2, things: [w("y"), "animal.cat"] };
  }) as LeverScene;
  const half = weigh(open);
  assert.ok(!half.contradiction);
  assert.equal(half.values.get(JSON.stringify(w("y"))), undefined);
  assert.deepEqual(half.values.get(JSON.stringify(w("x"))), { p: 2, q: 1 });
  assert.deepEqual(evaluate(weightOfAll(open), half), { p: 8, q: 1 });
  assert.equal(half.values.get(JSON.stringify("animal.cat")), undefined);
  const whole = weigh(open, [{ thing: "animal.cat", weight: 1 }]);
  assert.ok(!whole.contradiction);
  assert.deepEqual(whole.values.get(JSON.stringify(w("y"))), { p: 1, q: 1 });
  // A cat against the ? leaves both open until the total of the scene is given.
  const pair = variant(
    simple,
    (o) => (loads(o)[0] = { at: -2, things: ["animal.cat"] }),
  ) as LeverScene;
  const total = weigh(pair, [], 10);
  assert.ok(!total.contradiction);
  assert.deepEqual(total.values.get(JSON.stringify("animal.cat")), { p: 6, q: 1 });
  assert.equal(weigh(s, [{ thing: w("x"), weight: 3 }]).contradiction, true);
  const b = (tipped as LeverScene).beams[1]!;
  const alone = weigh({ kind: "lever", beams: [b] });
  assert.ok(!alone.contradiction);
  assert.equal(tipOf(evaluate(momentOf(b), alone)!), "left");
  assert.equal(tipOf({ p: 0, q: 1 }), "level");
  assert.equal(tipOf({ p: 1, q: 2 }), "right");
});

test("every limit refuses with its path, and the check proves the moments", () => {
  const cases: [Obj, string][] = [
    [{ ...simple, colour: "red" }, "scene.colour: not a member of this kind"],
    [{ kind: "lever", beams: [] }, "beams: must hold at least 1"],
    [{ kind: "lever", beams: [1, 2, 3, 4] }, "beams: must hold at most 3"],
    [{ kind: "lever", beams: [7] }, "beams[0]: must be an object with hooks and loads"],
    [variant(simple, (s) => (beam(s).hooks = 7)), "beams[0].hooks: must be from 1 to 6"],
    [
      variant(simple, (s) => (beam(s).tilt = "up")),
      "beams[0].tilt: must be one of level, left, right, ask",
    ],
    [
      variant(simple, (s) => (beam(s).support = "rope")),
      "beams[0].support: must be one of stand, string",
    ],
    [variant(simple, (s) => (beam(s).label = "ABCD")), "beams[0].label: at most 3 characters"],
    [variant(simple, (s) => (beam(s).numbers = "yes")), "beams[0].numbers: must be true or false"],
    [variant(simple, (s) => (beam(s).weight = 2)), "beams[0].weight: not a member of a beam"],
    [variant(simple, (s) => (beam(s).loads = [])), "beams[0].loads: must hold at least 1"],
    [
      variant(simple, (s) => ((loads(s) as unknown[])[0] = 5)),
      "beams[0].loads[0]: must be an object with at and things, or at and beam",
    ],
    [
      variant(simple, (s) => (loads(s)[0] = { at: 5, things: [w(1)] })),
      "beams[0].loads[0].at: must be from -4 to 4",
    ],
    [
      variant(simple, (s) => (loads(s)[0] = { at: 0, things: [w(1)] })),
      "beams[0].loads[0].at: a load hangs on a hook, left below 0 or right above it, not at the middle",
    ],
    [
      variant(simple, (s) => (loads(s)[0] = { at: -1 })),
      "beams[0].loads[0]: a load is things or a beam; give one of them",
    ],
    [
      variant(simple, (s) => (loads(s)[0] = { at: -1, things: [w(1)], size: 2 })),
      "beams[0].loads[0].size: not a member of a load",
    ],
    [
      variant(simple, (s) => (loads(s)[0] = { at: -1, things: [w(1), w(1), w(1), w(1), w(1)] })),
      "beams[0].loads[0].things: must hold at most 4",
    ],
    [
      variant(simple, (s) => (loads(s)[0] = { at: -1, things: ["fruit.plum"] })),
      'beams[0].loads[0].things[0]: "fruit.plum" is not an object of the list',
    ],
    [
      variant(simple, (s) => (loads(s)[0] = { at: -1, things: [{ ask: true }] })),
      'beams[0].loads[0].things[0]: a hook holds things: a weight marked "?" stands for an unknown',
    ],
    [
      variant(simple, (s) => (loads(s)[0] = { at: -1, things: [{ card: "123" }] })),
      "beams[0].loads[0].things[0].card: its text would be 12.2 px, less than 14",
    ],
    [
      variant(simple, (s) => (loads(s)[1] = { at: -2, things: [w(1)] })),
      "beams[0].loads[1].at: hook -2 holds loads[0] already; hang its things there",
    ],
    [
      variant(mobile, (s) => {
        const inner = ((loads(s)[1]!.beam as Obj).loads as Obj[])[0]!.beam as Obj;
        inner.loads = [{ at: -1, beam: { hooks: 1, loads: [{ at: 1, things: [w(1)] }] } }];
      }),
      "beams[0].loads[1].beam.loads[0].beam.loads[0].beam: beams hang at most 3 deep",
    ],
    [
      variant(mobile, (s) => ((loads(s)[1]!.beam as Obj).support = "stand")),
      "beams[0].loads[1].beam.support: a smaller beam hangs by its middle from a hook",
    ],
    [variant(tipped, (s) => (beam(s, 1).label = "A")), "beams: two beams share a label"],
    [{ ...simple, facts: 3 }, "facts: must hold weights"],
    [{ ...simple, facts: { weights: [3] } }, "facts.weights[0]: must be a thing and a weight"],
    [
      { ...simple, facts: { weights: [{ thing: "animal.cat", weight: 2 }] } },
      "facts.weights[0].thing: no beam holds a cat of unknown weight",
    ],
    [
      { ...simple, facts: { weights: [{ thing: w("?"), weight: 0 }] } },
      "facts.weights[0].weight: must be from 1 to 10000",
    ],
    [
      { ...simple, facts: { weights: [{ thing: w("?"), weight: 4, size: 1 }] } },
      "facts.weights[0].size: not a member of a weight of the facts",
    ],
    [{ ...simple, facts: { weights: [], other: 1 } }, "facts.other: not a member of the facts"],
    [
      { ...simple, facts: { weights: [{ thing: w("?"), weight: 5 }] } },
      "beams: the beams drawn level cannot all balance, with things alike weighing the same",
    ],
    [
      variant(simple, (s) => (loads(s)[1] = { at: -3, things: [w("?")] })),
      "beams: a weight of ? would weigh -4, and a thing weighs more than 0",
    ],
    [
      variant(simple, (s) => {
        beam(s).tilt = "left";
        s.facts = { weights: [{ thing: w("?"), weight: 5 }] };
      }),
      "beams[0].tilt: the moments make it tip right, not left",
    ],
    [
      variant(
        tipped,
        (s) =>
          (beam(s, 1).loads = [
            { at: -1, things: [w(4)] },
            { at: 1, things: [w(4)] },
          ]),
      ),
      "beams[1].tilt: the moments make it level, not left",
    ],
    [
      {
        kind: "lever",
        beams: [simple.beams as unknown, simple.beams as unknown, simple.beams as unknown].flat(),
      },
      "scene: the picture would be 892 px wide, more than 640; use fewer hooks or beams",
    ],
  ];
  for (const [scene, problem] of cases) {
    const problems = refuse(scene);
    assert.ok(problems.includes(problem), `${problem}\n${problems.join("\n")}`);
  }
  // A beam drawn tipped whose weights are open passes: the check proves only what the weights
  // decide.
  assert.deepEqual(
    refuse(
      variant(simple, (s) => {
        loads(s)[0] = { at: -2, things: ["animal.cat"] };
        beam(s).tilt = "left";
      }),
    ),
    [],
  );
  assert.deepEqual(refuse({ ...simple, facts: { weights: [{ thing: w("?"), weight: 4 }] } }), []);
});
