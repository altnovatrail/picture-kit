import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { branches, type TreeNode } from "../src/kinds/branches.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { drawnWords, examples, latin } from "./uses.ts";

function checked(scene: Obj): string[] {
  const problems: string[] = [];
  branches.check(scene, problems);
  return problems;
}

function drawn(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(checked(scene), []);
  const pen = new Pen();
  const size = branches.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

function parts(svg: string, name: string): number {
  return svg.split(`class="${name}"`).length - 1;
}

function uses(svg: string, code: string): number {
  return svg.split(`href="#e${code}"`).length - 1;
}

/** full is a tree with k children under every node, levels deep, labelled by number. */
function full(k: number, levels: number, labelled = false): { node: TreeNode; count: number } {
  let count = 0;
  const make = (depth: number): TreeNode => {
    count++;
    const node: TreeNode = { label: String(count) };
    if (labelled && depth > 0) node.branch = depth % 2 === 0 ? "yes" : "no";
    if (depth + 1 < levels) node.children = Array.from({ length: k }, () => make(depth + 1));
    return node;
  };
  return { node: make(0), count };
}

test("every node is drawn once, with one line from its parent and the label on it", () => {
  for (const [k, levels, grow] of [
    [2, 2, "down"],
    [2, 3, "up"],
    [3, 3, "down"],
    [2, 4, "right"],
    [5, 2, "left"],
    [2, 5, "right"],
  ] as const) {
    for (const lines of ["straight", "elbow"] as const) {
      const { node, count } = full(k, levels);
      const { svg, width, height } = drawn({ kind: "branches", root: node, grow, lines });
      assert.equal(parts(svg, "node"), count, `${k} ${levels} ${grow}`);
      assert.equal(parts(svg, "edge"), count - 1);
      assert.equal(parts(svg, "branch"), 0);
      assert.ok(width <= 640 && height <= 624, `${k} ${levels} ${grow}: ${width} × ${height}`);
    }
  }
  const { node, count } = full(2, 3, true);
  const { svg } = drawn({ kind: "branches", root: node });
  assert.equal(parts(svg, "branch"), count - 1);
  assert.equal(svg.split(">yes</text>").length - 1, 4);
  assert.equal(svg.split(">no</text>").length - 1, 2);
});

test("things, labels and asks stand in their nodes", () => {
  const scene = {
    kind: "branches",
    root: {
      thing: "person.girl",
      label: "Ann",
      children: [
        { thing: "animal.cat" },
        { label: "Tom", color: "blue" },
        { ask: true },
        { thing: { ball: "red" }, children: [{ thing: "animal.cat" }] },
      ],
    },
  };
  const { svg } = drawn(scene);
  assert.equal(parts(svg, "node"), 6);
  assert.equal(uses(svg, "1f467"), 1);
  assert.equal(uses(svg, "1f408"), 2);
  assert.equal(svg.split(">?</text>").length - 1, 1);
  assert.equal(svg.split(">Ann</text>").length - 1, 1);
  assert.equal(svg.split(">Tom</text>").length - 1, 1);
});

test("a bracket draws every player and every winner, its lines as elbows", () => {
  const players = ["animal.cat", "animal.dog", "animal.fox", "animal.owl"];
  const scene = {
    kind: "branches",
    bracket: true,
    root: {
      thing: "animal.fox",
      children: [
        { thing: "animal.cat", children: [{ thing: players[0] }, { thing: players[1] }] },
        { thing: "animal.fox", children: [{ thing: players[2] }, { thing: players[3] }] },
      ],
    },
  };
  const { svg } = drawn(scene);
  assert.equal(parts(svg, "node"), 7);
  assert.equal(parts(svg, "edge"), 6);
  assert.equal(uses(svg, "1f98a"), 3);
  assert.equal(uses(svg, "1f408"), 2);
  assert.equal(uses(svg, "1f415"), 1);
  for (const d of svg.match(/d="[^"]+" fill="none"[^>]*class="edge"/g) ?? [])
    assert.equal(d.split("L").length - 1, 3, d);
  const eight = {
    kind: "branches",
    bracket: true,
    grow: "left",
    root: {
      ask: true,
      children: Array.from({ length: 2 }, (_, a) => ({
        ask: true,
        children: Array.from({ length: 2 }, (_, b) => ({
          ask: true,
          children: [
            { label: `P${a}${b}a`, thing: "person.boy" },
            { label: `P${a}${b}b`, thing: "person.girl" },
          ],
        })),
      })),
    },
  };
  const big = drawn(eight);
  assert.equal(parts(big.svg, "node"), 15);
  assert.equal(uses(big.svg, "1f466") + uses(big.svg, "1f467"), 8);
});

test("a tree in the tight look keeps every text at 14 px or more", () => {
  const leaf = { thing: "animal.cat", label: "Al" };
  const scene = {
    kind: "branches",
    root: {
      label: "R",
      children: Array.from({ length: 3 }, () => ({
        label: "a",
        children: [leaf, leaf, leaf, leaf],
      })),
    },
  };
  const { svg } = drawn(scene);
  assert.ok(svg.includes('font-size="14"'), "the tight look");
  for (const m of svg.matchAll(/font-size="([\d.]+)"/g))
    assert.ok(Number(m[1]) >= 14, `${m[1]} px`);
});

test("each limit refuses with its path", () => {
  const two = (a: Obj, b: Obj, extra: Obj = {}): Obj => ({
    kind: "branches",
    root: { label: "R", children: [a, b] },
    ...extra,
  });
  const chain = (levels: number): TreeNode => {
    let node: TreeNode = { label: "x" };
    for (let i = 1; i < levels; i++) node = { label: "x", children: [node] };
    return node;
  };
  const crowd: TreeNode = {
    label: "R",
    children: Array.from({ length: 5 }, () => ({
      label: "a",
      children: Array.from({ length: 5 }, () => ({ label: "b", children: [{ label: "c" }] })),
    })),
  };
  const cases: [Obj, string][] = [
    [{ kind: "branches" }, "root: must be the top node of the tree"],
    [{ kind: "branches", root: {} }, 'root: needs a label, a thing or "ask": true'],
    [
      { kind: "branches", root: { label: "Has it got wings?" } },
      "root.label: at most 16 characters",
    ],
    [
      { kind: "branches", root: { label: "?" } },
      'root.label: write "ask": true for the node the question asks',
    ],
    [{ kind: "branches", root: { ask: false, label: "a" } }, "root.ask: must be true"],
    [
      { kind: "branches", root: { ask: true, label: "a" } },
      'root: a node that asks shows "?" alone, with no label, thing or color',
    ],
    [
      { kind: "branches", root: { thing: { ask: true } } },
      'root.thing: write "ask": true on the node for "?"; a node is never empty',
    ],
    [
      { kind: "branches", root: { thing: "animal.yeti" } },
      'root.thing: "animal.yeti" is not an object of the list',
    ],
    [{ kind: "branches", root: { label: "a", color: "teal" } }, "root.color: must be a colour"],
    [
      { kind: "branches", root: { label: "a", thing: "animal.cat", color: "red" } },
      "root.color: only a box with a label and no thing has a colour",
    ],
    [
      { kind: "branches", root: { label: "a", branch: "yes" } },
      "root.branch: the root has no line above it to label",
    ],
    [
      two({ label: "a", branch: "maybe not" }, { label: "b" }),
      "root.children[0].branch: at most 8 characters",
    ],
    [
      {
        kind: "branches",
        root: { label: "R", children: Array.from({ length: 6 }, () => ({ label: "a" })) },
      },
      "root.children: must hold at most 5",
    ],
    [
      { kind: "branches", root: { label: "R", children: [] } },
      "root.children: must hold at least 1",
    ],
    [
      { kind: "branches", root: chain(7) },
      "root.children[0].children[0].children[0].children[0].children[0].children: at most 6 levels, the root's included",
    ],
    [{ kind: "branches", root: crowd }, "root: at most 31 nodes in a tree; there are 56"],
    [
      { kind: "branches", root: { label: "a" }, grow: "north" },
      "grow: must be one of down, up, right, left",
    ],
    [
      { kind: "branches", root: { label: "a" }, lines: "curved" },
      "lines: must be one of straight, elbow",
    ],
    [{ kind: "branches", root: { label: "a" }, bracket: "yes" }, "bracket: must be true or false"],
    [
      { kind: "branches", root: { label: "a" }, edges: [] },
      "scene.edges: not a member of this kind",
    ],
    [
      two({ label: "a" }, { label: "b", size: 2 }),
      "root.children[1].size: not a member of this kind",
    ],
    [
      {
        kind: "branches",
        bracket: true,
        root: {
          thing: "animal.cat",
          children: [{ thing: "animal.cat" }, { thing: "animal.dog" }, { thing: "animal.owl" }],
        },
      },
      "root.children: a match in a bracket has two players, not 3",
    ],
    [
      {
        kind: "branches",
        bracket: true,
        root: { thing: "animal.fox", children: [{ thing: "animal.cat" }, { thing: "animal.dog" }] },
      },
      "root: the winner of a match is one of its two players: cat or dog",
    ],
    [
      {
        kind: "branches",
        bracket: true,
        root: { ask: true, children: [{ thing: "animal.cat" }, { thing: "animal.cat" }] },
      },
      "root: two players are both cat; give each player a label or thing of its own",
    ],
    [
      { kind: "branches", bracket: true, root: { thing: "animal.cat" } },
      "root.children: a bracket needs at least one match",
    ],
    [
      {
        kind: "branches",
        root: {
          label: "R",
          children: Array.from({ length: 5 }, () => ({ label: "Abcdefghijklmnop" })),
        },
      },
      "root: the tree is",
    ],
    [
      two({ thing: { card: "100" } }, { label: "b" }),
      "root.children[0].thing.card: its text would be 10.2 px, less than 14; write it as the node's label instead",
    ],
  ];
  for (const [scene, problem] of cases) {
    const found = checked(scene);
    assert.ok(
      found.some((p) => p.startsWith(problem)),
      `expected "${problem}", got ${JSON.stringify(found)}`,
    );
  }
});

test("the words name every node and branch, in order, and work out nothing", () => {
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/branches.json"), "utf8"),
  ) as Obj[];
  assert.equal(
    branches.describe(scenes[2]!),
    'A tree diagram growing down from "Is it red?" at the top; lines join each node to the nodes below it. Below "Is it red?": "Is it big?" on the branch "yes", "Is it long?" on the branch "no". Below "Is it big?": apple on the branch "yes", strawberry on the branch "no". Below "Is it long?": banana on the branch "yes", ? on the branch "no".',
  );
  assert.equal(
    branches.describe(scenes[3]!),
    "A knockout bracket of 4 players, from the left: cat, fox, dog, owl. Each match joins two players, and the winner stands above them, the champion at the top. Round 1: cat against fox, won by ?; dog against owl, won by ?. The final: ? against ?, won by fox.",
  );
  assert.match(
    branches.describe(scenes[7]!),
    /Below the first "More than 10\?" from the left in row 2: "A" \(yellow\) on the branch "yes", "B" \(green\) on the branch "no"\. Below the second "More than 10\?" from the left in row 2:/,
  );
  const sums = branches.describe(scenes[4]!);
  assert.match(
    sums,
    /Below \? in row 1: "9" \(yellow\), \?\. Below "9" \(yellow\): "4", "5"\. Below \? in row 2: "3", "6", "2"\./,
  );
  assert.doesNotMatch(sums, /\b(11|20)\b/);
  assert.match(
    branches.describe(scenes[8]!),
    /^A tree diagram growing up from "Kim" \(child\) at the bottom; elbow lines join each node to the nodes above it\./,
  );
});

test("every example passes, keeps to its width and draws the same bytes twice", () => {
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/branches.json"), "utf8"),
  ) as Obj[];
  const grades = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/grades/branches.json"), "utf8"),
  ) as { grade: number; why: string }[];
  assert.equal(scenes.length, 22);
  assert.equal(grades.length, scenes.length);
  for (const [i, scene] of scenes.entries()) {
    const a = drawn(scene);
    assert.ok(a.width <= 640, `example ${i + 1}: ${a.width} wide`);
    assert.equal(a.svg, drawn(structuredClone(scene)).svg, `example ${i + 1}`);
    assert.ok(branches.describe(scene).length > 40, `example ${i + 1}`);
    for (const m of a.svg.matchAll(/font-size="([\d.]+)"/g))
      assert.ok(Number(m[1]) >= 14, `example ${i + 1}: text of ${m[1]} px`);
    const g = grades[i]!;
    assert.ok(Number.isInteger(g.grade) && g.grade >= 1 && g.grade <= 6, `example ${i + 1}`);
    assert.ok(g.why.split(" ").length <= 12, `example ${i + 1}: ${g.why}`);
  }
});

test("the words of branches in Russian: a decision tree, a tree across, alike nodes and a bracket", () => {
  const ru = new Tongue("ru", { "Is it red?": "Оно красное?", "Is it big?": "Оно большое?" });
  const scenes = examples("branches") as Obj[];
  const tree = {
    kind: "branches",
    root: {
      label: "Is it red?",
      children: [
        {
          branch: "yes",
          label: "Is it big?",
          children: [
            { branch: "yes", thing: "fruit.apple" },
            { branch: "no", ask: true },
          ],
        },
        { branch: "no", label: "Tom", color: "green" },
      ],
    },
  };
  assert.equal(
    branches.describe(tree, ru),
    "Схема-дерево растёт сверху вниз, наверху — «Оно красное?»; линии соединяют каждый узел с узлами под ним. Под узлом «Оно красное?»: «Оно большое?» на ветке «да» и «Том» (зелёный фон) на ветке «нет». Под узлом «Оно большое?»: яблоко на ветке «да» и ? на ветке «нет».",
  );
  // "yes" and "no" on the lines are the kind's own words; the labels come from the texts and the table of names.
  const said = render(tree, noto, {
    lang: "ru",
    texts: { "Is it red?": "Оно красное?", "Is it big?": "Оно большое?" },
  });
  assert.deepEqual(drawnWords(said.svg), [
    "да",
    "да",
    "нет",
    "нет",
    "Оно красное?",
    "Оно большое?",
    "?",
    "Том",
  ]);
  assert.equal(said.alt, branches.describe(tree, ru));
  // The texts may word the lines of a tree that are not "yes" and "no".
  const morse = render(scenes[10], noto, { lang: "ru", texts: { start: "начало" } });
  assert.match(morse.alt, /^Схема-дерево растёт сверху вниз, наверху — «начало» \(серый фон\);/);
  assert.match(morse.alt, / Под узлом «A»: «R» на ветке «•» и \? на ветке «–»\./);
  // A tree across, with things where its nodes are: its words say what each parent shows.
  const lunch = branches.describe(scenes[5]!, new Tongue("ru", { Lunch: "Обед" }));
  assert.equal(
    lunch,
    "Схема-дерево растёт слева направо, слева — «Обед» (зелёный фон); линии соединяют каждый узел с узлами справа от него. Справа от узла «Обед» (зелёный фон): кусок пиццы, пирог и стопка блинов. Справа от узла, где нарисован кусок пиццы: коробка сока и стакан молока. Справа от узла, где нарисован пирог: коробка сока и стакан молока. Справа от узла, где нарисована стопка блинов: коробка сока и ?.",
  );
  // Alike parents are told apart by their row or column and their place in it.
  const alike = (grow: string) => ({
    kind: "branches",
    grow,
    root: {
      label: "1",
      children: [
        {
          label: "2",
          children: [0, 1, 2].map(() => ({ thing: "food.juice", children: [{ label: "3" }] })),
        },
        { label: "4", children: [{ thing: "food.juice", children: [{ label: "5" }] }] },
      ],
    },
  });
  const down = branches.describe(alike("down"), new Tongue("ru"));
  assert.match(down, / Под первым слева узлом в третьем ряду, где нарисована коробка сока: «3»\./);
  assert.match(down, / Под третьим слева узлом в третьем ряду, где нарисована коробка сока: «3»\./);
  assert.match(down, / Под узлом в четвёртом ряду|Под четвёртым слева узлом в третьем ряду/);
  const left = branches.describe(alike("left"), new Tongue("ru"));
  assert.match(
    left,
    /^Схема-дерево растёт справа налево, справа — «1»; линии соединяют каждый узел с узлами слева от него\./,
  );
  assert.match(
    left,
    / Слева от второго сверху узла в третьем столбце, где нарисована коробка сока: «3»\./,
  );
  assert.match(left, / Слева от третьего сверху узла в третьем столбце, /);
  const twice = {
    kind: "branches",
    grow: "up",
    root: {
      label: "1",
      children: [
        { label: "2", children: [{ label: "x" }] },
        { label: "x", children: [{ label: "y" }] },
      ],
    },
  };
  assert.match(
    branches.describe(twice, new Tongue("ru", { x: "икс", y: "игрек" })),
    /^Схема-дерево растёт снизу вверх, внизу — «1»; .* Над узлом «икс» во втором ряду: «игрек»\.$/,
  );
  // Past the twentieth alike node of a level the place is a number with its ending.
  const many = {
    kind: "branches",
    root: {
      label: "1",
      children: [0, 1, 2, 3, 4].map((i) => ({
        label: "2",
        children: Array.from({ length: i === 4 ? 4 : 5 }, (_, j) =>
          i === 4 && j === 3 ? { label: "3", children: [{ label: "4" }] } : { label: "3" },
        ),
      })),
    },
  };
  assert.match(
    branches.describe(many, new Tongue("ru")),
    / Под 24-м слева узлом «3» в третьем ряду: «4»\./,
  );
  assert.match(
    branches.describe({ ...many, grow: "right" }, new Tongue("ru")),
    / Справа от 24-го сверху узла «3» в третьем столбце: «4»\./,
  );
  // A bracket: its players, its rounds, and who won each match.
  assert.equal(
    branches.describe(scenes[3]!, new Tongue("ru")),
    "Турнирная сетка на выбывание, в ней 4 игрока, слева направо: кошка, лиса, собака и сова. В каждой встрече играют двое, победитель встречи стоит над ними, а чемпион — наверху. Первый круг: кошка и лиса, победитель: ?; собака и сова, победитель: ?. Финал: ? и ?, победитель: лиса.",
  );
  assert.match(
    branches.describe(scenes[6]!, new Tongue("ru")),
    /^Турнирная сетка на выбывание, в ней 8 игроков, сверху вниз: .* Второй круг: лев и медведь, победитель: лев; тигр и \?, победитель: \?\. Финал: лев и \?, победитель: \?\.$/,
  );
  // A label whose Russian is too wide for the picture is refused, as an English one would be.
  const wide = {
    kind: "branches",
    grow: "right",
    root: { label: "ab", children: [{ label: "1" }] },
  };
  assert.deepEqual(checked(wide), []);
  assert.throws(
    () =>
      render(wide, noto, {
        lang: "ru",
        texts: {
          ab: "очень, очень, очень, очень, очень, очень, очень, очень, очень, очень, очень длинный вопрос",
        },
      }),
    /px wide, more than 616/,
  );
  // A label with no words in Russian is refused, so that no picture mixes two languages.
  assert.throws(() => render(scenes[2], noto, { lang: "ru" }), /"Is it red\?": no words in ru/);
});

test("every example of branches has its words in Russian, in the picture and in its text", () => {
  const texts = {
    "Granny Rose": "Бабушка Роза",
    Mum: "Мама",
    "Uncle Tom": "Дядя Том",
    "Aunt Kate": "Тётя Катя",
    shapes: "фигуры",
    red: "красные",
    blue: "синие",
    "Is it red?": "Оно красное?",
    "Is it big?": "Оно большое?",
    "Is it long?": "Оно длинное?",
    Lunch: "Обед",
    "Is it even?": "Чётное?",
    "More than 10?": "Больше 10?",
    Dad: "Папа",
    "Grandma Ann": "Бабушка Аня",
    "Grandpa Bob": "Дедушка Боря",
    "Grandma Liz": "Бабушка Лиза",
    start: "начало",
    "More than 50?": "Больше 50?",
    "Ends in 5?": "Кончается на 5?",
    "Shared by 3?": "Делится на 3?",
    "Shared by 4?": "Делится на 4?",
    "Shared by 10?": "Делится на 10?",
  };
  const all = examples("branches");
  for (const [i, scene] of all.entries()) {
    const said = render(scene, noto, { lang: "ru", texts });
    // The ends of a diagram of letters, both colours drawn in turn.
    const ends = ["AA", "AB", "BA", "BB"];
    assert.deepEqual(latin(said.alt, ends), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(said.svg).join(" "), ends), [], `example ${i + 1}`);
  }
  const ru = (i: number) => render(all[i], noto, { lang: "ru", texts }).alt;
  assert.match(ru(0), / Под узлом «Мама»: «Мия» \(девочка\) и «Лео» \(мальчик\)\./);
  assert.match(ru(1), / Под узлом «синие» \(синий фон\): синий круг, синий квадрат и \?\.$/);
  assert.match(
    ru(7),
    / Под первым слева узлом «Больше 10\?» во втором ряду: «A» \(жёлтый фон\) на ветке «да» и «B» \(зелёный фон\) на ветке «нет»\./,
  );
  assert.match(
    ru(4),
    /^Схема-дерево растёт сверху вниз, наверху — знак вопроса; .* Под узлом со знаком вопроса в первом ряду: «9» \(жёлтый фон\) и \?\./,
  );
  assert.match(
    ru(8),
    /^Схема-дерево растёт снизу вверх, внизу — «Ким» \(ребёнок\); ломаные линии соединяют каждый узел с узлами над ним\./,
  );
  assert.match(ru(12), / Под узлом «A»: карточка «72» и карточка «95»\./);
});
