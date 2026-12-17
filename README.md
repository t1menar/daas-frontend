# daas-frontend

Веб-клиент Documentation as a Service. Стек: React 19, TypeScript, Vite. Сборка отдаётся nginx.

## Слои

Зависимости идут в одну сторону:

```text
экран
  -> клиент API
```

Экран разбирает ввод и вызывает клиент. Клиент не знает про вёрстку. Типы ответов лежат в `src/api/types.ts` и повторяют схемы OpenAPI вручную, без генератора.

Целевое дерево экранов, графа и админки задано спекой `daas-frontend`. В этой задаче (S0) собран каркас CI и клиент.

Сейчас в репозитории:

- `src/main.tsx`, `src/App.tsx`: точка входа и пустая страница каркаса
- `src/api/client.ts`: пути `` `/api/v1/...` `` и запросы к `VITE_API_BASE_URL`
- `src/api/types.ts`: типы `Organization`, `Tenant` и тело ошибки

Покрытие unit-тестов: 70% строк в `src/api`, `src/graph` и `src/lib`.

## Переменные

| Имя | По умолчанию | Назначение |
| --- | --- | --- |
| VITE_API_BASE_URL | `/api/v1` | Базовый URL API. Vite подставляет значение при сборке. |

Секретов нет. Авторизации нет. Пример без значений секретов: `.env.example`.

## Локальный запуск

Нужен Node.js 22.

```bash
npm ci
npm run dev
```

Проверки:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

`npm run lint` запускает ESLint (`typescript-eslint` recommended и `eslint-config-prettier`) и Prettier (одинарные кавычки, ширина 100). `npm run typecheck` это `tsc --noEmit` со `strict: true`. `npm test` запускает Vitest и проверяет порог покрытия.

## Сверка контрактов

Файл `spec.lock` закрепляет спеку: репозиторий `https://github.com/t1menar/daas-infra.git`, тег `spec-v1.0` (коммит `95d3278ab1b2dfa1509241699e6b233b986696ac`).

Клон спеки в git этого репозитория не входит. Для локальной проверки его кладут в каталог `spec/`:

```bash
git clone --depth 1 --branch spec-v1.0 https://github.com/t1menar/daas-infra.git spec
bash scripts/check-contracts.sh
```

Скрипт читает строки вида `` `/api/v1/...` `` из `src/api/client.ts` и сверяет их с путями `spec/docs/contracts/openapi/daas-core.yaml`. Путь, которого нет в OpenAPI, завершает проверку с ошибкой. Скрипт вызывает `python3` и `diff`.

## Образ

Dockerfile multi-stage. Стадия сборки: `node:22-alpine`, `npm ci` и `npm run build`. Стадия runtime: `nginx:1.27-alpine`. Процесс слушает порт 8080 от пользователя `daas` (uid 10001). В `nginx.conf`: `pid /tmp/nginx.pid`, временные каталоги `client_body`, `proxy`, `fastcgi`, `uwsgi` и `scgi` в `/tmp`. Эти каталоги и `/var/cache/nginx` создаются и отдаются пользователю `daas` до `USER`. Проверка живости: `http://127.0.0.1:8080/healthz`. Лог доступа: формат `json_daas` с полями `ts`, `status`, `method`, `uri`, `request_time`.

Сборка под `linux/amd64` и `linux/arm64`, без публикации в реестр:

```bash
docker buildx build --platform linux/amd64,linux/arm64 --output type=cacheonly .
```

## CI

Workflow `.github/workflows/ci.yml`:

- `lint`: ESLint, Prettier, `tsc --noEmit`
- `unit`: Vitest с порогом покрытия
- `build`: сборка Vite
- `contracts`: checkout `daas-infra` на тег или sha из `spec.lock` в каталог `spec/`, затем `scripts/check-contracts.sh`. Если в `spec.lock` нет ни `tag=`, ни `sha=`, job падает. После появления тега в файле допустим только `tag=`
- `image`: QEMU, buildx и `docker buildx build --platform linux/amd64,linux/arm64 --output type=cacheonly .`

## Что уже работает

Каркас проходит lint, typecheck, unit-тесты, сборку и сверку путей клиента с OpenAPI. Экраны графа, форм и админки в этот каркас не входят.
