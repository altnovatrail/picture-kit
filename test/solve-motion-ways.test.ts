import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import type { MotionScene, Mover } from "../src/kinds/motion.ts";
import { check, describe, render, SceneError } from "../src/render.ts";
import { prove } from "../src/solve/index.ts";
import { motionSolver } from "../src/solve/motion.ts";
import { unread } from "../src/solve/proof.ts";
import { latin } from "./uses.ts";

type Way = "right" | "left";
type More = Partial<MotionScene>;

/** road is a road of places at their distances, A at 0 first, every distance from A on a span. */
function road(at: number[], movers: Partial<Mover>[], more: More = {}): MotionScene {
  const places = at.map((x, i) => ({ at: x, label: "ABCDEF"[i]! }));
  const things = ["transport.bus", "transport.car", "person.boy"];
  return {
    kind: "motion",
    places,
    ...(at.length > 1 ? { spans: places.slice(1).map((p) => ({ from: "A", to: p.label })) } : {}),
    movers: movers.map((m, i) => ({
      thing: things[i]!,
      from: "A",
      way: "right" as Way,
      speed: 1,
      ...m,
    })),
    ...more,
  };
}
const proved = (scene: unknown, question: unknown, givens?: unknown) => {
  const proof = prove("motion", scene, question, givens);
  return proof.proved ? proof.answer : proof.why;
};
const refused = (scene: unknown, question: unknown, givens?: unknown): string => {
  try {
    prove("motion", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return error.problems.join("\n");
  }
  assert.fail(`${JSON.stringify(question)} was not refused`);
};
const meet = { ask: "meet-time", of: [0, 1] };
const n = (number: number) => ({ number });

const stop: Partial<Mover> = { speed: 60, stops: [{ at: "B", for: 1 }] };
const bus = road([0, 120], [stop, { speed: 90, start: 2 }], { open: "right", clock: "8:00" });
const towns = road(
  [0, 300],
  [
    { speed: 60, turns: true },
    { from: "B", way: "left", speed: 40, turns: true },
  ],
);
const lake = road(
  [0, 16],
  [
    { speed: 12, turns: true },
    { speed: 4, turns: true },
  ],
);

test("a mover that stops is caught after its stop, in it, or not before the next", () => {
  // Off again at 11:00 from 120 km on, caught at 180 km.
  assert.deepEqual(proved(bus, { ...meet, in: "clock" }), { text: "12:00" });
  assert.deepEqual(proved(bus, { ask: "meet-place", of: [0, 1], from: "A" }), n(180));
  assert.deepEqual(proved(bus, { ask: "where-at", of: 0, at: "10:30", from: "A" }), n(120));
  assert.deepEqual(proved(bus, { ask: "apart-at", of: [0, 1], at: 3 }), n(30));
  assert.deepEqual(proved(bus, { ask: "arrive-time", of: 0, to: "B" }), n(2));
  const quick = structuredClone(bus);
  quick.movers[1]!.start = 1.5;
  quick.movers[1]!.speed = 100;
  // 120 km at 100 from 9:30: at B at 10:42, where the bus stands till 11:00.
  assert.deepEqual(proved(quick, meet), n(2.7));
  const proof = prove("motion", bus, meet);
  assert.deepEqual(unread(motionSolver.facts(bus), proof.reads), []);
  assert.ok(motionSolver.facts(bus).includes("movers[0].stops"));
});

test("two that turn at the ends of a road meet again and again, and meeting says which is asked", () => {
  assert.deepEqual(proved(towns, { ...meet, meeting: 1 }), n(3));
  assert.deepEqual(proved(towns, { ...meet, meeting: 2 }), n(9));
  assert.deepEqual(proved(towns, { ask: "meet-place", of: [0, 1], from: "A", meeting: 2 }), n(60));
  assert.deepEqual(proved(lake, meet), n(2));
  assert.deepEqual(proved(lake, { ask: "meet-place", of: [0, 1], from: "A" }), n(8));
  assert.deepEqual(proved(towns, { ask: "count-meetings", of: [0, 1], until: 9 }), n(2));
  assert.deepEqual(unread(motionSolver.facts(lake), prove("motion", lake, meet).reads), []);
  assert.ok(motionSolver.facts(lake).includes("movers[1].turns"));
  // Side by side for ever they never come together after being apart.
  const together = road([0, 10], [{ turns: true }, { turns: true }]);
  assert.deepEqual(proved(together, meet), { text: "never" });
  assert.equal(
    proved(together, { ...meet, meeting: 1 }),
    "there is no meeting 1: they meet 0 times",
  );
  // The road runs on past A: the one that turns once meets the other once.
  const once = road([0, 10], [{ turns: true, speed: 3 }, {}], { open: "left" });
  assert.equal(proved(once, { ...meet, meeting: 2 }), "there is no meeting 2: they meet once");
  for (const meeting of [0, 11, 1.5])
    assert.match(refused(towns, { ...meet, meeting }), /^question.meeting: must be /);
});

/** walk steps a mover by 1/840 of a unit of time, its places in 1/840 of a unit of distance. */
const grain = 840;
function walk(s: MotionScene, i: number, ticks: number): number[] {
  const m = s.movers[i]!;
  const [low, high] = [0, s.places.at(-1)!.at * grain];
  const place = (label: string) => s.places.find((p) => p.label === label)!.at * grain;
  const open = (end: Way) => s.open === end || s.open === "both";
  let at = place(m.from);
  let way = m.way === "right" ? 1 : -1;
  let stand = (m.start ?? 0) * grain;
  let left = m.stops ?? [];
  const out = [at];
  for (let t = 0; t < ticks; t++) {
    if (stand > 0) stand--;
    else
      for (let step = 0; step < m.speed! && stand === 0; step++) {
        const [end, side]: [number, Way] = way > 0 ? [high, "right"] : [low, "left"];
        if (at === end && !open(side)) {
          if (!m.turns) break;
          way = -way;
        }
        at += way;
        const here = left.find((p) => place(p.at) === at);
        if (here) {
          stand = here.for * grain;
          left = left.filter((p) => p !== here);
        }
      }
    out.push(at);
  }
  return out;
}

test("stops, turns and late starts meet, stand and pass where a walk by small steps does", () => {
  const ticks = 14 * grain;
  let [meetings, none] = [0, 0];
  const ways: [number, Partial<Mover>][] = [
    [0, { turns: true }],
    [1, { turns: true, start: 1 }],
    [2, { stops: [{ at: "B", for: 2 }] }],
    [
      3,
      {
        stops: [
          { at: "C", for: 1 },
          { at: "B", for: 1 },
        ],
      },
    ],
    [4, {}],
  ];
  const starts: [string, Way][] = [
    ["A", "right"],
    ["B", "left"],
    ["D", "left"],
  ];
  for (const open of [undefined, "right"] as const)
    for (const [i, one] of ways)
      for (const [j, two] of ways)
        for (const [from, way] of starts)
          for (const [a, b] of [
            [1, 2],
            [2, 2],
            [3, 1],
          ] as const) {
            // Both sorts of movers with a stop, and every pair of a turner with another.
            if (i > j && way === "right") continue;
            const first = { ...one, speed: a };
            const second = { ...two, speed: b, from, way };
            const scene = road([0, 3, 4, 7], [first, second], open ? { open } : {});
            if (check(scene).length > 0) continue;
            const [p, r] = [walk(scene, 0, ticks), walk(scene, 1, ticks)];
            const times: number[] = [];
            for (let t = 1; t <= ticks; t++)
              if (p[t] === r[t] && p[t - 1] !== r[t - 1]) times.push(t);
            const label = JSON.stringify(scene.movers);
            const count = { ask: "count-meetings", of: [0, 1], until: 14 };
            assert.deepEqual(proved(scene, count), n(times.length), label);
            for (const [k, t] of times.slice(0, 3).entries()) {
              const proof = prove("motion", scene, { ...meet, meeting: k + 1, in: "s" });
              const whole = (t * 3600) % grain === 0;
              if (whole)
                assert.deepEqual(proof.proved && proof.answer, n((t * 3600) / grain), label);
              meetings++;
            }
            if (times.length === 0) none++;
            for (const at of [0.5, 2, 3.25, 7, 11]) {
              const tick = at * grain;
              const where = { ask: "where-at", of: 0, at, from: "A" };
              assert.deepEqual(proved(scene, where), n(p[tick]! / grain), label);
              const apart = { ask: "apart-at", of: [0, 1], at };
              assert.deepEqual(proved(scene, apart), n(Math.abs(p[tick]! - r[tick]!) / grain));
            }
          }
  assert.ok(meetings > 200 && none > 5, `${meetings} ${none}`);
});

test("a mark counts the stops before it, tells when a mover gets to one, and the first time after a turn", () => {
  const marked = road(
    [0, 120, 240, 300],
    [
      {
        speed: 60,
        stops: [
          { at: "B", for: 1 },
          { at: "C", for: 2 },
        ],
      },
    ],
    { marks: ["B", "C", "D"].map((at) => ({ mover: 0, at })), clock: "8:00" },
  );
  const words = describe(marked);
  assert.match(words, /the bus at B at 10:00, the bus at C at 13:00 and the bus at D at 16:00\.$/);
  // Each value asked comes back from the marks alone.
  for (const [ask, question, answer] of [
    ["movers[0].speed", { ask: "speed", of: 0 }, 60],
    ["movers[0].start", { ask: "start", of: 0 }, 0],
    ["spans[2]", { ask: "distance", from: "A", to: "D" }, 300],
    ["marks[2]", { ask: "arrive-time", of: 0, to: "D" }, 8],
  ] as const)
    assert.deepEqual(proved({ ...marked, ask }, question), n(answer), ask);
  const only = { ...marked, marks: [{ mover: 0, at: "D" }], ask: "movers[0].speed" };
  assert.deepEqual(proved(only, { ask: "speed", of: 0 }), n(60));

  // From B to D, 6 on, and back to A: 6 + 10 at 2 an hour from 1 on.
  const back = road([0, 4, 10], [{ from: "B", speed: 2, start: 1, turns: true }], {
    marks: [{ mover: 0, at: "A" }],
  });
  assert.match(describe(back), /the bus at A after 9 h\.$/);
  assert.deepEqual(proved({ ...back, ask: "movers[0].speed" }, { ask: "speed", of: 0 }), n(2));
  assert.deepEqual(proved({ ...back, ask: "movers[0].start" }, { ask: "start", of: 0 }), n(1));
  assert.deepEqual(proved(back, { ask: "arrive-time", of: 0, to: "B" }), n(7));
  // A round of 8 hours from the start and back tells how far the end is, and then the rest.
  const far = { ask: "distance", from: "A", to: "C" };
  const round = {
    ...back,
    spans: [
      { from: "A", to: "B" },
      { from: "A", to: "C" },
    ],
  };
  const ends = [
    { mover: 0, at: "A" },
    { mover: 0, at: "B" },
  ];
  assert.deepEqual(proved({ ...round, ask: "spans[1]" }, far), n(10));
  assert.deepEqual(proved({ ...round, marks: ends, spans: undefined }, far), n(10));
  const near = { ...back, spans: [{ from: "B", to: "C" }] };
  assert.deepEqual(proved(near, far), n(10));
  const [last] = [{ ...back, spans: [{ from: "A", to: "C" }] }];
  assert.deepEqual(proved(last, { ask: "distance", from: "A", to: "B" }), n(4));
  const loose = { ...back, spans: undefined };
  assert.match(String(proved(loose, far)), /does not tell how far A is from C/);
});

test("round-trip counts a stop where it turns back, and the rest refuse what they cannot read", () => {
  const there = road([0, 60, 120], [{ speed: 60, stops: [{ at: "C", for: 1 }] }], {
    open: "right",
  });
  const trip = { ask: "round-trip", of: 0, to: "C" };
  assert.deepEqual(proved(there, trip), n(5));
  assert.match(
    refused(there, { ...trip, to: "B" }),
    /movers\[0\].stops: round-trip reads a stop at question.to alone/,
  );
  assert.match(refused(lake, { ...trip, to: "B" }), /movers\[0\].turns: round-trip comes back/);
  assert.match(refused(lake, { ask: "ahead-at", at: 1 }), /turns: one that turns comes back/);
  assert.deepEqual(proved(bus, { ask: "ahead-at", at: 1 }), { thing: "transport.bus" });
  assert.deepEqual(proved(lake, { ask: "first-to", to: "B" }), { thing: "transport.bus" });
  const three = road(
    [0, 6],
    [
      { speed: 6, turns: true },
      { speed: 3, turns: true },
      { speed: 2, turns: true },
    ],
  );
  // All at A again after rounds of 2, 4 and 6 hours, or at one place before.
  assert.deepEqual(proved(three, { ask: "all-meet" }), n(12));
});

test("stops and turns are refused where the road, the mover or the place does not take them", () => {
  const at = (change: Partial<Mover>, more: More = {}) =>
    check(road([0, 4, 10], [{ from: "B", ...change }], more)).join("\n");
  const stops = (...list: unknown[]) => at({ stops: list as never }, { open: "right" });
  assert.equal(stops({ at: "C", for: 100 }), "");
  assert.match(stops(), /^movers\[0\].stops: must hold at least 1/);
  assert.match(stops({ at: "C", for: 101 }), /^movers\[0\].stops\[0\].for: must be from 1 to 100$/);
  assert.match(stops({ at: "C", for: 0.5 }), /^movers\[0\].stops\[0\].for: must be a whole number/);
  assert.match(stops({ at: "C", for: 1, until: 2 }), /^movers\[0\].stops\[0\].until: not a member/);
  assert.match(
    stops({ at: "Z", for: 1 }),
    /stops\[0\].at: must name a place by its label: A, B, C/,
  );
  assert.match(stops({ at: "B", for: 1 }), /stops\[0\].at: B is not ahead of it on its way/);
  assert.match(stops({ at: "A", for: 1 }), /stops\[0\].at: A is not ahead/);
  assert.match(stops({ at: "C", for: 1 }, { at: "C", for: 2 }), /it stops at C already/);
  assert.match(stops("C"), /^movers\[0\].stops\[0\]: must be a stop, as/);
  assert.match(at({ stops: [{ at: "C", for: 1 }] }), /the road ends at C, and it stops there for/);
  assert.match(at({ turns: "C" as never }), /^movers\[0\].turns: must be true, or left out$/);
  assert.match(
    at({ turns: true }, { open: "right" }),
    /turns: the road runs on right, so it comes/,
  );
  assert.equal(at({ turns: true }, { open: "left" }), "");
  assert.match(
    at({ turns: true, stops: [{ at: "C", for: 1 }] }, { open: "left" }),
    /movers\[0\].turns: a mover stops on its way or turns, not both/,
  );
  const engine = { thing: "transport.locomotive", length: 2 };
  assert.match(at({ ...engine, turns: true }), /movers\[0\].turns: a train, a mover with a length/);
  const ring = road([0, 4], [{ way: "clockwise", turns: true, stops: [{ at: "B", for: 1 }] }], {
    track: "ring",
    length: 10,
  });
  assert.match(check(ring).join("\n"), /stops: only on a road, not on a ring\n.*turns: only on a/);
  const river = road([0, 4], [{ turns: true, speed: 5 }], {
    track: "river",
    current: { speed: 1, way: "right" },
  });
  assert.match(check(river).join("\n"), /turns: only on a road, not on a river/);
});

test("a stop is written over its place and a turn drawn over its end, on both sheets and in words", () => {
  const drawn = (scene: unknown, what: string, say = {}) =>
    render(scene, noto, say).svg.split(`<g class="${what}">`).length - 1;
  for (const say of [{}, { sheet: "narrow" }, { lang: "ru" }] as const) {
    assert.equal(drawn(bus, "stop", say), 1);
    assert.equal(drawn(towns, "turn", say), 2);
    assert.ok(render(towns, noto, say).width <= 640);
  }
  assert.match(render(bus, noto).svg, />stops 1 h</);
  const ru = render(bus, noto, { lang: "ru" });
  assert.match(ru.svg, />стоит 1 ч</);
  assert.deepEqual(latin(ru.alt), []);
  assert.match(
    describe(bus),
    /A bus at A goes right at 60 km\/h, setting off at 8:00, and stops 1 h at B\./,
  );
  assert.match(ru.alt, /Автобус .* отправление в 8:00, в точке B стоит 1 ч\./);
  assert.match(
    describe(lake),
    /A car at A goes right at 4 km\/h, and turns round at the end of the road\./,
  );
  assert.match(describe(lake, { lang: "ru" }), /4 км\/ч, в конце дороги поворачивает обратно\./);
  // Two stops told in the order it comes to them, whichever way it goes.
  const left = road(
    [0, 40, 80, 120],
    [
      {
        from: "D",
        way: "left",
        speed: 40,
        stops: [
          { at: "B", for: 2 },
          { at: "C", for: 1 },
        ],
      },
    ],
  );
  assert.match(describe(left), /, and stops 1 h at C and 2 h at B\./);
  assert.match(describe(left, { lang: "ru" }), /, в точке C стоит 1 ч и в точке B стоит 2 ч\./);
});

test("mean-speed shares the whole way over the whole time, the stands with it", () => {
  const mean = { ask: "mean-speed" };
  const legs = (...pairs: [number, number][]) => ({
    legs: pairs.map(([way, speed]) => ({ way, speed })),
  });
  assert.deepEqual(proved(undefined, mean, legs([60, 20], [60, 30])), n(24));
  const same = (...speeds: number[]) => ({ same: "way", legs: speeds.map((speed) => ({ speed })) });
  assert.deepEqual(proved(undefined, mean, same(12, 4)), n(6));
  assert.deepEqual(proved(undefined, mean, { ...legs([40, 20], [60, 30]), stand: 1 }), n(20));
  const mixed = {
    legs: [
      { way: 10, time: 1 },
      { speed: 4, time: 5 },
      { way: 6, speed: 3 },
    ],
  };
  assert.equal(proved(undefined, mean, mixed), "the mean speed comes to 4.5, which is not whole");
  assert.deepEqual(prove("motion", undefined, mean, same(12, 4)).reads, []);
  // Ways all the same give what any way told gives.
  for (let a = 1; a <= 30; a++)
    for (let b = 1; b <= 30; b++) {
      const way = a * b;
      assert.deepEqual(
        proved(undefined, mean, same(a, b)),
        proved(undefined, mean, legs([way, a], [way, b])),
      );
      const got = proved(undefined, mean, same(a, b));
      const whole = (2 * a * b) % (a + b) === 0;
      assert.deepEqual(typeof got === "string", !whole);
      if (whole) assert.deepEqual(got, n((2 * a * b) / (a + b)));
    }
  const two = legs([60, 20], [60, 30]);
  const cases: [unknown, unknown, RegExp][] = [
    [undefined, undefined, /givens: must give the parts of the way/],
    [undefined, { ...two, time: 3 }, /givens.time: not a member of the givens of mean-speed/],
    [undefined, legs([60, 20]), /givens.legs: must hold at least 2/],
    [undefined, { legs: Array(5).fill({ speed: 1, time: 1 }) }, /givens.legs: must hold at most 4/],
    [undefined, { ...two, stand: 101 }, /givens.stand: must be from 1 to 100/],
    [undefined, { ...two, same: "way" }, /legs\[0\]: where the ways are the same, give its speed/],
    [undefined, { ...same(3, 6), stand: 1 }, /givens.stand: where no way is told/],
    [undefined, { ...same(3, 6), same: "time" }, /givens.same: must be "way", or left out/],
    [undefined, { legs: [{ speed: 3 }, { way: 1, speed: 3 }] }, /legs\[0\]: give exactly two of/],
    [
      undefined,
      {
        legs: [
          { way: 1, speed: 3, time: 3 },
          { way: 1, speed: 3 },
        ],
      },
      /exactly two of/,
    ],
    [
      undefined,
      {
        legs: [
          { way: 0, speed: 3 },
          { way: 1, speed: 3 },
        ],
      },
      /way: must be from 1 to 1/,
    ],
    [undefined, { legs: [7, { way: 1, speed: 3 }] }, /legs\[0\]: must be a part of the way, as/],
    [lake, two, /scene: mean-speed reads the legs of the givens, and no scene/],
  ];
  for (const [scene, givens, problem] of cases)
    assert.match(refused(scene, mean, givens), problem, JSON.stringify(givens));
});

test("the length of one of two trains comes from how long one passes the other", () => {
  const train = (from: string, way: Way, speed: number, length: number) => ({
    thing: "transport.locomotive",
    label: from === "A" ? "Tom" : "Max",
    ...{ from, way, speed, length },
  });
  const trains = (way: Way, lengths: [number, number], ask: string) =>
    road([0, 400], [train("A", "right", 30, lengths[0]), train("B", way, 20, lengths[1])], {
      ...{ unit: "m", per: "s", open: "both", ask },
    });
  const by = { ask: "pass-length", of: 0, by: 1 };
  // 10 m each second nearer: 380 m in 38 s, one of them 180.
  const behind = trains("right", [180, 200], "movers[1].length");
  assert.deepEqual(proved(behind, by, { time: 38 }), n(200));
  assert.deepEqual(prove("motion", behind, by, { time: 38 }).reads.slice(-2), [
    "movers[0]",
    "movers[1]",
  ]);
  const own = trains("right", [180, 200], "movers[0].length");
  assert.deepEqual(proved(own, { ...by, in: "km" }, { time: 38 }), n(0.18));
  // Towards each other 50 m each second nearer.
  assert.deepEqual(proved(trains("left", [180, 220], "movers[1].length"), by, { time: 8 }), n(220));
  assert.match(String(proved(behind, by, { time: 39 })), /comes to 210 m, and the scene has 200/);
  assert.match(String(proved(behind, by, { time: 18 })), /goes 180 m, which leaves 0 m/);
  const bare = structuredClone(own);
  bare.movers[1] = { thing: "transport.car", label: "Max", from: "B", way: "right", speed: 20 };
  assert.match(refused(bare, by, { time: 18 }), /question.by: Max has no length; give movers\[1\]/);
  const pass = { ask: "pass-time", of: 0, by: 1 };
  const halted = { ...bare, ask: undefined, places: [...bare.places, { at: 500, label: "C" }] };
  halted.movers = [bare.movers[0]!, { ...bare.movers[1]!, stops: [{ at: "C", for: 3 }] }];
  assert.match(refused(halted, pass), /movers\[1\].stops: a pass takes a mover that goes straight/);
});
