// The question round-talk of signs: all round a ring say one and the same sentence of those near them.

import { int, list, type Obj, oneOf, type Problems } from "../read.ts";
import { among, checkNumbers, numbersOf } from "./among.ts";
import { type Offered, type Proof, solved, unsolved } from "./proof.ts";
import { flagOf } from "./question.ts";
import type { SignsAsking, SignsRead } from "./signs-scenes.ts";

/**
 * The givens of `round-talk`: people, 3 to 1000 round the ring, left out for want people; at, one to
 * three different places counted clockwise from the speaker, -3 to 3 and not 0, as [1, 2] for the next
 * two, [-1, 1] for the two neighbours; liars, how many of those are liars by what everybody says, one
 * number, or several where he says that it is one of them; and knight, true where there is a knight at
 * least. In a ring so small that two of the places are one person, or one is the speaker, it is refused.
 */
export type RoundTalkGivens = { people?: number; at: number[]; liars: number[]; knight?: boolean };

/**
 * `round-talk`: round a ring sit knights, who always tell the truth, and liars, who always lie, and
 * everybody says the same: that so many of those at the places givens.at from him are liars. It reads no
 * scene. Every way to seat them is tried, place by place. What it asks is want:
 *
 * - `knights`, `liars`: how many there are, a number. Not proved where several numbers fit, the least and
 *   the most the candidates, and no answer where nobody can sit so.
 * - `can`: whether they can sit so at all, a truth.
 * - `people`: the one number offered, each 3 to 1000, of people round the ring who can sit so, a number.
 */
export type RoundTalkQuestion = {
  ask: "round-talk";
  want: "knights" | "liars" | "can" | "people";
};

const wants = ["knights", "liars", "can", "people"] as const;
const [ringLeast, ringMost] = [3, 1000];
const reach = 3;

function check(
  q: Obj,
  g: Obj,
  _scene: SignsRead | undefined,
  problems: Problems,
  offered: Offered,
): void {
  const before = problems.length;
  const want = oneOf(q.want, wants, "question.want", problems);
  const at = list(g.at, "givens.at", problems, 1, 3);
  at.forEach((place, i) => {
    int(place, `givens.at[${i}]`, problems, -reach, reach);
    if (place === 0) problems.push(`givens.at[${i}]: 0 is the speaker himself`);
    if (at.indexOf(place) !== i) problems.push(`givens.at[${i}]: ${String(place)} stands twice`);
  });
  const liars = list(g.liars, "givens.liars", problems, 1, Math.max(at.length, 1));
  liars.forEach((count, i) => {
    int(count, `givens.liars[${i}]`, problems, 0, at.length);
    if (liars.indexOf(count) !== i)
      problems.push(`givens.liars[${i}]: ${String(count)} stands twice`);
  });
  flagOf(g.knight, "givens.knight", problems);
  const apart = (people: number, path: string) => {
    const seats = at.map((place) => (((place as number) % people) + people) % people);
    if (seats.includes(0) || new Set(seats).size < seats.length)
      problems.push(
        `${path}: round a ring of ${people} two of these places are one person, or one is the speaker`,
      );
  };
  if (want === "people") {
    if (g.people !== undefined)
      problems.push("givens.people: want people asks for it among the numbers offered");
    checkNumbers("round-talk, want people,", offered, ringLeast, ringMost, problems);
    if (problems.length > before) return;
    for (const people of numbersOf(offered)) apart(people, "options");
  } else {
    const people = int(g.people, "givens.people", problems, ringLeast, ringMost);
    if (problems.length === before) apart(people, "givens.people");
  }
}

/** Span is the fewest and the most knights of a ring. */
type Span = { least: number; most: number };

/**
 * seated finds for each size of ring the fewest and the most knights it can have, or nothing where
 * nobody can sit so. A stretch of the ring as wide as a sentence reaches, less one place, is a state,
 * a bit of it set for a knight; each next place either fits the sentence whose last place it is, or
 * not. A ring is a walk of as many steps that ends in the state it began in, so each state is tried as
 * the first. A walk from a state with a knight in it has a knight; the one ring without is all liars.
 */
function seated(
  { at, liars, knight }: Pick<RoundTalkGivens, "at" | "liars" | "knight">,
  sizes: readonly number[],
): (Span | undefined)[] {
  const from = Math.min(0, ...at);
  const width = Math.max(0, ...at) - from;
  const states = 2 ** width;
  const steps: { to: number; by: number; knight: number }[] = [];
  for (let wide = 0; wide < 2 * states; wide++) {
    // Bit i of wide is the place i from the first of the stretch.
    const isKnight = (place: number) => (wide >> (place - from)) & 1;
    const lying = at.filter((place) => !isKnight(place)).length;
    if (liars.includes(lying) === (isKnight(0) === 1))
      steps.push({ to: wide >> 1, by: wide % states, knight: wide & 1 });
  }
  const size = Math.max(...sizes);
  const spans: (Span | undefined)[] = sizes.map(() =>
    knight || liars.includes(at.length) ? undefined : { least: 0, most: 0 },
  );
  for (let start = 1; start < states; start++) {
    let least = new Array<number>(states).fill(Number.POSITIVE_INFINITY);
    let most = new Array<number>(states).fill(Number.NEGATIVE_INFINITY);
    least[start] = 0;
    most[start] = 0;
    for (let n = 1; n <= size; n++) {
      const [fewer, more] = [least, most];
      least = new Array<number>(states).fill(Number.POSITIVE_INFINITY);
      most = new Array<number>(states).fill(Number.NEGATIVE_INFINITY);
      for (const s of steps) {
        least[s.to] = Math.min(least[s.to]!, fewer[s.by]! + s.knight);
        most[s.to] = Math.max(most[s.to]!, more[s.by]! + s.knight);
      }
      if (most[start]! < 0) continue;
      sizes.forEach((wanted, i) => {
        if (wanted !== n) return;
        const span = spans[i] ?? { least: n, most: 0 };
        spans[i] = {
          least: Math.min(span.least, least[start]!),
          most: Math.max(span.most, most[start]!),
        };
      });
    }
  }
  return spans;
}

function solve(
  { want }: RoundTalkQuestion,
  g: RoundTalkGivens,
  _scene: SignsRead | undefined,
  offered: Offered,
): Proof {
  if (want === "people") {
    const sizes = numbersOf(offered);
    const spans = seated(g, sizes);
    return among(sizes, (n) => spans[sizes.indexOf(n)] !== undefined, false, []);
  }
  const people = g.people!;
  const span = seated(g, [people])[0];
  if (want === "can") return solved({ truth: span !== undefined }, []);
  if (!span) return unsolved("nobody can sit round the ring so that all of it can be said", []);
  const [least, most] =
    want === "knights" ? [span.least, span.most] : [people - span.most, people - span.least];
  if (least === most) return solved({ number: least }, []);
  return unsolved(
    `there may be ${least} ${want}, and there may be ${most}`,
    [],
    [{ number: least }, { number: most }],
  );
}

export const roundTalk: SignsAsking<RoundTalkQuestion, RoundTalkGivens> = {
  members: ["want"],
  takes: ["people", "at", "liars", "knight"],
  reads: [],
  check,
  solve,
};
