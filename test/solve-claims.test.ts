import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { type ClaimsGivens, claimsSolver } from "../src/solve/claims.ts";
import { onOneLine, stringsOf } from "../src/solve/claims-board.ts";
import { bounds, endings } from "../src/solve/claims-play.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { turns } from "./uses.ts";

const players: [string, string] = ["Ama", "Ben"];
const red = { thing: { ball: "red" } };
const blue = { thing: { ball: "blue" } };

/** board reads rows of letters: "x" no square, "." an unnamed one, r and b balls, "#" one named by the next number. */
const board = (...rows: string[]) => {
  let next = 0;
  const cell = { x: null, ".": "", r: red, b: blue } as Record<string, unknown>;
  return {
    kind: "grid",
    cells: rows.map((row) => [...row].map((c) => (c === "#" ? String(++next) : cell[c]))),
  };
};
const full = (rows: number, columns: number) =>
  board(...Array.from({ length: rows }, () => "#".repeat(columns)));
const ring = (count: number, more = {}) => ({ kind: "round", count, ...more });
const graph = (nodes: [string, number, number, object?][], edges: string[] = []) => ({
  kind: "graph",
  nodes: nodes.map(([id, x, y, more]) => ({ id, at: [x, y], ...more })),
  ...(edges.length > 0 ? { edges: edges.map((e) => ({ from: e[0], to: e[1] })) } : {}),
});
const first = { ask: "first-move" };
const outcome = { ask: "outcome" };
const fewest = { ask: "fewest-turns" };
const plan = (mirror: string, after?: unknown) => ({
  ask: "plan-holds",
  mirror,
  ...(after === undefined ? {} : { after }),
});
const last = { game: "last", players };
const apart = { ...last, apart: true };
const both = { game: "line", sets: { row: 3 }, goal: "both", players };
const second = { ...both, goal: "second" };
const ten = Array.from({ length: 10 }, (_, i) => i + 1);

const ask = (scene: unknown, question: unknown, givens: unknown) =>
  prove("claims", scene, question, givens);
const answer = (scene: unknown, question: unknown, givens: unknown) => {
  const proof = ask(scene, question, givens);
  return proof.proved ? Object.values(proof.answer)[0] : proof.why;
};
const refused = (scene: unknown, question: unknown, givens: unknown) => {
  try {
    ask(scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const always = (name: string) => `${name}, however they play`;
const careless = (name: string) => `${name}, but careless moves can change that`;

const pegs: [string, number, number][] = (
  [
    [2, 0],
    [4, 0],
    [6, 2],
    [6, 4],
    [4, 6],
    [2, 6],
    [0, 4],
    [0, 2],
  ] as const
).map(([x, y], i) => ["ABCDEFGH"[i]!, x, y]);
const threats = {
  kind: "grid",
  cells: [
    [null, "1", red, null],
    [red, blue, "2", "3"],
    ["4", "5", "6", "7"],
    [null, "8", blue, null],
  ],
};

test("the topic's examples prove their keys under every order of the options", () => {
  const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
  const tasks = [
    { scene: full(3, 5), question: first, givens: apart, options: numbers(1, 3, 7, 8, 15), key: 3 },
    {
      scene: graph(pegs),
      question: outcome,
      givens: { game: "strings", players },
      options: [
        always("Ama"),
        careless("Ama"),
        always("Ben"),
        careless("Ben"),
        "Whoever first joins two pegs straight across",
      ].map((text) => ({ text })),
      key: 0,
    },
    {
      scene: board("x##", "###", "###", "###"),
      question: first,
      givens: second,
      options: numbers(4, 5, 7, 8, 10),
      key: 2,
    },
    { scene: threats, question: first, givens: both, options: numbers(2, 3, 5, 6, 8), key: 3 },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "claims", ...task }))
      assert.deepEqual(checkTask(turned), []);
  assert.deepEqual(ask(full(3, 5), first, apart).reads, ["cells"]);
  assert.deepEqual(ask(graph(pegs), outcome, { game: "strings", players }).reads, ["nodes"]);
});

test("first-move on a row, cards, a ring and the nodes of a graph", () => {
  assert.equal(answer(undefined, first, { game: "last", row: 9, take: [1, 2] }), 5);
  const cards = { ...second, cards: ten };
  assert.equal(answer(undefined, first, { ...cards, sets: { sum: 18 } }), 7);
  assert.equal(answer(undefined, first, { ...cards, sets: { sum: 15 } }), 4);
  // A move of two places, in the order of the scene, and a name that is no number.
  assert.equal(answer(undefined, first, { game: "last", row: 4, take: [2] }), "2 and 3");
  const named = { kind: "grid", cells: [["a", { text: "b", fill: "green" }, "c"]] };
  assert.equal(answer(named, first, apart), "b");
  // With 1 and 4 taken on a ring of 7, their neighbours fall, and 6 is the one place left.
  const held = ring(7, {
    numbers: true,
    places: [
      { at: 1, thing: { ball: "red" } },
      { at: 4, thing: { ball: "blue" } },
    ],
  });
  assert.equal(answer(held, first, apart), 6);
  // Stones over a stream: every way goes over B, and the second player takes it otherwise.
  const ways = graph(
    [
      ["S", 0, 2],
      ["A", 2, 0],
      ["B", 4, 2],
      ["C", 2, 4],
      ["D", 2, 2],
      ["T", 6, 2],
    ],
    ["SA", "SC", "SD", "AB", "CB", "DB", "BT"],
  );
  const way = { ...second, sets: { way: ["S", "T"] } };
  assert.equal(answer(ways, first, way), "B");
  assert.equal(answer(ways, outcome, way), careless("Ama"));
  // A node taken already, as a ball or as a circle of its colour, and the turn told by it.
  const nodes = ways.nodes.map((n) => (n.id === "A" ? { ...n, color: "red" } : n));
  assert.equal(answer({ ...ways, nodes }, first, way), "B");
  const ball = ways.nodes.map((n) => (n.id === "A" ? { ...n, look: { ball: "red" } } : n));
  assert.equal(answer({ ...ways, nodes: ball }, first, way), "B");
  const two = ask(full(4, 4), first, both);
  assert.ok(!two.proved && two.candidates.length === 16);
  assert.match(String(answer(undefined, first, { game: "last", row: 3 })), /^3 moves make/);
});

test("who wins, and whether any play can change it", () => {
  const strings = { game: "strings", players };
  const inside = graph([...pegs, ["I", 2.5, 3], ["J", 3.5, 2.5]]);
  assert.equal(answer(graph(pegs), outcome, strings), always("Ama"));
  assert.equal(answer(inside, outcome, strings), always("Ama"));
  assert.equal(stringsOf(inside.nodes.map((n) => n.at as [number, number])), 19);
  for (const [scene, givens] of [
    [ring(12), apart],
    [ring(10), { ...last, take: [2] }],
    [full(4, 4), apart],
    [board("....", "....", "....", "...."), { ...last, take: [2] }],
  ])
    assert.equal(answer(scene, outcome, givens), careless("Ben"));
  assert.equal(answer(undefined, outcome, { ...last, row: 9 }), always("Ama"));
  assert.equal(answer(undefined, outcome, { ...last, row: 20 }), always("Ben"));
  assert.equal(answer(full(4, 4), outcome, { ...both, sets: { row: 4 } }), careless("Nobody"));
  assert.equal(answer(full(4, 4), outcome, both), careless("Ama"));
  // One square is left, and no line can be had any more.
  assert.equal(answer(board("rbr", "rbb", "br#"), outcome, both), always("Nobody"));
});

test("fewest-turns counts the places of the first player at the latest", () => {
  assert.equal(answer(full(4, 4), fewest, both), 3);
  assert.equal(answer(board("x###", "####", "###x"), fewest, both), 4);
  // Those already drawn are counted.
  assert.equal(answer(board("rr#", "bb#"), fewest, both), 3);
  assert.equal(answer(full(3, 3), fewest, both), "the first player cannot be sure of a set");
});

test("plan-holds answers every move at its partner, or finds the one that has no answer", () => {
  assert.equal(answer(full(3, 4), plan("turn"), apart), false);
  assert.equal(answer(full(4, 4), plan("turn"), apart), true);
  assert.equal(answer(full(3, 5), plan("turn", 8), apart), true);
  assert.equal(answer(full(3, 5), plan("turn", "8"), apart), true);
  assert.equal(answer(full(3, 5), plan("turn", 7), apart), false);
  assert.equal(answer(full(3, 5), plan("turn"), apart), false);
  assert.equal(answer(full(4, 4), plan("left-right"), apart), false);
  assert.equal(answer(board("#x#", "#x#"), plan("left-right"), apart), true);
  assert.equal(answer(board("##", "xx", "##"), plan("up-down"), apart), true);
  assert.equal(answer(board("##", "xx", "#x"), plan("up-down"), apart), false);
  // A garland joins two free places: the first takes the middle two of a row.
  const two = { ...last, take: [2] };
  assert.equal(answer(undefined, plan("turn", [5, 6]), { ...two, row: 10 }), true);
  assert.equal(answer(undefined, plan("turn"), { ...two, row: 10 }), false);
  assert.equal(answer(ring(8), plan("turn"), two), true);
  assert.equal(answer(ring(6), plan("up-down"), last), true);
  assert.equal(answer(ring(8), plan("left-right"), last), false);
  assert.equal(answer(ring(7), plan("left-right"), apart), false);
});

// --- brute force ------------------------------------------------------------------------------

type Play = { winner: 0 | 1 | undefined; length: number };

/** everyPlay lists the ends of a game by its moves from a position, each end its winner. */
function* everyPlay<P>(
  at: P,
  mover: 0 | 1,
  moves: (at: P, mover: 0 | 1) => P[],
  over: (at: P, mover: 0 | 1) => { winner: 0 | 1 | undefined } | undefined,
  length = 0,
): Generator<Play> {
  const end = over(at, mover);
  if (end) yield { ...end, length };
  else
    for (const next of moves(at, mover))
      yield* everyPlay(next, mover === 0 ? 1 : 0, moves, over, length + 1);
}

/** played is who wins with best play, by trying every move of every position. */
function played<P>(
  at: P,
  mover: 0 | 1,
  moves: (at: P, mover: 0 | 1) => P[],
  over: (at: P, mover: 0 | 1) => { winner: 0 | 1 | undefined } | undefined,
): 0 | 1 | undefined {
  const end = over(at, mover);
  if (end) return end.winner;
  const other = mover === 0 ? 1 : 0;
  const ends = moves(at, mover).map((next) => played(next, other, moves, over));
  return ends.includes(mover) ? mover : ends.includes(undefined) ? undefined : other;
}

const nameOf = (winner: 0 | 1 | undefined) => (winner === undefined ? "Nobody" : players[winner]!);
const wordsOf = (winner: 0 | 1 | undefined, ends: Iterable<Play>) =>
  new Set([...ends].map((e) => e.winner)).size > 1
    ? careless(nameOf(winner))
    : always(nameOf(winner));

test("games where nobody can move are what playing every game out gives", () => {
  const scenes = [
    full(2, 3),
    full(1, 6),
    board("##x", "###", "x##"),
    board("#x#", "###"),
    ring(6),
    ring(5),
    ring(7),
  ];
  for (const scene of scenes) {
    const at =
      "count" in scene
        ? Array.from({ length: scene.count as number }, (_, i) => [0, i])
        : (scene as ReturnType<typeof board>).cells.flatMap((row, r) =>
            row.flatMap((c, k) => (c === null ? [] : [[r, k]])),
          );
    const near = (a: number, b: number) =>
      "count" in scene
        ? [1, at.length - 1].includes(Math.abs(a - b))
        : Math.abs(at[a]![0]! - at[b]![0]!) + Math.abs(at[a]![1]! - at[b]![1]!) === 1;
    for (const givens of [apart, last, { ...last, take: [2] }, { ...last, take: [1, 2] }]) {
      const take = "take" in givens ? givens.take : [1];
      const moves = (taken: number[]) => {
        const free = at.flatMap((_, i) =>
          taken.includes(i) || ("apart" in givens && taken.some((t) => near(i, t))) ? [] : [i],
        );
        const out = take.includes(1) ? free.map((i) => [...taken, i]) : [];
        if (take.includes(2))
          for (const a of free)
            for (const b of free) if (a < b && near(a, b)) out.push([...taken, a, b]);
        return out;
      };
      const over = (taken: number[], mover: 0 | 1) =>
        moves(taken).length === 0 ? { winner: (1 - mover) as 0 | 1 } : undefined;
      const winner = played<number[]>([], 0, moves, over);
      const name = `${JSON.stringify(scene)} ${JSON.stringify(givens)}`;
      assert.equal(
        answer(scene, outcome, givens),
        wordsOf(winner, everyPlay<number[]>([], 0, moves, over)),
        name,
      );
      if ("count" in scene) continue;
      const winning = moves([]).filter((next) => played(next, 1, moves, over) === 0);
      const proof = ask(scene, first, givens);
      if (winning.length === 1) {
        const words = winning[0]!.map((i) => i + 1);
        assert.ok(proof.proved);
        assert.deepEqual(
          proof.answer,
          words.length === 1 ? { number: words[0] } : { text: words.join(" and ") },
          name,
        );
      } else if (winning.length === 0) assert.ok(proof.proved && "text" in proof.answer);
      else assert.ok(!proof.proved && proof.candidates.length === winning.length, name);
    }
  }
});

test("games of lines are what playing every game out gives", () => {
  const scenes = [
    full(3, 3),
    full(2, 4),
    board("x##", "###", "##x"),
    board("rb#", "###", "##r"),
    board("r##", "#b#", "#r#"),
    board("r###", "#b#x"),
    board("rb##", "####"),
  ];
  for (const scene of scenes) {
    const at = scene.cells.flatMap((row, r) =>
      row.flatMap((c, k) => (c === null ? [] : [{ r, k, c }])),
    );
    const lines: number[][] = [];
    for (const a of at.keys())
      for (const b of at.keys())
        for (const c of at.keys()) {
          const [p, q, s] = [at[a]!, at[b]!, at[c]!];
          const [down, right] = [q.r - p.r, q.k - p.k];
          if (
            a < b &&
            Math.max(Math.abs(down), Math.abs(right)) === 1 &&
            s.r - q.r === down &&
            s.k - q.k === right
          )
            lines.push([a, b, c]);
        }
    const start = at.map(({ c }) => (c === red ? 0 : c === blue ? 1 : undefined));
    const mover = start.filter((v) => v === 0).length > start.filter((v) => v === 1).length ? 1 : 0;
    type At = (0 | 1 | undefined)[];
    const moves = (now: At, who: 0 | 1) =>
      now.flatMap((v, i) =>
        v === undefined ? [now.map((o, j) => (j === i ? who : o)) as At] : [],
      );
    const has = (now: At, who: 0 | 1) => lines.some((l) => l.every((i) => now[i] === who));
    for (const givens of [both, second]) {
      if (givens === second && has(start as At, 1)) continue;
      const over = (now: At): { winner: 0 | 1 | undefined } | undefined => {
        if (givens === both && has(now, 0)) return { winner: 0 };
        if (has(now, 1)) return { winner: 1 };
        return now.includes(undefined) ? undefined : { winner: givens === both ? undefined : 0 };
      };
      const name = `${JSON.stringify(scene)} ${givens.goal}`;
      const winner = played(start as At, mover, moves, over);
      const said = String(answer(scene, outcome, givens));
      assert.ok(said.startsWith(nameOf(winner)), `${name}: ${said}`);
      const seen = new Set<string>();
      const ends = new Set<0 | 1 | undefined>();
      const walk = (now: At, who: 0 | 1) => {
        const key = now.join();
        if (seen.has(key)) return;
        seen.add(key);
        const end = over(now);
        if (end) ends.add(end.winner);
        else for (const next of moves(now, who)) walk(next, who === 0 ? 1 : 0);
      };
      walk(start as At, mover);
      assert.equal(said.endsWith("however they play"), ends.size === 1, name);
      const free = at.flatMap(({ c }, i) => (start[i] === undefined ? [Number(c)] : []));
      const winning = moves(start as At, mover).flatMap((next, i) =>
        played(next, mover === 0 ? 1 : 0, moves, over) === mover ? [free[i]!] : [],
      );
      const proof = ask(scene, first, givens);
      if (winning.length === 1)
        assert.deepEqual(proof.proved && proof.answer, { number: winning[0] }, name);
      else if (winning.length === 0)
        assert.deepEqual(proof.proved && proof.answer, { text: "none" }, name);
      else
        assert.deepEqual(
          !proof.proved && proof.candidates,
          winning.map((number) => ({ number })),
          name,
        );
      if (givens === second) continue;
      /** The first player's counters at the latest, when they hurry and the other holds off. */
      const turnsOf = (now: At, who: 0 | 1): number => {
        const end = over(now);
        if (end) return end.winner === 0 ? now.filter((v) => v === 0).length : 99;
        const next = moves(now, who).map((n) => turnsOf(n, who === 0 ? 1 : 0));
        return who === 0 ? Math.min(...next) : Math.max(...next);
      };
      const turnsMost = turnsOf(start as At, mover);
      assert.equal(
        answer(scene, fewest, givens),
        turnsMost === 99 ? "the first player cannot be sure of a set" : turnsMost,
        name,
      );
    }
  }
});

test("strings that never cross are as many, however they are laid", () => {
  type Point = [number, number];
  const side = (a: Point, b: Point, c: Point) =>
    Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  const nets: Point[][] = [
    [
      [0, 0],
      [4, 0],
      [0, 4],
      [1, 1.5],
    ],
    [
      [0, 0],
      [4, 0],
      [5, 4],
      [1, 5],
    ],
    [
      [0, 0],
      [6, 0],
      [6, 5],
      [0, 6],
      [2, 1.5],
    ],
    [
      [0, 0],
      [6, 1],
      [1, 6],
      [2, 1.5],
      [1.5, 3],
    ],
    [
      [0, 1],
      [3, 0],
      [6, 2],
      [5, 5],
      [1, 6],
    ],
  ];
  for (const points of nets) {
    const lines = points.flatMap((_, a) => points.flatMap((__, b) => (a < b ? [[a, b]] : [])));
    const cross = ([a, b]: number[], [c, d]: number[]) =>
      new Set([a, b, c, d]).size === 4 &&
      side(points[a!]!, points[b!]!, points[c!]!) !== side(points[a!]!, points[b!]!, points[d!]!) &&
      side(points[c!]!, points[d!]!, points[a!]!) !== side(points[c!]!, points[d!]!, points[b!]!);
    const counts = new Set<number>();
    const lay = (laid: number[][]) => {
      const fit = lines.filter((l) => !laid.includes(l) && !laid.some((o) => cross(l, o)));
      if (fit.length === 0) counts.add(laid.length);
      for (const l of fit)
        if (laid.length === 0 || lines.indexOf(l) > lines.indexOf(laid.at(-1)!)) lay([...laid, l]);
      // A net laid out of order is one that is laid in order too.
    };
    lay([]);
    assert.deepEqual([...counts], [stringsOf(points)], JSON.stringify(points));
  }
  assert.equal(
    onOneLine([
      [0, 0],
      [1, 2],
      [2, 4],
    ])?.length,
    3,
  );
});

test("past so many positions there is no proof", () => {
  const before = bounds.positions;
  bounds.positions = 50;
  try {
    const why = "the search stops at 50 positions";
    const four = { ...both, sets: { row: 4 } };
    assert.equal(answer(full(4, 4), outcome, four), why);
    assert.equal(answer(full(4, 4), first, four), why);
    assert.equal(answer(full(4, 4), fewest, four), why);
    assert.equal(answer(full(4, 4), outcome, { ...second, sets: { row: 4 } }), why);
  } finally {
    bounds.positions = before;
  }
});

test("the search stops in the middle of a later part too", () => {
  const before = bounds.positions;
  const four = { ...both, sets: { row: 4 } };
  const whole = answer(full(4, 4), outcome, four);
  const said = new Set<unknown>();
  try {
    for (let most = 100; most < 200_000; most = Math.ceil(most * 1.5)) {
      bounds.positions = most;
      for (const question of [outcome, first, fewest])
        for (const scene of [
          full(4, 4),
          board("x###", "####", "###x"),
          board("rbrb", "brbr", "####"),
        ]) {
          const proof = ask(scene, question, four.sets && scene.cells.length === 3 ? both : four);
          if (!proof.proved && proof.why.startsWith("the search stops")) continue;
          if (question === outcome && scene.cells.length === 4)
            said.add(answer(scene, question, four));
        }
    }
  } finally {
    bounds.positions = before;
  }
  assert.deepEqual([...said], [whole]);
});

test("what the solver cannot read is refused with its path", () => {
  const row = { ...last, row: 9 };
  const ways = graph(
    [
      ["S", 0, 0],
      ["A", 2, 1],
      ["T", 4, 0],
    ],
    ["SA", "AT"],
  );
  const way = { ...second, sets: { way: ["S", "T"] } };
  const refusals: [unknown, unknown, unknown, string][] = [
    [
      undefined,
      first,
      undefined,
      'givens: must be an object with the game, as {"game": "last", "apart": true}',
    ],
    [
      undefined,
      first,
      undefined,
      "scene: first-move reads a scene of grid, round or graph, or givens that tell the places, and the task has none",
    ],
    [undefined, first, { game: "chess" }, "givens.game: must be one of last, strings, line"],
    [
      undefined,
      first,
      last,
      "scene: first-move reads a scene of grid, round or graph, or one of givens.row and givens.cards, and the task has none",
    ],
    [
      undefined,
      outcome,
      { game: "strings", players },
      "scene: outcome reads a scene of grid, round or graph, and the task has none",
    ],
    [full(3, 3), first, row, "givens.row: the scene shows the places; leave it out"],
    [undefined, first, { ...last, row: 21 }, "givens.row: must be from 3 to 20"],
    [
      undefined,
      first,
      { ...last, cards: ten },
      'givens.cards: not a member of the givens of a game "last"',
    ],
    [
      undefined,
      first,
      { ...second, cards: [1, 2, 3], sets: { sum: 6 } },
      "givens.cards: must hold at least 4",
    ],
    [
      undefined,
      first,
      { ...second, cards: [1, 2, 3, 3], sets: { sum: 6 } },
      "givens.cards[3]: another card is 3 too",
    ],
    [undefined, outcome, { game: "last", row: 9 }, "givens.players: must be a list"],
    [
      undefined,
      outcome,
      { ...row, players: ["Ama", "Ama"] },
      "givens.players[1]: is the same name as givens.players[0]",
    ],
    [undefined, first, { ...row, take: [2, 1] }, "givens.take: must be [1], [2] or [1, 2]"],
    [
      undefined,
      first,
      { ...row, take: [1], apart: true },
      "givens.take: a move of a game apart takes one place",
    ],
    [undefined, first, { ...row, apart: 1 }, "givens.apart: must be true or false"],
    [full(3, 7), first, apart, "cells: a board of at most 20 squares, not 21"],
    [
      { ...full(3, 3), walls: "all" },
      first,
      apart,
      "walls: a game on a board reads its squares alone",
    ],
    [
      { kind: "grid", cells: [["1", { ask: true }, "2"]] },
      first,
      apart,
      'cells[0][1]: a place has a name, no "?"',
    ],
    [
      { kind: "grid", cells: [["1", { thing: { ball: "green" } }, "2"]] },
      first,
      apart,
      "cells[0][1].thing: must be a red ball, the first player's, or a blue one",
    ],
    [
      { kind: "grid", cells: [["1", "1", "2"]] },
      first,
      apart,
      "cells[0][1]: another square is named 1 too",
    ],
    [
      board("##.", "..."),
      first,
      apart,
      "cells[0][2]: a free square has a name, for the answer names one",
    ],
    [
      board("##r", "##r"),
      first,
      both,
      "scene: 2 red and 0 blue places taken; there are as many of each, or one red more",
    ],
    [
      board("##rb"),
      first,
      apart,
      "scene: two taken places are side by side, and the game keeps them apart",
    ],
    [
      board("###r"),
      first,
      { ...last, take: [2] },
      "scene: balls tell whose turn it is only where a move takes one place",
    ],
    [board("#r#"), first, apart, "scene: no move is left, and the game is over"],
    [board("rrr", "bb#"), first, both, "scene: the first player already has a set"],
    [board("rrb", "brr", "rbb"), first, both, "scene: no place is free, and the game is over"],
    [full(2, 2), first, both, "givens.sets: the places hold no such set, so nobody can have one"],
    [ring(21), first, apart, "count: a ring of at most 20 places, not 21"],
    [{ ...ring(6), start: 1 }, first, apart, "start: a game on a ring reads its places alone"],
    [ring(6), first, apart, "numbers: must be true, for the places are named by their numbers"],
    [
      ring(6, { places: [{ at: 1, thing: "animal.cat" }] }),
      outcome,
      apart,
      "places[0]: must hold a red ball, the first player's, or a blue one, and nothing else",
    ],
    [
      ring(6, { numbers: true }),
      first,
      both,
      "givens.sets.row: a line of places needs a board or a row",
    ],
    [
      full(3, 3),
      first,
      { ...both, sets: { sum: 15 } },
      "givens.sets.sum: three cards need givens.cards",
    ],
    [full(3, 3), first, way, "givens.sets.way: a way needs a scene of graph"],
    [
      full(3, 3),
      first,
      { ...both, sets: { row: 3, sum: 2 } },
      'givens.sets: must be one of {"row": 3}, {"sum": 15}, {"way": ["S", "T"]}',
    ],
    [full(3, 3), first, { ...both, sets: { row: 5 } }, "givens.sets.row: must be from 3 to 4"],
    [full(3, 3), first, { ...both, goal: "first" }, "givens.goal: must be one of both, second"],
    [ways, first, { ...way, sets: { way: ["S", "X"] } }, "givens.sets.way[1]: no node is named X"],
    [
      ways,
      first,
      { ...way, sets: { way: ["S", "S"] } },
      "givens.sets.way: joins two different nodes",
    ],
    [
      ways,
      first,
      { ...way, sets: { way: ["S", "A"] } },
      "givens.sets.way: a line joins its two ends, so nobody can stop it",
    ],
    [
      graph(
        [
          ["S", 0, 0, { color: "red" }],
          ["A", 2, 1],
          ["T", 4, 0],
        ],
        ["SA", "AT"],
      ),
      first,
      way,
      "givens.sets.way: nobody takes its ends, and one of them is taken",
    ],
    [
      { ...ways, highlight: [0] },
      first,
      way,
      "highlight: a game on the nodes of a graph reads no marked lines",
    ],
    [
      { ...ways, edges: [{ from: "S", to: "A", arrow: true }] },
      first,
      way,
      "edges[0].arrow: a line of the game joins two nodes, and no more",
    ],
    [
      {
        ...graph(
          [
            ["S", 0, 0, { look: "dot" }],
            ["A", 2, 1, { look: "dot" }],
            ["T", 4, 0, { look: "dot" }],
          ],
          ["SA", "AT"],
        ),
        labels: false,
      },
      first,
      way,
      "labels: must not be false, for the answer names a node",
    ],
    [
      graph(pegs),
      first,
      { game: "strings" },
      "question.ask: first-move asks for the one move that wins, and with strings every first move leaves as many to come",
    ],
    [
      full(3, 3),
      outcome,
      { game: "strings", players },
      "scene.kind: strings join the nodes of a scene of graph",
    ],
    [
      graph(pegs, ["AB"]),
      outcome,
      { game: "strings", players },
      "edges: strings start with no lines between the nodes",
    ],
    [
      graph(pegs.slice(0, 3)),
      outcome,
      { game: "strings", players },
      "nodes: strings join 4 to 10 nodes, not 3",
    ],
    [
      graph([...pegs.slice(0, 3), ["Z", 3, 0]]),
      outcome,
      { game: "strings", players },
      "nodes: A, B and Z stand on one line, and no three may",
    ],
    [full(3, 3), plan("turn"), both, 'givens.game: plan-holds asks of a game "last"'],
    [
      full(3, 3),
      fewest,
      second,
      'givens.game: fewest-turns asks of a game "line" with the goal "both"',
    ],
    [full(3, 3), plan("slant"), apart, "question.mirror: must be one of turn, left-right, up-down"],
    [
      ring(7),
      plan("turn"),
      apart,
      "question.mirror: turn gives no partner on a ring of 7 places, an odd number",
    ],
    [
      ways,
      plan("turn"),
      apart,
      "scene.kind: plan-holds copies across the middle of a board, a ring or a row",
    ],
    [
      full(3, 3),
      plan("turn", 10),
      apart,
      "question.after: must name a place, or two in a list: 1, 2, 3, 4, 5, 6, 7, 8, 9",
    ],
    [
      board("##.", "..."),
      plan("turn", ""),
      apart,
      "question.after: must name a place, or two in a list: 1, 2, , , , ",
    ],
    [full(3, 3), plan("turn", [1, 2]), apart, "question.after: is no move of the game"],
  ];
  for (const [scene, question, givens, problem] of refusals) {
    const found = refused(scene, question, givens);
    assert.ok(found.includes(problem), `${problem}: ${JSON.stringify(found)}`);
  }
  assert.equal(
    claimsSolver.solve(undefined, { ask: "first-move" }, last as ClaimsGivens).proved,
    false,
  );
});

test("plan-holds refuses a place named twice in one move", () => {
  assert.deepEqual(refused(full(1, 6), plan("turn", ["2", "2"]), { ...last, take: [1, 2] }), [
    "question.after[1]: 2 stands twice",
  ]);
});

test("the moves of a game are listed once, not anew in each of its positions", () => {
  let looked = 0;
  const beside = Array.from({ length: 12 }, (_, i) => (1 << (i + 1)) | ((1 << i) >> 1));
  const near = new Proxy(
    beside.map((set) => set & 0xfff),
    {
      get(target, key, self) {
        if (typeof key === "string" && /^\d+$/.test(key)) looked++;
        return Reflect.get(target, key, self);
      },
    },
  );
  // Whoever begins on a row takes the middle and then answers as in a mirror.
  assert.equal(endings({ near, apart: false, take: [1, 2] })(0).wins, true);
  assert.ok(looked < 100, `${looked} looks at the neighbours of a place`);
});
