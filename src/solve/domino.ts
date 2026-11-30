import type { ChoicesScene } from "../kinds/choices.ts";
import type { DominoScene, Half, Placed, Tile } from "../kinds/domino.ts";
import { plural } from "../kinds/magic-parts.ts";
import { int, isObj, oneOf, only, type Problems } from "../read.ts";
import { choicesOf } from "./choice-scenes.ts";
import {
  letters,
  noScene,
  type Offered,
  type Proof,
  type Solver,
  solved,
  unsolved,
} from "./proof.ts";
import { askOf, flagOf, sceneless } from "./question.ts";

/**
 * The questions about domino tiles, each half 0 to 9 dots, "?" where the
 * question asks, or "cloud" for a half hidden under a cloud. Two read tiles
 * offered as options — each a domino scene of one tile, both halves showing
 * their dots —, the options of a scene of choices or, with no scene, the
 * task's picture options, and answer with an option's letter, A for the
 * first; the others read a domino scene.
 *
 * - `most-pips` (choices): the tile with the most dots, or with fewest the
 *   fewest. A tie has no answer.
 * - `odd-one-out` (choices): the one tile whose total of dots differs from
 *   the total all the others share; givens.property names what the
 *   statement compares, "total". A scene of tiles where none differs, or
 *   more than one, is refused.
 * - `chain-half` (a chain or a ring): the dots of the asked half — the one
 *   "?", or with none the one cloud —, which equal the half it touches, a
 *   number. Every other pair of touching halves must match.
 * - `missing-tile` (a chain or a ring): which of the task's picture
 *   options, each a tile, fills the gap, the one tile ["?", "?"], a letter:
 *   it matches the half on either side of the gap, either way round. Every
 *   other pair of touching halves must match, and no two options are the
 *   same tile turned round.
 * - `hidden-half`: the dots under one cloud, from the total of every tile,
 *   givens.total, and the dots in sight; with more than one cloud,
 *   givens.same says that they hide the same. A share that is not whole, or
 *   more than 9, has no answer.
 *
 * In a chain a tile's second half touches the next tile's first, and in a
 * ring the last tile's second touches the first tile's first too.
 */
export type DominoQuestion =
  | { ask: "most-pips"; fewest?: boolean }
  | { ask: "odd-one-out" }
  | { ask: "chain-half" }
  | { ask: "missing-tile" }
  | { ask: "hidden-half" };

export type DominoGivens = {
  /** What odd-one-out compares, as the statement names it. */
  property?: "total";
  /** The dots of every tile together, for hidden-half. */
  total?: number;
  /** That the clouds hide the same number of dots, for hidden-half. */
  same?: boolean;
};

type DominoOrChoices = DominoScene | ChoicesScene;

const members = {
  "most-pips": ["fewest"],
  "odd-one-out": [],
  "chain-half": [],
  "missing-tile": [],
  "hidden-half": [],
} as const;

const onChoices = ["most-pips", "odd-one-out"];
const takes: Record<string, readonly string[]> = {
  "odd-one-out": ["property"],
  "hidden-half": ["total", "same"],
};
const most = 9;

const halvesOf = (t: Tile | Placed): Tile => (Array.isArray(t) ? t : t.halves);
const isDots = (h: Half): h is number => typeof h === "number";

/** tileOf is the tile of an option, a domino scene of one tile both of whose halves show dots. */
function tileOf(o: unknown): Tile | undefined {
  if (!isObj(o) || o.kind !== "domino") return undefined;
  const tiles = (o as unknown as DominoScene).tiles;
  if (tiles.length !== 1) return undefined;
  const t = halvesOf(tiles[0]!);
  return t.every(isDots) ? t : undefined;
}

const oneTile = "a domino scene of one tile, both halves showing their dots";

/** offeredTiles reads the tiles of the options a question of tiles answers among, and their paths. */
function offeredTiles(
  scene: DominoOrChoices | undefined,
  offered: Offered | undefined,
): { tiles: (Tile | undefined)[]; at: string } {
  if (scene?.kind === "choices") return { tiles: scene.options.map(tileOf), at: "options" };
  return { tiles: (offered?.choices ?? []).map(tileOf), at: "choices" };
}

const totalOf = (t: Tile) => (t[0] as number) + (t[1] as number);

/** touching lists the pairs of halves that touch, each as [tile, half] places. */
function touching(scene: DominoScene): [[number, 0 | 1], [number, 0 | 1]][] {
  const n = scene.tiles.length;
  const out: [[number, 0 | 1], [number, 0 | 1]][] = [];
  for (let i = 0; i + 1 < n; i++)
    out.push([
      [i, 1],
      [i + 1, 0],
    ]);
  if (scene.layout === "ring")
    out.push([
      [n - 1, 1],
      [0, 0],
    ]);
  return out;
}

/** odd is the one option whose total differs from the total all the others share. */
function odd(tiles: Tile[]): number | undefined {
  const totals = tiles.map(totalOf);
  const odds = totals.flatMap((t, i) => {
    const others = totals.filter((_, j) => j !== i);
    return others.every((u) => u === others[0] && u !== t) ? [i] : [];
  });
  return odds.length === 1 ? odds[0] : undefined;
}

function checkGivens(givens: unknown, ask: string | undefined, problems: Problems): void {
  if (givens === undefined) {
    if (ask === "odd-one-out")
      problems.push('givens.property: odd-one-out needs what the statement compares, "total"');
    if (ask === "hidden-half")
      problems.push("givens.total: hidden-half needs the total the statement gives");
    return;
  }
  if (!isObj(givens)) {
    problems.push("givens: must be an object");
    return;
  }
  only(
    givens,
    (ask ? takes[ask] : undefined) ?? [],
    "givens",
    problems,
    `the givens of ${ask ?? "dominoes"}`,
  );
  if (ask === "odd-one-out") oneOf(givens.property, ["total"], "givens.property", problems);
  if (ask === "hidden-half") {
    int(givens.total, "givens.total", problems, 0, 100);
    flagOf(givens.same, "givens.same", problems);
  }
}

/** chainProblems lists what keeps a chain's touching halves from matching, but at unknown halves. */
function chainProblems(scene: DominoScene, ask: string): string[] {
  if (scene.layout !== "chain" && scene.layout !== "ring")
    return [`question.ask: ${ask} reads a chain or a ring, not a ${scene.layout}`];
  const tiles = scene.tiles as Tile[];
  return touching(scene).flatMap(([[i, a], [j, b]]) => {
    const x = tiles[i]![a];
    const y = tiles[j]![b];
    return isDots(x) && isDots(y) && x !== y
      ? [`tiles[${i}]: its half ${x} touches ${y} of tiles[${j}]; touching halves match`]
      : [];
  });
}

/** unknowns lists the places of the halves that show no dots, "?" or "cloud". */
function unknowns(scene: DominoScene, which: Half): [number, 0 | 1][] {
  return scene.tiles.flatMap((t, i) =>
    halvesOf(t).flatMap((h, k): [number, 0 | 1][] => (h === which ? [[i, k as 0 | 1]] : [])),
  );
}

function check(
  question: unknown,
  givens: unknown,
  scene: DominoOrChoices | undefined,
  offered?: Offered,
): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  checkGivens(givens, read?.ask, problems);
  if (!read) return problems;
  const { q, ask } = read;
  flagOf(q.fewest, "question.fewest", problems);
  const tilesOffered = onChoices.includes(ask);
  if (!scene && !(tilesOffered && (offered?.choices ?? []).length > 0))
    sceneless(
      ask,
      tilesOffered
        ? "tiles offered as options, a scene of choices or the task's picture options"
        : "a domino scene, a chain or a ring",
      problems,
    );
  if (problems.length > 0) return problems;
  if (tilesOffered) {
    if (scene?.kind === "domino") {
      problems.push(`question.ask: ${ask} reads tiles offered as options, not a domino scene`);
      return problems;
    }
    const { tiles, at } = offeredTiles(scene, offered);
    if (!scene)
      choicesOf(
        offered,
        ask,
        "domino",
        (o, path) => {
          if (!tileOf(o)) problems.push(`${path}: must be ${oneTile}`);
        },
        problems,
      );
    else {
      if ((offered?.choices ?? []).length > 0)
        problems.push("choices: the scene of choices draws the tiles; offer them once");
      tiles.forEach((t, i) => {
        if (!t) problems.push(`${at}[${i}]: must be ${oneTile}`);
      });
    }
    if (problems.length > 0) return problems;
    if (ask === "odd-one-out") {
      if (tiles.length < 3) problems.push(`${at}: odd-one-out needs three tiles or more`);
      else if (odd(tiles as Tile[]) === undefined)
        problems.push(
          `${at}: no one tile has a total of its own while the others share one; the totals are ${(tiles as Tile[]).map(totalOf).join(", ")}`,
        );
    }
    return problems;
  }
  if (!scene) return problems;
  if (scene.kind === "choices") {
    problems.push(`question.ask: ${ask} reads a domino scene`);
    return problems;
  }
  const asked = unknowns(scene, "?");
  const clouds = unknowns(scene, "cloud");
  if (ask === "chain-half") {
    problems.push(...chainProblems(scene, ask));
    const one = asked.length > 0 ? asked : clouds;
    if (asked.length + clouds.length !== 1)
      problems.push(
        `tiles: chain-half asks one half, a "?" or a cloud; the ${scene.layout} has ${asked.length} "?" and ${clouds.length} clouds`,
      );
    else {
      const [i, k] = one[0]!;
      const touched = touching(scene).some(
        ([a, b]) => (a[0] === i && a[1] === k) || (b[0] === i && b[1] === k),
      );
      if (!touched)
        problems.push(`tiles[${i}]: the half asked is an end of the chain and touches none`);
    }
  }
  if (ask === "missing-tile") {
    problems.push(...chainProblems(scene, ask));
    const tiles = choicesOf(
      offered,
      ask,
      "domino",
      (o, path) => {
        if (!tileOf(o)) problems.push(`${path}: must be ${oneTile}`);
      },
      problems,
    ).map(tileOf);
    tiles.forEach((t, j) => {
      const k = tiles.findIndex(
        (u) => t && u && ((u[0] === t[0] && u[1] === t[1]) || (u[0] === t[1] && u[1] === t[0])),
      );
      if (k >= 0 && k < j)
        problems.push(`choices[${j}]: is choices[${k}] or it turned round, the same tile`);
    });
    const gaps = scene.tiles.flatMap((t, i) => (halvesOf(t).every((h) => h === "?") ? [i] : []));
    if (gaps.length !== 1 || asked.length !== 2 || clouds.length > 0)
      problems.push(
        'tiles: missing-tile needs one gap, a tile ["?", "?"], and every other half showing its dots',
      );
    else if (scene.tiles.length < 2) problems.push("tiles: the gap needs a tile beside it");
  }
  if (ask === "hidden-half") {
    if (asked.length > 0) {
      const [i] = asked[0]!;
      problems.push(`tiles[${i}]: shows "?"; hidden-half reads the dots in sight and the clouds`);
    }
    if (clouds.length === 0) problems.push("tiles: hidden-half needs a cloud");
    if (clouds.length > 1 && !(givens as DominoGivens).same)
      problems.push(
        `givens.same: with ${clouds.length} clouds, hidden-half needs the statement to say they hide the same`,
      );
  }
  return problems;
}

function solve(
  scene: DominoOrChoices | undefined,
  question: DominoQuestion,
  givens: DominoGivens = {},
  offered?: Offered,
): Proof {
  if (onChoices.includes(question.ask)) {
    const offers = offeredTiles(scene, offered);
    const tiles = offers.tiles as Tile[];
    if (tiles.length === 0) return noScene;
    const reads = offers.at === "options" ? tiles.map((_, i) => `options[${i}]`) : [];
    if (question.ask === "odd-one-out") return solved({ letter: letters[odd(tiles)!]! }, reads);
    const totals = tiles.map(totalOf);
    const fewest = question.ask === "most-pips" && question.fewest === true;
    const best = fewest ? Math.min(...totals) : Math.max(...totals);
    const at = totals.flatMap((t, i) => (t === best ? [letters[i]!] : []));
    if (at.length === 1) return solved({ letter: at[0]! }, reads);
    return unsolved(`${at.join(" and ")} have ${best} dots each, a tie`, reads);
  }
  if (!scene || scene.kind === "choices") return noScene;
  const tiles = scene.tiles.map(halvesOf);
  const reads = tiles.map((_, i) => `tiles[${i}]`);
  switch (question.ask) {
    case "chain-half": {
      const asked = [...unknowns(scene, "?"), ...unknowns(scene, "cloud")][0]!;
      const pair = touching(scene).find(
        ([a, b]) =>
          (a[0] === asked[0] && a[1] === asked[1]) || (b[0] === asked[0] && b[1] === asked[1]),
      )!;
      const [i, k] = pair[0][0] === asked[0] && pair[0][1] === asked[1] ? pair[1] : pair[0];
      return solved({ number: tiles[i]![k] as number }, reads);
    }
    case "missing-tile": {
      const gap = tiles.findIndex((t) => t[0] === "?");
      const pairs = touching(scene);
      const left = pairs.find(([, b]) => b[0] === gap)?.[0];
      const right = pairs.find(([a]) => a[0] === gap)?.[1];
      const want = [left, right].map((p) => (p ? (tiles[p[0]]![p[1]] as number) : undefined));
      const fits = (a: number, b: number) =>
        (want[0] === undefined || want[0] === a) && (want[1] === undefined || want[1] === b);
      const at = (offered?.choices ?? []).map(tileOf).flatMap((t, j) => {
        const [a, b] = t as [number, number];
        return fits(a, b) || fits(b, a) ? [letters[j]!] : [];
      });
      if (at.length === 1) return solved({ letter: at[0]! }, reads);
      return unsolved(
        at.length === 0 ? "no tile offered fills the gap" : `${at.join(" and ")} both fill the gap`,
        reads,
      );
    }
    default: {
      const seen = tiles.flat().reduce<number>((s, h) => s + (isDots(h) ? h : 0), 0);
      const clouds = tiles.flat().filter((h) => h === "cloud").length;
      const hidden = givens.total! - seen;
      if (hidden < 0)
        return unsolved(`the dots in sight, ${seen}, are more than ${givens.total}`, reads);
      if (hidden % clouds !== 0 || hidden / clouds > most)
        return unsolved(
          `${hidden} dots do not share into ${plural(clouds, "half", "halves")} of 0 to ${most}`,
          reads,
        );
      return solved({ number: hidden / clouds }, reads);
    }
  }
}

/** The facts of tiles are each tile that shows dots: of a domino scene, or each option of choices. */
function facts(scene: DominoOrChoices): string[] {
  if (scene.kind === "choices") return scene.options.map((_, i) => `options[${i}]`);
  return scene.tiles.flatMap((t, i) => (halvesOf(t).some(isDots) ? [`tiles[${i}]`] : []));
}

/** dominoSolver reads the dots of domino tiles: the questions of DominoQuestion. */
export const dominoSolver: Solver<DominoOrChoices, DominoQuestion, DominoGivens> = {
  name: "domino",
  kinds: ["domino", "choices"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
