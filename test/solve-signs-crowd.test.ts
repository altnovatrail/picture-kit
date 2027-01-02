import assert from "node:assert/strict";
import { test } from "node:test";
import { checkTask } from "../src/solve/index.ts";
import type { Crowd } from "../src/solve/signs-crowd.ts";
import { asker, lot, offers, turns } from "./uses.ts";

const { found, left, refused } = asker("signs");
const crowd = (want: string) => ({ ask: "told-crowd", want });
const ring = (want: string) => ({ ask: "round-talk", want });
const row = (people: number, number: number, step: number): Crowd => ({
  people,
  of: "knights",
  is: "most",
  number,
  step,
});

test("told-crowd finds where the lies end in a row of weaker and weaker sentences", () => {
  assert.equal(found(crowd("knights"), { groups: [row(28, 2, 2)] }), 19);
  assert.equal(found(crowd("liars"), { groups: [row(28, 2, 2)] }), 9);
  assert.equal(found(crowd("first-true"), { groups: [row(28, 2, 2)] }), 10);
  assert.equal(found(crowd("knights"), { groups: [row(7, 1, 1)] }), 4);
  assert.equal(found(crowd("knights"), { groups: [row(30, 3, 3)] }), 23);
  const none = { groups: [row(30, 1, 1)] };
  assert.equal(found(crowd("can"), none), false);
  assert.equal(found(crowd("knights"), none), "no number of knights fits what is said");
  const two = {
    groups: [row(12, 2, 2), { people: 20, of: "liars", is: "least", number: 1, step: 1 }],
  };
  assert.equal(found(crowd("knights"), two), 18);
  const task = {
    solver: "signs",
    question: crowd("knights"),
    givens: { groups: [row(28, 2, 2)] },
    options: offers(9, 10, 14, 19, 20).options,
    key: 3,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
});

test("told-crowd leaves the speaker out of those he counts", () => {
  const others = (people: number, said: object) => ({ people, others: true, ...said }) as Crowd;
  const more = { of: "liars", is: "more" };
  assert.equal(found(crowd("knights"), { groups: [others(50, { ...more, times: 2 })] }), 17);
  assert.equal(found(crowd("liars"), { groups: [others(61, more)] }), 31);
  const twelve = [others(40, { of: "liars", is: "exactly", number: 12 })];
  assert.equal(found(crowd("knights"), { groups: twelve, mixed: true }), 28);
  // With no word of both kinds, all may be liars: none of them then sees just 12.
  assert.deepEqual(left(crowd("knights"), { groups: twelve }), [0, 28]);
  const six = [others(18, { of: "knights", is: "exactly", number: 6 })];
  assert.equal(found(crowd("knights"), { groups: six, mixed: true }), 7);
  const eleven = [others(30, { of: "knights", is: "most", number: 11 })];
  assert.equal(found(crowd("knights"), { groups: eleven }), 12);
  const both = [others(12, { of: "liars", is: "exactly", number: 5 }), others(18, more)];
  assert.equal(found(crowd("knights"), { groups: both }), 15);
});

test("told-crowd names nobody where nobody, or perhaps nobody, tells the truth", () => {
  const all = { people: 4, of: "liars", is: "least", number: 5 } as Crowd;
  assert.equal(found(crowd("first-true"), { groups: [all] }), "nobody tells the truth");
  // All are knights, or none is: then nobody tells the truth.
  const same = { people: 4, of: "knights", is: "exactly", number: 4 } as Crowd;
  assert.equal(
    found(crowd("first-true"), { groups: [same] }),
    "it may be that nobody tells the truth",
  );
  assert.equal(
    found(crowd("first-true"), { groups: [same], mixed: true }),
    "no number of knights fits what is said",
  );
});

test("told-crowd agrees with a count of every way to be a knight or a liar", () => {
  const next = lot(3);
  for (let round = 0; round < 400; round++) {
    const groups = Array.from({ length: 1 + next(3) }, () => {
      const told = { people: 1 + next(3), of: next(2) ? "knights" : "liars" };
      const own = next(2) ? { others: next(3) > 0 } : {};
      const is = ["most", "least", "exactly", "more"][next(4)]!;
      if (is === "more") return { ...told, ...own, is, ...(next(2) ? { times: 2 } : {}) };
      return { ...told, ...own, is, number: next(6), step: next(3) };
    }) as Crowd[];
    const speakers = groups.flatMap((c) => Array.from({ length: c.people }, (_, k) => ({ c, k })));
    const counts = new Set<number>();
    for (let bits = 0; bits < 2 ** speakers.length; bits++) {
      const knight = speakers.map((_, i) => ((bits >> i) & 1) === 1);
      const fine = speakers.every(({ c, k }, i) => {
        const seen = knight.filter((_, j) => !c.others || j !== i);
        const knights = seen.filter(Boolean).length;
        const [a, b] =
          c.of === "knights" ? [knights, seen.length - knights] : [seen.length - knights, knights];
        const told = c.is === "more" ? 0 : c.number + (c.step ?? 0) * k;
        const truth = {
          most: a <= told,
          least: a >= told,
          exactly: a === told,
          more: c.is === "more" && c.times ? a >= c.times * b : a > b,
        }[c.is];
        return truth === knight[i];
      });
      if (fine) counts.add(knight.filter(Boolean).length);
    }
    const mixed = next(2) === 1;
    const fit = [...counts]
      .filter((n) => !mixed || (n > 0 && n < speakers.length))
      .sort((a, b) => a - b);
    const givens = { groups, mixed };
    const label = JSON.stringify(givens);
    assert.equal(found(crowd("can"), givens), fit.length > 0, label);
    if (fit.length === 1) assert.equal(found(crowd("knights"), givens), fit[0], label);
    else assert.deepEqual(left(crowd("knights"), givens), fit, label);
  }
});

test("told-crowd refuses what it does not read, each with its path", () => {
  const bad = (group: unknown, want = "knights") => refused(crowd(want), { groups: [group] });
  assert.deepEqual(refused(crowd("all"), { groups: [row(5, 1, 1)] }), [
    "question.want: must be one of knights, liars, can, first-true",
  ]);
  assert.match(bad(5)[0]!, /^givens\.groups\[0\]: must be a group, as /);
  assert.deepEqual(bad({ people: 5, of: "knights", is: "about" }), [
    "givens.groups[0].is: must be one of most, least, exactly, more",
  ]);
  assert.deepEqual(bad({ people: 1001, of: "all", is: "most", number: -1, step: 11, times: 2 }), [
    "givens.groups[0].times: not a member of a group that says most",
    "givens.groups[0].people: must be from 1 to 1000",
    "givens.groups[0].of: must be one of knights, liars",
    "givens.groups[0].number: must be from 0 to 1000",
    "givens.groups[0].step: must be from 0 to 10",
  ]);
  assert.deepEqual(bad({ people: 5, of: "liars", is: "more", number: 2, times: 6 }), [
    "givens.groups[0].number: not a member of a group that says more",
    "givens.groups[0].times: must be from 2 to 5",
  ]);
  assert.deepEqual(bad({ ...row(5, 1, 1), others: true }, "first-true"), [
    "givens.groups[0].others: first-true asks of sentences that count the speaker",
  ]);
  assert.deepEqual(refused(crowd("first-true"), { groups: [row(5, 1, 1), row(5, 1, 1)] }), [
    "givens.groups: first-true asks of the speakers of one group alone",
  ]);
  const grid = { kind: "grid", cells: [["1"]] };
  assert.deepEqual(refused(crowd("can"), { groups: [row(5, 1, 1)] }, grid), [
    "scene.kind: told-crowd reads no scene, not one of grid",
  ]);
});

test("round-talk finds the piece that repeats round a ring", () => {
  const next2 = { at: [1, 2], liars: [1], knight: true };
  assert.equal(found(ring("can"), { people: 18, at: [1, 2, 3], liars: [1], knight: true }), false);
  assert.equal(found(ring("can"), { people: 8, at: [1, 2, 3], liars: [1], knight: true }), true);
  assert.equal(found(ring("liars"), { people: 24, ...next2 }), 8);
  assert.equal(found(ring("can"), { people: 25, ...next2 }), false);
  assert.equal(
    found(ring("knights"), { people: 25, ...next2 }),
    "nobody can sit round the ring so that all of it can be said",
  );
  assert.equal(found(ring("knights"), { people: 30, at: [1, 2], liars: [2] }), 10);
  const sizes = offers(20, 22, 24, 25, 28);
  assert.equal(found(ring("people"), { at: [1, 2], liars: [2] }, undefined, sizes), 24);
  assert.equal(found(ring("can"), { people: 18, at: [2], liars: [1] }), false);
  assert.equal(found(ring("can"), { people: 12, at: [2], liars: [1] }), true);
  assert.equal(found(ring("knights"), { people: 28, at: [-1, 2], liars: [1], knight: true }), 16);
  // With no word of a knight, all may be liars.
  assert.deepEqual(left(ring("knights"), { people: 24, at: [1, 2], liars: [1] }), [0, 16]);
  assert.deepEqual(left(ring("liars"), { people: 24, at: [1, 2], liars: [1] }), [8, 24]);
  assert.equal(found(ring("liars"), { people: 999, ...next2 }), 333);
});

test("round-talk agrees with a count of every ring of up to 11", () => {
  const places = [-3, -2, -1, 1, 2, 3];
  const ats = Array.from({ length: 2 ** 6 }, (_, bits) =>
    places.filter((_p, i) => (bits >> i) & 1),
  );
  const next = lot(5);
  for (const at of ats.filter((a) => a.length >= 1 && a.length <= 3))
    for (const people of [7, 8 + next(4)]) {
      const liars = Array.from({ length: at.length + 1 }, (_, n) => n).filter(() => next(2) === 0);
      if (liars.length === 0 || liars.length > at.length) continue;
      const counts = new Set<number>();
      for (let bits = 0; bits < 2 ** people; bits++) {
        const knight = (i: number) => ((bits >> ((i + people) % people)) & 1) === 1;
        let fine = true;
        let knights = 0;
        for (let i = 0; i < people && fine; i++) {
          if (knight(i)) knights++;
          fine = liars.includes(at.filter((p) => !knight(i + p)).length) === knight(i);
        }
        if (fine) counts.add(knights);
      }
      for (const knight of [true, false]) {
        const fit = [...counts].filter((n) => n > 0 || !knight);
        const givens = { people, at, liars, knight };
        const label = JSON.stringify(givens);
        assert.equal(found(ring("can"), givens), fit.length > 0, label);
        if (fit.length === 1) assert.equal(found(ring("knights"), givens), fit[0], label);
        if (fit.length > 1)
          assert.deepEqual(
            left(ring("knights"), givens),
            [Math.min(...fit), Math.max(...fit)],
            label,
          );
      }
    }
});

test("round-talk refuses what it does not read, each with its path", () => {
  const bad = (givens: object, want = "can", offer = {}) =>
    refused(ring(want), givens, undefined, offer);
  const fine = { people: 12, at: [1, 2], liars: [1] };
  assert.deepEqual(bad(fine, "some"), [
    "question.want: must be one of knights, liars, can, people",
  ]);
  assert.deepEqual(bad({ ...fine, at: [0, 4, 4] }), [
    "givens.at[0]: 0 is the speaker himself",
    "givens.at[1]: must be from -3 to 3",
    "givens.at[2]: must be from -3 to 3",
    "givens.at[2]: 4 stands twice",
  ]);
  assert.deepEqual(bad({ ...fine, liars: [3, 3] }), [
    "givens.liars[0]: must be from 0 to 2",
    "givens.liars[1]: must be from 0 to 2",
    "givens.liars[1]: 3 stands twice",
  ]);
  const near = (n: number) =>
    `round a ring of ${n} two of these places are one person, or one is the speaker`;
  assert.deepEqual(bad({ people: 4, at: [-1, 3], liars: [1] }), [`givens.people: ${near(4)}`]);
  assert.deepEqual(bad({ people: 3, at: [3], liars: [1] }), [`givens.people: ${near(3)}`]);
  assert.deepEqual(bad({ at: [-1, 2], liars: [1] }, "people", offers(3, 9)), [
    `options: ${near(3)}`,
  ]);
  assert.deepEqual(bad(fine, "people", offers(8, 9)), [
    "givens.people: want people asks for it among the numbers offered",
  ]);
  assert.deepEqual(bad({ at: [1], liars: [1] }, "people", offers(8)), [
    "options: round-talk, want people, answers among the numbers offered; offer two or more",
  ]);
  assert.deepEqual(bad({ ...fine, people: 2, knight: 1 }), [
    "givens.knight: must be true or false",
    "givens.people: must be from 3 to 1000",
  ]);
});
