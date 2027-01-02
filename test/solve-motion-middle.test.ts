import assert from "node:assert/strict";
import { test } from "node:test";
import type { MotionScene, Mover } from "../src/kinds/motion.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { turns } from "./uses.ts";

type Way = "right" | "left";
/** scene is a road with names of its movers A, B, C and D. */
const scene = (at: number[], movers: Partial<Mover>[], more: Partial<MotionScene> = {}) => {
  const places = at.map((x, i) => ({ at: x, label: ["Mill", "Camp", "Hut"][i]! }));
  return {
    kind: "motion",
    unit: "m",
    per: "min",
    rate: "each",
    places,
    ...(at.length > 1
      ? { spans: places.slice(1).map((p) => ({ from: "Mill", to: p.label })) }
      : {}),
    movers: movers.map((m, i) => ({
      thing: "person.boy",
      label: "ABCD"[i]!,
      from: "Mill",
      way: "right" as Way,
      speed: 1,
      ...m,
    })),
    ...more,
  };
};
const proof = (s: unknown, more: object) => prove("motion", s, { ask: "in-the-middle", ...more });
const told = (s: unknown, more: object) => {
  const got = proof(s, more);
  return got.proved ? got.answer : got.why;
};
const refused = (s: unknown, more: object): string => {
  try {
    proof(s, more);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return error.problems.join("\n");
  }
  assert.fail(`${JSON.stringify(more)} was not refused`);
};
const between = ["B", "C"];
const camp = { from: "Camp" };

/** Dana, A, comes after Ben, B, and Cem, C. */
const three = scene(
  [0, 1200],
  [
    { speed: 200, start: 6 },
    { ...camp, speed: 60 },
    { ...camp, speed: 140 },
  ],
  { open: "right" },
);

test("one comes to the middle of two, and the middle has a place and a speed of its own", () => {
  assert.deepEqual(told(three, { of: "A", between }), { number: 24 });
  assert.deepEqual(told(three, { of: 0, between: [2, 1], in: "s" }), { number: 1440 });
  assert.deepEqual(told({ ...three, clock: "9:00" }, { of: "A", between, in: "clock" }), {
    text: "9:24",
  });
  const pair = scene([0], [{ speed: 80 }, { speed: 120 }], { open: "right" });
  const place = { want: "place", between: [0, 1], from: "Mill", at: 6 };
  assert.deepEqual(told(pair, place), { number: 600 });
  assert.deepEqual(told(pair, { ...place, in: "km" }), { number: 0.6 });
  const fast = scene([0], [{ speed: 70 }, { speed: 130 }], { open: "right" });
  assert.deepEqual(told(fast, { want: "speed", between: [0, 1] }), { number: 100 });
  const apart = scene([0], [{ speed: 50, way: "left" }, { speed: 130 }], { open: "both" });
  assert.deepEqual(told(apart, { ...place, at: 15 }), { number: 600 });
  assert.deepEqual(told(apart, { want: "speed", between: [0, 1] }), { number: 40 });
  const pairs = scene(
    [0, 4800],
    [
      { speed: 60 },
      { speed: 100 },
      { ...camp, way: "left", speed: 150 },
      { ...camp, way: "left", speed: 170 },
    ],
  );
  assert.deepEqual(told(pairs, { of: ["A", "B"], between: ["C", "D"] }), { number: 20 });
  assert.deepEqual(proof(three, { of: "A", between }).reads, [
    "places",
    "spans",
    "open",
    "movers[0]",
    "movers[1]",
    "movers[2]",
  ]);
  const task = {
    solver: "motion",
    scene: three,
    question: { ask: "in-the-middle", of: "A", between },
    options: [12, 15, 18, 24, 40].map((number) => ({ number })),
    key: 3,
  };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
});

test("the start is no middle that one comes to, and who is there all along comes never to it", () => {
  // All from the mill; the third one waits while the two go, and then catches their middle up.
  const late = scene([0], [{ speed: 30, start: 2 }, { speed: 10 }, { speed: 20 }], {
    open: "right",
  });
  assert.deepEqual(told(late, { of: "A", between }), { number: 4 });
  const even = (speed: number) =>
    scene([0], [{ speed }, { speed: 10 }, { speed: 20 }], { open: "right" });
  assert.equal(told(even(15), { of: "A", between }), "it is in the middle all along");
  assert.deepEqual(told(even(16), { of: "A", between }), { text: "never" });
  const slow = scene([0, 100], [{ speed: 10 }, { ...camp, speed: 10 }, { ...camp, speed: 20 }], {
    open: "right",
  });
  assert.deepEqual(told(slow, { of: "A", between }), { text: "never" });
  // At 14/3 minutes, which no decimal writes, but in seconds it does.
  const third = scene([0, 70], [{ speed: 30 }, { ...camp, speed: 10 }, { ...camp, speed: 20 }], {
    open: "right",
  });
  assert.match(String(told(third, { of: "A", between })), /14\/3 min, which no decimal writes/);
  assert.deepEqual(told(third, { of: "A", between, in: "s" }), { number: 280 });
});

test("the middle agrees with stepping movers that start, stop on their way and at an end", () => {
  let seed = 7;
  const pick = (n: number) => {
    seed = (seed * 48271) % 2147483647;
    return seed % n;
  };
  let met = 0;
  for (let round = 0; round < 300; round++) {
    const open = (["left", "right", "both", undefined] as const)[pick(4)];
    const labels = ["Mill", "Camp", "Hut"];
    const at = [0, 12, 24];
    const movers = Array.from({ length: 4 }, () => {
      const from = pick(3);
      const way: Way = from === 0 ? "right" : from === 2 ? "left" : pick(2) ? "right" : "left";
      const stops = from !== 1 && pick(2) ? { stops: [{ at: "Camp", for: 1 + pick(3) }] } : {};
      return { from: labels[from]!, way, speed: 1 + pick(6), start: pick(4), ...stops };
    });
    const s = scene(at, movers, open ? { open } : {});
    // In 1/2 x 1/60 of a minute each step of a mover is whole, and so is every half of two.
    const grain = 120;
    const walk = movers.map((m) => {
      const way = m.way === "right" ? 1 : -1;
      const ends = open === m.way || open === "both";
      let x = at[labels.indexOf(m.from)]! * grain;
      let wait = m.start * grain;
      let stops = "stops" in m ? m.stops.length : 0;
      const out = [x];
      for (let t = 0; t < 40 * grain; t++) {
        // A step that ends past the middle stop or the end is cut there; speeds divide 12 and 24 or not.
        if (wait > 0) wait--;
        else
          for (let k = 0; k < m.speed && wait === 0; k++) {
            if (!ends && x === (way > 0 ? 24 : 0) * grain) break;
            x += way;
            if (stops > 0 && x === 12 * grain) {
              stops--;
              wait = ("stops" in m ? m.stops[0]!.for : 0) * grain;
              // The rest of this step is spent standing.
              if (k < m.speed - 1) wait -= 0;
            }
          }
        out.push(x);
      }
      return out;
    });
    const off = walk[0]!.map((x, t) => x + walk[1]![t]! - walk[2]![t]! - walk[3]![t]!);
    let from = 0;
    while (from < off.length && off[from] === 0) from++;
    const hit = off.findIndex(
      (d, t) => t > from && (d === 0 || Math.sign(d) !== Math.sign(off[from]!)),
    );
    const got = told(s, { of: ["A", "B"], between: ["C", "D"], in: "s" });
    const what = `${round}: ${JSON.stringify({ open, movers })}`;
    if (from >= off.length) assert.equal(got, "it is in the middle all along", what);
    else if (hit < 0) {
      // Beyond the steps taken it may still come.
      const t = (got as { number?: number }).number;
      assert.ok(t === undefined || t > 39 * 60, `${what}: ${JSON.stringify(got)}`);
    } else {
      met++;
      const time =
        typeof got === "string"
          ? Number(/is (\d+)\/(\d+) s/.exec(got)![1]) / Number(/is (\d+)\/(\d+) s/.exec(got)![2])
          : (got as { number: number }).number;
      // A step cut at a stop shifts a mover by a step at the most for each.
      assert.ok(Math.abs(time - (hit * 60) / grain) <= 3, `${what}: ${time} and ${hit / 2}`);
    }
  }
  assert.ok(met > 80, String(met));
});

test("the middle is refused on a ring, of one that turns and where it has no one speed", () => {
  const speed = { want: "speed", between };
  const change = (i: number, more: Partial<Mover>) => {
    const s = structuredClone(three) as unknown as MotionScene;
    Object.assign(s.movers[i]!, more);
    return s;
  };
  const river = {
    ...three,
    track: "river",
    current: { speed: 2, way: "right" },
  } as Partial<MotionScene>;
  delete river.open;
  for (const [s, more, problem] of [
    [
      { ...river, movers: three.movers.map((m) => ({ ...m, from: "Mill" })) },
      { of: "A", between },
      /^track: in-the-middle is asked on a road, not on a river/,
    ],
    [three, { of: "A", between: ["A", "B"] }, /^question\.of: names a mover of between/],
    [three, { of: ["A", "B"], between }, /^question\.of: names a mover of between/],
    [
      three,
      { of: "A", between: ["B", "B"] },
      /^question\.between: must be two movers, not one twice/,
    ],
    [three, { of: "A" }, /^question\.between: must be two movers/],
    [three, { of: "Z", between }, /^question\.of: none of movers is labelled Z/],
    [three, { between }, /^question\.want: must be one of place, speed/],
    [three, { of: "A", between, want: "place" }, /^question\.want: with of the time is asked/],
    [three, { of: "A", between, in: "km" }, /^question\.in: must be one of h, min, s, clock/],
    [three, { want: "place", between, from: "Camp" }, /^question\.at: must be a number of min/],
    [three, { want: "place", between, at: 6 }, /^question\.from: must be the index/],
    [three, { ...speed, in: "km" }, /^question\.in: a speed has none/],
    [change(1, { start: 1 }), speed, /^movers\[1\]: B does not go all the time/],
    [change(0, { turns: true }), { of: "A", between }, /turns/],
  ] as const)
    assert.match(refused(s, more), problem, JSON.stringify(more));
  const closed = scene([0, 1200], [{ speed: 70 }, { speed: 130 }]);
  assert.match(
    refused(closed, { want: "speed", between: [0, 1] }),
    /^open: A stops at the end of the road, so the middle has no one speed; a road open right runs on/,
  );
  const turning = scene([0, 1200], [{ turns: true }, {}, {}]);
  assert.match(
    refused(turning, { of: "A", between }),
    /^movers\[0\]\.turns: in-the-middle reads no/,
  );
});
