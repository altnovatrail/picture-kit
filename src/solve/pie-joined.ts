// joined, a question of charts of parts: the first chart shows all there are, and each of the others
// one part of the first alone, in parts of its own. What is written on them and told of them are
// linear equalities in how many there are of each, solved in fractions.

import {
  div,
  mul,
  neg,
  number,
  type Q,
  q,
  same,
  sign,
  sub,
  write,
  zero,
} from "../kinds/motion-parts.ts";
import {
  cellsOf,
  countOf,
  type PieChart,
  type PiePart,
  type PieScene,
  readShare,
  shareOf,
  totalShown,
  writingOf,
} from "../kinds/pie.ts";
import { int, isObj, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { type Proof, solved, unsolved } from "./proof.ts";

export type JoinedQuestion = { ask: "joined"; of?: string; in?: string; as?: "count" | "percent" };
export type JoinedGivens = { all?: Record<string, string>; total?: number };

const one = q(1);
const hundred = q(100);

/** Row is an equality: so many times each unknown, added, make value. */
type Row = { by: Q[]; value: Q };
/** Fact is an equality that is written or told, at a path; whole tells it of a part whose chart writes a share on every part, and name of whom it tells what part of all they are. */
type Fact = { path: string; row: Row; whole?: number; name?: string };

const named = (chart: PieChart) => chart.parts.map((p) => p.label!);
const exact = (part: PiePart): Q => q(shareOf(part).p, shareOf(part).q);
const isShare = (s: PieScene, part: PiePart) =>
  ["percent", "fraction", "degrees"].includes(writingOf(s, part));

/**
 * Story is the unknowns of the charts: 0 is all there are, then each part of the first chart, then
 * in each of them every name of the other charts; and the equalities their cutting makes.
 */
type Story = {
  count: number;
  /** partAt is the unknown of a part of the first chart, and innerAt of a name inside it. */
  partAt: (i: number) => number;
  innerAt: (i: number, name: string) => number;
  inner: string[];
  cut: Row[];
};

function storyOf(s: PieScene): Story {
  const [first, ...others] = s.charts as [PieChart, ...PieChart[]];
  const firsts = named(first);
  const inner = [...new Set(others.flatMap(named))];
  const partAt = (i: number) => 1 + i;
  const innerAt = (i: number, name: string) =>
    1 + firsts.length + i * inner.length + inner.indexOf(name);
  const count = 1 + firsts.length * (1 + inner.length);
  /** makes is the equality by which some unknowns add up to another. */
  const makes = (parts: number[], whole: number): Row => {
    const by = Array.from({ length: count }, () => zero);
    for (const at of parts) by[at] = one;
    by[whole] = q(-1);
    return { by, value: zero };
  };
  const cut = [
    makes(
      firsts.map((_, i) => partAt(i)),
      0,
    ),
  ];
  // Charts that all have the same names cut everyone so, those of a part with no chart too.
  const alike = others.every((c) => c.parts.length === inner.length);
  firsts.forEach((name, i) => {
    const chart = others.find((c) => c.title === name);
    const names = chart ? named(chart) : alike ? inner : undefined;
    if (names)
      cut.push(
        makes(
          names.map((nm) => innerAt(i, nm)),
          partAt(i),
        ),
      );
  });
  return { count, partAt, innerAt, inner, cut };
}

/** placesOf are the unknowns of a chart's parts, and of its whole. */
function placesOf(s: PieScene, story: Story, c: number): { whole: number; parts: number[] } {
  const chart = s.charts[c]!;
  if (c === 0) return { whole: 0, parts: chart.parts.map((_, j) => story.partAt(j)) };
  const at = named(s.charts[0]!).indexOf(chart.title!);
  return {
    whole: story.partAt(at),
    parts: named(chart).map((nm) => story.innerAt(at, nm)),
  };
}

/** isPart says that unknowns, added, are a share of another one. */
function isPart(story: Story, parts: number[], share: Q, whole: number): Row {
  const by = Array.from({ length: story.count }, () => zero);
  for (const at of parts) by[at] = one;
  by[whole] = sub(by[whole]!, share);
  return { by, value: zero };
}

/** isCount says how many an unknown is. */
function isCount(story: Story, at: number, value: number): Row {
  return {
    by: Array.from({ length: story.count }, (_, i) => (i === at ? one : zero)),
    value: q(value),
  };
}

/** everywhere are the unknowns of a name, in every part of the first chart if it is of the others. */
function everywhere(s: PieScene, story: Story, name: string): number[] {
  const firsts = named(s.charts[0]!);
  const at = firsts.indexOf(name);
  return at >= 0 ? [story.partAt(at)] : firsts.map((_, i) => story.innerAt(i, name));
}

/** factsOf lists what the charts write and the statement tells, each with its path. */
function factsOf(s: PieScene, story: Story, givens: JoinedGivens): Fact[] {
  const facts = s.charts.flatMap((chart, c): Fact[] => {
    const { whole, parts } = placesOf(s, story, c);
    const full = chart.parts.every((p) => isShare(s, p));
    const written = chart.parts.flatMap((p, j): Fact[] => {
      const path = `charts[${c}].parts[${j}]`;
      if (isShare(s, p))
        return [
          { path, row: isPart(story, [parts[j]!], exact(p), whole), ...(full && { whole: c }) },
        ];
      if (writingOf(s, p) !== "count") return [];
      return [{ path, row: isCount(story, parts[j]!, countOf(chart, p)!) }];
    });
    if (totalShown(chart) !== "number") return written;
    return [...written, { path: `charts[${c}].total`, row: isCount(story, whole, chart.total!) }];
  });
  for (const [name, share] of Object.entries(givens.all ?? {})) {
    const part = readShare(share)!;
    const row = isPart(story, everywhere(s, story, name), q(part.p, part.q), 0);
    facts.push({ path: "givens.all", row, name });
  }
  if (givens.total !== undefined)
    facts.push({ path: "givens.total", row: isCount(story, 0, givens.total) });
  return facts;
}

/** solvedRows brings equalities to rows that each hold one unknown no other does, or finds that they clash. */
function solvedRows(rows: readonly Row[]): { at: number; row: Row }[] | "clash" {
  const out: { at: number; row: Row }[] = [];
  for (const raw of rows) {
    const row = without(raw, out);
    const at = row.by.findIndex((v) => sign(v) !== 0);
    if (at < 0) {
      if (sign(row.value) !== 0) return "clash";
      continue;
    }
    const k = row.by[at]!;
    const own = { by: row.by.map((v) => div(v, k)), value: div(row.value, k) };
    for (const o of out) o.row = without(o.row, [{ at, row: own }]);
    out.push({ at, row: own });
  }
  return out;
}

/** without takes out of an equality every unknown that the solved rows tell. */
function without(row: Row, rows: readonly { at: number; row: Row }[]): Row {
  let out = row;
  for (const { at, row: r } of rows) {
    const k = out.by[at]!;
    if (sign(k) === 0) continue;
    out = {
      by: out.by.map((v, i) => sub(v, mul(k, r.by[i]!))),
      value: sub(out.value, mul(k, r.value)),
    };
  }
  return out;
}

/** Told gives a sum of unknowns by what is known: how many it is, or what part of all. */
type Told = { count: (parts: number[]) => Q | undefined; part: (parts: number[]) => Q | undefined };

function toldBy(story: Story, rows: readonly Row[]): Told | undefined {
  const known = solvedRows(rows);
  if (known === "clash") return undefined;
  /** open is a sum as the unknowns left open make it, and the number beside them. */
  const open = (parts: number[]): Row => {
    const by = Array.from({ length: story.count }, (_, i) => (parts.includes(i) ? one : zero));
    const left = without({ by, value: zero }, known);
    return { by: left.by, value: neg(left.value) };
  };
  return {
    count: (parts) => {
      const { by, value } = open(parts);
      return by.every((v) => sign(v) === 0) ? value : undefined;
    },
    part: (parts) => {
      const [some, all] = [open(parts), open([0])];
      const at = all.by.findIndex((v) => sign(v) !== 0);
      const over = at < 0 ? all.value : all.by[at]!;
      if (sign(over) === 0) return undefined;
      const part = div(at < 0 ? some.value : some.by[at]!, over);
      const fits = (a: Q, b: Q) => same(a, mul(part, b));
      return some.by.every((v, i) => fits(v, all.by[i]!)) && fits(some.value, all.value)
        ? part
        : undefined;
    },
  };
}

/** askedOf are the unknowns whose sum a question asks for: all there are when it names nothing. */
function askedOf(s: PieScene, story: Story, question: JoinedQuestion): number[] {
  if (question.of === undefined) return [0];
  if (question.in === undefined) return everywhere(s, story, question.of);
  return [story.innerAt(named(s.charts[0]!).indexOf(question.in), question.of)];
}

/** drawnOf lists the share of every part as it is drawn, whether it is written there or not. */
function drawnOf(s: PieScene, story: Story): Row[] {
  return s.charts.flatMap((chart, c) => {
    const { whole, parts } = placesOf(s, story, c);
    return chart.parts.map((p, j) => isPart(story, [parts[j]!], exact(p), whole));
  });
}

/**
 * fitsIn tells whether the parts with no chart of their own have room for what the charts, as they
 * are drawn, leave them of a name told of all: none of them may hold fewer than none of it, or of
 * the others.
 */
function fitsIn(s: PieScene, story: Story, facts: readonly Fact[]): boolean {
  const name = facts.find((f) => f.name !== undefined)?.name;
  if (name === undefined || !story.inner.includes(name)) return true;
  const own = named(s.charts[0]!).flatMap((first, i) =>
    s.charts.some((c) => c.title === first) ? [] : [i],
  );
  const told = toldBy(story, [...story.cut, ...drawnOf(s, story), ...facts.map((f) => f.row)]);
  const left = told?.part(own.map((i) => story.innerAt(i, name)));
  const room = told?.part(own.map(story.partAt));
  return !left || !room || (sign(left) >= 0 && sign(sub(room, left)) >= 0);
}

function prove(s: PieScene, story: Story, question: JoinedQuestion, facts: readonly Fact[]): Proof {
  const reads = s.charts.flatMap((c, i) => [
    `charts[${i}].parts`,
    ...(totalShown(c) === "none" ? [] : [`charts[${i}].total`]),
  ]);
  const told = toldBy(story, [...story.cut, ...facts.map((f) => f.row)]);
  // The check holds the facts to the charts as they are drawn, so they never clash.
  if (!told) return unsolved("the charts and what is told of them contradict one another", reads);
  const asked = askedOf(s, story, question);
  const { of, in: inside, as } = question;
  const what = `${of ?? "all"}${inside === undefined ? "" : ` in ${inside}`}`;
  const value = told[as === "percent" ? "part" : "count"](asked);
  if (!value) return unsolved(`the charts do not tell how many ${what} are`, reads);
  if (!fitsIn(s, story, facts))
    return unsolved("some part would hold fewer than none, so the numbers cannot be", reads);
  const answer = as === "percent" ? mul(value, hundred) : value;
  if (answer.d !== 1n)
    return unsolved(`${what} comes to ${write(answer)}, which is not whole`, reads);
  return solved({ number: number(answer) }, reads);
}

export function solveJoined(
  s: PieScene,
  question: JoinedQuestion,
  givens: JoinedGivens = {},
): Proof {
  const story = storyOf(s);
  return prove(s, story, question, factsOf(s, story, givens));
}

// --- the check --------------------------------------------------------------------------------

/** checkCharts holds the charts to one story: the first shows all, each other one a part of it. */
function checkCharts(s: PieScene, problems: Problems): void {
  const [first, ...others] = s.charts as [PieChart, ...PieChart[]];
  if (others.length === 0) problems.push("charts: joined reads two charts or more of one story");
  if (cellsOf(s) > 0)
    problems.push("cells: joined reads what is written on the parts; leave cells out");
  if (first.parts.some((p) => p.label === undefined)) {
    problems.push("charts[0].parts: joined names the parts, and they have no labels");
    return;
  }
  const firsts = named(first);
  others.forEach((chart, k) => {
    const path = `charts[${k + 1}]`;
    if (chart.title === undefined || !firsts.includes(chart.title))
      problems.push(
        `${path}.title: must be the name of a part of charts[0], which this chart shows alone: ${firsts.join(", ")}`,
      );
    else if (others.findIndex((c) => c.title === chart.title) < k)
      problems.push(`${path}.title: an earlier chart shows ${chart.title} already`);
    chart.parts.forEach((p, j) => {
      if (firsts.includes(p.label!))
        problems.push(`${path}.parts[${j}].label: ${p.label} names a part of charts[0] too`);
    });
    if (totalShown(chart) === "none" && chart.parts.every((p) => writingOf(s, p) === "none"))
      problems.push(`${path}: nothing is written on it, so it tells nothing; leave it out`);
  });
}

/** checkNamed reads the names a question asks of. */
function checkNamed(s: PieScene, asked: Obj, problems: Problems): void {
  const firsts = named(s.charts[0]!);
  const others = s.charts.slice(1);
  if (asked.as !== undefined) oneOf(asked.as, ["count", "percent"], "question.as", problems);
  const before = problems.length;
  if (asked.of !== undefined) text(asked.of, "question.of", problems);
  if (asked.in !== undefined) text(asked.in, "question.in", problems);
  if (problems.length > before) return;
  const [of, inside] = [asked.of, asked.in] as (string | undefined)[];
  if (of === undefined) {
    if (inside !== undefined)
      problems.push(
        `question.in: of names whom to count there; to count all of ${inside}, give of`,
      );
    if (asked.as === "percent") problems.push("question.as: all there are is 100%; ask a part");
    return;
  }
  const inner = others.some((c) => named(c).includes(of));
  if (inside === undefined) {
    if (!inner && !firsts.includes(of))
      problems.push(`question.of: no chart has a part named ${of}`);
    return;
  }
  if (!firsts.includes(inside)) problems.push(`question.in: charts[0] has no part named ${inside}`);
  const chart = others.find((c) => c.title === inside);
  if (!inner || (chart && !named(chart).includes(of)))
    problems.push(
      `question.of: ${chart && inner ? `the chart of ${inside}` : "no chart after the first"} has no part named ${of}`,
    );
}

/** checkMarks refuses a "?" drawn on anything but what the question asks for. */
function checkMarks(s: PieScene, { of, in: inside }: JoinedQuestion, problems: Problems): void {
  s.charts.forEach((chart, c) => {
    const whole = c === 0 ? undefined : chart.title;
    chart.parts.forEach((p, j) => {
      if (p.ask && (p.label !== of || whole !== inside))
        problems.push(`charts[${c}].parts[${j}].ask: the question asks for something else`);
    });
    if (totalShown(chart) === "ask" && (whole !== of || inside !== undefined))
      problems.push(`charts[${c}].writeTotal: the question asks for something else`);
  });
}

function checkTold(s: PieScene, givens: unknown, problems: Problems): void {
  if (givens === undefined) return;
  if (!isObj(givens)) {
    problems.push('givens: must be an object, as {"all": {"girls": "50%"}}');
    return;
  }
  only(givens, ["all", "total"], "givens", problems, "the givens of joined");
  if (givens.total !== undefined) int(givens.total, "givens.total", problems, 1, 100_000);
  if (givens.all === undefined) return;
  const all = isObj(givens.all) ? Object.entries(givens.all) : [];
  if (all.length !== 1) {
    problems.push('givens.all: must tell of one name what part of all it is, as {"girls": "50%"}');
    return;
  }
  const [name, share] = all[0]!;
  if (!s.charts.some((c) => named(c).includes(name)))
    problems.push(`givens.all: no chart has a part named ${name}`);
  const part = typeof share === "string" ? readShare(share) : undefined;
  if (!part || part.p <= 0 || part.p >= part.q)
    problems.push(
      `givens.all.${name}: must be a part of all, more than none and less than all, as "50%" or "1/2"`,
    );
}

/**
 * checkNeeded refuses a fact the answer holds without. Where a chart writes a share on every part,
 * each of them follows from the others, so one of them is needless only if the answer holds without
 * it and without any one other of them too.
 */
function checkNeeded(
  s: PieScene,
  story: Story,
  question: JoinedQuestion,
  facts: readonly Fact[],
  problems: Problems,
): void {
  const holds = (...left: Fact[]) =>
    prove(
      s,
      story,
      question,
      facts.filter((f) => !left.includes(f)),
    ).proved;
  if (!holds()) return;
  for (const f of facts) {
    const beside = f.whole === undefined ? [] : facts.filter((g) => g !== f && g.whole === f.whole);
    if (beside.length > 0 ? beside.every((g) => holds(f, g)) : holds(f))
      problems.push(
        `${f.path}: the answer holds without ${f.path.startsWith("charts") ? "what is written there; write none" : "it; the task does not need it"}`,
      );
  }
}

export function checkJoined(s: PieScene, asked: Obj, givens: unknown, problems: Problems): void {
  checkCharts(s, problems);
  if (problems.length > 0) return;
  checkNamed(s, asked, problems);
  checkTold(s, givens, problems);
  if (problems.length > 0) return;
  const question = asked as JoinedQuestion;
  checkMarks(s, question, problems);
  const story = storyOf(s);
  const facts = factsOf(s, story, (givens ?? {}) as JoinedGivens);
  if (!toldBy(story, [...story.cut, ...drawnOf(s, story), ...facts.map((f) => f.row)]))
    problems.push(
      "charts: the parts as they are drawn do not agree with the numbers written and told",
    );
  if (problems.length === 0) checkNeeded(s, story, question, facts, problems);
}
