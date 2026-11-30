# TASKS.md — tasks outside an epic of `picture-kit`

Open tasks outside the current epic, each as its body, in Russian.

- Never read whole: a session reads only its own task — `grep -n '^#### T' run/TASKS.md` lists them, `awk '/^#### T01\./{p=1;print;next} /^#### /{p=0} p' run/TASKS.md` gives one body.
- A new task outside an epic goes here as a body, its number the one free when it is written down (RUN.md, Citations). When done, the body leaves for the archive (RUN.md rule 9).

## Tasks outside an epic

#### T37. Виды 2–6 классов: rects, lines, states

- **Цель:** новые виды картинок rects, lines, states — прямоугольник, разрезанный на прямоугольники, и перекрытия ковров; точки и прямые (числа на прямых, точки в рядах); диаграммы состояний и правила переписывания; каждый служит 5 классу и старшим.
- **Сделать:** по каждому виду — `src/kinds/<вид>.ts` по договору `docs/kinds.md`, тесты, решатель в `src/solve/<вид>.ts` по API решателей с тестами; сцены галереи — не меньше 4 на 2 и 3 класс, 5 на 4 и 5, 6 на 6 класс из тех, которым вид служит; `examples/grades/<вид>.json` с классом и `why`; навыки сцен — когда `examples/skills.json` назовёт модуль их класса; виды и решатели — в конец списков; предложение о виде и решателе в `docs/architecture.md`. Замыслы видов и сюжеты — план эпика и исследование (`scratch/g26/plan.md`).
- **Не делать:** не менять общие файлы, старые виды, решатели и сцены; недостающее — в отчёт.
- **Как проверить:** `just ci-lint`, `just ci-test` (покрытие новых строк ≥ 90 %), `just -f spec/justfile docs-check-repo`; картинки глазами — листы сцен, три круга.
- **Разделы:** R02, R03; 3.2, 3.4, 3.5; `docs/kinds.md`.

#### T43. Навыки 2–6 классов в галерее

- **Цель:** у каждой сцены 2–6 классов — навыки модуля её класса, как у 1 класса.
- **Сделать:** список навыков 2–6 классов в `examples/skills.json` (курс → класс → модуль `olympiad-tasks-N` → навыки; id без цифр и не совпадают с id других классов; со старшими классами навыков больше), согласованный со spec-c9; поле `skills` у каждой записи 2–6 классов в `examples/grades/*.json` — отдельным коммитом, без перестановки ключей; навык с меньше чем 4 сценами — новые сцены в конец массивов; `test/examples.test.ts` — числа навыков 2–6 классов.
- **Не делать:** не менять навыки 1 класса, `grade` и `why` старых записей, слова и сцены.
- **Как проверить:** `just ci-lint`, `just ci-test`, `just -f spec/justfile docs-check-repo`; галерея — фильтр по навыку у каждого класса.
- **Разделы:** R03; 3.5.
