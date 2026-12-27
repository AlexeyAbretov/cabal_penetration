import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false,
  // Нужна только геометрия. Модуль Phaser и браузер не загружаем.
  plugins: [
    {
      name: 'without-phaser',
      enforce: 'pre',
      resolveId: (id) => (id === 'phaser' ? '\0phaser' : null),
      load: (id) => (id === '\0phaser' ? 'export default {}' : null),
    },
  ],
  ssr: { noExternal: ['phaser'] },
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
const { createPlayFrame, layoutPlayRun } = await load('scenes/play/playFrame');
const { gameRuntime, setRuntime } = await load('runtime');
const { Soldier } = await load('gfx/soldier');
const { Fences } = await load('gfx/fences');
const { picture, rangePicture } = await load('campaign/levels/1_village/11');
const { segmentHitsBlock } = await load('hit');
const { fenceFrame, fenceInk } = await load('fenceSheet');
await vite.close();

const runtime = gameRuntime();
afterEach(() => {
  setRuntime(runtime);
  delete globalThis.window;
});

function close(actual, expected) {
  assert.ok(
    Math.abs(actual - expected) < 1e-8,
    String(actual) + ' ≠ ' + expected,
  );
}

// Вместо рендера запоминаем только геометрию листов. В заглушках нет
// методов шага боя, подбора, урона или создания волны.
function trackFixture(projected) {
  const noop = () => {};
  const sprites = [];
  const sprite = () => {
    const item = {
      setDepth: () => item,
      setOrigin: () => item,
      setVisible: () => item,
      setTexture: noop,
      setPosition: (x, y) => Object.assign(item, { x, y }),
      setDisplaySize: (w, h) => Object.assign(item, { w, h }),
    };
    sprites.push(item);
    return item;
  };
  const main = { setZoom: () => main, setScroll: noop, setRoundPixels: noop };
  const scene = {
    add: { sprite, graphics: () => ({ setDepth: noop }) },
    textures: { exists: () => false },
    cameras: { main, resize: noop },
    scale: {},
  };
  const level = projected ? rangePicture : picture;
  const fences = new Fences(scene, level.fences);
  const soldier = new Soldier(scene);
  fences.draw = soldier.draw = noop;
  const run = {
    scene,
    fences,
    soldier,
    picture: level,
    stage: {
      hud: { setPosition: noop },
      paintHud: noop,
      paint: noop,
      paintPanorama: noop,
    },
    victoryText: { setPosition: noop, setFontSize: noop },
    controls: { setFrame: noop },
    aim: { aimAt: noop, setStyle: noop },
    guns: { note: () => ({ weapon: 'rifle' }) },
    fieldForLayout: [],
    fieldForCover: [],
    fieldForDraw: [],
    hostiles: { bind: noop, draw: noop, drawBullets: noop },
    grenades: { bind: noop, draw: noop },
    battleGfx: { clear: noop },
    fxGfx: { clear: noop },
    hud: { draw: noop },
    drops: { draw: noop },
    sparks: { draw: noop },
    debris: { draw: noop },
  };
  function resize(width, height) {
    setRuntime({ isRange: true, projectedVillage: projected });
    globalThis.window = { innerWidth: width, innerHeight: height };
    scene.scale.gameSize = projected
      ? windowFrame(width, height, 2)
      : { width, height };
    if (run.view) {
      layoutPlayRun(run);
    } else {
      createPlayFrame(run);
    }
  }
  function cover() {
    const { x, y } = soldier.body();
    return segmentHitsBlock(x, 0, x, y, fences.blocks())?.section;
  }
  return { soldier, fences, sprites, resize, cover };
}

test('Старт совпадает с прямым, пролом остаётся открыт', () => {
  for (const projected of [true, false]) {
    const sizes = projected
      ? [
          [1280, 720],
          [844, 390],
          [1024, 768],
          [1280, 720],
        ]
      : [
          [512, 448],
          [800, 448],
          [512, 448],
        ];
    const a = trackFixture(projected);
    const gap = trackFixture(projected);
    gap.fences.recall([8, 8, 8, 8, 0, 8, 8]);
    gap.resize(...sizes[0]);
    const openX = projected ? sections[4].x : 344;
    gap.soldier.standAt(openX);
    gap.soldier.place();
    for (const size of sizes) {
      const direct = trackFixture(projected);
      direct.resize(...size);
      a.resize(...size);
      gap.resize(...size);
      assert.equal(a.soldier.x, projected ? sections[3].x : 277);
      assert.deepEqual(a.soldier.body(), direct.soldier.body());
      assert.deepEqual(a.fences.blocks(), direct.fences.blocks());
      assert.equal(a.cover(), 3);
      for (const block of a.fences.blocks()) {
        const { x, y, w, h } = a.sprites[block.id];
        const { kind } = picture.fences[block.id];
        const sheet = fenceFrame(kind);
        const ink = fenceInk(kind);
        close(block.left, x - w / 2 + (ink.x * w) / sheet.width);
        close(block.right - block.left, (ink.w * w) / sheet.width);
        close(block.top, y - h + (ink.y * h) / sheet.height);
        close(block.bottom - block.top, (ink.h * h) / sheet.height);
      }
      assert.ok(Math.abs(a.soldier.body().x - a.sprites[3].x) <= 1);
      assert.equal(gap.soldier.x, openX);
      assert.equal(gap.cover(), undefined);
      assert.equal(gap.fences.note()[4], 0);
    }
  }
});

test('Смена окна внутри переката сохраняет траекторию и 280 мс', () => {
  for (const projected of [true, false]) {
    const a = trackFixture(projected);
    const b = trackFixture(projected);
    for (const f of [a, b]) {
      f.resize(...(projected ? [1280, 720] : [512, 448]));
      assert.ok(f.soldier.tryRoll({ right: true, ctrlPressed: true }));
      f.soldier.advanceRoll(95);
    }
    const start = projected ? sections[3].x : 277;
    a.resize(...(projected ? [844, 390] : [800, 448]));
    for (const delta of [0, 1, 183]) {
      a.soldier.advanceRoll(delta);
      b.soldier.advanceRoll(delta);
      assert.equal(a.soldier.x, b.soldier.x);
      assert.equal(a.soldier.rolling, true);
    }
    a.soldier.advanceRoll(1);
    b.soldier.advanceRoll(1);
    assert.equal(a.soldier.x, b.soldier.x);
    close(a.soldier.x, start + 67);
    assert.equal(a.soldier.rolling, false);
  }
});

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

test('При сужении окна от стены до HUD остаётся 20 единиц', () => {
  const player = trackFixture(true);
  const height = 724;
  for (const width of [1280, 1158, 1024, 752, 512, 1280]) {
    player.resize(width, height);
    const feet = player.soldier.hurtBox().bottom * unit;
    const wall = player.fences.blocks()[3].bottom * unit;
    for (const detail of [1, 1.5, 2]) {
      const frame = windowFrame(width, height, detail);
      const hudTop = height - villageView.hud.height * unit * frame.scale;
      const screenY = (y) => (y - frame.top) * frame.scale;
      close(screenY(feet), hudTop);
      close(hudTop - screenY(wall), 20 * frame.scale);
    }
  }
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
      assert.ok(v.top <= 0);
      close(v.top + v.visibleHeight, 360);
    }
  }
});
