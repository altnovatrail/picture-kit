# TASKS.md — tasks outside an epic of `picture-kit`

Open tasks outside the current epic, each as its body, in Russian.

- Never read whole: a session reads only its own task — `grep -n '^#### T' run/TASKS.md` lists them, `awk '/^#### T01\./{p=1;print;next} /^#### /{p=0} p' run/TASKS.md` gives one body.
- A new task outside an epic goes here as a body, its number the one free when it is written down (RUN.md, Citations). When done, the body leaves for the archive (RUN.md rule 9).

## Tasks outside an epic

#### T10. Первый выпуск: GitHub и npm

- **Цель:** вышел первый релиз `picture-kit`, а его архив пакета — в npm, `@altnovatrail/picture-kit`, так что модуль или `app` ставит его по точной версии, а `release-verify-npm` спеца его принимает.
- **Почему:** код вошёл в T09 раньше детализации, по слову автора; выпуск — эпик E2 таблицы 2, и автор решил вести его задачей вне эпика: E1 «Детализация» остаётся текущим.
- **Решено автором (2026-11-30):** задача вне эпика, не эпик E2; оба pull request довожу до мержа сам; правки Dependabot #3 (biome 2.6.9) и #4 (@types/node 24.19.4) входят в ту же ветку, а сами PR закрываются после мержа.
- **Сделать:**
  - pull request 1: `release.yml` общего `release.yml` `.github` на том же SHA v0.1.36, что и `ci.yml`, линия 0.1, `publish` — не на pull request, `npm-package` — только пробе в pull request; рецепт `release-files`, `scripts/release.ts`, пробный потребитель `scripts/consumer.ts` с тестами; R01 в журнале; README — значки Release, номера релиза, TypeScript и Coverage; `.bestpractices.json`. Мерж выпускает v0.1.0 на GitHub, без npm;
  - шаг автора: архив релиза — в npm руками, затем `npm trust`;
  - pull request 2: `npm-package` для всех событий; мерж выпускает v0.1.1 и публикует его по OIDC; значок OpenSSF Best Practices с номером проекта, когда тот достиг passing.
- **Мой шаг:** `npm login` → `npm publish ./altnovatrail-picture-kit-0.1.0.tgz --access public` из пустой папки с архивом релиза → `npm trust github @altnovatrail/picture-kit --file release.yml --repository altnovatrail/picture-kit --allow-publish` → `npm logout`; в «Publishing access» — «Require two-factor authentication and disallow bypass 2fa tokens»; проект на bestpractices.dev для `https://github.com/altnovatrail/picture-kit`, войдя на сайт через GitHub.
- **Риски:** npm/cli#9969 — реестр отказывает в обмене токена OIDC у репозиториев с неизменяемым subject; открыта, последнее обновление 2026-10-28, `skill-map` и `canvas` не задела. Релиз и номер в npm не отменить: проба на pull request и локальный `release-files` идут первыми.
- **Как проверить:** `just ci`, `just release-files v0.1.0` дважды с одинаковыми суммами, `just -f spec/justfile docs-check-repo`; проба «Release / release» на pull request с той же суммой архива; `npm view @altnovatrail/picture-kit` называет 0.1.0 и 0.1.1, архив v0.1.1 в npm — байт в байт файл релиза, `release-verify` его принимает.
- **Разделы:** [docs/decisions.md](../docs/decisions.md) — R01; [docs/architecture.md](../docs/architecture.md) — пакет; карточка `picture-kit` в `spec/docs/architecture.md`; T18 `skill-map`.
