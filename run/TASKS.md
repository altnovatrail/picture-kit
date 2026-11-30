# TASKS.md — tasks outside an epic of `picture-kit`

Open tasks outside the current epic, each as its body, in Russian.

- Never read whole: a session reads only its own task — `grep -n '^#### T' run/TASKS.md` lists them, `awk '/^#### T01\./{p=1;print;next} /^#### /{p=0} p' run/TASKS.md` gives one body.
- A new task outside an epic goes here as a body, its number the one free when it is written down (RUN.md, Citations). When done, the body leaves for the archive (RUN.md rule 9).

## Tasks outside an epic

#### T15. Решатели тем: pattern, gaps, gears и parity

- **Цель:** решатели pattern, gaps, gears, parity по API T14, у тем 1 класса, которые на них опираются.
- **Сделать:** решатели с тестами на сценах галереи; перебор с пределом называет предел в комментарии API.
- **Как проверить:** `just ci-test`.
- **Разделы:** R03; 3.4.

#### T16. Решатели тем: shapes, pyramid, magic, target, domino, die

- **Цель:** решатели shapes, pyramid, magic, target, domino, die по API T14, у тем 1 класса, которые на них опираются.
- **Сделать:** решатели с тестами на сценах галереи; перебор с пределом называет предел в комментарии API.
- **Как проверить:** `just ci-test`.
- **Разделы:** R03; 3.4.

#### T17. Решатели тем: grid, commands, pieces, tangram

- **Цель:** решатели grid, commands, pieces, tangram по API T14, у тем 1 класса, которые на них опираются.
- **Сделать:** решатели с тестами на сценах галереи; перебор с пределом называет предел в комментарии API.
- **Как проверить:** `just ci-test`.
- **Разделы:** R03; 3.4.

#### T18. Решатели тем: cubes, figure, fold, overlay, matchsticks

- **Цель:** решатели cubes, figure, fold, overlay, matchsticks по API T14, у тем 1 класса, которые на них опираются.
- **Сделать:** решатели с тестами на сценах галереи; перебор с пределом называет предел в комментарии API.
- **Как проверить:** `just ci-test`.
- **Разделы:** R03; 3.4.

#### T19. Решатели тем: без сцены — order, enumerate, pigeonhole; и calendar, clock

- **Цель:** решатели order, enumerate, pigeonhole, calendar, clock по API T14, у тем 1 класса, которые на них опираются.
- **Сделать:** решатели с тестами на сценах галереи; перебор с пределом называет предел в комментарии API; order, enumerate и pigeonhole читают только givens — сцены у их задач может не быть.
- **Как проверить:** `just ci-test`.
- **Разделы:** R03; 3.4.

#### T22. Решатели groups, coins, countfig — второй круг; слова сцен

- **Цель:** первые три решателя отвечают на все вопросы своих тем 1 класса, слова сцен не выдают скрытого и звучат по-британски.
- **Сделать:** `groups` — вопросы о видах вещей, «не», частях, «с n», разнице после переноса, отвлекающий вид читается; `coins` — недостающая монета, на сколько больше; `countfig` читает `grid` и `dotgrid`; слова: `cubes` не называет высоту невидимого места и пишет «1 cube», `die` и `domino` — «dots», подпись промежутка `line` — не только расстояние, `unseen` не выдаёт числа столбиков, перечисления через запятые; британское написание слов.
- **Как проверить:** `just ci`; задачи-примеры замыслов тем `modules` доказываются.
- **Разделы:** R03.

#### T20. Выпуск 0.2.0

- **Цель:** `@altnovatrail/picture-kit` 0.2.0 — решатели тем, навыки в галерее, пробелы 1 класса — на GitHub и в npm, его берёт `modules`.
- **Сделать:** по пути T10: PR в `main`, мерж, выпуск по OIDC; `release-verify` файла релиза; следующие выпуски — по мере пачек решателей, если `modules` нужен решатель раньше.
- **Как проверить:** `just -f spec/justfile release-verify` файла релиза; архив в npm байт в байт файл релиза.
- **Разделы:** R01.
