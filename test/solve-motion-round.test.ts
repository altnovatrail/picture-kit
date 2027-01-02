import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { turns } from "./uses.ts";

const told = (question: unknown, givens?: unknown, scene?: unknown): unknown => {
  const proof = prove("motion", scene, question, givens);
  if (!proof.proved) return proof.why;
  return "number" in proof.answer ? proof.answer.number : proof.answer;
};
const refused = (question: unknown, givens?: unknown, scene?: unknown): string => {
  try {
    prove("motion", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return error.problems.join("\n");
  }
  assert.fail(`${JSON.stringify(question)} of ${JSON.stringify(givens)} was not refused`);
};
/** exact is a number told, or the fraction no decimal writes that stands in why there is none. */
const exact = (got: unknown): number => {
  if (typeof got === "number") return got;
  const [, n, d] = /is (\d+)\/(\d+),/.exec(String(got))!;
  return Number(n) / Number(d);
};
const close = (a: unknown, b: number, what: string) =>
  assert.ok(Math.abs(exact(a) - b) < 1e-9, `${what}: ${String(a)}, not ${b}`);

const river = (way: "left" | "right" = "left", ...more: object[]) => ({
  kind: "motion",
  track: "river",
  rate: "untold",
  current: { way: "right" },
  places: [
    { at: 0, label: "A" },
    { at: 50, label: "Bridge" },
    { at: 100, label: "B" },
  ],
  movers: [
    { thing: "transport.sailboat", label: "Boat", from: "Bridge", way },
    { thing: "toy.soccer-ball", label: "Ball", from: "Bridge", way: "right", speed: 0 },
    ...more,
  ],
});
const ring = (second: "clockwise" | "anticlockwise", more: object = {}, speeds?: number[]) => ({
  kind: "motion",
  track: "ring",
  ...(speeds ? { length: 350, unit: "m" } : { rate: "untold" }),
  places: [{ at: 0, label: "S" }],
  movers: (["clockwise", second] as const).map((way, i) => ({
    thing: "person.boy",
    label: ["Tom", "Ann"][i],
    from: "S",
    way,
    ...(speeds ? { speed: speeds[i] } : {}),
  })),
  ...more,
});

// --- a thing that drifts ----------------------------------------------------------------------

const lost = (want: string) => ({ ask: "lost-thing", want });

test("who turns back for a thing that drifts needs as long as they went away", () => {
  const times = { lost: "10:00", turn: "10:12" };
  assert.deepEqual(told(lost("when"), times, river()), { text: "10:24" });
  assert.equal(told(lost("when"), { away: 12 }), 24);
  assert.equal(told(lost("current"), { away: 15, way: 1500 }), 50);
  assert.equal(told(lost("current"), { ...times, way: 1200 }), 50);
  assert.equal(told(lost("way"), { away: 40, current: 50 }), 4000);
  assert.equal(told(lost("own"), { away: 20, turned: 6000, way: 4000 }, river("right")), 200);
  // Without the times the way and the current tell how long it is.
  assert.equal(told(lost("when"), { way: 400, current: 40 }), 10);
  assert.deepEqual(told(lost("when"), { lost: "10:00", way: 400, current: 40 }), { text: "10:10" });
  assert.deepEqual(told(lost("when"), { turn: "10:05", way: 400, current: 40 }), { text: "10:10" });
  assert.deepEqual(told(lost("when"), { lost: "20:00", way: 260, current: 1 }), { text: "0:20" });
  assert.match(
    String(told(lost("when"), { lost: "20:00", way: 1440, current: 1 })),
    /a day later or more/,
  );
  assert.match(
    String(told(lost("when"), { lost: "10:00", way: 410, current: 40 })),
    /between two whole/,
  );
  assert.deepEqual(prove("motion", river(), lost("when"), times).reads, [
    "places",
    "current",
    "movers[0]",
    "movers[1]",
  ]);
  const task = {
    solver: "motion",
    scene: river(),
    question: lost("when"),
    givens: times,
    options: [
      ...["10:18", "10:24", "10:30", "10:36"].map((text) => ({ text })),
      { undecided: true },
    ],
    key: 1,
  };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
  // Somebody on a moving walkway walks on a road.
  const belt = { ...river(), track: "road" } as Record<string, unknown>;
  delete belt.current;
  belt.movers = (belt.movers as object[]).map((m) => ({ ...m, speed: undefined }));
  const walkway = JSON.parse(JSON.stringify(belt)) as unknown;
  assert.equal(told(lost("way"), { away: 20, current: 1 }, walkway), 40);
});

test("the lost thing agrees with rowing away and back minute by minute", () => {
  for (const current of [20, 50])
    for (const own of [60, 110])
      for (const way of [-1, 1])
        for (const away of [5, 12]) {
          let [boat, thing, t] = [0, 0, 0];
          for (; t < away; t++) {
            boat += way * own + current;
            thing += current;
          }
          const turned = boat;
          for (; (boat - thing) * way > 0; t++) {
            boat += -way * own + current;
            thing += current;
          }
          const what = `${current} ${own} ${way} ${away}`;
          const scene = river(way > 0 ? "right" : "left");
          assert.equal(told(lost("when"), { away }, scene), t, what);
          assert.equal(told(lost("way"), { away, current }, scene), thing, what);
          assert.equal(told(lost("current"), { away, way: thing }, scene), current, what);
          assert.equal(told(lost("own"), { away, way: thing, turned }, scene), own, what);
        }
});

test("the lost thing refuses what does not follow or contradicts, and another picture", () => {
  const times = { lost: "10:00", turn: "10:12" };
  for (const [want, givens, problem, scene] of [
    ["when", { way: 400 }, /^givens: do not tell how long it is from the loss to the turn/],
    ["when", { lost: "10:00" }, /^givens: do not tell how long it is/],
    ["current", { away: 15 }, /^givens: do not tell current/],
    ["own", { away: 20, way: 4000 }, /^givens: do not tell how far they go of themselves/],
    ["own", { away: 20, turned: 6000 }, /^givens: do not tell how far they go of themselves/],
    ["own", { away: 20, turned: 2000, way: 4000 }, /^givens\.turned: the thing drifts as far/],
    [
      "when",
      { away: 20, way: 4000, current: 50 },
      /^givens\.way: in 40 minutes the thing drifts 2000, not 4000/,
    ],
    ["current", { away: 20, way: 4000, current: 100 }, /^givens\.current: is what is asked/],
    ["when", { ...times, away: 12 }, /^givens\.away: give the two clock times or/],
    ["when", { lost: "10:12", turn: "10:12" }, /^givens\.turn: must be later than lost/],
    ["when", { lost: "24:00", turn: "10:12" }, /^givens\.lost: must be a time of day/],
    ["when", { lost: 10, turn: "10:12" }, /^givens\.lost: must be a time of day/],
    ["when", { away: 0 }, /^givens\.away: must be from 1 to 10000/],
    ["when", undefined, /^givens: must be the numbers of lost-thing/],
    [
      "own",
      { away: 20, turned: 6000, way: 4000 },
      /^givens\.turned: they turn down the river/,
      river(),
    ],
    [
      "own",
      { away: 20, turned: -2000, way: 4000 },
      /^givens\.turned: they turn up the river/,
      river("right"),
    ],
    ["when", times, /^track: lost-thing reads a river or a road, not a ring/, ring("clockwise")],
    [
      "when",
      times,
      /^movers: lost-thing is of movers that set off from one place/,
      river("left", { thing: "person.boy", label: "Tom", from: "B", way: "left" }),
    ],
    [
      "when",
      times,
      /^movers: one thing at the most drifts/,
      river("left", { thing: "toy.kite", label: "Kite", from: "Bridge", way: "right", speed: 0 }),
    ],
    [
      "when",
      times,
      /^movers\[2\]\.start: lost-thing does not read it/,
      river("left", { thing: "person.boy", label: "Tom", from: "Bridge", way: "left", start: 2 }),
    ],
  ] as const)
    assert.match(refused(lost(want), givens, scene), problem, JSON.stringify(givens));
});

// --- two on a ring by times alone -------------------------------------------------------------

const pair = (want: string) => ({ ask: "ring-pair", want });

test("of two on a ring any two of the four times tell the others", () => {
  assert.equal(told(pair("fast"), { slow: 12, opposite: 4 }), 6);
  assert.equal(told(pair("fast"), { opposite: 6, same: 30 }), 10);
  assert.equal(told(pair("slow"), { opposite: 6, same: 30 }), 15);
  assert.equal(told(pair("same"), { fast: 4, slow: 12 }, ring("clockwise")), 6);
  assert.equal(told(pair("first"), { after: [5, 20] }, ring("anticlockwise")), 10);
  assert.match(
    String(told(pair("first"), { after: [5, 10] })),
    /square of the time is 50, of no whole/,
  );
  assert.equal(told(pair("opposite"), { fast: 8, slow: 8 }), 4);
  assert.match(
    String(told(pair("opposite"), { fast: 1, slow: 2 })),
    /2\/3, which no decimal writes/,
  );
  assert.deepEqual(prove("motion", ring("clockwise"), pair("same"), { fast: 4, slow: 12 }).reads, [
    "places",
    "movers[0]",
    "movers[1]",
  ]);
});

test("the times of two on a ring agree with running round it", () => {
  for (let fast = 1; fast <= 12; fast++)
    for (let slow = fast; slow <= 24; slow++) {
      // A ring of fast x slow units: in a unit of time the fast one goes slow units, the slow one fast.
      const length = fast * slow;
      const all: Record<string, number> = { fast, slow, opposite: length / (slow + fast) };
      if (slow > fast) all.same = length / (slow - fast);
      for (const want of Object.keys(all))
        for (const a of Object.keys(all))
          for (const b of Object.keys(all)) {
            if (a >= b || a === want || b === want) continue;
            if (![all[a], all[b]].every(Number.isInteger)) continue;
            const got = told(pair(want), { [a]: all[a], [b]: all[b] });
            close(got, all[want]!, `${want} of ${a} ${all[a]}, ${b} ${all[b]}`);
          }
    }
  // Towards each other from one place: t until they meet, then each goes what the other has gone.
  for (const [u, v, t] of [
    [1, 2, 6],
    [3, 2, 12],
    [5, 1, 10],
  ] as const) {
    const after = [(v * t) / u, (u * t) / v];
    if (after.every(Number.isInteger)) assert.equal(told(pair("first"), { after }), t);
  }
});

test("two on a ring refuse times that give no two, or two named the other way round", () => {
  for (const [want, givens, problem, scene] of [
    [
      "slow",
      { fast: 12, opposite: 4 },
      /^givens: fast would need 12 for a round and slow 6; call them/,
    ],
    ["fast", { slow: 4, opposite: 4 }, /^givens: no two on a ring meet by these times/],
    ["slow", { fast: 12, same: 12 }, /^givens: no two on a ring meet/],
    ["slow", { opposite: 30, same: 6 }, /^givens: no two on a ring meet/],
    ["opposite", { fast: 12, slow: 6 }, /call them the other way round/],
    ["same", { fast: 6, slow: 6 }, /^givens: two equally fast that go the same way never meet/],
    ["fast", { slow: 12 }, /^givens: give exactly two of/],
    ["fast", { slow: 12, opposite: 4, same: 12 }, /^givens: give exactly two of/],
    ["fast", { slow: 12, fast: 4 }, /^givens\.fast: is what is asked/],
    ["first", { after: [5] }, /^givens\.after: must hold at least 2/],
    ["first", { after: [5, 0] }, /^givens\.after\[1\]: must be from 1/],
    [
      "first",
      { slow: 12, opposite: 4 },
      /^givens\.slow: not a member of the givens of ring-pair that asks first/,
    ],
    ["fast", undefined, /^givens: must be the numbers of ring-pair/],
    [
      "fast",
      { slow: 12, opposite: 4 },
      /^movers: the two go the same way in the scene/,
      ring("clockwise"),
    ],
    [
      "same",
      { slow: 12, fast: 4 },
      /^movers: the two go opposite ways in the scene/,
      ring("anticlockwise"),
    ],
    ["first", { after: [5, 20] }, /^movers: the two go the same way/, ring("clockwise")],
    [
      "fast",
      { slow: 12, opposite: 4 },
      /^movers: ring-pair is of two on a ring/,
      { ...ring("clockwise"), movers: ring("clockwise").movers.slice(0, 1) },
    ],
    [
      "fast",
      { slow: 12, opposite: 4 },
      /^rate: ring-pair takes its numbers from the givens/,
      ring("anticlockwise", {}, [4, 3]),
    ],
  ] as const)
    assert.match(refused(pair(want), givens, scene), problem, JSON.stringify(givens));
});

// --- where two on a ring can meet -------------------------------------------------------------

const places = (want: string, which?: string) => ({
  ask: "meet-places",
  want,
  ...(which === undefined ? {} : { which }),
});

test("two who go round for ever meet at a few places, told by the speeds of a scene or of the givens", () => {
  assert.equal(told(places("places"), { speeds: [3, 2], ways: "opposite" }), 5);
  assert.equal(told(places("places"), { speeds: [5, 2], ways: "same" }), 3);
  assert.equal(told(places("apart"), { speeds: [4, 3], ways: "opposite", length: 350 }), 50);
  assert.equal(
    told(places("home"), { speeds: [5, 3], ways: "opposite" }, ring("anticlockwise")),
    8,
  );
  const drawn = ring("anticlockwise", {}, [4, 3]);
  assert.equal(told(places("places"), undefined, drawn), 7);
  assert.equal(told(places("apart"), undefined, drawn), 50);
  assert.equal(told(places("home"), undefined, ring("clockwise", {}, [7.5, 2.5])), 2);
  assert.equal(told(places("places"), undefined, ring("clockwise", {}, [2.5, 7.5])), 2);
  assert.deepEqual(prove("motion", drawn, places("places")).reads, [
    "places",
    "movers[0]",
    "movers[1]",
    "length",
  ]);
});

test("the places and the first meeting at the start agree with going round", () => {
  for (let p = 1; p <= 9; p++)
    for (let r = 1; r <= 9; r++)
      for (const ways of ["opposite", "same"]) {
        const wins = ways === "opposite" ? p + r : Math.abs(p - r);
        if (wins === 0) continue;
        // In parts of 1/wins of the round: at the k-th meeting the first one has gone k x p of them.
        const spots = new Set<number>();
        let home = 0;
        for (let k = 1; k <= 4 * wins; k++) {
          const spot = (k * p) % wins;
          if (spot === 0 && home === 0) home = k;
          spots.add(spot);
        }
        const what = `${p} ${r} ${ways}`;
        const g = { speeds: [p, r], ways };
        assert.equal(told(places("places"), g), spots.size, what);
        assert.equal(told(places("home"), g), home, what);
        const sorted = [...spots].sort((a, b) => a - b);
        if (sorted.length > 1)
          close(told(places("apart"), { ...g, length: 360 }), (360 * sorted[1]!) / wins, what);
      }
});

test("the numbers of places lead back to the round of the slower one", () => {
  assert.equal(told(places("lap"), { opposite: 7, same: 3, lap: 6 }), 15);
  assert.equal(told(places("lap", "least"), { opposite: 7, lap: 12 }), 16);
  assert.equal(told(places("lap", "most"), { opposite: 7, lap: 12 }), 72);
  assert.equal(told(places("lap", "most"), { same: 2, lap: 12 }, ring("clockwise")), 36);
  // 2 to 1, or 3 to 1, are the only two speeds of 3 and of 4 places.
  assert.equal(told(places("lap"), { opposite: 3, lap: 12 }), 24);
  assert.equal(told(places("lap"), { opposite: 4, lap: 12 }), 36);
  for (let opposite = 3; opposite <= 20; opposite++) {
    // Every two speeds up to 40 that give so many places, by meet-places itself.
    const laps = new Map<number, Set<number>>();
    for (let p = 2; p <= 40; p++)
      for (let r = 1; r < p; r++) {
        const count = (ways: string) => told(places("places"), { speeds: [p, r], ways }) as number;
        if (p + r > 40 || count("opposite") !== opposite) continue;
        const same = count("same");
        laps.set(same, (laps.get(same) ?? new Set()).add(Math.round((60 * p * 1e6) / r)));
      }
    const all = [...laps.values()].flatMap((set) => [...set]);
    const g = { opposite, lap: 60 };
    assert.equal(Math.round(exact(told(places("lap", "least"), g)) * 1e6), Math.min(...all));
    assert.equal(Math.round(exact(told(places("lap", "most"), g)) * 1e6), Math.max(...all));
    for (let same = 1; same < opposite; same++) {
      const set = laps.get(same);
      if (!set) assert.match(refused(places("lap"), { ...g, same }), /^givens: no two speeds give/);
      else {
        assert.equal(set.size, 1);
        const lap = exact(told(places("lap"), { ...g, same }));
        assert.ok(set.has(Math.round(lap * 1e6)));
      }
    }
  }
});

test("a round that several speeds fit cannot be told, and meet-places refuses what never meets", () => {
  const open = prove("motion", undefined, places("lap"), { opposite: 7, lap: 12 });
  assert.ok(!open.proved);
  assert.deepEqual(open.candidates, [{ number: 16 }, { number: 30 }, { number: 72 }]);
  const thirds = prove("motion", undefined, places("lap"), { opposite: 7, lap: 1 });
  assert.ok(!thirds.proved && thirds.why.startsWith("the slower one may need 4/3, 2.5, 6 for"));
  assert.deepEqual(thirds.candidates[0], { text: "4/3" });
  const behind = prove("motion", undefined, places("lap"), { same: 2, lap: 12 });
  assert.ok(!behind.proved && behind.why.includes("16.8, 20, 36 and more"));
  const fair = { speeds: [3, 2], ways: "opposite" };
  for (const [question, givens, problem, scene] of [
    [
      places("places"),
      { speeds: [4, 4], ways: "same" },
      /^question: two equally fast .* never meet/,
    ],
    [places("places"), undefined, /never meet/, ring("clockwise", {}, [4, 4])],
    [
      places("apart"),
      { speeds: [4, 3], ways: "same", length: 70 },
      /^question\.want: they meet at the start alone/,
    ],
    [places("apart"), fair, /^givens\.length: must be a whole number/],
    [places("places"), { ...fair, length: 70 }, /^givens\.length: not a member/],
    [places("places"), { ...fair, ways: "both" }, /^givens\.ways: must be one of opposite, same/],
    [places("places"), { ...fair, speeds: [3] }, /^givens\.speeds: must hold at least 2/],
    [places("places"), undefined, /^givens: must be the numbers of meet-places that asks places/],
    [places("places", "least"), fair, /^question\.which: only want "lap"/],
    [places("places"), fair, /^givens\.speeds: not a member/, ring("anticlockwise", {}, [4, 3])],
    [places("places"), fair, /^movers: the two go the same way in the scene/, ring("clockwise")],
    [
      places("places"),
      undefined,
      /^track: meet-places reads a ring, not a road/,
      {
        kind: "motion",
        places: [
          { at: 0, label: "A" },
          { at: 5, label: "B" },
        ],
        movers: [{ thing: "person.boy", from: "A", way: "right", speed: 5 }],
      },
    ],
    [
      places("places"),
      undefined,
      /^question\.ask: the picture shows "\?" for the length round/,
      ring("anticlockwise", { ask: "length" }, [4, 3]),
    ],
    [
      places("places"),
      undefined,
      /^hills: meet-places reads movers/,
      { kind: "motion", hills: ["up", "down", "up"], places: [{ label: "A" }, { label: "B" }] },
    ],
    [places("lap"), { lap: 6 }, /^givens: give opposite, same or both/],
    [places("lap"), { opposite: 2, lap: 6 }, /^givens\.opposite: must be from 3/],
    [places("lap"), { opposite: 8, same: 3, lap: 6 }, /^givens: no two speeds give/],
    [places("lap"), { opposite: 9, same: 3, lap: 6 }, /^givens: no two speeds give/],
    [places("lap", "least"), { same: 3, lap: 6 }, /^question\.which: by same alone .* no least/],
    [
      places("lap", "least"),
      { opposite: 7, same: 3, lap: 6 },
      /^question\.which: opposite and same together/,
    ],
    [
      places("lap", "first"),
      { opposite: 7, lap: 6 },
      /^question\.which: must be one of least, most/,
    ],
    [places("lap"), { opposite: 7, lap: 6 }, /^movers: the two go the same way/, ring("clockwise")],
    [places("lap"), undefined, /^givens: must be the numbers of meet-places that asks lap/],
  ] as const)
    assert.match(refused(question, givens, scene), problem, JSON.stringify(givens));
  const late = ring("clockwise", {}, [4, 3]);
  (late.movers[0] as { start?: number }).start = 2;
  assert.match(refused(places("places"), undefined, late), /start together; leave start out/);
});
