# TASKS.md — tasks outside an epic of `picture-kit`

Open tasks outside the current epic, each as its body, in Russian.

- Never read whole: a session reads only its own task — `grep -n '^#### T' run/TASKS.md` lists them, `awk '/^#### T01\./{p=1;print;next} /^#### /{p=0} p' run/TASKS.md` gives one body.
- A new task outside an epic goes here as a body, its number the one free when it is written down (RUN.md, Citations). When done, the body leaves for the archive (RUN.md rule 9).

## Tasks outside an epic

#### T43. Навыки 2–6 классов в галерее

- **Цель:** у каждой сцены 2–6 классов — навыки модуля её класса, как у 1 класса.
- **Сделать:** список навыков 2–6 классов в `examples/skills.json` (курс → класс → модуль `olympiad-tasks-N` → навыки; id без цифр и не совпадают с id других классов; со старшими классами навыков больше), согласованный со spec-c9; поле `skills` у каждой записи 2–6 классов в `examples/grades/*.json` — отдельным коммитом, без перестановки ключей; навык с меньше чем 4 сценами — новые сцены в конец массивов; `test/examples.test.ts` — числа навыков 2–6 классов.
- **Не делать:** не менять навыки 1 класса, `grade` и `why` старых записей, слова и сцены.
- **Как проверить:** `just ci-lint`, `just ci-test`, `just -f spec/justfile docs-check-repo`; галерея — фильтр по навыку у каждого класса.
- **Разделы:** R03; 3.5.
