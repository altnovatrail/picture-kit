import { compare, decimalOf, type Num, numText, readNum } from "../kinds/numberline-parts.ts";
import {
  cellsOf,
  type PieChart,
  type PiePart,
  type PieScene,
  shareOf,
  totalShown,
  writingOf,
} from "../kinds/pie.ts";
import { frac, minus, over, plus, times } from "../kinds/round.ts";
import { int, isObj, list, only, type Problems, text } from "../read.ts";
import { colors } from "../style.ts";
import { checkJoined, type JoinedQuestion, solveJoined } from "./pie-joined.ts";
import {
  letters,
  noScene,
  nothing,
  type Offered,
  type Proof,
  type Solver,
  solved,
  unsolved,
  type Value,
} from "./proof.ts";
import { askOf, flagOf, refOf, sceneless } from "./question.ts";

/**
 * The questions of a chart of parts, a pie, a percent bar or a hundred
 * square. A part is named by its name, or by its index in the chart;
 * `of` left out names the part marked "?". `chart` is the index of the
 * chart a question reads, and may be left out when there is one.
 *
 * What a learner knows of a part is what the picture tells: its share, when
 * it is written as a percent, a fraction or degrees, or when its slices or
 * small squares can be counted; its count, when the count is written; and
 * the total, when it is written under the chart or the statement gives it
 * as the givens `{"total": 40}`, or `{"totals": [28, 30]}` for every chart.
 * The parts of a whole make 1, so one part left unknown is what the others
 * leave, and a part whose share and count are both known gives the total.
 *
 * - `share`: a part's share, `as` a percent, a number (12.5 for 12.5%); a
 *   fraction in lowest terms, a text ("3/8"); or degrees of the circle, a
 *   number.
 * - `count`: how many of the total a part is, a whole number.
 * - `total`: the chart's total, a number.
 * - `difference`: how much more the first part of `of` is than the second,
 *   `as` a count, a percent or a fraction; less is a negative number.
 * - `most`, `least`: the name of the largest or the smallest part, a text.
 * - `which-chart`: the title of the chart in which the part named `of` is
 *   the most — the fewest with `least` true —, counted, a text.
 * - `matching-chart`: the letter of the task's picture option, a bar chart
 *   or a picture chart, whose bars carry the names of the parts with values
 *   in the same proportion as their shares.
 * - `joined`: of two to four charts of one story, how many there are, or what
 *   percent of all they are where `as` is "percent", a whole number. The first
 *   chart shows all there are; every other one has as its title the name of a
 *   part of the first, each another one, and shows that part alone, in parts
 *   with names of their own. `of` is the name of a part, of the first chart or
 *   of the others, where it is counted in all of them together; with `in`, the
 *   name of a part of the first chart, `of` is counted in that one alone, also
 *   where it has no chart. Without `of` all there are are asked, a count. Where
 *   the charts after the first all have the same names, a part with no chart is
 *   made up of those too. It knows what is written on the parts and under the
 *   charts as a number, and of the givens `total`, how many there are in all,
 *   and `all`, of one name what part of all it is, {"girls": "50%"} or "1/2";
 *   no other question takes `all`, and no chart takes `{"totals"}` here. The
 *   parts are named, and `cells` is left out. Refused: a title that names no
 *   part of the first chart; a name of a part in the first chart and another; a
 *   chart with nothing written; a "?" on what is not asked; parts as they are
 *   drawn that do not agree with the numbers; and a number, written or told, the
 *   answer holds without — of a chart with a share written on every part, each
 *   of which the others tell, one that the answer does not need together with
 *   any other of them. Not proved: what the charts leave open, a part below 0,
 *   an answer that is not whole; a step on the way that is not whole is not
 *   looked at. Camp: boats 40%, climbing 35%, painting nothing; painting: 18
 *   girls, 12 boys: 120 in all.
 *
 * Each answer is worked out exactly in fractions; a percent or degrees with
 * more than four decimal places, or a count that is not whole, has no proof.
 */
export type PieQuestion =
  | { ask: "share"; of?: PartRef; chart?: number; as: "percent" | "fraction" | "degrees" }
  | { ask: "count"; of?: PartRef; chart?: number }
  | { ask: "total"; chart?: number }
  | {
      ask: "difference";
      of: [PartRef, PartRef];
      chart?: number;
      as: "count" | "percent" | "fraction";
    }
  | { ask: "most" | "least"; chart?: number }
  | { ask: "which-chart"; of: string; least?: boolean }
  | { ask: "matching-chart"; chart?: number }
  | JoinedQuestion;

/** A part's name, or its index in its chart. */
type PartRef = string | number;

/**
 * What the statement adds: the total of the one chart, or of every chart; of joined, how many there
 * are in all, or of one name what part of all it is, {"all": {"girls": "50%"}}.
 */
export type PieGivens = { total?: number; totals?: number[]; all?: Record<string, string> };

const members = {
  share: ["of", "chart", "as"],
  count: ["of", "chart"],
  total: ["chart"],
  difference: ["of", "chart", "as"],
  most: ["chart"],
  least: ["chart"],
  "which-chart": ["of", "least"],
  "matching-chart": ["chart"],
  joined: ["of", "in", "as"],
} as const;

const shareAs = ["percent", "fraction", "degrees"] as const;
const differenceAs = ["count", "percent", "fraction"] as const;

// --- the check --------------------------------------------------------------------------------

function chartOf(q: Record<string, unknown>, s: PieScene, problems: Problems): number | undefined {
  if (q.chart === undefined) {
    if (s.charts.length === 1) return 0;
    problems.push(
      `question.chart: the scene has ${s.charts.length} charts; name the one asked by its index`,
    );
    return undefined;
  }
  const before = problems.length;
  const i = int(q.chart, "question.chart", problems, 0, s.charts.length - 1);
  return problems.length > before ? undefined : i;
}

function partRef(
  ref: unknown,
  chart: PieChart,
  i: number,
  path: string,
  problems: Problems,
): number | undefined {
  if (ref === undefined) {
    const asked = chart.parts.flatMap((p, j) => (p.ask ? [j] : []));
    if (asked.length === 1) return asked[0];
    problems.push(
      `${path}: charts[${i}] has ${asked.length} parts marked "?"; name the part asked`,
    );
    return undefined;
  }
  return refOf(
    ref,
    chart.parts.map((p) => p.label),
    `charts[${i}].parts`,
    path,
    problems,
  );
}

function checkGivens(givens: unknown, s: PieScene, problems: Problems): void {
  if (givens === undefined) return;
  if (!isObj(givens)) {
    problems.push('givens: must be an object, as {"total": 40}');
    return;
  }
  only(givens, ["total", "totals"], "givens", problems, "the givens of a chart");
  if (givens.total !== undefined && givens.totals !== undefined)
    problems.push("givens: give total or totals, not both");
  const totals: unknown[] =
    givens.totals !== undefined
      ? list(givens.totals, "givens.totals", problems, s.charts.length, s.charts.length)
      : givens.total !== undefined
        ? [givens.total]
        : [];
  if (givens.total !== undefined && s.charts.length > 1)
    problems.push(`givens.total: the scene has ${s.charts.length} charts; give totals, one each`);
  totals.forEach((t, i) => {
    if (t === null) return;
    const path = givens.totals === undefined ? "givens.total" : `givens.totals[${i}]`;
    const before = problems.length;
    const v = int(t, path, problems, 1, 100_000);
    const chart = s.charts[i];
    if (problems.length > before || !chart) return;
    if (totalShown(chart) !== "none")
      problems.push(`${path}: charts[${i}] shows its total; the statement need not give it`);
    else if (chart.total !== undefined && chart.total !== v)
      problems.push(`${path}: the counts on charts[${i}] are of ${chart.total}, not ${v}`);
  });
}

/** givenTotal is the total the statement gives a chart, if it gives one. */
function givenTotal(givens: PieGivens | undefined, i: number): number | undefined {
  if (!givens) return undefined;
  if (givens.totals) return givens.totals[i] ?? undefined;
  return i === 0 ? givens.total : undefined;
}

function checkMatching(s: PieScene, i: number, offered: Offered, problems: Problems): void {
  const names = s.charts[i]!.parts.map((p) => p.label);
  if (names.some((nm) => nm === undefined))
    problems.push(
      "question.ask: matching-chart matches bars by the names of the parts, and the parts have none",
    );
  if (offered.choices.length === 0)
    problems.push(
      "choices: matching-chart reads the task's picture options, bar charts, and it has none",
    );
  offered.choices.forEach((c, k) => {
    if (!isObj(c) || c.kind !== "chart") {
      problems.push(`choices[${k}]: must be a scene of a bar chart or a picture chart`);
      return;
    }
    const bars = (c.bars ?? []) as { label?: string; value?: number; ask?: true }[];
    if (bars.some((b) => b.ask || b.value === undefined || b.label === undefined))
      problems.push(`choices[${k}]: every bar is named and shows its value`);
  });
}

function check(
  question: unknown,
  givens: unknown,
  scene: PieScene | undefined,
  offered: Offered = nothing,
): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (!scene) {
    sceneless(ask, "a scene of a chart of parts", problems);
    return problems;
  }
  if (ask === "joined") {
    checkJoined(scene, q, givens, problems);
    return problems;
  }
  checkGivens(givens, scene, problems);
  if (ask === "which-chart") {
    flagOf(q.least, "question.least", problems);
    text(q.of, "question.of", problems, 12);
    if (scene.charts.length < 2)
      problems.push("question.ask: which-chart compares two charts or more");
    const titles = scene.charts.map((c) => c.title);
    if (titles.some((t) => t === undefined) || new Set(titles).size < titles.length)
      problems.push(
        "question.ask: which-chart names a chart by its title, and every chart needs one of its own",
      );
    scene.charts.forEach((c, i) => {
      if (!c.parts.some((p) => p.label === q.of))
        problems.push(`question.of: charts[${i}] has no part named ${String(q.of)}`);
    });
    return problems;
  }
  const i = chartOf(q, scene, problems);
  if (i === undefined) return problems;
  const chart = scene.charts[i]!;
  if (ask === "share" || ask === "count") partRef(q.of, chart, i, "question.of", problems);
  if (ask === "share" && !(shareAs as readonly unknown[]).includes(q.as))
    problems.push(`question.as: must be one of ${shareAs.join(", ")}`);
  if (ask === "difference") {
    if (!(differenceAs as readonly unknown[]).includes(q.as))
      problems.push(`question.as: must be one of ${differenceAs.join(", ")}`);
    const two = list(q.of, "question.of", problems, 2, 2);
    const at = two.map((ref, k) => partRef(ref, chart, i, `question.of[${k}]`, problems));
    if (at.length === 2 && at[0] !== undefined && at[0] === at[1])
      problems.push("question.of: names one part twice");
  }
  if ((ask === "most" || ask === "least") && chart.parts.some((p) => p.label === undefined))
    problems.push(`question.ask: ${ask} answers with a part's name, and the parts have none`);
  if (ask === "matching-chart") checkMatching(scene, i, offered, problems);
  return problems;
}

// --- what the picture tells -------------------------------------------------------------------

/** Known is what a learner knows of a chart: its total, and each part's share and count. */
type Known = { total?: Num; shares: (Num | undefined)[]; counts: (Num | undefined)[] };

/** countable tells whether a part's slices or small squares can be counted. */
function countable(s: PieScene): boolean {
  return cellsOf(s) > 0;
}

/**
 * knownOf works out what the picture of a chart and the givens tell, with
 * or without its written total: the shares written or counted, the counts
 * written, the total; then whatever they decide — the total from a part
 * whose share and count are both known, or from the counts when no part is
 * left unknown; a part left alone unknown from the rest of the whole.
 */
function knownOf(s: PieScene, i: number, given: number | undefined, useTotal: boolean): Known {
  const chart = s.charts[i]!;
  const shares = chart.parts.map((p): Num | undefined => {
    const w = writingOf(s, p);
    return countable(s) || w === "percent" || w === "fraction" || w === "degrees"
      ? shareOf(p)
      : undefined;
  });
  const counts = chart.parts.map((p): Num | undefined =>
    writingOf(s, p) === "count" ? times(shareOf(p), frac(chart.total!)) : undefined,
  );
  let total: Num | undefined =
    given !== undefined
      ? frac(given)
      : useTotal && totalShown(chart) === "number"
        ? frac(chart.total!)
        : undefined;
  if (!total) {
    const both = chart.parts.findIndex((_, j) => shares[j] && counts[j]);
    if (both >= 0) total = over(counts[both]!, shares[both]!);
  }
  const open = chart.parts.flatMap((_, j) => (shares[j] || counts[j] ? [] : [j]));
  if (!total && open.length === 0 && counts.some((c) => c)) {
    // The counts are what the known shares leave of the whole.
    const counted = counts.reduce<Num>((a, c) => (c ? plus(a, c) : a), frac(0));
    const shared = shares.reduce<Num>((a, sh, j) => (sh && !counts[j] ? plus(a, sh) : a), frac(0));
    total = over(counted, minus(frac(1), shared));
  }
  if (total) {
    chart.parts.forEach((_, j) => {
      if (shares[j] && !counts[j]) counts[j] = times(shares[j]!, total!);
    });
    if (open.length === 1) {
      const rest = counts.reduce<Num>((a, c) => (c ? plus(a, c) : a), frac(0));
      counts[open[0]!] = minus(total, rest);
    }
    chart.parts.forEach((_, j) => {
      if (counts[j] && !shares[j]) shares[j] = over(counts[j]!, total!);
    });
  } else if (open.length === 1 && counts.every((c) => !c)) {
    const rest = shares.reduce<Num>((a, sh) => (sh ? plus(a, sh) : a), frac(0));
    shares[open[0]!] = minus(frac(1), rest);
  }
  return total ? { total, shares, counts } : { shares, counts };
}

// --- the answers --------------------------------------------------------------------------------

/** asNumber is an exact number as a value, when its decimal ends within four places. */
function asNumber(v: Num): Value | undefined {
  const d = decimalOf(v, 4);
  return d === undefined ? undefined : { number: Number(d) };
}

function sayPart(p: PiePart): string {
  return p.label ?? `the ${colors[p.color].word} part`;
}

type Got = { value: Value } | { why: string };

function shareValue(share: Num, as: "percent" | "fraction" | "degrees"): Got {
  if (as === "fraction") return { value: { text: numText(share, "fraction") } };
  const v = asNumber(times(share, frac(as === "percent" ? 100 : 360)));
  return v ? { value: v } : { why: `the ${as} has no end to its decimal places` };
}

function countValue(count: Num | undefined, what: string): Got {
  if (!count) return { why: `the picture does not tell how many ${what} is` };
  if (count.q !== 1) return { why: `${what} is ${numText(count, "mixed")}, not a whole number` };
  return { value: { number: count.p } };
}

/** A question of one chart. */
type OfOne = Exclude<PieQuestion, JoinedQuestion>;

/** answerOf answers a question of one chart from what is known of it. */
function answerOf(s: PieScene, i: number, question: OfOne, k: Known): Got {
  const chart = s.charts[i]!;
  const q = question as { of?: PartRef | PartRef[]; as?: string };
  const at = (ref: PartRef | undefined): number =>
    ref === undefined
      ? chart.parts.findIndex((p) => p.ask)
      : typeof ref === "number"
        ? ref
        : chart.parts.findIndex((p) => p.label === ref);
  switch (question.ask) {
    case "share": {
      const j = at(q.of as PartRef | undefined);
      const share = k.shares[j];
      if (!share)
        return { why: `the picture does not tell the share of ${sayPart(chart.parts[j]!)}` };
      return shareValue(share, question.as);
    }
    case "count": {
      const j = at(q.of as PartRef | undefined);
      return countValue(k.counts[j], sayPart(chart.parts[j]!));
    }
    case "total":
      return countValue(k.total, "the total");
    case "difference": {
      const [a, b] = (q.of as PartRef[]).map((ref) => at(ref)) as [number, number];
      if (question.as === "count") {
        if (!k.counts[a] || !k.counts[b])
          return { why: "the picture does not tell how many both parts are" };
        return countValue(minus(k.counts[a]!, k.counts[b]!), "the difference");
      }
      if (!k.shares[a] || !k.shares[b])
        return { why: "the picture does not tell the shares of both parts" };
      const gap = minus(k.shares[a]!, k.shares[b]!);
      if (question.as === "fraction") return { value: { text: numText(gap, "fraction") } };
      return shareValue(gap, "percent");
    }
    default: {
      // most, least: every share known, and one part alone the largest or the smallest.
      const shares = k.shares.flatMap((sh) => (sh ? [sh] : []));
      if (shares.length < k.shares.length) return { why: "the picture does not tell every share" };
      const sign = question.ask === "most" ? 1 : -1;
      const best = shares.reduce((b, sh) => (sign * compare(sh, b) > 0 ? sh : b), shares[0]!);
      const tops = chart.parts.filter((_, j) => compare(shares[j]!, best) === 0);
      if (tops.length > 1)
        return { why: `${tops.map((p) => p.label).join(" and ")} are as large as each other` };
      return { value: { text: tops[0]!.label! } };
    }
  }
}

/** readsOf is what a question of a chart reads: every part, and the total written under it when used. */
function readsOf(s: PieScene, i: number, useTotal: boolean): string[] {
  const total = useTotal && totalShown(s.charts[i]!) !== "none" ? [`charts[${i}].total`] : [];
  return [`charts[${i}].parts`, ...total];
}

/** oneChart answers from what the chart tells without its written total, or with it when needed. */
function oneChart(s: PieScene, i: number, question: OfOne, givens?: PieGivens): Proof {
  const given = givenTotal(givens, i);
  if (question.ask === "total" && totalShown(s.charts[i]!) === "ask") {
    const got = answerOf(s, i, question, knownOf(s, i, given, false));
    if ("value" in got) return solved(got.value, readsOf(s, i, true));
    return unsolved(got.why, readsOf(s, i, true));
  }
  const without = answerOf(s, i, question, knownOf(s, i, given, false));
  if ("value" in without) return solved(without.value, readsOf(s, i, false));
  if (totalShown(s.charts[i]!) !== "number") return unsolved(without.why, readsOf(s, i, false));
  const withTotal = answerOf(s, i, question, knownOf(s, i, given, true));
  if ("value" in withTotal) return solved(withTotal.value, readsOf(s, i, true));
  return unsolved(withTotal.why, readsOf(s, i, true));
}

function whichChart(
  s: PieScene,
  question: { of: string; least?: boolean },
  givens?: PieGivens,
): Proof {
  const reads: string[] = [];
  const counts: Num[] = [];
  for (let i = 0; i < s.charts.length; i++) {
    const chart = s.charts[i]!;
    const j = chart.parts.findIndex((p) => p.label === question.of);
    const given = givenTotal(givens, i);
    const bare = knownOf(s, i, given, false).counts[j];
    const count = bare ?? knownOf(s, i, given, true).counts[j];
    reads.push(...readsOf(s, i, bare === undefined && totalShown(chart) === "number"));
    if (!count)
      return unsolved(
        `the picture does not tell how many ${question.of} ${chart.title} has`,
        reads,
      );
    counts.push(count);
  }
  const sign = question.least ? -1 : 1;
  const best = counts.reduce((b, c) => (sign * compare(c, b) > 0 ? c : b), counts[0]!);
  const tops = s.charts.filter((_, i) => compare(counts[i]!, best) === 0);
  if (tops.length > 1)
    return unsolved(
      `${tops.map((c) => c.title).join(" and ")} have as many`,
      reads,
      tops.map((c) => ({ text: c.title! })),
    );
  return solved({ text: tops[0]!.title! }, reads);
}

function matchingChart(s: PieScene, i: number, offered: Offered, givens?: PieGivens): Proof {
  const chart = s.charts[i]!;
  const k = knownOf(s, i, givenTotal(givens, i), false);
  const reads = readsOf(s, i, false);
  if (k.shares.some((sh) => !sh)) return unsolved("the picture does not tell every share", reads);
  const hits: Value[] = [];
  offered.choices.forEach((c, n) => {
    const bars = (c as { bars: { label: string; value: number }[] }).bars;
    if (bars.length !== chart.parts.length) return;
    let ratio: Num | undefined;
    const fits = chart.parts.every((p, j) => {
      const bar = bars.find((b) => b.label === p.label);
      const value = bar && readNum(String(bar.value));
      if (!value) return false;
      const r = over(value, k.shares[j]!);
      ratio ??= r;
      return compare(r, ratio) === 0;
    });
    if (fits) hits.push({ letter: letters[n]! });
  });
  if (hits.length === 1) return solved(hits[0]!, reads);
  return unsolved(
    hits.length === 0
      ? "no picture option shows the parts in the same proportion"
      : `${hits.length} picture options show the parts in the same proportion`,
    reads,
    hits,
  );
}

function solve(
  scene: PieScene | undefined,
  question: PieQuestion,
  givens?: PieGivens,
  offered: Offered = nothing,
): Proof {
  if (!scene) return noScene;
  if (question.ask === "joined") return solveJoined(scene, question, givens);
  if (question.ask === "which-chart") return whichChart(scene, question, givens);
  const i = question.chart ?? 0;
  if (question.ask === "matching-chart") return matchingChart(scene, i, offered, givens);
  return oneChart(scene, i, question, givens);
}

/**
 * The facts of a chart of parts: every part, which shows its share or its
 * count, and every total written under a chart, as a number or "?".
 */
function facts(s: PieScene): string[] {
  return s.charts.flatMap((c, i) => [
    ...c.parts.map((_, j) => `charts[${i}].parts[${j}]`),
    ...(totalShown(c) !== "none" ? [`charts[${i}].total`] : []),
  ]);
}

/** pieSolver answers the questions of PieQuestion about the parts of a whole. */
export const pieSolver: Solver<PieScene, PieQuestion, PieGivens | undefined> = {
  name: "pie",
  kinds: ["pie"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
