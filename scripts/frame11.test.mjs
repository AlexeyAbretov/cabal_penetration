import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
const load = (path) => vite.ssrLoadModule('/src/' + path + '.ts');
const { project, roadHalfWidth } = await load('world/camera');
const { windowFrame } = await load('world/window');
const { villageView, sections, unit, groundMark } = await load('world/village');
const { placeBodies } = await load('infantry/place');
const { motion, rollMove, soldierBox } = await load('constants');
const { wallTopY, movementScale } = await load('layout');
await vite.close();

function close(actual, expected) {
  assert.ok(
    Math.abs(actual - expected) < 1e-8,
    String(actual) + ' ≠ ' + expected,
  );
}

test('Опоры и масштаб Г+ на контрольных линиях', () => {
  for (const [x, z, footX, footY, height, road] of [
    [-155, 1530, 244, 221, 27, 217],
    [-50, 1122, 291, 239, 32, 257],
    [-162, 816, 207, 262, 38, 306],
  ]) {
    const p = project(x, z);
    close(p.x, 320 + x * p.scale);
    const mark = groundMark(p.x, z);
    const body = { sx: mark.x, tx: mark.x, moveT: 0, lane: mark.y };
    placeBodies([body], [], villageView);
    close(body.x * unit + 32, p.x);
    close((body.y + body.h / 2) * unit, p.y);
    assert.deepEqual(
      [p.x, p.y, body.h * unit, 2 * roadHalfWidth(p.y - 120)].map(Math.round),
      [footX, footY, height, road],
    );
  }
  const z = 510 * (184 / 8) ** (1 / 0.55);
  assert.equal(Math.round(project(0, z).y), 133);
  for (const d of [60, 71, 82]) {
    const mix = (82 - d) / 22;
    const soft = 100 * (d / 100) ** (0.45 / 0.55);
    close(
      project(0, 510 * (184 / d) ** (1 / 0.55)).y,
      120 + d + (soft - d) * mix,
    );
  }
});

test('Дорожка, секции и время движения не зависят от экрана', () => {
  const { track } = villageView;
  close(track.y * unit, 304);
  close((track.y + track.height) * unit, 324);
  close(wallTopY(track) * unit, 264);
  const edges = sections.map(({ x, width }) =>
    [x - width / 2, x + width / 2].map((p) => Math.round(32 + p * unit)),
  );
  assert.deepEqual(edges, [
    [32, 92],
    [92, 152],
    [152, 212],
    [288, 368],
    [368, 448],
    [448, 528],
    [528, 608],
  ]);
  close(sections[3].x * unit + 32, 328);
  close(movementScale(villageView), 1);
  const path = (track.width - soldierBox.width) * unit;
  close(path / (motion.walk * unit), 4);
  close(path / (motion.run * unit), 2);
  close(rollMove.short.distance * unit, 75.375);
  assert.equal(rollMove.short.durationMs, 280);
});

test('Пять окон и три плотности сохраняют всю обязательную область', () => {
  for (const [w, h, buffers] of [
    [
      1280,
      720,
      [
        [640, 360],
        [960, 540],
        [1280, 720],
      ],
    ],
    [
      1280,
      800,
      [
        [576, 360],
        [864, 540],
        [1152, 720],
      ],
    ],
    [
      844,
      390,
      [
        [779, 360],
        [1169, 540],
        [1558, 720],
      ],
    ],
    [
      800,
      360,
      [
        [800, 360],
        [1200, 540],
        [1600, 720],
      ],
    ],
    [
      1024,
      768,
      [
        [576, 432],
        [864, 648],
        [1152, 864],
      ],
    ],
  ]) {
    const base = windowFrame(w, h, 1);
    for (const [index, detail] of [1, 1.5, 2].entries()) {
      const v = windowFrame(w, h, detail);
      assert.deepEqual([v.width, v.height], buffers[index]);
      close(v.scale, base.scale);
      close(v.left, base.left);
      close(v.top, base.top);
      close((320 - v.left) * v.scale, w / 2);
      assert.ok(v.left <= 32 && v.left + v.visibleWidth >= 608);
      assert.ok(v.top <= 0 && v.top + v.visibleHeight >= 360);
      if (w === 1024) {
        close(v.top, -48);
      }
    }
  }
});
