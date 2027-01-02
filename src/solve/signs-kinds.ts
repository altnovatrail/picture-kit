// The question two-kinds of signs: sentences "he is a knight" and "he is a liar" read as ties. Who
// calls another a knight is of his kind, and who calls him a liar is of the other kind, whoever lies.

import { type GraphScene, nodeNames } from "../kinds/graph.ts";
import { placeOf, type Sentence, type SignsScene, statementsOf } from "../kinds/signs.ts";
import { int, isObj, type Obj, oneOf, only, type Problems } from "../read.ts";
import { among, checkNumbers, numbersOf } from "./among.ts";
import { letters, type Offered, type Proof, several, solved, unsolved } from "./proof.ts";
import { facts, type SignsAsking, type SignsRead } from "./signs-scenes.ts";

/**
 * The givens of `two-kinds`, in place of a scene: ring, 3 to 1000 people round a ring, each of whom
 * speaks of the next one, and liar, how many of them say "the next one is a liar", 0 to ring, the
 * rest "a knight"; or, for want ring alone, liars, how many liars there are to be, 0 to 16.
 */
export type TwoKindsGivens = { ring?: number; liar?: number; liars?: number };

/**
 * `two-kinds`: everybody is a knight, who always tells the truth, or a liar, who always lies, and says
 * of one other that he is a knight, or a liar. It reads a scene of graph, 3 to 16 circles and the
 * lines between them, each with an arrow from who speaks to whom he speaks of, style "line", or
 * none, for "is a knight", "dashed" for "is a liar"; at most one line leaves a circle, and one that
 * none leaves says nothing. Or a scene of signs, rule knights-liars, with no prize, racers or liars
 * told, in which everybody says one sentence `is` of another. What it asks is want:
 *
 * - `like`: the one name offered, a text, who is sure to be of the same kind as the one named in of.
 *   Every text the task offers is a name of the scene other than of, two or more of them. Not proved
 *   where none of those offered is sure to be, or two are.
 * - `fewer`: how many are in the smaller of the two kinds, whichever it is, 0 where all are alike, a
 *   number. Not proved where the sentences leave several counts, as they may when they fall apart
 *   into groups that say nothing of one another.
 * - `can`: whether all the sentences can be said, a truth; of a scene of graph, or with no scene of
 *   givens.ring and givens.liar. A scene of signs in which they cannot is refused by its own check.
 * - `count`: with no scene, givens.ring alone: the one number offered of sentences "is a liar" that
 *   there can be, a number.
 * - `ring`: with no scene, givens.liars alone: the one picture option, each a scene of graph as above,
 *   in which there can be just so many liars, a letter.
 *
 * like and fewer have no answer where the sentences cannot all be said. It refuses a line with no
 * arrow or with a label, a bridge, a highlight and water.
 */
export type TwoKindsQuestion =
  | { ask: "two-kinds"; want: "like"; of: string }
  | { ask: "two-kinds"; want: "fewer" | "can" | "count" | "ring" };

const wants = ["like", "fewer", "can", "count", "ring"] as const;
const [ringLeast, ringMost] = [3, 1000];
const [circlesLeast, circlesMost] = [3, 16];

/** Tie is one sentence: who speaks, of whom, each by his place, and whether he calls him a liar. */
type Tie = { from: number; to: number; liar: boolean };
type Ties = { names: string[]; ties: Tie[] };

/** tiesOf reads who calls whom what from a checked scene. */
function tiesOf(scene: GraphScene | SignsScene): Ties {
  if (scene.kind === "graph") {
    const at = new Map(scene.nodes.map((node, i) => [node.id, i]));
    const ties = (scene.edges ?? []).map((e) => ({
      from: at.get(e.from)!,
      to: at.get(e.to)!,
      liar: e.style === "dashed",
    }));
    return { names: nodeNames(scene), ties };
  }
  const ties = scene.items.map((_, from) => {
    const says = statementsOf(scene, from)[0] as { is: "liar" | "knight"; of: string };
    return { from, to: spokenOf(scene, from, says.of)!, liar: says.is === "liar" };
  });
  return { names: scene.items.map((it) => it.label), ties };
}

/** spokenOf is the place of the one a sentence of item i names, by his label or by where he stands. */
function spokenOf(scene: SignsScene, i: number, of: string): number | undefined {
  const named = scene.items.findIndex((it) => it.label === of);
  return named >= 0 ? named : placeOf(scene, i, of);
}

/** Group is those whom sentences tie together, parted by kind: who is like its first, and who is not. */
type Group = { like: number[]; other: number[] };

/** groupsOf parts everybody by the ties, or gives nothing where the ties cannot all hold. */
function groupsOf({ names, ties }: Ties): Group[] | undefined {
  const side = new Map<number, boolean>();
  const out: Group[] = [];
  for (const first of names.keys()) {
    if (side.has(first)) continue;
    side.set(first, true);
    const group = [first];
    for (const one of group)
      for (const { from, to, liar } of ties) {
        if (from !== one && to !== one) continue;
        const other = from === one ? to : from;
        const kind = side.get(one)! !== liar;
        if (!side.has(other)) {
          side.set(other, kind);
          group.push(other);
        } else if (side.get(other) !== kind) return undefined;
      }
    out.push({ like: group.filter((i) => side.get(i)), other: group.filter((i) => !side.get(i)) });
  }
  return out;
}

/** liarsOf lists how many liars there can be: of each group either part may be the liars. */
function liarsOf(groups: readonly Group[]): number[] {
  let counts = new Set([0]);
  for (const { like, other } of groups)
    counts = new Set([...counts].flatMap((n) => [n + like.length, n + other.length]));
  return [...counts].sort((a, b) => a - b);
}

// --- the check ---------------------------------------------------------------

function checkGraph(scene: GraphScene, path: string, problems: Problems): void {
  for (const m of ["highlight", "water"] as const)
    if (scene[m]) problems.push(`${path}${m}: two-kinds reads the circles and the arrows alone`);
  if (scene.nodes.length < circlesLeast || scene.nodes.length > circlesMost)
    problems.push(`${path}nodes: two-kinds reads ${circlesLeast} to ${circlesMost} circles`);
  scene.nodes.forEach((node, i) => {
    if (node.look !== undefined && node.look !== "circle")
      problems.push(`${path}nodes[${i}].look: two-kinds reads circles, each with a name`);
  });
  const spoken = new Set<string>();
  for (const [i, e] of (scene.edges ?? []).entries()) {
    const at = `${path}edges[${i}]`;
    if (!e.arrow)
      problems.push(`${at}.arrow: must be true; the arrow goes from who speaks to whom he names`);
    if (e.style === "bridge")
      problems.push(`${at}.style: must be line, "is a knight", or dashed, "is a liar"`);
    if (e.label !== undefined) problems.push(`${at}.label: two-kinds reads no label of a line`);
    if (spoken.has(e.from)) problems.push(`${at}.from: ${e.from} speaks of another already`);
    spoken.add(e.from);
  }
  if (spoken.size === 0) problems.push(`${path}edges: nobody says anything; draw the arrows`);
}

function checkSpeakers(scene: SignsScene, problems: Problems): void {
  if (scene.rule !== "knights-liars")
    problems.push(`rule: two-kinds reads knights and liars, knights-liars, not ${scene.rule}`);
  for (const m of ["prize", "racers", "liars"] as const)
    if (scene[m] !== undefined) problems.push(`${m}: two-kinds reads what is said of others alone`);
  if (problems.length > 0) return;
  scene.items.forEach((_, i) => {
    const says = statementsOf(scene, i)[0] as Sentence;
    const at = scene.all ? "all" : `items[${i}].says`;
    if (!("is" in says) || spokenOf(scene, i, says.of) === i)
      problems.push(`${at}: two-kinds reads one sentence of another, as {"is": "liar", "of": "B"}`);
  });
}

/** checkPictures reads the picture options, each a graph of who calls whom what. */
function checkPictures(offered: Offered, problems: Problems): void {
  if (offered.choices.length < 2)
    problems.push("choices: two-kinds, want ring, answers among picture options; give two or more");
  offered.choices.forEach((c, i) => {
    if (!isObj(c) || c.kind !== "graph")
      problems.push(`choices[${i}]: two-kinds, want ring, reads scenes of graph`);
    else checkGraph(c as unknown as GraphScene, `choices[${i}].`, problems);
  });
}

const textsOf = (offered: Offered): string[] => [
  ...new Set(offered.options.flatMap((o) => ("text" in o ? [o.text] : []))),
];

function checkNames(
  q: Obj,
  scene: GraphScene | SignsScene,
  offered: Offered,
  problems: Problems,
): void {
  const names = scene.kind === "graph" ? nodeNames(scene) : scene.items.map((item) => item.label);
  if (!names.includes(q.of as string))
    problems.push(`question.of: must be a name of the scene: ${names.join(", ")}`);
  offered.options.forEach((o, i) => {
    if (!("text" in o)) return;
    if (!names.includes(o.text)) problems.push(`options[${i}].text: is no name of the scene`);
    else if (o.text === q.of) problems.push(`options[${i}].text: is the one named in question.of`);
  });
  if (textsOf(offered).length < 2)
    problems.push("options: two-kinds, want like, answers among the names offered; offer two");
}

/** The givens of each want with no scene. */
const givensOf = { like: [], fewer: [], can: ["ring", "liar"], count: ["ring"], ring: ["liars"] };

function check(
  q: Obj,
  g: Obj,
  scene: SignsRead | undefined,
  problems: Problems,
  offered: Offered,
): void {
  const before = problems.length;
  const want = oneOf(q.want, wants, "question.want", problems);
  if (problems.length > before) return;
  if (want !== "like" && q.of !== undefined)
    problems.push("question.of: goes with want like alone");
  if (scene) {
    if (want === "count" || want === "ring") {
      problems.push(`scene: two-kinds, want ${want}, reads none`);
      return;
    }
    only(g, [], "givens", problems, "the givens of two-kinds with a scene, which takes none");
    const told = scene as GraphScene | SignsScene;
    if (told.kind === "graph") checkGraph(told, "", problems);
    else checkSpeakers(told, problems);
    if (want === "like" && problems.length === before) checkNames(q, told, offered, problems);
    return;
  }
  if (want === "like" || want === "fewer") {
    problems.push(
      `scene: two-kinds, want ${want}, reads who speaks of whom in a scene of graph or signs, and the task has none`,
    );
    return;
  }
  only(g, givensOf[want], "givens", problems, `the givens of two-kinds, want ${want}`);
  if (want === "ring") {
    int(g.liars, "givens.liars", problems, 0, circlesMost);
    checkPictures(offered, problems);
    return;
  }
  const ring = int(g.ring, "givens.ring", problems, ringLeast, ringMost);
  if (want === "can") int(g.liar, "givens.liar", problems, 0, ring);
  else checkNumbers("two-kinds, want count,", offered, 0, ring, problems);
}

// --- the answer --------------------------------------------------------------

/** pictureOf answers by the letter of the one graph in which there can be so many liars. */
function pictureOf(liars: number, offered: Offered): Proof {
  const can = offered.choices.flatMap((c, i) => {
    const groups = groupsOf(tiesOf(c as GraphScene));
    return groups && liarsOf(groups).includes(liars) ? [letters[i]!] : [];
  });
  if (can.length === 1) return solved({ letter: can[0]! }, []);
  return unsolved(
    can.length === 0
      ? `in no picture there can be just ${liars}`
      : `there can be just ${liars} in several pictures: ${can.join(", ")}`,
    [],
  );
}

function solve(
  question: TwoKindsQuestion,
  g: TwoKindsGivens,
  scene: SignsRead | undefined,
  offered: Offered,
): Proof {
  // Round a ring one comes back to one's own kind, so the kind changes an even number of times.
  if (question.want === "count") return among(numbersOf(offered), (n) => n % 2 === 0, false, []);
  if (question.want === "ring") return pictureOf(g.liars!, offered);
  if (!scene) return solved({ truth: g.liar! % 2 === 0 }, []);
  const told = scene as GraphScene | SignsScene;
  const reads = facts(told);
  const ties = tiesOf(told);
  const groups = groupsOf(ties);
  if (question.want === "can") return solved({ truth: groups !== undefined }, reads);
  if (!groups) return unsolved("the sentences cannot all be said", reads);
  if (question.want === "like") {
    const of = ties.names.indexOf(question.of);
    const alike = groups.flatMap(({ like, other }) => [like, other]).find((p) => p.includes(of))!;
    const sure = (name: string) => alike.includes(ties.names.indexOf(name));
    return among(textsOf(offered), sure, false, reads, "name");
  }
  const all = ties.names.length;
  const fewer = [...new Set(liarsOf(groups).map((n) => Math.min(n, all - n)))];
  if (fewer.length === 1) return solved({ number: fewer[0]! }, reads);
  return several(
    fewer.sort((a, b) => a - b),
    "the smaller kind may have several counts",
    reads,
  );
}

export const twoKinds: SignsAsking<TwoKindsQuestion, TwoKindsGivens> = {
  members: ["want", "of"],
  takes: ["ring", "liar", "liars"],
  reads: ["graph", "signs"],
  check,
  solve,
};
