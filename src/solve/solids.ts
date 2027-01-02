import {
  type Direction,
  directions,
  outlineOf,
  type Solid,
  type SolidsScene,
  viewKey,
} from "../kinds/solids.ts";
import { int, isObj, largestNumber, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { alike, choicesOf, pick } from "./choice-scenes.ts";
import { noScene, type Offered, type Proof, type Solver, solved } from "./proof.ts";
import { askOf, noGivens, refOf, sceneless } from "./question.ts";

/**
 * The questions about solids on a table and their views, each view as the
 * kind computes it from a side.
 *
 * - `which-solid`: the label of the one solid that shows the outline of the
 *   scene's one panel, a flat shape by name, when seen from `from`, a text;
 *   the solids stand alone on the table, each with a label of its own. The
 *   outlines are compared by name, sizes and inner lines aside: a cone from
 *   the top is a circle, a pyramid of a square base a square.
 * - `which-view`: the letter of the one picture option, a scene drawn by its
 *   one panel alone (`viewsOnly`), from the side of the scene's asked panel,
 *   whose view is the scene's from that side: the same outlines of the same
 *   sizes in the same places, nested as they stand, colours aside.
 * - `which-tower`: the letter of the one picture option, a scene of solids
 *   with no panels, that gives every view of the scene, which draws one or
 *   two panels from the front, back or top alone (`viewsOnly`).
 * - `flat-faces`: how many flat faces the solid `of` has, or all the solids
 *   of the scene together, a number: a cube or a cuboid 6, a prism of a base
 *   of n sides n + 2, a pyramid n + 1, a cylinder 2, a cone 1, a sphere 0.
 * - `from-faces`: of a closed solid told by its faces alone, with no scene, how many edges or
 *   corners it has — `want` "edges" or "corners" —, or, `want` "faces", how many faces of the one
 *   sort whose `count` is left out; a number. Every side of a face is glued to a side of one other
 *   face, so the edges are half of all the sides, and with `meet` faces at every corner the corners
 *   are all the corners of the faces divided by `meet`. Its givens are FromFacesGivens. Refused are
 *   counts that come out not whole, and counts that no closed solid without a hole has: its corners
 *   and faces are two more than its edges, and at least three edges end at each corner. That the
 *   faces do close is not proved.
 *
 * Two options alike, and none or two that are right, are refused. Only
 * `from-faces` takes givens.
 */
export type SolidsQuestion =
  | { ask: "which-solid"; from: Direction; view?: number | string }
  | { ask: "which-view" }
  | { ask: "which-tower" }
  | { ask: "flat-faces"; of?: number | string }
  | { ask: "from-faces"; want: "edges" | "corners" | "faces" };

/**
 * The givens of `from-faces`; no other question of solids takes any.
 *
 * - `faces`: 1 to 3 sorts of faces, each `sides`, 3 to 12, no two with as many, and `count`,
 *   1 to 200, how many there are; `count` is left out of exactly one sort for `want` "faces", and of none for the others.
 * - `meet`: how many faces meet at every corner, 3 to 5. Needed for `want` "corners" and beside
 *   `corners`; elsewhere it may be told, and then the corners must come out whole too.
 * - `edges`, `corners`: how many the solid has, 1 to 10 000; for `want` "faces" alone, one of the two.
 */
export type FromFacesGivens = {
  faces: { sides: number; count?: number }[];
  meet?: number;
  edges?: number;
  corners?: number;
};
export type SolidsGivens = FromFacesGivens | Record<string, never> | undefined;

const members = {
  "which-solid": ["from", "view"],
  "which-view": [],
  "which-tower": [],
  "flat-faces": ["of"],
  "from-faces": ["want"],
} as const;

/** facesOf counts the flat faces of a solid. */
function facesOf(sol: Solid): number {
  switch (sol.shape) {
    case "cube":
    case "cuboid":
      return 6;
    case "prism":
      return (sol.sides ?? 3) + 2;
    case "pyramid":
      return (sol.sides ?? 4) + 1;
    case "cylinder":
      return 2;
    case "cone":
      return 1;
    default:
      return 0;
  }
}

/** The counts of a solid told by its faces: corners only where meet is told. */
type Told = { edges: number; corners?: number; asked?: number };

/** toldBy works out the counts of a solid from its faces, whole or not. */
function toldBy(g: FromFacesGivens): Told {
  const known = g.faces.reduce((all, f) => all + f.sides * (f.count ?? 0), 0);
  const open = g.faces.find((f) => f.count === undefined);
  const sides = !open ? known : g.edges === undefined ? g.corners! * g.meet! : 2 * g.edges;
  return {
    edges: sides / 2,
    ...(g.meet === undefined ? {} : { corners: sides / g.meet }),
    ...(open ? { asked: (sides - known) / open.sides } : {}),
  };
}

/** checkFromFaces reads the givens of from-faces and holds them to a solid that can be. */
function checkFromFaces(q: Obj, givens: unknown, scene: unknown, problems: Problems): void {
  const want = oneOf(q.want, ["edges", "corners", "faces"], "question.want", problems);
  if (scene) problems.push("scene: from-faces reads no scene; the givens tell the faces");
  if (!isObj(givens)) {
    problems.push('givens: must tell the faces, as {"faces": [{"sides": 3, "count": 8}]}');
    return;
  }
  const more = want === "faces" ? ["edges", "corners"] : [];
  only(givens, ["faces", "meet", ...more], "givens", problems, `the givens of from-faces, ${want}`);
  const before = problems.length;
  const open: number[] = [];
  list(givens.faces, "givens.faces", problems, 1, 3).forEach((f, i) => {
    const path = `givens.faces[${i}]`;
    if (!isObj(f)) {
      problems.push(`${path}: must be a sort of faces, as {"sides": 3, "count": 8}`);
      return;
    }
    only(f, ["sides", "count"], path, problems, "a sort of faces");
    int(f.sides, `${path}.sides`, problems, 3, 12);
    const same = (givens.faces as unknown[]).findIndex((o) => isObj(o) && o.sides === f.sides);
    if (same < i)
      problems.push(`${path}.sides: faces[${same}] are of as many sides; tell one sort once`);
    if (f.count === undefined) open.push(i);
    else int(f.count, `${path}.count`, problems, 1, 200);
  });
  if (want === "faces" && open.length !== 1)
    problems.push("givens.faces: want faces asks the one count left out; leave out exactly one");
  if (want !== "faces")
    for (const i of open)
      problems.push(`givens.faces[${i}].count: want ${want} reads every count; give it`);
  if (givens.meet !== undefined) int(givens.meet, "givens.meet", problems, 3, 5);
  else if (want === "corners" || (want === "faces" && givens.corners !== undefined))
    problems.push("givens.meet: how many faces meet at every corner is needed for the corners");
  if (want === "faces") {
    for (const m of ["edges", "corners"] as const)
      if (givens[m] !== undefined) int(givens[m], `givens.${m}`, problems, 1, largestNumber);
    if ((givens.edges === undefined) === (givens.corners === undefined))
      problems.push("givens: give one of edges and corners");
  }
  if (problems.length === before && !scene) checkTold(givens as FromFacesGivens, problems);
}

/** checkTold refuses faces whose counts come out not whole, or that no closed solid has. */
function checkTold(g: FromFacesGivens, problems: Problems): void {
  const { edges, corners, asked } = toldBy(g);
  const short = (v: number) => String(Math.round(v * 100) / 100);
  for (const [what, v] of [
    ["the faces asked", asked],
    ["the edges", edges],
    ["the corners", corners],
  ] as const)
    if (v !== undefined && (!Number.isInteger(v) || v < 1))
      problems.push(`givens: ${what} come out ${short(v)}, and a solid has a whole number of them`);
  if (problems.length > 0) return;
  const faces = g.faces.reduce((all, f) => all + (f.count ?? asked!), 0);
  const round = edges + 2 - faces;
  if (corners !== undefined && corners !== round)
    problems.push(
      `givens: ${faces} faces, ${edges} edges and ${corners} corners are of no closed solid; with so many faces and edges it has ${round} corners`,
    );
  else if (round < 4 || 3 * round > 2 * edges)
    problems.push(`givens: no closed solid has ${faces} faces and ${edges} edges`);
}

/** matching lists the solids whose outline from a side is the panel's by name. */
function matching(scene: SolidsScene, from: Direction): number[] {
  const want = scene.views![0]!.shape!;
  return scene.solids.flatMap((_, i) => (outlineOf(scene, i, from) === want ? [i] : []));
}

/** sidesOf lists the sides a scene drawn by its panels alone shows its solids from. */
const sidesOf = (scene: SolidsScene): Direction[] => (scene.views ?? []).map((v) => v.from!);

/** towerKey names what a tower gives from the sides of the scene's panels. */
const towerKey = (o: SolidsScene, sides: readonly Direction[]) =>
  JSON.stringify(sides.map((d) => viewKey(o, d)));

function checkWhichSolid(q: Record<string, unknown>, scene: SolidsScene, problems: Problems): void {
  oneOf(q.from, directions, "question.from", problems);
  const views = scene.views ?? [];
  if (views.length !== 1 || views[0]!.shape === undefined)
    problems.push("views: which-solid reads one panel, an outline by name");
  else if (q.view !== undefined)
    refOf(
      q.view,
      views.map((v) => v.label),
      "views",
      "question.view",
      problems,
    );
  if (scene.solids.length < 2)
    problems.push("solids: which-solid chooses among two solids or more");
  scene.solids.forEach((sol, i) => {
    if (sol.on !== undefined)
      problems.push(`solids[${i}].on: which-solid reads solids that stand alone on the table`);
    if (sol.label === undefined)
      problems.push(`solids[${i}].label: which-solid names a solid by its label; give it one`);
  });
  if (new Set(scene.solids.map((s) => s.label)).size < scene.solids.length)
    problems.push("solids: two solids share a label");
  if (problems.length > 0) return;
  const fit = matching(scene, q.from as Direction);
  if (fit.length !== 1)
    problems.push(
      `views[0].shape: ${fit.length === 0 ? "no solid shows it" : `solids ${fit.map((i) => scene.solids[i]!.label).join(" and ")} all show it`} from the ${q.from as string}; one solid does`,
    );
}

function checkWhichView(scene: SolidsScene, offered: Offered | undefined, problems: Problems) {
  const views = scene.views ?? [];
  const asked = views.filter((v) => v.ask === true && v.from !== undefined);
  if (views.length !== 1 || asked.length !== 1)
    problems.push("views: which-view reads one panel, asked from a side, {from, ask: true}");
  if (scene.viewsOnly === true)
    problems.push("viewsOnly: which-view reads the solids, and the scene draws them");
  if (problems.length > 0) return;
  const from = asked[0]!.from!;
  const choices = choicesOf<SolidsScene>(
    offered,
    "which-view",
    "solids",
    (o, path, problems) => {
      const ov = o.views ?? [];
      if (o.viewsOnly !== true || ov.length !== 1 || ov[0]!.from !== from || ov[0]!.ask)
        problems.push(
          `${path}: a picture option draws one panel from the ${from} alone, with viewsOnly`,
        );
    },
    problems,
  );
  if (problems.length === 0) alike(choices, (o) => viewKey(o, from), problems);
}

function checkWhichTower(scene: SolidsScene, offered: Offered | undefined, problems: Problems) {
  const views = scene.views ?? [];
  if (scene.viewsOnly !== true)
    problems.push("viewsOnly: which-tower reads a scene drawn by its panels alone");
  if (views.length < 1 || views.length > 2)
    problems.push("views: which-tower reads one or two panels");
  views.forEach((v, k) => {
    if (v.from === undefined || v.ask === true || !["front", "back", "top"].includes(v.from))
      problems.push(`views[${k}]: which-tower reads a view from the front, the back or the top`);
  });
  if (problems.length > 0) return;
  const sides = sidesOf(scene);
  const choices = choicesOf<SolidsScene>(
    offered,
    "which-tower",
    "solids",
    (o, path, problems) => {
      if (o.views !== undefined) problems.push(`${path}.views: a picture option has no panels`);
    },
    problems,
  );
  if (problems.length === 0) alike(choices, (o) => towerKey(o, sides), problems);
}

function check(
  question: unknown,
  givens: unknown,
  scene: SolidsScene | undefined,
  offered?: Offered,
): string[] {
  const problems: Problems = [];
  const told = isObj(question) && question.ask === "from-faces";
  if (!told) noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (ask === "from-faces") {
    checkFromFaces(q, givens, scene, problems);
    return problems;
  }
  if (!scene) {
    sceneless(ask, "a scene of solids", problems);
    return problems;
  }
  if (ask === "which-solid") checkWhichSolid(q, scene, problems);
  if (ask === "which-view") checkWhichView(scene, offered, problems);
  if (ask === "which-tower") checkWhichTower(scene, offered, problems);
  if (ask === "flat-faces") {
    if (scene.views !== undefined)
      problems.push("views: flat-faces reads the solids alone; leave the panels out");
    if (q.of !== undefined)
      refOf(
        q.of,
        scene.solids.map((s) => s.label),
        "solids",
        "question.of",
        problems,
      );
  }
  return problems;
}

/** The facts of solids: each solid and each panel. */
function facts(scene: SolidsScene): string[] {
  return [
    ...scene.solids.map((_, i) => `solids[${i}]`),
    ...(scene.views ?? []).map((_, k) => `views[${k}]`),
  ];
}

function solve(
  scene: SolidsScene | undefined,
  question: SolidsQuestion,
  givens: SolidsGivens,
  offered?: Offered,
): Proof {
  if (question.ask === "from-faces") {
    const { edges, corners, asked } = toldBy(givens as FromFacesGivens);
    const number = { edges, corners: corners!, faces: asked! }[question.want];
    return solved({ number }, []);
  }
  if (!scene) return noScene;
  const all = facts(scene);
  const choices = (offered?.choices ?? []) as SolidsScene[];
  switch (question.ask) {
    case "which-solid":
      return solved({ text: scene.solids[matching(scene, question.from)[0]!]!.label! }, all);
    case "which-view": {
      const from = scene.views![0]!.from!;
      return pick(choices, viewKey(scene, from), (o) => viewKey(o, from), all, "the view asked");
    }
    case "which-tower": {
      const sides = sidesOf(scene);
      return pick(choices, towerKey(scene, sides), (o) => towerKey(o, sides), all, "the tower");
    }
    default: {
      if (question.of === undefined)
        return solved({ number: scene.solids.reduce((m, s) => m + facesOf(s), 0) }, all);
      const i =
        typeof question.of === "number"
          ? question.of
          : scene.solids.findIndex((s) => s.label === question.of);
      const labels = scene.solids.map((_, j) => `solids[${j}].label`);
      return solved({ number: facesOf(scene.solids[i]!) }, [`solids[${i}]`, ...labels]);
    }
  }
}

/** solidsSolver reads solids, their views and their faces: the questions of SolidsQuestion. */
export const solidsSolver: Solver<SolidsScene, SolidsQuestion, SolidsGivens> = {
  name: "solids",
  kinds: ["solids"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
