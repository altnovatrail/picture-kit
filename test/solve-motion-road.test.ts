import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { turns } from "./uses.ts";

const told = (question: unknown, givens?: unknown, scene?: unknown) => {
  const proof = prove("motion", scene, question, givens);
  return proof.proved ? (proof.answer as { number: number }).number : proof.why;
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
  assert.ok(typeof a === "number" && Math.abs(a - b) < 1e-9, `${what}: ${String(a)}, not ${b}`);

const untold = (...movers: object[]) => ({
  kind: "motion",
  rate: "untold",
  places: [
    { at: 0, label: "Farm" },
    { at: 10, label: "Square" },
  ],
  movers,
});
const right = { thing: "transport.bus", label: "Bus", from: "Farm", way: "right" };
const left = { thing: "person.girl", label: "Ann", from: "Square", way: "left" };

// --- hills ------------------------------------------------------------------------------------

const hills = (want: string) => ({ ask: "hills", want });
const path = (...ways: string[]) => ({
  kind: "motion",
  hills: ways,
  places: [{ label: "A" }, { label: "B" }],
});

test("a path over hills nobody measures is found from the times there and back", () => {
  const scene = path("up", "down", "up", "down", "up");
  assert.equal(told(hills("length"), { up: 3, down: 6, both: 8 }, scene), 16);
  assert.equal(told(hills("length"), { up: 3, down: 6, there: 4, back: 5 }), 18);
  assert.equal(told(hills("up-there"), { up: 3, down: 6, there: 4, back: 5 }), 6);
  assert.equal(told(hills("more-down"), { up: 3, down: 6, later: 1 }), 6);
  assert.equal(told(hills("time"), { up: 3, down: 4, length: 12 }), 7);
  const level = path("up", "level", "down");
  assert.equal(told(hills("length"), { up: 3, down: 6, level: 4, both: 5 }, level), 10);
  assert.equal(told(hills("time"), { up: 3, down: 6, level: 4, length: 10 }), 5);
  // How much more goes down shows in the two times alone, whatever level ground costs.
  assert.equal(told(hills("more-down"), { up: 3, down: 6, level: 5, later: 1 }, level), 6);
  assert.equal(told(hills("more-down"), { up: 3, down: 6, level: 5, length: 7, later: 1 }), 6);
  const task = {
    solver: "motion",
    scene,
    question: hills("length"),
    givens: { up: 3, down: 6, both: 8 },
    options: [4, 16, 18, 32, 36].map((number) => ({ number })),
    key: 1,
  };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
});

test("the hills agree with walking every path there and back, whatever two things are told", () => {
  // In an hour 3 km up, 6 down and 4 on the level: 12 km take 4, 2 and 3 hours.
  const speeds = { up: 3, down: 6 };
  for (let u = 0; u <= 4; u++)
    for (let d = 0; d <= 4; d++)
      for (let l = 0; l <= 2; l++) {
        const [there, back] = [4 * u + 2 * d + 3 * l, 2 * u + 4 * d + 3 * l];
        const all: Record<string, number> = {
          there,
          back,
          both: there + back,
          later: back - there,
          length: 12 * (u + d + l),
        };
        const truth: Record<string, number> = {
          length: all.length!,
          time: all.both!,
          "up-there": 12 * u,
          "more-down": 12 * (d - u),
        };
        const level = l > 0 ? { level: 4 } : {};
        const keys = Object.keys(all).filter((key) => all[key]! > 0);
        const sets = keys.flatMap((a, i) => [[a], ...keys.slice(i + 1).map((b) => [a, b])]);
        const answers = new Set<string>();
        for (const set of sets)
          for (const want of Object.keys(truth)) {
            const givens = {
              ...speeds,
              ...level,
              ...Object.fromEntries(set.map((k) => [k, all[k]])),
            };
            let got: unknown;
            try {
              got = told(hills(want), givens);
            } catch {
              continue;
            }
            answers.add(want);
            assert.equal(got, truth[want], `${want} of ${JSON.stringify(givens)}`);
          }
        if (u + d + l === 0) continue;
        const expected = ["length", "time"];
        if (l === 0) expected.push("up-there");
        if (d >= u) expected.push("more-down");
        assert.deepEqual([...answers].sort(), expected.sort(), `${u} ${d} ${l}`);
      }
});

test("the hills refuse what does not follow, contradicts or is told already", () => {
  const two = { up: 3, down: 6 };
  const level = path("up", "level", "down");
  for (const [want, givens, problem, scene] of [
    [
      "length",
      { ...two, level: 5, both: 5 },
      /^givens\.level: a unit of level road costs 0\.4/,
      level,
    ],
    ["time", { ...two, level: 5, length: 5 }, /^givens\.level: /],
    ["length", { ...two, there: 4 }, /^givens: do not tell how long there and back takes/],
    ["up-there", { ...two, both: 8 }, /^givens: do not tell how much longer the way back takes/],
    ["more-down", { ...two, both: 8 }, /^givens: do not tell how much longer the way back takes/],
    ["up-there", { ...two, level: 4, both: 5, later: 1 }, /^question\.want: how much is level/],
    ["more-down", { ...two, there: 5, back: 4 }, /^question\.want: .* more of the road goes up/],
    ["length", { ...two, both: 8, length: 16 }, /^givens\.length: is what is asked/],
    ["time", { ...two, both: 8 }, /^givens\.both: is what is asked/],
    [
      "up-there",
      { ...two, both: 8, length: 20 },
      /^givens\.both: a way of 20 there and back takes 10/,
    ],
    ["length", { ...two, there: 1, back: 5 }, /^givens: the way back differs .* more than any/],
    ["length", { ...two, there: 9, both: 8 }, /^givens: the way back differs/],
    // All down on the way there: so without a picture, but this one goes up too.
    [
      "length",
      { ...two, there: 1, back: 2 },
      /^givens: the way back differs/,
      path("up", "down", "up"),
    ],
    ["more-down", { ...two, level: 4, later: 1 }, /never goes down/, path("up", "level", "up")],
    // 6 more go down than up, on a road of no more than 6, and a piece of it is level.
    ["more-down", { ...two, level: 5, length: 6, later: 1 }, /differs from the way there by more/],
    [
      "length",
      { ...two, level: 4, there: 5, back: 4 },
      /never goes up/,
      path("down", "level", "down"),
    ],
    ["length", { ...two, both: 8 }, /^givens\.level: the road has level pieces/, level],
    [
      "length",
      { ...two, level: 4, both: 8 },
      /^givens\.level: no piece of the road is level/,
      path("up", "down", "up"),
    ],
    ["length", { up: 6, down: 6, both: 8 }, /^givens\.up: must be less than down/],
    ["length", { down: 6, both: 8 }, /^givens\.up: must be a whole number/],
    ["length", { ...two }, /^givens: give one or two of there, back, both, later and length/],
    ["more-down", { ...two, there: 4, back: 5, both: 9 }, /^givens: give one or two of/],
    ["length", { ...two, both: 8.5 }, /^givens\.both: must be a whole number/],
    ["length", { ...two, both: 8, far: 1 }, /^givens\.far: not a member of the givens of hills/],
    ["length", undefined, /^givens: must be the numbers of hills, as \{"up": 3/],
    [
      "height",
      { ...two, both: 8 },
      /^question\.want: must be one of length, time, up-there, more-down/,
    ],
    [
      "length",
      { ...two, both: 8 },
      /^hills: the question reads a road of hills/,
      untold(right, left),
    ],
  ] as const)
    assert.match(refused(hills(want), givens, scene), problem, JSON.stringify(givens));
  assert.equal(told(hills("length"), { ...two, there: 1, back: 2 }), 6);
  assert.equal(told(hills("length"), { up: 3, down: 7, both: 8 }), 16.8);
  assert.match(
    String(told(hills("length"), { up: 3, down: 4, both: 8 })),
    /^the answer is 96\/7, which no decimal writes$/,
  );
  assert.match(
    refused({ ...hills("length"), of: 1 }, { ...two, both: 8 }),
    /^question\.of: not a member/,
  );
});

// --- a usual day ------------------------------------------------------------------------------

const day = (want: string) => ({ ask: "usual-day", want });

test("a day beside a usual one tells how long they walked and where the car turned", () => {
  const met = untold(right, left);
  assert.equal(told(day("walk"), { early: 40, home: 10 }, met), 35);
  assert.equal(told(day("times"), { early: 40, home: 10 }), 7);
  assert.equal(told(day("walk"), { early: 0, late: 30, home: -20 }, met), 25);
  assert.equal(told(day("early"), { walk: 25, home: 10 }), 30);
  assert.equal(told(day("meet"), { home: 12 }), 6);
  assert.equal(told(day("home"), { early: 40, walk: 35 }), 10);
  const proof = prove("motion", met, day("walk"), { early: 40, home: 10 });
  assert.deepEqual(proof.reads, ["places", "movers[0]", "movers[1]"]);
});

test("a usual day agrees with driving both days minute by minute", () => {
  // The car needs 60 minutes; who walks needs times as long for the same piece of road.
  for (let times = 1; times <= 7; times += 2)
    for (let late = 0; late <= 24; late += 4)
      for (let early = 0; early <= 60; early += 5) {
        // At the place at 0 on a usual day; they meet where both have come to, m minutes of driving off.
        let walk = -1;
        for (let m = 0.25; m < 60 && walk < 0; m += 0.25)
          if (-early + times * m === late - m) walk = times * m;
        if (walk < 0) continue;
        const m = walk / times;
        const home = 60 - (late - m + (60 - m));
        if (![walk, home].every(Number.isInteger)) continue;
        const what = `${times} times, ${late} late, ${early} early`;
        assert.equal(told(day("walk"), { early, late, home }), walk, what);
        assert.equal(told(day("early"), { late, home, walk }), early, what);
        assert.equal(told(day("home"), { early, late, walk }), home, what);
        assert.equal(told(day("meet"), { early, late, walk }), m, what);
        assert.equal(told(day("times"), { early, late, home, walk }), times, what);
      }
});

test("a usual day refuses what contradicts it, what is asked and a picture of something else", () => {
  for (const [want, givens, problem, scene] of [
    ["walk", { early: 40, home: 0 }, /^givens: the car would turn 0 minutes after its usual end/],
    ["walk", { early: 40, late: 5, home: -20 }, /would turn 7\.5 minutes after/],
    ["walk", { early: 0, home: 10 }, /^givens: the car meets them before they set off/],
    ["early", { late: 30, home: 10, walk: 5 }, /^givens: they would be at the place later/],
    [
      "times",
      { early: 40, home: 10, walk: 30 },
      /^givens\.walk: they walk 35 minutes by the others, not 30/,
    ],
    ["walk", { early: 40 }, /^givens: do not tell walk; give two of/],
    ["walk", { home: 10 }, /^givens: do not tell walk; give one of early and walk too/],
    ["walk", { early: 40, home: 10, walk: 35 }, /^givens\.walk: is what is asked/],
    ["walk", { early: -1, home: 10 }, /^givens\.early: must be from 0 to 10000/],
    ["walk", undefined, /^givens: must be the numbers of usual-day/],
    ["ride", { early: 40, home: 10 }, /^question\.want: must be one of/],
    ["walk", { early: 40, home: 10 }, /^movers: usual-day is of two/, untold(right)],
    [
      "walk",
      { early: 40, home: 10 },
      /^movers: usual-day is of two/,
      untold(right, { ...left, from: "Farm", way: "right" }),
    ],
    [
      "walk",
      { early: 40, home: 10 },
      /^movers\[0\]\.turns: usual-day does not read it/,
      untold({ ...right, turns: true }, left),
    ],
    [
      "walk",
      { early: 40, home: 10 },
      /^clock: usual-day takes its times from the givens/,
      { ...untold(right, left), clock: "8:00" },
    ],
    ["walk", { early: 40, home: 10 }, /^hills: usual-day reads movers/, path("up", "down", "up")],
    [
      "walk",
      { early: 40, home: 10 },
      /^question\.ask: the picture shows "\?" for the speed of Bus; ask speed of it\nrate: usual-day takes its numbers/,
      {
        ...untold({ ...right, speed: 5 }, { ...left, speed: 2 }),
        rate: "each",
        ask: "movers[0].speed",
      },
    ],
  ] as const)
    assert.match(refused(day(want), givens, scene), problem, JSON.stringify(givens));
});

// --- one ride for two or three ----------------------------------------------------------------

const share = (want: string, of?: number) => ({
  ask: "share-a-ride",
  want,
  ...(of === undefined ? {} : { of }),
});

test("one ride shared by two or three brings all there together", () => {
  const camp = { way: 6000, walk: [100, 100], ride: 500, back: true };
  assert.equal(told(share("time"), camp), 24);
  assert.equal(told(share("ride", 1), camp), 4500);
  const two = { way: 12, walk: [4, 4], ride: 12 };
  assert.equal(told(share("lies"), two), 1);
  assert.equal(told(share("ride", 0), { way: 18, walk: [4, 6], ride: 12 }), 12);
  assert.equal(told(share("ride", 1), { way: 18, walk: [4, 6], ride: 12 }), 6);
  // In metres and minutes: a third of the way each, 70 minutes.
  const three = { way: 9000, walk: [100, 100, 100], ride: 300 };
  assert.equal(told(share("time"), three), 70);
  assert.equal(told(share("ride", 2), three), 3000);
  const scene = untold(right, { ...right, label: "Ann" });
  const proof = prove("motion", scene, share("time"), two);
  assert.deepEqual(proof.reads, ["places", "movers[0]", "movers[1]"]);
});

test("no way of riding and leaving the thing by the road, piece by piece, is faster", () => {
  /** least tries for each of 8 pieces who rides it, each waiting where the thing is not there yet. */
  const least = (walk: number[], ride: number): number => {
    const pieces = 8;
    let best = Number.POSITIVE_INFINITY;
    for (let plan = 0; plan < walk.length ** pieces; plan++) {
      const at = walk.map(() => 0);
      let thing = 0;
      for (let k = 0, rest = plan; k < pieces; k++, rest = Math.floor(rest / walk.length)) {
        const who = rest % walk.length;
        const from = Math.max(at[who]!, thing);
        walk.forEach((v, i) => {
          at[i] = i === who ? from + 1 / ride : at[i]! + 1 / v;
        });
        thing = at[who]!;
      }
      best = Math.min(best, Math.max(...at));
    }
    return best;
  };
  for (const [walk, ride] of [
    [[4, 4], 12],
    [[3, 3], 8],
    [[2, 4], 8],
    [[4, 2], 8],
    [[5, 5, 5], 10],
    [[6, 4], 12],
    [[5, 4, 4], 10],
  ] as const) {
    const g = { way: 4000, walk: walk.map((v) => 500 * v), ride: 500 * ride };
    const [time, rides] = [told(share("time"), g), walk.map((_, i) => told(share("ride", i), g))];
    const tried = least([...walk], ride);
    const what = JSON.stringify(g);
    // Where all rides are whole pieces the best plan is among those tried; else none beats it.
    if (rides.every((r) => exact(r) % 500 === 0)) close(exact(time), tried, what);
    else assert.ok(tried >= exact(time) - 1e-9, what);
  }
});

test("a driver who comes back brings both groups there together, and no other place to turn is better", () => {
  for (const [v, r] of [
    [1, 5],
    [1, 3],
    [2, 6],
    [3, 5],
  ] as const) {
    const way = 1000;
    let best = Number.POSITIVE_INFINITY;
    for (let drop = 1; drop <= way; drop++) {
      const out = drop / r;
      // The second group has walked on while the bus drove out, and the two come towards each other.
      const met = out + (drop - v * out) / (v + r);
      best = Math.min(best, Math.max(out + (way - drop) / v, met + (way - v * met) / r));
    }
    const g = { way, walk: [v, v], ride: r, back: true };
    const time = told(share("time"), g);
    assert.ok(best >= exact(time) - 1e-9 && best - exact(time) < 1, JSON.stringify(g));
  }
});

test("a shared ride refuses three who cannot share alike, and a scene of other ways", () => {
  const two = { way: 12, walk: [4, 4], ride: 12 };
  for (const [question, givens, problem, scene] of [
    [share("time"), { ...two, walk: [1, 1, 11] }, /^givens\.walk\[2\]: is there before the others/],
    [share("time"), { ...two, way: 30, walk: [5, 4, 11] }, /^givens\.walk\[2\]: /],
    [share("time"), { ...two, ride: 4 }, /^givens\.ride: must be more than any of them walks/],
    [share("time"), { ...two, walk: [4] }, /^givens\.walk: must hold at least 2/],
    [share("time"), { ...two, walk: [4, 4, 4, 4] }, /^givens\.walk: must hold at most 3/],
    [share("time"), { ...two, walk: [4, 5], back: true }, /^givens\.back: a driver comes back/],
    [share("time"), { ...two, back: false }, /^givens\.back: must be true/],
    [share("lies"), { ...two, back: true }, /^question\.want: lies asks of two people/],
    [share("lies"), { ...two, walk: [4, 4, 4] }, /^question\.want: lies asks of two people/],
    [share("ride"), two, /^question\.of: must be a whole number/],
    [share("ride", 2), two, /^question\.of: must be from 0 to 1/],
    [share("time", 0), two, /^question\.of: only want "ride"/],
    [share("time"), undefined, /^givens: must be the numbers of share-a-ride/],
    [
      share("time"),
      two,
      /^movers: share-a-ride is of movers that set off from one place/,
      untold(right, left),
    ],
    [
      share("time"),
      two,
      /^movers: share-a-ride is of movers that all go one way/,
      {
        ...untold(right, { ...right, label: "Ann", way: "left" }),
        open: "left",
      },
    ],
  ] as const)
    assert.match(refused(question, givens, scene), problem, JSON.stringify(givens));
});

// --- ways in the same time --------------------------------------------------------------------

const pair = (a: string, b: string, x: number, y: number) => ({ of: [a, b], go: [x, y] });
const go = (of: string, goes: number, ...pairs: object[]) => ({ pairs, while: { of, goes } });

test("ways in the same time follow any chain of pairs", () => {
  const skate = pair("Ravi", "Sofi", 200, 160);
  const of = (name: string, left?: number) => ({
    ask: "ways-while",
    of: name,
    ...(left === undefined ? {} : { left }),
  });
  assert.equal(told(of("Sofi", 200), go("Ravi", 240, skate)), 8);
  assert.equal(told(of("Sofi"), go("Ravi", 240, skate)), 192);
  assert.equal(told(of("Ravi"), go("Sofi", 40, skate)), 50);
  assert.equal(told(of("Sofi", 192), go("Ravi", 240, skate)), 0);
  const [ab, bc] = [pair("A", "B", 100, 90), pair("B", "C", 100, 80)];
  assert.equal(told(of("C"), go("A", 100, ab, bc)), 72);
  assert.equal(told(of("A"), go("C", 72, bc, ab)), 100);
  assert.equal(told(of("C"), go("A", 50, bc, pair("C", "A", 72, 100))), 36);
  assert.equal(told(of("C"), go("A", 100, ab, bc, pair("C", "A", 36, 50))), 72);
  assert.match(
    String(told(of("C"), go("A", 100, ab, bc, pair("A", "C", 10, 7)))),
    /contradict each other on A and C/,
  );
  assert.match(
    String(told(of("C"), go("A", 100, ab, pair("C", "D", 1, 2)))),
    /no chain of pairs ties C to A/,
  );
  assert.match(String(told(of("E"), go("A", 100, ab))), /no chain of pairs ties E to A/);
  assert.match(
    String(told(of("Sofi", 100), go("Ravi", 240, skate))),
    /Sofi goes 192, more than 100/,
  );
  assert.match(
    String(told(of("B"), go("A", 1, pair("A", "B", 3, 1)))),
    /1\/3, which no decimal writes/,
  );
  // A mover no pair names is one the question does not need, and is not read.
  const scene = untold(
    { ...right, label: "Ravi" },
    { ...right, thing: "person.girl", label: "Sofi" },
    left,
  );
  const proof = prove("motion", scene, of("Sofi"), go("Ravi", 240, skate));
  assert.deepEqual(proof.reads, ["places", "movers[0]", "movers[1]"]);
  for (const [question, givens, problem, drawn] of [
    [of("Ravi"), go("Ravi", 240, skate), /^givens\.while\.of: is the one whose way is asked/],
    [of("Sofi"), { pairs: [skate] }, /^givens\.while: must say how far one goes/],
    [
      of("Sofi"),
      { ...go("Ravi", 240, skate), pairs: ["Ravi"] },
      /^givens\.pairs\[0\]: must be two/,
    ],
    [
      of("Sofi"),
      go("Ravi", 240, pair("Ravi", "Ravi", 1, 2)),
      /^givens\.pairs\[0\]\.of: names one twice/,
    ],
    [
      of("Sofi"),
      go("Ravi", 240, pair("Ravi", "Sofi", 0, 2)),
      /^givens\.pairs\[0\]\.go\[0\]: must be from 1/,
    ],
    [of("Sofi"), go("Ravi", 200, skate), /^givens\.pairs\[0\]: tells the answer as it stands/],
    [
      of("Sofi"),
      go("Ravi", 240, skate, pair("Sofi", "Ravi", 4, 5)),
      /^givens\.pairs\[1\]: is of the same two as pairs\[0\]/,
    ],
    [of("Sofi"), undefined, /^givens: must be the numbers of ways-while/],
    [of("Sofi", 0), go("Ravi", 240, skate), /^question\.left: must be from 1/],
    [
      of("Mia"),
      go("Ravi", 240, skate),
      /^question\.of: no mover of the scene is labelled Mia/,
      scene,
    ],
  ] as const)
    assert.match(refused(question, givens, drawn), problem);
});
