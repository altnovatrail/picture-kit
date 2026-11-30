import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { holders } from "../src/kinds/groups.ts";
import { check, render } from "../src/render.ts";
import { uses } from "./uses.ts";

const emoji = noto;

test("every holder shows exactly the things the scene counts", () => {
  for (const holder of holders) {
    for (const k of [1, 2, 5, 9, 12, 17, 24]) {
      const scene = {
        kind: "groups",
        groups: [
          {
            holder,
            items: [
              { thing: "fruit.pear", count: k - Math.floor(k / 3) },
              { thing: "fruit.apple", count: Math.floor(k / 3) || 1 },
            ],
          },
        ],
      };
      if (Math.floor(k / 3) === 0) scene.groups[0]!.items.pop();
      const pears = scene.groups[0]!.items[0]!.count;
      const apples = scene.groups[0]!.items[1]?.count ?? 0;
      const svg = render(scene, emoji).svg;
      assert.equal(uses(svg, "1f350"), pears, `${holder} ${k}: pears`);
      assert.equal(uses(svg, "1f34e"), apples, `${holder} ${k}: apples`);
    }
  }
});

test("a group holds at most 24 things, and a count is a whole number from 1", () => {
  assert.deepEqual(
    check({
      kind: "groups",
      groups: [
        {
          items: [
            { thing: "fruit.pear", count: 20 },
            { thing: "fruit.apple", count: 5 },
          ],
        },
      ],
    }),
    ["groups[0].items: at most 24 things in a group"],
  );
  assert.deepEqual(
    check({ kind: "groups", groups: [{ items: [{ thing: "fruit.pear", count: 0 }] }] }),
    ["groups[0].items[0].count: must be from 1 to 24"],
  );
  assert.deepEqual(
    check({
      kind: "groups",
      groups: [{ holder: "cup", items: [{ thing: "fruit.pear", count: 1 }] }],
    }),
    ["groups[0].holder: must be one of none, tree, bush, plate, basket, box, pond, jar"],
  );
});

test("an object outside the list is refused", () => {
  assert.deepEqual(
    check({ kind: "groups", groups: [{ items: [{ thing: "fruit.durian", count: 2 }] }] }),
    ['groups[0].items[0].thing: "fruit.durian" is not an object of the list'],
  );
});
