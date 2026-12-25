import assert from "node:assert/strict";
import { test } from "node:test";
import { levelsOf, type TimelineScene, timeline } from "../src/kinds/timeline.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { examples, uses } from "./uses.ts";

function refuse(scene: unknown): string[] {
  const problems: string[] = [];
  timeline.check(scene as Obj, problems);
  return problems;
}

function paint(scene: unknown): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = timeline.draw(scene as Obj, pen);
  return { svg: pen.markup(), ...size };
}

/** drawn counts the elements of a class: bars, departures, jobs, arrows. */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;

const gallery = examples("timeline") as TimelineScene[];

const shows: Obj = {
  kind: "timeline",
  unit: "clock",
  from: "9:00",
  to: "12:00",
  rows: [
    {
      label: "Lions",
      thing: "animal.lion",
      bars: [{ start: "9:00", end: "10:00", label: "Feeding" }],
    },
    {
      label: "Seals",
      bars: [
        { start: "9:30", end: "10:30" },
        { start: "11:00", end: "12:00" },
      ],
    },
  ],
};

const buses: Obj = {
  kind: "timeline",
  unit: "clock",
  from: "8:00",
  to: "9:00",
  rows: [
    { label: "Bus 1", thing: "transport.bus", first: "8:00", every: 10 },
    { label: "Bus 2", first: "8:05", every: 15, last: "8:35" },
  ],
};

const jobs: Obj = {
  kind: "timeline",
  style: "jobs",
  workers: 2,
  jobs: [
    { label: "Mix", thing: "food.egg", length: 10 },
    { label: "Bake", length: 30 },
    { label: "Lay", length: 5 },
  ],
  arrows: [{ from: "Mix", to: "Bake" }],
};

function variant(base: Obj, change: (s: TimelineScene) => void): Obj {
  const s = structuredClone(base) as unknown as TimelineScene;
  change(s);
  return s as unknown as Obj;
}

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  assert.ok(gallery.length >= 17);
  for (const [i, scene] of gallery.entries()) {
    const a = paint(scene);
    assert.ok(a.width <= 650, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(scene)).svg, `example ${i}`);
  }
});

test("bars stand on a line of time, each row with its bars, labels and marks", () => {
  const { svg, width } = paint(shows);
  assert.equal(width, 640);
  assert.equal(drawn(svg, "bar"), 3);
  assert.equal(drawn(svg, "axis"), 1);
  assert.ok(svg.includes(">Feeding</text>"));
  assert.ok(svg.includes(">9:00</text>") && svg.includes(">12:00</text>"));
  assert.equal(uses(svg, "1f981"), 1);
  const numbers = paint({
    kind: "timeline",
    unit: "h",
    from: 0,
    to: 10,
    means: "busy",
    rows: [{ label: "Ann", bars: [{ start: 2, end: 5 }] }],
    slot: { label: "Game", length: 2 },
  }).svg;
  assert.ok(numbers.includes(">h</text>"));
  assert.ok(numbers.includes(">busy</text>"));
  assert.ok(numbers.includes(">Game, 2 h:</text>"));
  assert.equal(drawn(numbers, "slot"), 1);
});

test("a bus row draws each departure on the line, and stops at its last", () => {
  const { svg } = paint(buses);
  assert.equal(drawn(svg, "departure"), 7 + 3);
  assert.ok(svg.includes(">every 10 min</text>"));
});

test("jobs stand in columns with arrows, their lengths and the workers", () => {
  const { svg } = paint(jobs);
  assert.equal(drawn(svg, "job"), 3);
  assert.equal(drawn(svg, "arrow"), 1);
  assert.equal(drawn(svg, "worker"), 2);
  assert.ok(svg.includes(">30 min</text>"));
  assert.ok(svg.includes(">2 workers:</text>"));
  const days = paint({ ...jobs, unit: "day", workers: 1 }).svg;
  assert.ok(days.includes(">10 days</text>") && days.includes(">1 worker:</text>"));
  // An arrow that skips a column goes round the cards between.
  const skip = paint({
    kind: "timeline",
    style: "jobs",
    jobs: ["A", "B", "C", "D"].map((label) => ({ label })),
    arrows: [
      { from: "A", to: "B" },
      { from: "B", to: "C" },
      { from: "A", to: "C" },
      { from: "C", to: "D" },
    ],
  }).svg;
  assert.equal(drawn(skip, "arrow"), 4);
});

test("the levels of jobs follow the arrows, and a circle of arrows is found", () => {
  assert.deepEqual(levelsOf(gallery[14]!), { levels: [0, 1, 2, 1, 3, 3] });
  const circle = {
    kind: "timeline",
    style: "jobs",
    jobs: [{ label: "A" }, { label: "B" }, { label: "C" }],
    arrows: [
      { from: "A", to: "B" },
      { from: "B", to: "C" },
      { from: "C", to: "A" },
    ],
  } as TimelineScene;
  assert.ok("circle" in levelsOf(circle));
});

test("the words say every time, length and arrow", () => {
  assert.equal(
    timeline.describe(shows),
    "A line of time from 9:00 to 12:00, marked every 30 min. Rows, from the top: Lions (a lion): 9:00 to 10:00 (Feeding); Seals: 9:30 to 10:30 and 11:00 to 12:00.",
  );
  assert.equal(
    timeline.describe(buses),
    "A line of time from 8:00 to 9:00, marked every 5 min. Rows, from the top: Bus 1 (a bus): leaves at 8:00 and then every 10 min; Bus 2: leaves at 8:05 and then every 15 min, the last at 8:35.",
  );
  assert.equal(
    timeline.describe(jobs),
    "Jobs and how long each takes: Mix (an egg), 10 min; Bake, 30 min; Lay, 5 min. An arrow goes from a job to one that must wait until it is done: Mix before Bake. 2 workers work at once, each on one job at a time, and a job once started goes on to its end.",
  );
  assert.equal(
    timeline.describe({
      kind: "timeline",
      style: "jobs",
      workers: 1,
      unit: "h",
      jobs: [
        { label: "A", length: 1 },
        { label: "B", length: 2 },
      ],
    }),
    "Jobs and how long each takes: A, 1 h; B, 2 h. No job has to wait for another. 1 worker works at once, each on one job at a time, and a job once started goes on to its end.",
  );
  assert.equal(
    timeline.describe(gallery[6]!),
    "A line of time from 9:00 to 13:00, marked every 30 min. Bars show when each is busy. Rows, from the top: Ann (a girl): 9:00 to 10:00 and 12:00 to 12:30; Ben (a boy): 9:30 to 10:30 and 12:30 to 13:00; Cat (a child): 10:30 to 11:00. Above the line, a game of 60 min, a dashed bar with a question mark for when it is.",
  );
  assert.match(
    timeline.describe(gallery[17]!),
    /^A line of time from 0 to 12 h, marked every 1 h\./,
  );
  assert.match(timeline.describe(gallery[3]!), /^Jobs: Wake \(an alarm clock\), Wash/);
});

test("the check refuses what cannot be drawn or would never run", () => {
  const cases: [Obj, string][] = [
    [{ ...shows, style: "gantt" }, "style: must be one of bars, jobs"],
    [{ ...shows, unit: "week" }, "unit: must be one of"],
    [{ ...shows, colour: "red" }, "scene.colour"],
    [{ ...shows, workers: 2 }, "workers: belongs to the style jobs"],
    [{ ...shows, unit: "day" }, "unit: a line of time is in min, h or clock"],
    [{ ...shows, from: "9.00" }, 'from: must be a clock time, as "9:30"'],
    [{ ...shows, unit: "min", from: -1, to: 60 }, "from: must be a whole number from 0 to 9999"],
    [{ ...shows, to: "9:00" }, "to: the line of time ends after it starts"],
    [{ ...shows, means: "away" }, "means: must be one of busy, free"],
    [{ ...shows, rows: [] }, "rows: must hold at least 1"],
    [variant(shows, (s) => ((s.rows as unknown[])[0] = 1)), "rows[0]: must be a row"],
    [variant(shows, (s) => (s.rows![0]!.label = "A very long name")), "rows[0].label: at most 12"],
    [
      variant(shows, (s) => (s.rows![0]!.thing = "animal.yeti")),
      "rows[0].thing: must be an object",
    ],
    [
      variant(shows, (s) => (s.rows![0]!.every = 10)),
      "rows[0]: holds either bars, or the departures of a bus",
    ],
    [variant(shows, (s) => delete s.rows![0]!.bars), "rows[0]: holds either bars"],
    [
      variant(buses, (s) => (s.rows![0]!.first = "7:00")),
      "rows[0].first: must lie on the line of time",
    ],
    [variant(buses, (s) => (s.rows![0]!.every = 0)), "rows[0].every: must be from 1 to 10000"],
    [
      variant(buses, (s) => (s.rows![1]!.last = "8:00")),
      "rows[1].last: the last departure comes after the first",
    ],
    [
      variant(shows, (s) => ((s.rows![0]!.bars as unknown[])[0] = 1)),
      "rows[0].bars[0]: must be a bar",
    ],
    [
      variant(shows, (s) => (s.rows![0]!.bars![0]!.end = "9:00")),
      "rows[0].bars[0].end: a bar ends after it starts",
    ],
    [
      variant(shows, (s) => (s.rows![0]!.bars![0]!.start = "8:00")),
      "rows[0].bars[0]: must lie on the line of time",
    ],
    [
      variant(shows, (s) => (s.rows![1]!.bars![1]!.start = "10:00")),
      "rows[1].bars[1]: the bars of a row go from left to right, none over another",
    ],
    [
      variant(shows, (s) => {
        s.rows![0]!.bars![0]!.end = "9:30";
        s.rows![0]!.bars![0]!.label = "Feeding time";
      }),
      'rows[0].bars[0].label: "Feeding time" is too wide',
    ],
    [{ ...shows, slot: 3 }, "slot: must be a stretch of time"],
    [{ ...shows, slot: { label: "Game", length: 500 } }, "slot.length: must be from 1 to 180"],
    [{ ...shows, slot: { label: "A very long game", length: 60 } }, "slot.label"],
    [{ ...shows, step: 0 }, "step: must be from 1 to 180"],
    [{ ...shows, step: 40 }, "step: the line of time, 180 long, is no whole number of steps of 40"],
    [{ ...shows, step: 3 }, "step: 60 marks are too many to draw; use a larger step"],
    [
      variant(shows, (s) => (s.rows![0]!.bars![0]!.end = "9:01")),
      "step: 180 marks are too many to draw; put the times on fewer marks",
    ],
    [{ ...shows, step: 60 }, "rows[1].bars[0]: starts or ends between two marks of the line"],
    [{ ...buses, step: 10 }, "rows[1]: a departure lies between two marks of the line"],
    [{ ...jobs, from: 0 }, "from: belongs to the style bars"],
    [{ ...jobs, unit: "clock" }, "unit: jobs take min, h or days"],
    [{ ...jobs, jobs: [{ label: "A" }] }, "jobs: must hold at least 2"],
    [variant(jobs, (s) => ((s.jobs as unknown[])[0] = 1)), "jobs[0]: must be a job"],
    [
      variant(jobs, (s) => (s.jobs![1]!.label = "Mix")),
      'jobs[1].label: "Mix" names another job too',
    ],
    [variant(jobs, (s) => (s.jobs![1]!.thing = "food.sushi")), "jobs[1].thing: must be an object"],
    [variant(jobs, (s) => (s.jobs![1]!.length = 0)), "jobs[1].length: must be from 1 to 10000"],
    [variant(jobs, (s) => delete s.jobs![1]!.length), "jobs: give every job its length, or none"],
    [{ ...jobs, workers: 9 }, "workers: must be from 1 to 4"],
    [variant(jobs, (s) => ((s.arrows as unknown[])[0] = "Mix")), "arrows[0]: must be an arrow"],
    [
      variant(jobs, (s) => (s.arrows![0]!.to = "Fry")),
      "arrows[0].to: must name a job by its label: Mix, Bake, Lay",
    ],
    [
      variant(jobs, (s) => (s.arrows![0]!.to = "Mix")),
      "arrows[0].to: an arrow goes to another job",
    ],
    [
      variant(jobs, (s) => s.arrows!.push({ from: "Mix", to: "Bake" })),
      "arrows[1]: joins the same jobs as another arrow",
    ],
    [
      variant(jobs, (s) => s.arrows!.push({ from: "Bake", to: "Mix" })),
      "arrows: go round in a circle, Bake, Mix, so no job of it could start",
    ],
    [
      variant(jobs, (s) => {
        for (const j of s.jobs!) delete j.length;
      }),
      "workers: a count of workers needs the length of every job",
    ],
    [
      {
        kind: "timeline",
        style: "jobs",
        jobs: ["Alpha", "Bravo", "Charlie", "Delta", "Echo", "Foxtrot"].map((label) => ({ label })),
        arrows: [
          { from: "Alpha", to: "Bravo" },
          { from: "Bravo", to: "Charlie" },
          { from: "Charlie", to: "Delta" },
          { from: "Delta", to: "Echo" },
          { from: "Echo", to: "Foxtrot" },
        ],
      },
      "arrows: a chain of 6 jobs, one after another,",
    ],
  ];
  for (const [scene, fragment] of cases) {
    const problems = refuse(scene);
    assert.ok(
      problems.some((p) => p.includes(fragment)),
      `${fragment}\n${problems.join("\n")}`,
    );
  }
});
