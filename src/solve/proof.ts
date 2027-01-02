import { isObj, only, type Problems, text } from "../read.ts";
import { checkThing, sameThing, type Thing, wordOf } from "../things.ts";

/**
 * Value is an answer the way a task's option names it: a number; a thing of
 * the scene; a text — a holder's label, two labels in the order of the scene
 * joined by "and", "A and B", or a word a question's type names, such as
 * "clockwise" or "never"; a letter, of a picture option or of a scene of
 * choices; or yes and no, as a truth.
 */
export type Value =
  | { number: number }
  | { thing: Thing }
  | { text: string }
  | { letter: string }
  | { truth: boolean };

/** Option is one option of a task: a value, or "it cannot be told", undecided. */
export type Option = Value | { undecided: true };

/**
 * Offered is what a task offers beside its scene, as the gate gives it to a
 * solver: options, the task's options in their order; and choices, the
 * scenes of its picture options in the order of their letters. A picture
 * option is an option {letter}, lettered by its place among the task's
 * letter options — the first is A and shows choices[0], the next B and
 * shows choices[1] —, as the writer of tasks draws them in one picture of
 * choices. A question that answers among the options reads them here — the
 * totals offered, the tiles or the programs drawn —, never a copy of them in
 * the question or the givens, and answers a picture option by the letter of
 * its scene. Both lists are empty for a task that offers nothing of the kind.
 */
export type Offered = { readonly options: readonly Option[]; readonly choices: readonly unknown[] };

/** The letters of picture options and of the options of a scene of choices, A first. */
export const letters = "ABCDEF";

/** nothing is what a task offers a solver that was given no Offered. */
export const nothing: Offered = { options: [], choices: [] };

/**
 * Proof is what a solver gives for a question about a scene. Proved, it
 * holds the one answer the scene and the statement allow; unproved, the
 * candidates it could not tell apart — none when the question has no answer
 * at all — and why. Either way reads names, by its path in the scene, every
 * member the solver read, `groups[1].items[0]` say: a fact of the scene that
 * no read covers is a fact the task does not need, and a picture that shows
 * one distracts or lies, so the gate refuses it.
 */
export type Proof =
  | { proved: true; answer: Value; reads: string[] }
  | { proved: false; candidates: Value[]; why: string; reads: string[] };

/**
 * Solver is a topic's solver. It reads scenes of its kinds — none for a
 * solver of the statement alone — and answers its questions, each a JSON
 * object whose ask names one of questions. check lists what is wrong with a
 * question, the givens and what the task offers, each problem with its path
 * (`question.of: …`, `givens.weights[0]: …`, `choices[1]: …`); it runs
 * once the scene, the options and the choices have passed their own checks,
 * so that it can refuse a question about what the scene does not hold. A
 * task with no scene reaches it too, and it refuses a question that reads a
 * scene: the scene undefined means the task has none. facts are the paths of
 * the members of a scene that carry what the picture shows, which the reads
 * of a proof must cover. solve runs only on what check passed, with the same
 * offered, and never throws; offered left out is nothing.
 */
export interface Solver<S = unknown, Q = unknown, G = unknown> {
  readonly name: string;
  readonly kinds: readonly string[];
  readonly questions: readonly string[];
  check(question: unknown, givens: unknown, scene: S | undefined, offered?: Offered): string[];
  facts(scene: S): string[];
  solve(scene: S | undefined, question: Q, givens: G, offered?: Offered): Proof;
}

export function solved(answer: Value, reads: string[]): Proof {
  return { proved: true, answer, reads };
}

export function unsolved(why: string, reads: string[], candidates: Value[] = []): Proof {
  return { proved: false, candidates, why, reads };
}

/**
 * several is the proof of a question that more than one number answers, the
 * smallest first: at most the ten smallest are its candidates, and why names
 * them and says how many more there are.
 */
export function several(
  numbers: readonly number[],
  why: string,
  reads: string[],
  count = numbers.length,
): Proof {
  const named = numbers.slice(0, 10);
  const more = count - named.length;
  return unsolved(
    `${why}: ${named.join(", ")}${more > 0 ? ` and ${more} more` : ""}`,
    reads,
    named.map((number) => ({ number })),
  );
}

/** The proof of a solver that reads a scene, given none. */
export const noScene: Proof = unsolved("the solver reads a scene, and there is none", []);

/** sameValue tells whether two values are the same answer. */
export function sameValue(a: Value, b: Value): boolean {
  if ("number" in a) return "number" in b && a.number === b.number;
  if ("thing" in a) return "thing" in b && sameThing(a.thing, b.thing);
  if ("text" in a) return "text" in b && a.text === b.text;
  if ("letter" in a) return "letter" in b && a.letter === b.letter;
  return "truth" in b && a.truth === b.truth;
}

/**
 * matches tells whether an option names what a proof proved: a value
 * matches the proved answer, and "it cannot be told" matches a proof that
 * is not proved and has at least two candidates — a question with no answer
 * at all matches no option. It reads the option alone, never its place, so
 * an option matches whatever the order of the options.
 */
export function matches(option: Option, proof: Proof): boolean {
  if ("undecided" in option) return !proof.proved && proof.candidates.length >= 2;
  return proof.proved && sameValue(option, proof.answer);
}

/** say words a value for a problem. */
export function say(value: Value): string {
  if ("number" in value) return String(value.number);
  if ("thing" in value) return wordOf(value.thing);
  if ("text" in value) return `"${value.text}"`;
  if ("letter" in value) return `the letter ${value.letter}`;
  return value.truth ? "yes" : "no";
}

function sayProof(proof: Proof): string {
  if (proof.proved) return `the answer is ${say(proof.answer)}`;
  const many = proof.candidates.length >= 2;
  return `the solver proves no answer, ${proof.why}${many ? ", so it cannot be told" : ""}`;
}

/**
 * provesKey lists what keeps the options from proving the key: exactly one
 * option matches the proof, and it is options[key]. matches reads an option
 * alone, so the key holds whatever order the options are shown in.
 */
export function provesKey(proof: Proof, options: readonly Option[], key: number): string[] {
  const hits = options.flatMap((o, i) => (matches(o, proof) ? [i] : []));
  if (hits.length === 0) return [`options: none matches; ${sayProof(proof)}`];
  if (hits.length > 1)
    return [
      `options: ${hits.map((i) => `options[${i}]`).join(", ")} all match; ${sayProof(proof)}`,
    ];
  if (hits[0] !== key) return [`key: options[${hits[0]}] matches, not options[${key}]`];
  return [];
}

/**
 * unread lists the facts of a scene that no read covers. A read covers the
 * member at its path and every member inside it: `groups[1]` covers
 * `groups[1].items[0]`.
 */
export function unread(facts: readonly string[], reads: readonly string[]): string[] {
  return facts.filter(
    (f) => !reads.some((r) => f === r || f.startsWith(`${r}.`) || f.startsWith(`${r}[`)),
  );
}

const shapes = ["number", "thing", "text", "letter", "truth", "undecided"] as const;

/** checkOption records what is wrong with an option at a path. */
export function checkOption(value: unknown, path: string, problems: Problems): void {
  const shape = isObj(value) ? shapes.filter((s) => value[s] !== undefined) : [];
  if (!isObj(value) || shape.length !== 1) {
    problems.push(
      `${path}: must be one of {"number"}, {"thing"}, {"text"}, {"letter"}, {"truth"}, {"undecided": true}`,
    );
    return;
  }
  const s = shape[0]!;
  only(value, [s], path, problems, "an option");
  const v = value[s];
  if (s === "number" && (typeof v !== "number" || !Number.isFinite(v)))
    problems.push(`${path}.number: must be a number`);
  if (s === "thing") checkThing(v, `${path}.thing`, problems);
  if (s === "text") text(v, `${path}.text`, problems, 60);
  if (s === "letter" && (typeof v !== "string" || !/^[A-Z]$/.test(v)))
    problems.push(`${path}.letter: must be a capital letter, as "B"`);
  if (s === "truth" && typeof v !== "boolean")
    problems.push(`${path}.truth: must be true or false`);
  if (s === "undecided" && v !== true) problems.push(`${path}.undecided: must be true`);
}
