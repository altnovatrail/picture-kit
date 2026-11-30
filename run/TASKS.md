# TASKS.md — tasks outside an epic of `picture-kit`

Open tasks outside the current epic, each as its body, in Russian.

- Never read whole: a session reads only its own task — `grep -n '^#### T' run/TASKS.md` lists them, `awk '/^#### T01\./{p=1;print;next} /^#### /{p=0} p' run/TASKS.md` gives one body.
- A new task outside an epic goes here as a body, its number the one free when it is written down (RUN.md, Citations). When done, the body leaves for the archive (RUN.md rule 9).

## Tasks outside an epic

#### T53. Белый шар, подписи карты, «pair of»

- **Цель:** мелкие правки картинок, на которые наткнулись задачи 1 класса.
- **Сделать:** белый шар — с серой тенью или тёмным нижним серпом, не пустое кольцо (`src/kinds/things.ts`); карта — подписи точек и предметов можно скрыть на картинке (`labels: false`), alt по-прежнему называет их (`src/kinds/map.ts`); слова предметов без «pair of», которое читается двояко: scissors, cherries, glasses, socks, gloves (`src/objects.ts`), с формами числа. Тесты.
- **Как проверить:** `just ci-lint`, `just ci-test` (≥ 90 % изменённых строк); картинки глазами — решение `alternation-bracelet-red-white`, карты `enumeration-tent-house-castle`; alt `paths-rabbit-rooms`, `enumeration-pet-photos`.
- **Разделы:** `docs/kinds.md`.
