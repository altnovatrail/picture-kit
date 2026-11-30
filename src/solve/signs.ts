import { type SignsScene, type World, worlds } from "../kinds/signs.ts";
import { int, isObj, type Obj, oneOf, only, type Problems } from "../read.ts";
import { listOf } from "../words.ts";
import { noScene, type Proof, type Solver, say, solved, unsolved, type Value } from "./proof.ts";
import { askOf, sceneless } from "./question.ts";

type Side = "knights" | "liars";

/**
 * The questions about speakers and signs. The knights are those whose words
 * are true — a knight, a true sign, a box or a chest with gold —, the liars
 * the rest. Every question is answered over every world the statements and
 * the rule allow: every place of the prize with every way of telling truth
 * from lies, at most 12 × 4096 to try for twelve items.
 *
 * - `where`: the label of the item that holds the prize, a text.
 * - `which`: the labels of the knights, or of the liars (`are`), in the
 *   order of the items, as words list them — "A", "A and C", "A, B and D" —
 *   or "none", a text.
 * - `truthful`: whether the item labelled `of` tells the truth, yes or no.
 * - `how-many`: how many knights, or liars, there are, a number.
 * - `most`, `fewest`: the most, or the fewest, knights or liars any world
 *   allows, a number.
 *
 * A question that several worlds answer differently is not proved, and
 * names what they answer. givens.liars or givens.knights is a count the
 * statement tells, and keeps only the worlds with it.
 */
export type SignsQuestion =
  | { ask: "where" }
  | { ask: "which" | "how-many" | "most" | "fewest"; are: Side }
  | { ask: "truthful"; of: string };

/** What the statement adds to the picture: how many liars or knights there are. */
export type SignsGivens = { liars?: number; knights?: number };

const members = {
  where: [],
  which: ["are"],
  "how-many": ["are"],
  most: ["are"],
  fewest: ["are"],
  truthful: ["of"],
} as const;
const sides = ["knights", "liars"] as const;

function check(question: unknown, givens: unknown, scene: SignsScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if ((members[ask] as readonly string[]).includes("are"))
    oneOf(q.are, sides, "question.are", problems);
  if (givens !== undefined && !isObj(givens)) problems.push("givens: must be an object");
  const g: Obj = isObj(givens) ? givens : {};
  only(g, ["liars", "knights"], "givens", problems, "the givens of signs");
  if (g.liars !== undefined && g.knights !== undefined)
    problems.push("givens: give how many liars or how many knights, one of the two");
  if (!scene) {
    sceneless(ask, "a scene of signs, the statements and their rule", problems);
    return problems;
  }
  for (const m of ["liars", "knights"] as const)
    if (g[m] !== undefined) int(g[m], `givens.${m}`, problems, 0, scene.items.length);
  if (ask === "where" && scene.prize === undefined)
    problems.push("question.ask: where asks for the prize, and the scene has none");
  if (ask === "truthful" && !scene.items.some((it) => it.label === q.of))
    problems.push(
      `question.of: must be the label of an item: ${scene.items.map((it) => it.label).join(", ")}`,
    );
  return problems;
}

/** The facts of a scene of signs: its rule, its prize, and what every item and everyone says. */
function facts(s: SignsScene): string[] {
  return [
    "rule",
    ...(s.prize !== undefined ? ["prize"] : []),
    ...(s.all !== undefined ? ["all"] : []),
    ...s.items.map((_, i) => `items[${i}]`),
  ];
}

function count(w: World, are: Side): number {
  const knights = w.truth.filter((v) => v).length;
  return are === "knights" ? knights : w.truth.length - knights;
}

function answerIn(s: SignsScene, question: SignsQuestion, w: World): Value {
  switch (question.ask) {
    case "where":
      return { text: s.items[w.prize!]!.label };
    case "truthful":
      return { truth: w.truth[s.items.findIndex((it) => it.label === question.of)]! };
    case "which": {
      const want = question.are === "knights";
      const labels = s.items.filter((_, i) => w.truth[i] === want).map((it) => it.label);
      return { text: labels.length === 0 ? "none" : listOf(labels) };
    }
    default:
      return { number: count(w, (question as { are: Side }).are) };
  }
}

function solve(
  scene: SignsScene | undefined,
  question: SignsQuestion,
  givens: SignsGivens | undefined,
): Proof {
  if (!scene) return noScene;
  const s = scene;
  const reads = facts(s);
  const g = givens ?? {};
  const fitting = worlds(s).filter(
    (w) =>
      (g.liars === undefined || count(w, "liars") === g.liars) &&
      (g.knights === undefined || count(w, "knights") === g.knights),
  );
  if (fitting.length === 0)
    return unsolved("no way of telling truth from lies fits the statements and the rule", reads);
  if (question.ask === "most" || question.ask === "fewest") {
    const counts = fitting.map((w) => count(w, question.are));
    const n = question.ask === "most" ? Math.max(...counts) : Math.min(...counts);
    return solved({ number: n }, reads);
  }
  const values = new Map<string, Value>();
  for (const w of fitting) {
    const v = answerIn(s, question, w);
    values.set(JSON.stringify(v), v);
  }
  const found = [...values.values()];
  if (found.length === 1) return solved(found[0]!, reads);
  return unsolved(
    `${fitting.length} ways of telling truth from lies fit, and they answer ${found.map((v) => say(v)).join(" or ")}`,
    reads,
    found,
  );
}

/** signsSolver answers the questions of SignsQuestion about speakers and signs. */
export const signsSolver: Solver<SignsScene, SignsQuestion, SignsGivens> = {
  name: "signs",
  kinds: ["signs"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
