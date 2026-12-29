# Layment Viewer

Вспомогательный web-сервис для 3D-предпросмотра ложементов и отладки производственных файлов.

Viewer поддерживает три независимых сценария:

1. canonical product preview из backend-prepared `PreviewScene`;
2. загрузку, сохранение и просмотр STL-модели по уникальной ссылке;
3. debug-визуализацию и browser editing траектории `.nc` поверх габаритного объёма ложемента.

Viewer не является источником истины для производственной геометрии, G-code или заказа. Его назначение — визуальная проверка, демонстрация и диагностика.

## Возможности

### PreviewScene → product 3D preview

Layment Designer подготавливает geometry-based `PreviewScene` через общий manufacturing-scene boundary и передаёт его Viewer через one-shot same-origin `localStorage` payload.

Viewer:

- строго валидирует schemaVersion/units/coordinate system и DTO shape;
- принимает уже размещённые contour rings, rectangle corners и circles;
- поддерживает независимую глубину каждого pocket;
- строит multi-depth boolean layers через `polygon-clipping`;
- корректно обрабатывает overlap, nesting, holes/islands и identical-depth union;
- строит Three.js extrusion meshes и отображает materials/texts;
- не загружает Geometry V3 и не знает `variantId`, Fabric anchors или manufacturing rotations.

Product preview не реконструирует geometry из SVG и не использует один global pocket depth.

Полный DTO описан в `docs/preview_scene.md`.

### STL upload и preview

Страница `/svg3d/stl/` позволяет загрузить `.stl` размером до 20 MB.

Backend:

- проверяет расширение и непустое содержимое;
- генерирует уникальный идентификатор;
- сохраняет исходный STL без геометрических преобразований;
- возвращает ссылку вида `?stl=<id>`.

Viewer загружает STL по идентификатору, строит normals и разделяет геометрию на базовую и верхнюю поверхности для раздельного отображения материалов.

Ссылка работает, пока соответствующий файл существует в `uploads/stl/`.

Текущее файловое хранилище является локальным runtime storage. В сервисе пока нет:

- retention/cleanup policy;
- авторизации доступа к STL;
- квот по общему объёму;
- metadata database;
- deduplication;
- гарантии долгосрочного хранения.

### NC toolpath preview

NC preview работает локально в браузере и предназначен только для диагностики.

Пользователь передаёт:

- `.nc`, `.gcode` или `.tap`;
- ширину ложемента;
- высоту ложемента;
- толщину ложемента.

Viewer:

- разбирает поддерживаемые движения G0/G1/G2/G3;
- строит линии траектории по типам движения;
- отображает их поверх полупрозрачного габаритного box;
- показывает статистику, source/selection/edit diagnostics;
- поддерживает canonical browser editing и normalized NC download;
- позволяет менять presentation settings без изменения manufacturing authority.

NC preview/editor не выполняет production-authoritative CAM validation и не подтверждает безопасность или корректность управляющей программы для станка.

## Режимы UI

### Корневая страница без параметров

```text
http://localhost:3000/
```

Без `payloadKey` и `stl` корневая страница показывает только короткое сообщение «Откройте 3D-просмотр из редактора.»: без WebGL-сцены и без ссылок на инструменты. Параметр `debug` ни на что не влияет.

STL upload и NC Tools открываются напрямую: `/svg3d/stl/` и `/svg3d/nc/`. NC Tools работает в debug-style сцене с axes helper.

### Preview mode: PreviewScene

```text
http://localhost:3000/?payloadKey=<localStorage-key>
```

Viewer читает строгий geometry-based `PreviewScene` из `localStorage`, строит независимые по глубине карманы и затем удаляет использованный ключ. Геометрия задаётся в миллиметрах в системе `origin-bottom-left`; SVG в product preview не используется.

### Preview mode: STL

```text
http://localhost:3000/?stl=<id>
```

Viewer запрашивает сохранённый STL у backend и открывает customer-facing preview UI. Если заданы и `stl`, и `payloadKey`, приоритет у `stl`.

## HTTP API

Canonical `PreviewScene` product preview не требует Viewer HTTP geometry endpoint: scene обрабатывается в browser runtime.

### POST `/svg3d-api/upload-stl`

Принимает `multipart/form-data`:

```text
file=<stl file>
```

Ограничения:

- только `.stl`;
- файл не должен быть пустым;
- максимальный размер — 20 MB.

Успешный ответ:

```json
{
  "ok": true,
  "id": "<generated-id>",
  "url": "?stl=<generated-id>"
}
```

### GET `/svg3d-api/stl/:id`

Возвращает ранее сохранённый STL.

Допустимый `id` содержит только латинские буквы, цифры, `_` и `-`.

## Локальный запуск

Требования:

- Node.js;
- npm;
- современный браузер с WebGL 2.

Установка:

```bash
npm ci
```

Запуск:

```bash
npm run dev
```

Сервис откроется на:

```text
http://localhost:3000
```

Также статика доступна под `/svg3d/`. Three.js r185 и его addons загружаются из зафиксированного npm-пакета, а не с CDN. Reverse proxy должен передавать `/svg3d/vendor/three/build/` и `/svg3d/vendor/three/examples/jsm/` Viewer без изменения путей. Ссылки на политику в публичном просмотре и STL ведут на `/privacy.html` основного сайта; в standalone Viewer эта страница не обслуживается.

## Тесты

```bash
npm test
```

Текущий test suite проверяет в том числе:

- strict `PreviewScene` parsing;
- multi-depth topology, overlap/nesting, asymmetric orientation и text anchoring;
- routing корневой страницы (PreviewScene, STL, пустая страница);
- NC parser/canonical/execution/editor regressions.

Изменение PreviewScene boolean semantics или NC parsing должно сопровождаться focused regression coverage.

## Структура

```text
public/
  app.js                         root composition / renderer selection
  routing.js
  core/                          shared Three.js lifecycle
  svg3d/
    PreviewSceneModel.mjs        strict DTO + multi-depth boolean layers
    PreviewSceneViewer.js        canonical product renderer
    PreviewTextTransform.js
  stl/                           STL upload/preview
  nc/                            NC browser viewer/editor
  index.html
  style.css

test/
  preview-scene.test.mjs
  routing.test.mjs
  nc-*.test.mjs

fixtures/preview-scene/           deterministic PreviewScene fixtures
uploads/stl/                      runtime STL storage; создаётся автоматически

server.js                         Express/static, STL persistence
package.json
README.md
AGENTS.md
```

## Three.js

Three.js и addons должны использовать одну и ту же зафиксированную revision.

Текущая целевая revision:

```text
three@0.185.0 / r185
```

Не использовать плавающий `latest`. Обновление Three.js выполнять единым набором:

- core;
- `OrbitControls`;
- `STLLoader`;
- `BufferGeometryUtils`;
- другие используемые addons.

После обновления вручную проверить PreviewScene product preview, STL и NC preview, camera fit, mouse controls, материалы, освещение и тени.

## Ограничения и статус

Viewer остаётся вспомогательным сервисом проекта Layment Designer.

Он не должен:

- заменять backend manufacturing validation;
- интерпретировать preview как доказательство корректности G-code;
- становиться владельцем order semantics;
- загружать/переинтерпретировать Geometry V3 ради product preview;
- менять исходные STL или NC данные ради визуального удобства;
- вводить скрытые unit conversion или геометрический scale.

Текущий product handoff через `localStorage[payloadKey]` one-shot и same-origin. Его можно заменить только при конкретной необходимости, сохранив `PreviewScene` как контракт.

## Standalone Shared UI distribution

NC Tools загружает зафиксированную Shared UI distribution из `public/ui/`. Эти assets входят в Viewer, поэтому обычные `npm install` и `npm run dev` не требуют запущенного Layment Designer, соседнего checkout или сетевого CSS runtime. Файлы `public/ui/*.css` — generated vendor artifacts; их канонический редактируемый источник находится в `rusDad/layment-designer/frontend/public/ui`.

Для обновления из локального checkout Designer сначала переключите его на требуемый immutable commit, затем выполните:

```bash
npm run shared-ui:sync -- --source ../layment-designer
npm run shared-ui:verify
npm test
```

Sync записывает точные CSS bytes и детерминированный `public/ui/source.json` с source commit, SHA-256 и размером каждого файла. Не редактируйте bundled CSS вручную. Обновление меняет pinned commit вместе с bundle и provenance; rollback выполняется обычным revert или повторной синхронизацией предыдущего pinned commit.
