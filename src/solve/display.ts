import {
  type DisplayScene,
  litOf,
  type Place,
  partsOf,
  placesOf,
  readOf,
  segments,
  turnPlace,
  type View,
  viewed,
  views,
} from "../kinds/display.ts";
import { int, isObj, oneOf, only, type Problems } from "../read.ts";
import { noScene, type Proof, type Solver, solved, unsolved, type Value } from "./proof.ts";
import { askOf, flagOf, sceneless } from "./question.ts";

/**
 * The questions about segment displays: digits of seven segments on a screen
 * or a card, a panel or a few one under another. A digit lights the segments
 * the kind names; a place lit at the two left segments alone reads as a 1,
 * as a 1 turned or seen in a mirror is read. A reading is the panel's
 * characters from the left, its dark places at the ends left out: a number,
 * `{"number": 8961}`, or a text when it has a colon or starts with a 0,
 * `{"text": "10:51"}`. A colon makes the reading a time, hours and two digits
 * of minutes up to 59, the hours up to 23 on a clock of 24 hours and from 1
 * to 12 on one of 12, as `clock` of the givens says, 24 when it says
 * nothing.
 *
 * - `lit-segments`: how many segments are lit, on every panel together, a
 *   number; a colon is no segment.
 * - `most-lit`, `fewest-lit`: which panel lights the most, or the fewest,
 *   segments, a text: its label; every panel has a label of its own.
 * - `changes`: how many segments switch on or off from the first panel to
 *   the second, a number; the two panels have their colons at the same
 *   places.
 * - `reading`: what the one panel reads as `view` shows it, a number or a
 *   text: `as-is`, the default; turned half round, `half-turn`; in a mirror
 *   beside it, `mirror`; in water below it, `water`. A place that is then no
 *   digit leaves no reading, and the question has no answer. As it is, a
 *   panel with broken segments reads as `how-many-readings` finds: proved
 *   when it can read only one way.
 * - `stay-digits`: how many of the one panel's digits still read as a digit
 *   under `view`, a number.
 * - `how-many-readings`, `largest-reading`, `smallest-reading`: what the one
 *   panel with broken segments may be showing: how many readings, a number,
 *   or the largest or smallest of them — the latest or earliest time, by its
 *   hours and then its minutes. A place may be any digit whose segments hold
 *   every lit one and whose segments that are not lit are all broken; with
 *   `anyBroken` of the givens, any segment that is not lit may be broken. A
 *   place with nothing lit and nothing broken stays dark. At most 100 000
 *   readings are tried.
 * - `sum-of-parts`: the sum of the numbers on the parts the one strip's cuts
 *   make, a number.
 * - `ways-to-cut`: in how many ways the one strip, uncut, can be cut between
 *   its places into two parts or more — `parts` of the givens, if they say —
 *   whose numbers add up to `sum` of the givens, a number. A number of two
 *   digits or more starts with no 0. Every way is tried: at most 2048.
 */
export type DisplayQuestion =
  | { ask: "lit-segments" | "most-lit" | "fewest-lit" | "changes" }
  | { ask: "reading"; view?: View }
  | { ask: "stay-digits"; view: View }
  | { ask: "how-many-readings" | "largest-reading" | "smallest-reading" }
  | { ask: "sum-of-parts" | "ways-to-cut" };

/** What the statement tells besides the picture; which a question takes is in DisplayQuestion. */
export type DisplayGivens = { clock?: 12 | 24; anyBroken?: boolean; sum?: number; parts?: number };

const members = {
  "lit-segments": [],
  "most-lit": [],
  "fewest-lit": [],
  changes: [],
  reading: ["view"],
  "stay-digits": ["view"],
  "how-many-readings": [],
  "largest-reading": [],
  "smallest-reading": [],
  "sum-of-parts": [],
  "ways-to-cut": [],
} as const;
type Ask = keyof typeof members;

const takes: Record<Ask, readonly string[]> = {
  "lit-segments": [],
  "most-lit": [],
  "fewest-lit": [],
  changes: [],
  reading: ["clock"],
  "stay-digits": [],
  "how-many-readings": ["clock", "anyBroken"],
  "largest-reading": ["clock", "anyBroken"],
  "smallest-reading": ["clock", "anyBroken"],
  "sum-of-parts": [],
  "ways-to-cut": ["sum", "parts"],
};

/** The asks that read every panel; the others read the scene's one panel. */
const everyPanel: readonly Ask[] = ["lit-segments", "most-lit", "fewest-lit", "changes"];
const readingAsks: readonly Ask[] = ["how-many-readings", "largest-reading", "smallest-reading"];
/** The most readings a broken panel is tried with. */
const mostReadings = 100_000;

const pathOf = (scene: DisplayScene, i: number) =>
  scene.panels[i]!.text !== undefined ? `panels[${i}].text` : `panels[${i}].cells`;
const litCount = (places: readonly Place[]) =>
  places.reduce((sum, p) => sum + (p.colon ? 0 : p.lit.length), 0);
const isDigit = (c: string | undefined) => c !== undefined && /^[0-9]$/.test(c);
const charOf = (p: Place) => (p.colon ? ":" : readOf(p.lit));
const anyBroken = (places: readonly Place[]) => places.some((p) => !p.colon && p.broken.length > 0);

/** answerOf is a reading as an answer: a text with a colon or a leading 0, else a number. */
function answerOf(reading: string): Value {
  return reading.includes(":") || (reading.length > 1 && reading.startsWith("0"))
    ? { text: reading }
    : { number: Number(reading) };
}

/** readingOf reads characters as a number or a time, its dark ends left out, or gives undefined. */
function readingOf(chars: readonly (string | undefined)[], clock: 12 | 24): string | undefined {
  if (chars.some((c) => c === undefined)) return undefined;
  const t = chars.join("").trim();
  if (!t.includes(":")) return /^[0-9]+$/.test(t) ? t : undefined;
  const m = /^([0-9]{1,2}):([0-9]{2})$/.exec(t);
  if (!m) return undefined;
  const hours = Number(m[1]);
  const fine = clock === 24 ? hours <= 23 : hours >= 1 && hours <= 12;
  return fine && Number(m[2]) <= 59 ? t : undefined;
}

/** choicesOf lists what a place may be showing: the digits its lit and broken segments allow. */
function choicesOf(place: Place, any: boolean): string[] {
  if (place.colon) return [":"];
  if (place.lit.length === 0 && place.broken.length === 0 && !any) return [" "];
  const may = any ? segments.filter((s) => !place.lit.includes(s)) : place.broken;
  return [..."0123456789"].filter((d) => {
    const own = litOf(d);
    return (
      place.lit.every((s) => own.includes(s)) &&
      own.every((s) => place.lit.includes(s) || may.includes(s))
    );
  });
}

/** readingsOf lists every reading a panel may be showing, or undefined past the most tried. */
function readingsOf(places: readonly Place[], g: DisplayGivens): string[] | undefined {
  const choices = places.map((p) => choicesOf(p, g.anyBroken === true));
  if (choices.reduce((product, c) => product * c.length, 1) > mostReadings) return undefined;
  let partial: string[][] = [[]];
  for (const c of choices) partial = partial.flatMap((head) => c.map((d) => [...head, d]));
  const out = new Set<string>();
  for (const chars of partial) {
    const t = readingOf(chars, g.clock ?? 24);
    if (t !== undefined) out.add(t);
  }
  return [...out];
}

/** order compares two readings: as numbers, or as times by their hours and then their minutes. */
function order(a: string, b: string): number {
  const minutes = (t: string) => {
    const [h, m] = t.split(":");
    return m === undefined ? Number(h) : Number(h) * 60 + Number(m);
  };
  return minutes(a) - minutes(b);
}

/** waysOf counts the ways to cut digits into two parts or more whose numbers add up to a sum. */
function waysOf(digits: string, sum: number, parts: number | undefined): number {
  const gaps = digits.length - 1;
  let ways = 0;
  for (let mask = 1; mask < 2 ** gaps; mask++) {
    const pieces: string[] = [];
    let start = 0;
    for (let i = 0; i < gaps; i++)
      if (mask & (2 ** i)) {
        pieces.push(digits.slice(start, i + 1));
        start = i + 1;
      }
    pieces.push(digits.slice(start));
    if (parts !== undefined && pieces.length !== parts) continue;
    if (pieces.some((p) => p.length > 1 && p.startsWith("0"))) continue;
    if (pieces.reduce((total, p) => total + Number(p), 0) === sum) ways++;
  }
  return ways;
}

function checkGivens(ask: Ask, givens: unknown, problems: Problems): DisplayGivens {
  if (givens === undefined) return {};
  if (!isObj(givens)) {
    problems.push("givens: must be an object");
    return {};
  }
  only(givens, takes[ask], "givens", problems, `the givens of ${ask}`);
  if (givens.clock !== undefined && givens.clock !== 12 && givens.clock !== 24)
    problems.push("givens.clock: must be 12 or 24, the hours the clock shows");
  flagOf(givens.anyBroken, "givens.anyBroken", problems);
  if (givens.sum !== undefined) int(givens.sum, "givens.sum", problems, 0, 999_999_999_999);
  if (givens.parts !== undefined) int(givens.parts, "givens.parts", problems, 2, 12);
  return givens as DisplayGivens;
}

/** checkPanels holds a question that reads several panels to what they must be. */
function checkPanels(ask: Ask, scene: DisplayScene, problems: Problems): void {
  const count = scene.panels.length;
  if (ask === "changes") {
    if (count !== 2) {
      problems.push(`question.ask: changes reads two panels, and the scene has ${count}`);
      return;
    }
    const [a, b] = scene.panels.map((p) => placesOf(p).map((x) => x.colon)) as [
      boolean[],
      boolean[],
    ];
    if (a.length !== b.length || a.some((c, i) => c !== b[i]))
      problems.push(
        "panels[1]: changes needs as many places as the first panel, its colons where the first has them",
      );
    return;
  }
  if (ask !== "most-lit" && ask !== "fewest-lit") return;
  if (count < 2) problems.push(`question.ask: ${ask} compares two panels or more`);
  const labels = scene.panels.map((p) => p.label);
  const bare = labels.indexOf(undefined);
  if (bare >= 0) problems.push(`panels[${bare}].label: ${ask} names a panel by its label`);
  else if (new Set(labels).size < labels.length)
    problems.push(`question.ask: ${ask} names a panel by its label, and two share one`);
}

/** checkOne holds a question that reads the scene's one panel to what it must be. */
function checkOne(
  ask: Ask,
  view: unknown,
  g: DisplayGivens,
  scene: DisplayScene,
  problems: Problems,
): void {
  const panel = scene.panels[0]!;
  const places = placesOf(panel);
  if (g.clock !== undefined && !places.some((p) => p.colon))
    problems.push("givens.clock: the panel shows no colon, so it reads no time");
  if (ask !== "sum-of-parts" && panel.cuts !== undefined)
    problems.push(`panels[0].cuts: ${ask} reads no cuts; leave them out`);
  const broken = anyBroken(places);
  if (ask === "reading" && (view ?? "as-is") !== "as-is" && broken)
    problems.push("question.view: a panel with broken segments is read as it is");
  if (ask === "stay-digits" && broken)
    problems.push("question.ask: stay-digits turns whole digits; the panel has broken segments");
  if (readingAsks.includes(ask) && !broken && g.anyBroken !== true)
    problems.push(
      `question.ask: ${ask} reads a panel with broken segments, or with anyBroken in the givens`,
    );
  if (ask !== "sum-of-parts" && ask !== "ways-to-cut") return;
  const chars = places.map((v) => charOf(v));
  if (broken || chars.some((c) => !isDigit(c))) {
    problems.push(`question.ask: ${ask} reads a strip of whole digits, and this one has more`);
    return;
  }
  if (ask === "sum-of-parts") {
    if (panel.cuts === undefined) problems.push("panels[0].cuts: sum-of-parts needs the cuts");
    else
      partsOf(panel).forEach((part, i) => {
        if (part.length > 1 && chars[part[0]!] === "0")
          problems.push(`panels[0].cuts: part ${i + 1} starts with 0, which no number does`);
      });
    return;
  }
  if (g.sum === undefined) problems.push("givens.sum: ways-to-cut needs the sum");
  if (g.parts !== undefined && g.parts > places.length)
    problems.push(`givens.parts: the strip has ${places.length} places`);
}

function check(question: unknown, givens: unknown, scene: DisplayScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  const g = checkGivens(ask, givens, problems);
  if (q.view !== undefined) oneOf(q.view, views, "question.view", problems);
  if (ask === "stay-digits" && (q.view === undefined || q.view === "as-is"))
    problems.push("question.view: stay-digits turns the digits: half-turn, mirror or water");
  if (!scene) {
    sceneless(ask, "a scene of display", problems);
    return problems;
  }
  if (everyPanel.includes(ask)) checkPanels(ask, scene, problems);
  else if (scene.panels.length !== 1)
    problems.push(`question.ask: ${ask} reads one panel, and the scene has ${scene.panels.length}`);
  else if (problems.length === 0) checkOne(ask, q.view, g, scene, problems);
  return problems;
}

/** solveMany answers the questions that read every panel. */
function solveMany(scene: DisplayScene, ask: Ask): Proof {
  const all = scene.panels.map((_, i) => pathOf(scene, i));
  const counts = scene.panels.map((p) => litCount(placesOf(p)));
  if (ask === "lit-segments") return solved({ number: counts.reduce((sum, k) => sum + k, 0) }, all);
  if (ask === "changes") {
    const [a, b] = scene.panels.map((v) => placesOf(v)) as [Place[], Place[]];
    let changed = 0;
    a.forEach((p, i) => {
      const q = b[i]!;
      if (p.colon || q.colon) return;
      for (const s of segments) if (p.lit.includes(s) !== q.lit.includes(s)) changed++;
    });
    return solved({ number: changed }, all);
  }
  const best = ask === "most-lit" ? Math.max(...counts) : Math.min(...counts);
  const at = scene.panels.flatMap((p, i) => (counts[i] === best ? [p.label!] : []));
  if (at.length === 1) return solved({ text: at[0]! }, all);
  return unsolved(
    `${at.length} panels light ${best} segments each`,
    all,
    at.map((text) => ({ text })),
  );
}

function solve(
  scene: DisplayScene | undefined,
  question: DisplayQuestion,
  givens: DisplayGivens = {},
): Proof {
  if (!scene) return noScene;
  const ask = question.ask;
  if (everyPanel.includes(ask)) return solveMany(scene, ask);
  const panel = scene.panels[0]!;
  const places = placesOf(panel);
  const reads = [pathOf(scene, 0)];
  const view = "view" in question ? (question.view ?? "as-is") : "as-is";
  if (ask === "stay-digits") {
    const digits = places.filter((p) => isDigit(charOf(p)));
    if (digits.length === 0) return unsolved("the panel shows no digit", reads);
    const stay = digits.filter((p) => isDigit(charOf(turnPlace(p, view))));
    return solved({ number: stay.length }, reads);
  }
  if (ask === "sum-of-parts") {
    const chars = places.map((v) => charOf(v));
    const total = partsOf(panel).reduce(
      (sum, part) => sum + Number(part.map((k) => chars[k]).join("")),
      0,
    );
    return solved({ number: total }, [...reads, "panels[0].cuts"]);
  }
  if (ask === "ways-to-cut")
    return solved(
      { number: waysOf(places.map((v) => charOf(v)).join(""), givens.sum!, givens.parts) },
      reads,
    );
  const once = (shown: readonly Place[]) =>
    [
      readingOf(
        shown.map((v) => charOf(v)),
        givens.clock ?? 24,
      ),
    ].filter((t): t is string => t !== undefined);
  const readings =
    ask !== "reading" || anyBroken(places)
      ? readingsOf(places, givens)
      : once(viewed(places, view));
  if (readings === undefined)
    return unsolved(
      `the panel may show more than ${mostReadings} readings, too many to try`,
      reads,
    );
  readings.sort((a, b) => order(a, b));
  if (ask === "how-many-readings") return solved({ number: readings.length }, reads);
  if (readings.length === 0)
    return unsolved("the panel shows no number or time it can read", reads);
  if (ask === "largest-reading") return solved(answerOf(readings[readings.length - 1]!), reads);
  if (ask === "smallest-reading" || readings.length === 1)
    return solved(answerOf(readings[0]!), reads);
  return unsolved(
    `the broken segments let the panel read ${readings.length} ways`,
    reads,
    readings.slice(0, 20).map((v) => answerOf(v)),
  );
}

/** The facts of a display: each panel's places, and its cuts. */
function facts(scene: DisplayScene): string[] {
  return scene.panels.flatMap((p, i) => [
    pathOf(scene, i),
    ...(p.cuts === undefined ? [] : [`panels[${i}].cuts`]),
  ]);
}

/** displaySolver reads segment displays: the questions of DisplayQuestion. */
export const displaySolver: Solver<DisplayScene, DisplayQuestion, DisplayGivens> = {
  name: "display",
  kinds: ["display"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
