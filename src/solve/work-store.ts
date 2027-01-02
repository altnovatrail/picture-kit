// store, a question of work: a store that grows, or shrinks, by the same amount in each unit of
// time, and eaters who each take one portion out of it in that time, found from two stories.

import {
  add,
  cmp,
  div,
  floor,
  mul,
  number,
  type Q,
  q,
  sign,
  sub,
  write,
} from "../kinds/motion-parts.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { type Proof, solved, unsolved } from "./proof.ts";

/** Story is one story of the store: by so many eaters it is gone after so much time. */
export type Story = { by: number; time: number };

/** StoreQuestion asks of a store: what, and for "time" and "by" of how many eaters or of what time. */
export type StoreQuestion = { ask: "store" } & (
  | { want: "for-ever" | "growth" | "start" }
  | { want: "time"; by: number; later?: { after: number; more: number } }
  | { want: "by"; time: number }
);

const most = 1000;
const wants = ["for-ever", "growth", "start", "time", "by"] as const;
/** The members of a question beside want, by what it wants. */
const own: Record<(typeof wants)[number], readonly string[]> = {
  "for-ever": [],
  growth: [],
  start: [],
  time: ["by", "later"],
  by: ["time"],
};

export function checkStore(asked: Obj, givens: unknown, scene: unknown, problems: Problems): void {
  if (scene !== undefined)
    problems.push("scene: store reads its stories from the givens; the task has no scene");
  const before = problems.length;
  const want = oneOf(asked.want, wants, "question.want", problems);
  if (problems.length === before) {
    only(asked, ["ask", "want", ...own[want]], "question", problems, `a store asked ${want}`);
    for (const m of own[want]) if (m !== "later") int(asked[m], `question.${m}`, problems, 1, most);
  }
  if (asked.later !== undefined && want === "time") {
    if (!isObj(asked.later))
      problems.push('question.later: must tell who comes, as {"after": 5, "more": 12}');
    else {
      only(asked.later, ["after", "more"], "question.later", problems, "who comes later");
      int(asked.later.after, "question.later.after", problems, 1, most);
      int(asked.later.more, "question.later.more", problems, 1, most);
    }
  }
  if (!isObj(givens)) {
    problems.push('givens: must hold two stories, as {"stories": [{"by": 5, "time": 8}, …]}');
    return;
  }
  only(givens, ["stories"], "givens", problems, "the givens of store");
  const read = problems.length;
  const stories = list(givens.stories, "givens.stories", problems, 2, 2);
  stories.forEach((s, i) => {
    const path = `givens.stories[${i}]`;
    if (!isObj(s)) {
      problems.push(`${path}: must be a story, as {"by": 5, "time": 8}`);
      return;
    }
    only(s, ["by", "time"], path, problems, "a story of a store");
    int(s.by, `${path}.by`, problems, 1, most);
    int(s.time, `${path}.time`, problems, 1, most);
  });
  if (problems.length > read) return;
  const [a, b] = stories as [Story, Story];
  for (const m of ["by", "time"] as const) {
    if (a[m] === b[m])
      problems.push(`givens.stories[1].${m}: is that of the first story; the two differ in both`);
    if (
      own[want].includes(m) &&
      asked.later === undefined &&
      [a[m], b[m]].includes(asked[m] as number)
    )
      problems.push(`question.${m}: a story tells it already; ask another`);
  }
}

/** whole is an answer above 0 that is whole, or why there is none. */
function whole(x: Q, what: string): Proof {
  if (x.d !== 1n) return unsolved(`${what} comes to ${write(x)}, which is not whole`, []);
  return solved({ number: number(x) }, []);
}

export function solveStore(question: StoreQuestion, [a, b]: readonly [Story, Story]): Proof {
  // What is eaten in the longer story and not in the shorter has grown in the time between.
  const growth = q(a.by * a.time - b.by * b.time, a.time - b.time);
  const start = mul(sub(q(a.by), growth), q(a.time));
  if (sign(start) <= 0)
    return unsolved("more eaters do not empty the store sooner, so it held nothing at first", []);
  switch (question.want) {
    case "growth":
      return whole(growth, "the growth");
    case "start":
      return whole(start, "the store at first");
    case "for-ever": {
      const by = floor(growth);
      if (by < 1n) return unsolved("the store runs out even with one eater", []);
      return solved({ number: Number(by) }, []);
    }
    case "by": {
      const by = add(growth, div(start, q(question.time)));
      return sign(by) > 0
        ? whole(by, "the number of eaters")
        : unsolved(`the store is gone before ${question.time} with no eater at all`, []);
    }
    case "time":
      return timeOf(question, growth, start);
  }
}

/** timeOf is how long the store lasts, those who come later counted from when they come. */
function timeOf({ by, later }: StoreQuestion & { want: "time" }, growth: Q, start: Q): Proof {
  const never = (eaters: number) => unsolved(`the store never runs out with ${eaters} eaters`, []);
  const loss = sub(q(by), growth);
  const alone = sign(loss) > 0 ? div(start, loss) : undefined;
  if (!later) return alone ? whole(alone, "the time") : never(by);
  const { after, more } = later;
  if (alone && cmp(alone, q(after)) <= 0)
    return unsolved(
      `the store is gone after ${write(alone)}, and more come only after ${after}`,
      [],
    );
  const faster = add(loss, q(more));
  if (sign(faster) <= 0) return never(by + more);
  const left = sub(start, mul(loss, q(after)));
  return whole(add(q(after), div(left, faster)), "the time");
}
