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
      load: (id) =>
        id === '\0phaser'
          ? `export default {
              Scenes: { Events: {} },
              Textures: { FilterMode: {} },
              Animations: {
                Events: { ANIMATION_COMPLETE: "animationcomplete" }
              }
            }`
          : null,
    },
  ],
  ssr: { noExternal: ['phaser'] },
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
const load = (path) => vite.ssrLoadModule('/src/' + path + '.ts');
const { project, roadHalfWidth } = await load('world/camera');
const { windowFrame } = await load('world/window');
const { panoramaSize } = await load('gfx/stage');
const { palette } = await load('palette');
const { villageView, localX, unit, groundMark } = await load('world/village');
const { placeBodies } = await load('infantry/place');
const { Infantry } = await load('infantry/infantry');
const { advanceGrunt, birthGrunt, patrolGrunt } = await load('infantry/march');
const { footOf } = await load('infantry/grunt');
const { motion11 } = await load('world/motion11');
const { pointHidden } = await load('cover');
const { buildingBox, planDoor, doorPath } = await load('gfx/houseDoor');
const { Trees } = await load('gfx/trees');
const { infantry, volley } = await load('constants');
const { motion, rollMove, soldierBox } = await load('constants');
const { wallTopY, movementScale, yardX, frameLayout } = await load('layout');
const { createPlayFrame, layoutPlayRun } = await load('scenes/play/playFrame');
const { gameRuntime, setRuntime } = await load('runtime');
const { Soldier } = await load('gfx/soldier');
const { ArmorVehicle } = await load('gfx/armorVehicle');
const { armorSpecs } = await load('armorSpec');
const { Fences } = await load('gfx/fences');
const { picture, rangePicture, motionPicture } = await load(
  'campaign/levels/1_village/11',
);
const { segmentHitsBlock } = await load('hit');
const { fenceFrame, fenceInk, fenceIdleKey } = await load('fenceSheet');
const { bindLandscapeInput, mouseInFrame } = await load('mobile-landscape');
const { TouchLayer } = await load('gfx/touch');
const { bodyBox, bodyMask, placedCell, frameDots } =
  await load('infantry/sheet');
const { atlasWidth, atlasHeight } = await load('infantrySheet');
const { soldierSheet, aimSideFrame } = await load('soldierSheet');
const { soldierDeath, soldierDead } = await load('soldierDeath');
const { drawBodies } = await load('infantry/paint');
const { recallShots, arriveShots, rifleOrigin } = await load('infantry/volley');
const { Drops, DropBag } = await load('gfx/drops');
const { Grenades } = await load('gfx/grenades');
const { Pickets } = await load('gfx/pickets');
const { picketFrame } = await load('types/picket');
const { Sandbags } = await load('gfx/sandbag');
const { ShortFences } = await load('gfx/shortFence');
const { Props } = await load('gfx/props');
const { WoodBarrel } = await load('barrels/woodBarrel');
const { barrelBox } = await load('barrels/barrel');
const { Kilns } = await load('gfx/kilns');
const { Rocks } = await load('gfx/rocks');
const { pictureMarks, bonusList, breakableCount, matchesPicketRows } =
  await load('campaign/picture');
const { touch, pickup, grenade, picket } = await load('constants');
const { strikeSpread } = await load('cover');
const { readKeep, storeKeep, clearKeep } = await load('keep');
const { bootstrapPlayInit } = await load('scenes/play/initState');
const { writePlayKeep } = await load('scenes/play/playKeep');
const { GameRuntime } = await load('runtime');
await vite.close();

const runtime = gameRuntime();
afterEach(() => {
  setRuntime(runtime);
  delete globalThis.window;
  delete globalThis.document;
  delete globalThis.sessionStorage;
});

function close(actual, expected) {
  assert.ok(
    Math.abs(actual - expected) < 1e-8,
    String(actual) + ' ≠ ' + expected,
  );
}

// Вместо рендера запоминаем только геометрию листов. В заглушках нет
// методов шага боя, подбора, урона или создания волны.
function trackFixture(projected, marks, fieldForLayout = []) {
  const noop = () => {};
  const sprites = [];
  const sprite = (x, y, key) => {
    const item = {
      x,
      y,
      key,
      setDepth: () => item,
      setOrigin: () => item,
      setVisible: () => item,
      setTexture: (key) => Object.assign(item, { key }),
      play: noop,
      anims: { stop: noop },
      once: (event, done) => {
        assert.equal(event, 'animationcomplete');
        done();
      },
      setPosition: (x, y) => Object.assign(item, { x, y }),
      setDisplaySize: (w, h) =>
        Object.assign(item, { displayWidth: w, displayHeight: h }),
    };
    sprites.push(item);
    return item;
  };
  const main = { setZoom: () => main, setScroll: noop, setRoundPixels: noop };
  const scene = {
    add: {
      sprite,
      image: sprite,
      graphics: () => ({ setDepth: noop }),
    },
    textures: { exists: () => false },
    cameras: { main, resize: noop },
    scale: {},
  };
  const base = projected ? rangePicture : picture;
  const level = marks ? { ...base, fences: marks } : base;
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
    controls: {
      setFrame: (w, h, bounds) => {
        run.controls.bounds = bounds;
      },
    },
    aim: { aimAt: noop, setStyle: noop },
    guns: { note: () => ({ weapon: 'rifle' }) },
    fieldForLayout,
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
    return run.view;
  }
  function cover() {
    const { x, y } = soldier.body();
    return segmentHitsBlock(x, 0, x, y, fences.blocks())?.section;
  }
  return { soldier, fences, sprites, resize, cover, controls: run.controls };
}

test('Стена 1-1 доходит до краёв и одинаково перекрывает дорогу', () => {
  const { fences, sprites, resize, controls } = trackFixture(true);
  const expected = picture.fences.map(({ kind }) => fenceIdleKey(kind));
  const standing = () =>
    sprites.map(({ key }) => key).filter((key) => expected.includes(key));
  for (const [width, height] of [
    [1057, 486],
    [1302, 982],
    [1024, 768],
    [1280, 720],
    [844, 390],
    [1280, 800],
    [800, 360],
    [1280, 720],
    [1907, 886],
  ]) {
    resize(width, height);
    assert.deepEqual(standing(), expected);
    const blocks = fences.blocks();
    assert.equal(blocks.length, expected.length);
    assert.equal(Object.keys(fences.noteSections()).length, expected.length);
    const frame = windowFrame(width, height, 2);
    const extra = (frame.visibleWidth / unit - villageView.width) / 2;
    close(blocks[0].left, -extra);
    close(blocks.at(-1).right, villageView.width + extra);
    close(controls.bounds.x, -extra);
    close(controls.bounds.width, frame.visibleWidth / unit);
    // Проход в координатах макета остаётся на X = 212…368.
    close(blocks[2].right * unit + 32, 212);
    close(blocks[3].left * unit + 32, 368);
    for (const { id, left, right } of blocks) {
      close(right - left, picture.fences[id].width / unit + extra / 3);
      if (id > 0 && id !== 3) {
        close(left, blocks[id - 1].right);
      }
    }
  }
  for (const id of expected.keys()) {
    assert.equal(fences.ruin(id), true);
    if (id === 0) {
      resize(1280, 720);
      const [second] = fences.blocks();
      close(second.left - controls.bounds.x, second.right - second.left);
    }
    assert.equal(fences.standing(id), false);
    assert.deepEqual(standing(), expected.slice(id + 1));
    assert.equal(fences.blocks().length, expected.length - id - 1);
  }
  resize(844, 390);
  assert.deepEqual(standing(), []);
  assert.deepEqual(fences.blocks(), []);
});

test('После удаления плит из 1-1 правый ряд остаётся у края окна', () => {
  for (const projected of [true, false]) {
    for (const remove of [
      ['rust-2'],
      ['rust-3'],
      ['rust-4'],
      ['rust-3', 'rust-4'],
      ['rust-2', 'rust-3', 'rust-4'],
    ]) {
      const marks = picture.fences.filter(({ key }) => !remove.includes(key));
      const { fences, resize, cover } = trackFixture(projected, marks);
      const count = marks.length - 3;
      const sizes = projected
        ? [
            [576, 360],
            [844, 390],
            [1024, 768],
          ]
        : [
            [512, 448],
            [800, 448],
            [512, 448],
          ];
      for (const [width, height] of sizes) {
        resize(width, height);
        const blocks = fences.blocks();
        assert.equal(blocks.length, marks.length);
        assert.deepEqual(
          Object.keys(fences.noteSections()),
          marks.map((m) => m.key),
        );
        const scale = width / 512;
        close(blocks[2].right, projected ? localX(212) : 157 * scale);
        if (!count) {
          assert.equal(cover(), 1);
          continue;
        }
        const row = blocks.slice(3);
        const frame = windowFrame(width, height, 2);
        const right = localX(frame.left + frame.visibleWidth);
        close(row.at(-1).right, projected ? right : width);
        const span = 1 + (fenceInk('rust').w - 1) * count;
        close(
          row[0].left,
          projected ? localX(608 - 80 * count) : width - span * scale,
        );
        for (let i = 1; i < row.length; i++) {
          close(row[i - 1].right - row[i].left, projected ? 0 : scale);
        }
        assert.equal(cover(), 3);
      }
    }
  }
});

test('Разрушение крайней правой плиты в бою оставляет пролом', () => {
  for (const projected of [true, false]) {
    const battle = trackFixture(projected);
    const intact = trackFixture(projected);
    battle.resize(800, 448);
    const last = battle.fences.blocks().at(-1).id;
    assert.ok(battle.fences.ruin(last));
    for (const width of [800, 1024, 512]) {
      battle.resize(width, 448);
      intact.resize(width, 448);
      assert.deepEqual(
        battle.fences.blocks(),
        intact.fences.blocks().slice(0, -1),
      );
    }
  }
});

test('Старт совпадает с прямым, пролом остаётся открыт', () => {
  for (const projected of [true, false]) {
    const sizes = projected
      ? [
          [1280, 720],
          [1057, 486],
          [1302, 982],
          [1907, 886],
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
    gap.fences.recall(projected ? motion11.gap : [8, 8, 8, 8, 0, 8]);
    gap.resize(...sizes[0]);
    const openX = projected ? localX(488) : 411;
    gap.soldier.standAt(openX);
    gap.soldier.place();
    for (const size of sizes) {
      const direct = trackFixture(projected);
      direct.resize(...size);
      a.resize(...size);
      gap.resize(...size);
      close(a.soldier.x, projected ? localX(408) : 344);
      assert.deepEqual(a.soldier.body(), direct.soldier.body());
      assert.deepEqual(a.fences.blocks(), direct.fences.blocks());
      if (!projected) {
        close(a.fences.blocks().at(-1).right, size[0]);
      }
      assert.equal(a.cover(), 3);
      for (const block of a.fences.blocks()) {
        const { x, y, displayWidth: w, displayHeight: h } = a.sprites[block.id];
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
    const start = projected ? localX(408) : 344;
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
    [-155, 1530, 244, 221, 32, 217],
    [-50, 1122, 291, 239, 34, 257],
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

test('Волна 1-1 Г+ входит из-за видимых краёв окна', (t) => {
  const { resize } = trackFixture(true);
  const gfx = { setDepth: () => gfx };
  const scene = {
    textures: { exists: () => true },
    add: { graphics: () => gfx },
  };
  const armor = new ArmorVehicle(scene, [], null, () => {});
  const random = t.mock.method(Math, 'random');
  for (const [w, h] of [
    [1280, 720],
    [1280, 800],
    [844, 390],
    [800, 360],
    [1024, 768],
    [1920, 1080],
  ]) {
    const view = resize(w, h);
    const frame = windowFrame(w, h, 2);
    const left = localX(frame.left);
    const right = localX(frame.left + frame.visibleWidth);
    armor.bind(view);
    for (const group of rangePicture.wave) {
      for (const value of [0, 0.999]) {
        random.mock.mockImplementation(() => value);
        if (group.kind === 'infantry') {
          const birth = (view) => birthGrunt(group, 1, { view, water: null });
          const grunt = birth(view);
          placeBodies([grunt], [], view);
          const edge = group.from === 'left' ? left : right;
          close(grunt.x + grunt.heading * (infantry.width / 2), edge);
          close(grunt.tx, birth(villageView).tx);
          const troops = new Infantry(scene, [], null, () => {});
          troops.recall({ units: [grunt] });
          troops.bind(view);
          close(troops.note().units[0].sx, grunt.sx);
          continue;
        }
        const hull = armor.hull(group, view);
        armor.syncHull(hull, view);
        const { halfW } = armor.layout(armorSpecs[group.kind], hull.y);
        const dir = hull.heading;
        close(hull.x + dir * halfW, dir > 0 ? left : right);
        const exit = dir > 0 ? right : left;
        hull.rx = (exit + dir * (halfW - 1)) / view.field.width;
        armor.advance(hull, 0, view, []);
        assert.equal(hull.heading, dir);
        hull.rx = (exit + dir * (halfW + 1)) / view.field.width;
        armor.advance(hull, 0, view, []);
        assert.equal(hull.heading, -dir);
      }
    }
  }
});

test('Ширина техники за блокпостом Г+ и в прежнем кадре', () => {
  const scene = {
    textures: { exists: () => true },
    add: { graphics: () => ({ setDepth() {} }) },
  };
  const armor = new ArmorVehicle(scene, [], null, () => {});
  armor.bind(villageView);
  const { field } = villageView;
  for (const [kind, ink, far, near] of [
    ['tank', 116, 76, 86],
    ['btr', 96, 42, 46],
  ]) {
    const { band } = rangePicture.wave.find((group) => group.kind === kind);
    const width = (lane) => {
      const sole = field.y + field.height * lane;
      const { scale } = armor.layout(armorSpecs[kind], sole);
      return Math.round(ink * scale * unit);
    };
    assert.equal(width(band.far), far);
    assert.equal(width(band.near), near);
    if (kind === 'tank') {
      assert.equal(width(motion11.tank.y), 94);
    }
  }
  armor.bind({ field: { ...field, projected: false } });
  for (const spec of Object.values(armorSpecs)) {
    close(armor.layout(spec, field.y).scale, spec.displayScale);
  }
});

test('Детали брони, маска и укрытие совпадают в буфере Г+', () => {
  const camera = {
    width: 1280,
    height: 720,
    originX: 0.5,
    originY: 0.5,
    scrollX: -384.25,
    scrollY: -200.125,
  };
  const dots = [];
  const gfx = {
    setDepth: () => gfx,
    clear() {},
    fillStyle(color) {
      this.color = color;
    },
    fillRect(x, y, w, h) {
      const { zoomX, zoomY } = camera;
      const col = (x - camera.scrollX - 640) * zoomX + 640;
      const row = (y - camera.scrollY - 360) * zoomY + 360;
      close(col, Math.round(col));
      close(row, Math.round(row));
      close(h * zoomY, 1);
      close(w * zoomX, Math.round(w * zoomX));
      for (let i = 0; i < Math.round(w * zoomX); i += 1) {
        dots.push([x + (i + 0.5) / zoomX, y + h / 2, this.color]);
      }
    },
  };
  const scene = {
    cameras: { main: camera },
    time: { now: 0 },
    textures: { exists: () => true },
    add: { graphics: () => gfx },
  };
  const armor = new ArmorVehicle(scene, [], null, () => {});
  // 96 соседних цветов и прозрачная щель между двумя полосами.
  const data = new Uint8ClampedArray(128 * 128 * 4);
  for (let x = 16; x < 112; x += 1) {
    for (const y of [48, 49, 54, 55]) {
      data.set([0, 0, x, 255], (y * 128 + x) * 4);
    }
  }
  armor.frameData = () => ({ data });
  for (const kind of ['tank', 'btr']) {
    const { band } = rangePicture.wave.find((g) => g.kind === kind);
    const routes = [band.far, motion11.tank.y].flatMap((lane) => [
      { lane, heading: -1 },
      { lane, heading: 1 },
    ]);
    for (const { lane, heading } of routes) {
      const hull = { kind, heading, lane, rx: 0.5, hp: 1 };
      armor.recall({ units: [hull] });
      armor.bind(villageView);
      for (const detail of [1, 1.5, 2]) {
        camera.zoomX = detail * unit + 0.0001;
        camera.zoomY = detail * unit;
        dots.length = 0;
        armor.draw([]);
        const [face] = armor.faces(1, []);
        const colors = [...new Set(dots.map(([, , c]) => c))];
        assert.ok(colors.length > 0);
        if (detail === 2) {
          // Вдали на 96 столбцов листа БТР приходится 83 пикселя буфера.
          const distantBtr = kind === 'btr' && lane === band.far;
          assert.equal(colors.length, distantBtr ? 83 : 96);
        }
        assert.equal(Math.sign(colors.at(-1) - colors[0]), heading);
        for (const [x, y] of dots) {
          assert.ok(face.solid(x, y));
          assert.ok(x >= face.box.left && x < face.box.right);
          assert.ok(y >= face.box.top && y < face.box.bottom);
        }
        const { left, right, top, bottom } = face.box;
        const mid = (left + right) / 2;
        assert.ok(!face.solid(mid, (top + bottom) / 2));
        const box = { left, right: mid, top, bottom };
        const covers = [{ box, sole: villageView.height }];
        const [covered] = armor.faces(1, covers);
        const visible = dots.filter(([x, y]) => covered.solid(x, y));
        assert.deepEqual(
          visible,
          dots.filter(([x]) => x > mid),
        );
        dots.length = 0;
        armor.draw(covers);
        assert.deepEqual(dots, visible);
      }
    }
  }
});

test('Постановка доступна только на 1-1 Г+ и не трогает снимки', () => {
  const search = '?picture=1-1&motion=1';
  globalThis.window = { location: { search } };
  const game = new GameRuntime('range');
  setRuntime(game);
  const calls = [];
  globalThis.sessionStorage = {
    getItem: (key) => calls.push(key),
    setItem: (key) => calls.push(key),
    removeItem: (key) => calls.push(key),
  };
  assert.equal(game.motion11, true);
  assert.equal(game.withoutEnemies, false);
  assert.equal(bootstrapPlayInit().picture, motionPicture);
  assert.equal(readKeep(), null);
  storeKeep({});
  clearKeep();
  assert.deepEqual(calls, []);
  assert.equal(new GameRuntime('battle').motion11, false);
  game.selectPicture('1-2');
  assert.equal(game.motion11, false);
  window.location.search = search + '&frame=legacy';
  game.selectPicture('1-1');
  assert.equal(game.motion11, false);
  window.location.search = '?picture=1-1';
  game.selectPicture('1-1');
  assert.equal(game.motion11, false);
  assert.equal(game.keepKey, 'cabal-keep-range-frame11');
  assert.equal(bootstrapPlayInit().picture, rangePicture);
});

test('Три линии сохраняют опоры макета и расходятся по скорости у дома', () => {
  const field = villageView.field;
  const units = motion11.patrols.map((mark) => patrolGrunt(mark, 1));
  const sheets = {
    pixels: new Map(),
    scene: { textures: { exists: () => false } },
  };
  const shots = [];
  function step(delta) {
    for (const body of units) {
      advanceGrunt(body, delta, [], villageView, sheets, (g) => shots.push(g));
    }
    placeBodies(units, [], villageView);
  }
  placeBodies(units, [], villageView);
  assert.deepEqual(
    units.map((body) =>
      [body.x * unit + 32, footOf(body) * unit].map(Math.round),
    ),
    [
      [244, 221],
      [291, 239],
      [207, 262],
    ],
  );
  close(units[0].x, motion11.aim.x);
  close(units[0].y, motion11.aim.y);
  assert.deepEqual(motion11.tank, groundMark(310, 2142));
  const starts = units.map((g) => g.x);
  step(3000);
  step(volley.leadMs);
  assert.equal(shots.length, 3);
  step(infantry.muzzleMs);
  step(volley.recoverMs);
  step(1000);
  const pixels = units.map((g, i) => (g.x - starts[i]) * unit);
  assert.ok(pixels[0] < pixels[1] && pixels[1] < pixels[2]);
  const speed = pixels.map(
    (dx, i) => dx / project(0, [1530, 1122, 816][i]).scale,
  );
  close(speed[0], speed[1]);
  close(speed[1], speed[2]);

  const house = pictureMarks(motionPicture).fieldFacades.find(
    (mark) => mark.kind === 'manor',
  );
  const { w, h } = buildingBox(house, field);
  const x = house.x * field.width;
  const sole = field.y + house.y * field.height;
  const box = {
    left: x - w / 2,
    right: x + w / 2,
    top: sole - h,
    bottom: sole,
  };
  for (const body of units) {
    assert.ok(
      body.sx * field.width < box.left && body.tx * field.width > box.right,
    );
    body.moveT = (house.x - body.sx) / (body.tx - body.sx);
  }
  placeBodies(units, [], villageView);
  for (const body of units) {
    close(body.x, x);
    const hidden = pointHidden(x, body.y, footOf(body), [{ box, sole }]);
    assert.equal(hidden, body === units[0]);
  }
});

test('В обычной волне Г+ длина бега зависит от глубины, время прежнее', (t) => {
  t.mock.method(Math, 'random', () => 0.5);
  const [far, mid, near] = motion11.patrols.map(({ y }) =>
    birthGrunt({ from: 'left', band: { near: y, far: y } }, 1, {
      view: villageView,
      water: null,
    }),
  );
  assert.ok(far.tx < mid.tx && mid.tx < near.tx);
  close(far.runMs, near.runMs);
  close(mid.runMs, near.runMs);
  close(near.tx - near.sx, (infantry.leg.min + infantry.leg.max) / 2);
});

test('Пуля стартует в центре пикселя вспышки обоих комплектов', () => {
  for (const view of [villageView, frameLayout(512, 448)]) {
    for (const mark of motion11.patrols) {
      const body = patrolGrunt(mark, 1);
      placeBodies([body], [], view);
      const { left, bottom, w, h } = placedCell(body);
      assert.equal(h, Math.round(body.h));
      assert.equal(bottom, Math.round(footOf(body)));
      for (const [look, base, dx, rise] of [
        [0, 33, -2, 14.5],
        [1, 45, -0.5, 20.5],
      ]) {
        body.look = look;
        const { x, y } = rifleOrigin(body);
        assert.equal(x % 1, 0.5);
        assert.equal(y % 1, 0.5);
        assert.ok(Math.abs(x - (left + w / 2 + (dx * h) / base)) <= 0.5);
        assert.ok(Math.abs(y - (bottom - (rise * h) / base)) <= 0.5);
      }
    }
  }
});

test('Ступни, боковой огонь, падение и пояс на воде', () => {
  for (const view of [villageView, frameLayout(512, 448)]) {
    const sprite = () => {
      const obj = dummy();
      obj.anims = dummy();
      obj.texture = {};
      obj.setFrame = (name) => Object.assign(obj, { frame: { name } });
      obj.setScale = (scaleX) => Object.assign(obj, { scaleX });
      obj.setFlipX = (flipX) => Object.assign(obj, { flipX });
      obj.setPosition = (x, y) => Object.assign(obj, { x, y });
      obj.setOrigin = (ox, oy) => Object.assign(obj, { ox, oy });
      obj.play = (key) => obj.setFrame(key.endsWith('kneel') ? 8 : 0);
      return obj;
    };
    const player = new Soldier({
      textures: { exists: () => true },
      add: { graphics: dummy, sprite },
    });
    player.bind(view);
    player.standAt(256);
    player.place();
    player.useSheet();
    const height = view.field.projected ? 48 : 43;
    const hurt = player.hurtBox();
    assert.equal(hurt.right - hurt.left, 32);
    assert.equal(hurt.bottom - hurt.top, 44);
    for (const kneel of [false, true]) {
      for (const dir of [-1, 1, 0]) {
        const aim = 256 + dir * 200;
        player.step(1, { firing: true, kneel }, true, aim, 50);
        const muzzle = player.barrelPoint();
        const grip = player.gripPoint();
        player.draw();
        const fig = player.sprite;
        close(fig.scaleX * soldierSheet.standHeight, height);
        assert.equal(fig.y, hurt.bottom);
        assert.deepEqual(player.hurtBox(), hurt);
        assert.equal(fig.flipX, kneel ? dir > 0 : dir < 0);
        assert.equal(fig.frame.name, kneel ? 8 : dir ? aimSideFrame : 0);
        assert.deepEqual(player.barrelPoint(), muzzle);
        assert.ok(muzzle.y < grip.y);
        if (dir) {
          assert.ok((muzzle.x - grip.x) * dir > 0);
        }
      }
    }
    assert.ok(player.fall(1));
    player.draw();
    const fall = player.deathSprite;
    close(fall.scaleX * soldierDeath.standHeight, height);
    close(fall.oy, soldierDeath.footY);
    assert.equal(fall.y, hurt.bottom);
    player.advanceDeath(3000);
    player.draw();
    close(fall.oy, soldierDead.originY);
    player.rise();
    const water = [];
    player.depart(
      0,
      () => 256,
      (_x, y) => {
        water.push(y);
        return true;
      },
    );
    assert.ok(player.wading);
    close(Math.min(...water), hurt.bottom - height / 2);
  }
});

test('Победа уменьшает фигуру от стойки до горизонта по Г+', () => {
  const { soldier, resize } = trackFixture(true);
  resize(1280, 720);
  const center = () => villageView.width / 2;
  for (let i = 0; i <= 100; i += 1) {
    soldier.depart(i === 0 ? 0 : motion.departMs / 100, center);
    if (i === 40) {
      resize(1024, 768);
    }
    close(soldier.departScale, 1 - i / 100);
    close(soldier.feetY * unit, 120 + 204 * (1 - i / 100));
  }
  assert.ok(soldier.depart(1, center));
});

test('Размеры секций и время движения заданы в координатах дорожки', () => {
  const { track } = villageView;
  close(track.y * unit, 304);
  close((track.y + track.height) * unit, 324);
  close(wallTopY(track) * unit, 264);
  const player = trackFixture(true);
  player.resize(576, 360);
  const edges = player.fences
    .blocks()
    .map(({ left, right }) =>
      [left, right].map((p) => Math.round(32 + p * unit)),
    );
  assert.deepEqual(edges, [
    [32, 92],
    [92, 152],
    [152, 212],
    [368, 448],
    [448, 528],
    [528, 608],
  ]);
  close(player.soldier.x * unit + 32, 408);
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

test('Оба облака видны в сплите и на пяти форматах после смены окна', () => {
  const { resize } = trackFixture(true);
  for (const [w, h] of [
    [696, 712],
    [1427, 726],
    [1280, 720],
    [1280, 800],
    [844, 390],
    [800, 360],
    [1024, 768],
    [696, 712],
  ]) {
    const view = resize(w, h);
    const frame = windowFrame(w, h, 2);
    const horizon = (view.field.y * unit - frame.top) * frame.scale;
    close(horizon, Math.min((h * 4) / 9, (120 - frame.top) * frame.scale));
    const { width, sky, earth } = panoramaSize(view);
    const pix = rangePicture.ground.panorama(width, sky, earth, view.field);
    const left = (width - frame.visibleWidth / unit) / 2;
    const top = sky - horizon / frame.scale / unit;
    const color = (x, y) => {
      const i = (Math.round(y) * width + Math.round(x)) * 4;
      return (pix.data[i] << 16) | (pix.data[i + 1] << 8) | pix.data[i + 2];
    };
    for (const [rx, ry] of [
      [0.16, 0.14],
      [0.68, 0.3],
    ]) {
      const x = left + rx * (width - 2 * left) + 8;
      const y = top + ry * (sky - top) + 4;
      assert.equal(color(x, y), palette.cloud, `${w}×${h}, x = ${rx}`);
    }
  }
});

test('В сплите глубина поля меняет опоры без растяжения мешков', () => {
  const { resize } = trackFixture(true);
  const base = villageCover();
  for (const [w, h] of [
    [696, 712],
    [696, 640],
    [696, 522],
    [696, 712],
  ]) {
    const view = resize(w, h);
    const { field, track } = view;
    close(field.y + field.height, track.y);
    const { bags, marks } = villageCover(view);
    for (const [i, { box }] of bags.entries()) {
      const old = base.bags[i].box;
      close(box.left, old.left);
      close(box.right, old.right);
      close(box.bottom - box.top, old.bottom - old.top);
      const foot = field.y + marks.sandbags[i].y * field.height;
      assert.ok(Math.abs(box.bottom - foot) <= 1);
    }
    const ground = rangePicture.ground;
    const rails = ground.rails(field.width, field.height);
    for (const post of rails.right) {
      const y = field.y + post.y;
      assert.ok(!ground.at(post.x, y, field, track).dirt);
      assert.ok(ground.at(post.x - 12, y, field, track).dirt);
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

test('Крупность постановки на пяти экранах и при изменении высоты', () => {
  const units = motion11.patrols.map((mark) => patrolGrunt(mark, 1));
  placeBodies(units, [], villageView);
  for (const [w, h, player] of [
    [1280, 720, 108],
    [1280, 800, 120],
    [844, 390, 58.5],
    [800, 360, 54],
    [1024, 768, 96],
  ]) {
    const { scale } = windowFrame(w, h, 2);
    close(54 * scale, player);
    for (const [i, height] of [32, 34, 38].entries()) {
      const shown = units[i].drawHeight * unit * scale;
      assert.ok(Math.abs(shown - (player * height) / 54) <= unit * scale);
    }
  }
  const { x, y } = motion11.aim;
  let last = 0;
  for (let h = 680; h <= 860; h += 1) {
    const v = windowFrame(1280, h, 2);
    const cx = (32 + x * unit - v.left) * v.scale;
    const cy = (y * unit - v.top) * v.scale;
    assert.ok(cx > 0 && cx < 1280 && cy > 0 && cy < h);
    const height = units[0].drawHeight * unit * v.scale;
    if (last) {
      assert.ok(height >= last && height - last < 0.1);
    }
    last = height;
  }
});

test('Поворот браузера и CSS дают одинаковые точки для кнопок и мыши', () => {
  for (const turned of [false, true]) {
    globalThis.document = {
      documentElement: { classList: { contains: () => turned } },
    };
    const width = turned ? 390 : 844;
    const height = turned ? 844 : 390;
    const box = { x: 8, y: 12, left: 8, top: 12, width, height };
    const frame = { x: -37, y: -16, width: 586, height: 336 };
    const game = {
      scale: { canvasBounds: box },
      input: {
        transformPointer(p, x, y) {
          p.x = (x - box.x) / width;
          p.y = (y - box.y) / height;
        },
      },
    };
    bindLandscapeInput(game);
    for (const [x, y] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
      [0.37, 0.61],
    ]) {
      const clientX = box.left + (turned ? 1 - y : x) * width;
      const clientY = box.top + (turned ? x : y) * height;
      const pointer = {};
      game.input.transformPointer(pointer, clientX, clientY, true);
      close(pointer.x, x);
      close(pointer.y, y);
      const p = mouseInFrame({ clientX, clientY }, box, frame);
      close(p.x, frame.x + x * frame.width);
      close(p.y, frame.y + y * frame.height);
    }
  }
});

function dummy() {
  const obj = new Proxy(
    {},
    {
      get: (target, key) => target[key] ?? (() => obj),
    },
  );
  return obj;
}

test('Палец сохраняет цель, стик и огонь при смене окна', () => {
  globalThis.window = {};
  const handlers = {};
  const layer = new TouchLayer({
    input: {
      on: (key, cb) => {
        handlers[key] = cb;
      },
    },
    add: { graphics: dummy, container: dummy },
    textures: { exists: () => false },
    events: dummy(),
  });
  layer.paint = () => {};
  const layout = (width, height) =>
    layer.setFrame(
      512,
      320,
      { x: 0, y: 0, width: 512, height: 270 },
      288,
      0,
      0,
      { width, height },
    );
  layout(844, 390);
  layer.setChrome('play');
  const event = (kind, id, worldX, worldY) =>
    handlers[kind]({ id, wasTouch: true, worldX, worldY });
  event('pointerdown', 1, 110, 222);
  event('pointerdown', 2, 410, 170);
  event('pointermove', 2, 420, 175);
  const aim = layer.aimPoint();
  close(aim.x, 256 + 10 * touch.aimGain);
  layout(390, 844);
  event('pointermove', 1, 5, 5);
  event('pointermove', 2, 301, 49);
  assert.deepEqual(layer.aimPoint(), aim);
  const held = layer.sample();
  assert.ok(held.right && held.aimHeld && !held.ctrlPressed);
  layout(390, 844);
  event('pointermove', 2, 303, 46);
  close(layer.aimPoint().x, aim.x + 2 * touch.aimGain);
  close(layer.aimPoint().y, aim.y - 3 * touch.aimGain);
  event('pointerup', 1);
  assert.equal(layer.sample().right, false);
  event('pointerup', 2);
  assert.equal(layer.sample().aimHeld, false);
});

test('Пиксели шага, зеркало, просвет между ногами и укрытие', () => {
  for (const view of [villageView, frameLayout(512, 448)]) {
    for (const look of [0, 1]) {
      const troops = new Infantry(
        {
          add: {
            graphics: () => ({
              depth: 3,
              setDepth() {
                return this;
              },
            }),
          },
        },
        [],
        dummy(),
        () => {},
      );
      const body = patrolGrunt(motion11.patrols[0], 1);
      Object.assign(body, { look, phase: 'run', anim: 125, heading: -1 });
      troops.units = [body];
      troops.bind(view);
      const {
        left,
        top,
        bottom,
        source: { row },
        w,
        h,
      } = placedCell(body);
      const width = atlasWidth;
      const data = new Uint8ClampedArray(width * atlasHeight * 4);
      const sheet = { width, data };
      troops.sheets.pixels.set(look, sheet);
      // Вторая клетка бега. Между двумя ступнями один прозрачный столбец.
      for (const dx of [1, 3]) {
        data[((row + h - 1) * width + w + dx) * 4 + 3] = 255;
      }
      const dots = [];
      const gfx = {
        clear() {},
        fillStyle() {},
        fillRect(x, y, w) {
          dots.push([x, y, w]);
        },
      };
      const x = left + w - 4;
      const y = bottom - 1;
      drawBodies(gfx, [body], [], [], [], troops.sheets);
      assert.deepEqual(dots, [
        [x, y, 1],
        [x + 2, y, 1],
      ]);
      const mask = bodyMask(troops.sheets, body, []);
      assert.ok(mask.solid(x + 0.5, y + 0.5));
      assert.ok(!mask.solid(x + 1, y));
      assert.ok(!mask.solid(x, bottom));
      assert.deepEqual(
        frameDots(sheet, 1, true, body).map(({ x, y }) => [x, y]),
        [
          [x, y],
          [x + 2, y],
        ],
      );
      const box = { left, top, right: left + w, bottom };
      const cover = { box, sole: bottom + 8 };
      const hits = [];
      function fire(covers, cross = box) {
        const [face] = troops.faces(1, covers);
        face.wound = (x, y) => hits.push([x, y]);
        strikeSpread(cross, [face], view.field.projected);
      }
      fire([], { left: x + 1, right: x + 1.9, top: y, bottom: y + 0.9 });
      fire([cover]);
      // Обломок остаётся в shields(), хотя сам уже не принимает удар.
      const ruin = { ...cover, opaque: (px) => Math.floor(px) !== x };
      dots.length = 0;
      drawBodies(gfx, [body], [], [], [ruin], troops.sheets);
      assert.deepEqual(dots, [[x, y, 1]]);
      troops.blast(x, y, [cover]);
      assert.ok(body.alive);
      assert.deepEqual(hits, []);
      fire([ruin]);
      assert.deepEqual(hits, [[x + 0.5, y + 0.5]]);
      fire([ruin], { ...box, bottom: y + 0.2 });
      assert.deepEqual(hits[1], [x + 0.5, y + 0.2]);
      body.heading = 1;
      const [face] = troops.faces(1, []);
      assert.ok(face.solid(left + 1, y));
      assert.ok(!face.solid(x, y));
      troops.blast(left + 1, y, []);
      assert.ok(!body.alive);
    }
  }
});

test('Пехота использует сетку буфера, маска и вспышка попадают в неё', () => {
  for (const detail of [1, 1.5, 2]) {
    const camera = {
      zoomX: unit * detail + 0.0001,
      zoomY: unit * detail,
      width: 1280,
      height: 720,
      originX: 0.5,
      originY: 0.5,
      scrollX: -384.25,
      scrollY: -200.125,
    };
    for (const look of [0, 1]) {
      const body = {
        look,
        h: 25,
        x: 211.17,
        y: 138.92,
        phase: 'burst',
        alive: true,
      };
      const cell = placedCell(body, camera);
      const { w, h, source } = cell;
      assert.equal(h, Math.round(25 * detail * unit));
      if (detail === 2) {
        assert.equal(h, 56);
        assert.equal(source.h, look ? 45 : 33);
      }
      const data = new Uint8ClampedArray(atlasWidth * atlasHeight * 4);
      const sheet = { data, width: atlasWidth };
      // Каждая строка различима. Вырезаем один столбец правее дула.
      const gap = Math.floor(source.w / 2) + 3;
      for (let dy = 0; dy < source.h; dy++) {
        for (let dx = 0; dx < source.w; dx++) {
          if (dx !== gap) {
            const i = (source.row + dy) * atlasWidth + 5 * source.w + dx;
            data.set([0, dy, dx, 255], 4 * i);
          }
        }
      }
      const sheets = {
        camera,
        pixels: new Map([[look, sheet]]),
        ink: new Map(),
      };
      const mask = bodyMask(sheets, body, []);
      const ink = bodyBox(sheets, body);
      const colors = new Set();
      const flash = rifleOrigin(body, camera);
      let flashColor;
      drawBodies(
        {
          clear() {},
          fillStyle(c) {
            this.color = c;
          },
          fillRect(x, y, width, height) {
            const col = (x - camera.scrollX - 640) * camera.zoomX + 640;
            const row = (y - camera.scrollY - 360) * camera.zoomY + 360;
            close(col, Math.round(col));
            close(row, Math.round(row));
            close(height * camera.zoomY, 1);
            colors.add(this.color >> 8);
            for (let i = 0; i < Math.round(width * camera.zoomX); i++) {
              const cx = x + (i + 0.5) / camera.zoomX;
              const cy = y + height / 2;
              assert.ok(mask.solid(cx, cy));
              assert.ok(cx >= ink.left && cx < ink.right);
              if (
                Math.abs(cx - flash.x) < 1e-6 &&
                Math.abs(cy - flash.y) < 1e-6
              ) {
                flashColor = this.color;
              }
            }
          },
        },
        [body],
        [],
        [],
        [],
        sheets,
      );
      assert.equal(colors.size, source.h);
      const [dx, rise, base] = look ? [-0.5, 20.5, 45] : [-2, 14.5, 33];
      const fx = Math.floor(source.w / 2 + (dx * source.h) / base);
      const fy = Math.floor(source.h - (rise * source.h) / base);
      assert.equal(flashColor, fy * 256 + fx);
      const mid =
        cell.left +
        (Math.floor(((gap + 0.5) * w) / source.w) + 0.5) * cell.stepX;
      assert.ok(!mask.solid(mid, body.y));
      const shield = {
        box: mask.box,
        sole: cell.bottom + 10,
        opaque: (x, y) => Math.hypot(x - flash.x, y - flash.y) > 0.01,
      };
      const exposed = bodyMask(sheets, body, [shield]);
      const hits = [];
      strikeSpread(mask.box, [
        { ...exposed, pixelMask: exposed, wound: (x, y) => hits.push([x, y]) },
      ]);
      assert.equal(hits.length, 1);
      close(hits[0][0], flash.x);
      close(hits[0][1], flash.y);
    }
  }
});

test('Пуля помнит цель и время до встречи со стеной', () => {
  const row = {
    fromX: 40,
    fromY: 50,
    aimX: 240,
    aimY: 250,
    travelMs: 400,
    elapsed: 160,
    depth: 3.2,
  };
  const scene = { textures: { exists: () => true }, add: { image: dummy } };
  const bullets = recallShots(scene, [row, { ...row, elapsed: 450 }]);
  assert.equal(bullets.length, 1);
  const wall = [{ left: 135, right: 150, top: 150, bottom: 190, id: 5 }];
  const { pending } = arriveShots(bullets, 39, villageView, wall);
  assert.equal(pending.length, 1);
  const [hit] = arriveShots(pending, 1, villageView, wall).landed;
  assert.deepEqual(hit, { x: 140, y: 150, section: 5, arrived: true });
  const direct = recallShots(scene, [row]);
  const [end] = arriveShots(direct, 240, villageView, []).landed;
  assert.deepEqual([end.x, end.y], [240, 250]);
});

// Берём границы из систем укрытий после округления листов, без канвы Phaser.
function villageCover(view = villageView) {
  const marks = pictureMarks(rangePicture);
  const scene = {
    add: {
      graphics: dummy,
      sprite: dummy,
      image: dummy,
      container() {
        const root = dummy();
        root.setPosition = (x, y) => Object.assign(root, { x, y });
        return root;
      },
    },
    textures: { exists: () => false },
  };
  const bags = new Sandbags(scene, marks.sandbags);
  const bricks = new ShortFences(scene, marks.shorts);
  bags.bind(view);
  bricks.bind(view);
  scene.textures.exists = () => true;
  const trees = new Trees(scene, marks.trees);
  trees.paint = () => {};
  trees.bind(view);
  const bushes = new Props(scene, marks.props);
  bushes.bind(view);
  const barrels = marks.barrels.map((mark, i) => {
    const barrel = new WoodBarrel(scene, i, mark, dummy());
    barrel.paint = () => {};
    barrel.place(view.field);
    return barrelBox(barrel);
  });
  const kilns = new Kilns(
    scene,
    marks.fieldFacades.filter((m) => m.facade === 'kiln'),
  );
  kilns.host.paintStanding = kilns.host.paintSeats = () => {};
  kilns.place(view);
  const rocks = new Rocks(scene, marks.rocks);
  rocks.paintStanding = rocks.paintSeats = () => {};
  rocks.place(view);
  return {
    marks,
    bags: bags.shields(),
    brick: bricks.shields()[0].box,
    bushes: bushes.props,
    trees: trees.trees,
    barrels,
    kiln: kilns.shields()[0].box,
    rock: rocks.shields()[0].box,
  };
}

test('Глубина двора и интервалы блокпоста Г+ повторяют исходную 1-1', () => {
  const source = pictureMarks(picture);
  const { field } = villageView;
  const { marks, bags, brick, barrels } = villageCover();
  const depth = (y) => (y - field.y) / field.height;
  for (const key of ['fieldFacades', 'trees', 'props', 'rocks', 'townSigns']) {
    assert.deepEqual(
      marks[key].map(({ y }) => y),
      source[key].map(({ y }) => y),
      key,
    );
  }
  // У мешков и левой бочки исходная метка приходится на середину.
  const center = (box) => depth((box.top + box.bottom) / 2);
  for (const [i, { box }] of bags.entries()) {
    assert.ok(Math.abs(center(box) - source.sandbags[i].y) < 0.02);
  }
  assert.ok(Math.abs(center(barrels[0]) - source.barrels[0].y) < 0.005);
  const lawn = picketFrame(marks.pickets[0], field);
  assert.ok(
    Math.abs(depth(lawn.feet) - (1 - source.pickets[0].y / 225)) < 0.01,
  );
  assert.ok(Math.abs(depth(brick.bottom) - depth(lawn.feet)) < 0.02);
});

test('Деревья и сарай Г+ уменьшаются к горизонту', () => {
  const source = pictureMarks(picture);
  const { resize } = trackFixture(true);
  for (const view of [villageView, resize(696, 712)]) {
    const { marks, trees } = villageCover(view);
    const [dry, live] = trees;
    assert.equal(live.height, source.trees[1].h);
    assert.equal(dry.height, 64);
    assert.ok(dry.height < live.height);
    const [cottage, shed] = marks.fieldFacades;
    const box = buildingBox(shed, view.field);
    assert.deepEqual(box, { w: 45, h: 36 });
    assert.ok(box.h < buildingBox(cottage, view.field).h);
    const nearer = { ...shed, y: dry.mark.y };
    assert.ok(buildingBox(nearer, view.field).h > box.h);
  }
});

test('Большой куст слева в Г+ как минимум в полтора раза больше малого', () => {
  const { resize } = trackFixture(true);
  for (const view of [villageView, resize(696, 712)]) {
    const { bushes } = villageCover(view);
    const [large, , small] = bushes;
    for (const key of ['w', 'h']) {
      assert.ok(Math.round(large[key]) >= 1.5 * Math.round(small[key]));
    }
  }
});

test('Блокпост Г+ оставляет проходы и просвет для ближней пары', () => {
  const { field, track } = villageView;
  const { bags } = villageCover();
  assert.equal(bags.length, 6);
  const [left, innerLeft, front, next, innerRight, right] = bags.map(
    (b) => b.box,
  );
  for (const [a, b] of [
    [left, innerLeft],
    [front, next],
    [innerRight, right],
  ]) {
    close(a.right, b.left);
    close(a.bottom, b.bottom);
  }
  close(left.bottom, right.bottom);
  close(front.right, field.width / 2);
  assert.ok(innerLeft.right < front.left && next.right < innerRight.left);
  assert.ok(left.bottom < front.top && front.bottom <= wallTopY(track));
  for (const { box } of bags) {
    const edge = roadHalfWidth(box.bottom - field.y);
    assert.ok(
      box.left > field.width / 2 - edge && box.right < field.width / 2 + edge,
    );
  }
  const wave = rangePicture.wave;
  for (const { kind, band } of wave) {
    if (kind !== 'infantry') {
      assert.ok(field.y + band.near * field.height < left.bottom);
    }
  }
  const mid = (left.top + left.bottom) / 2;
  const lanes = wave.filter(({ kind }) => kind === 'infantry');
  const lastLane = Math.max(...lanes.map((g) => g.band.near));
  const near = field.y + lastLane * field.height;
  const lane = (mid - field.y) / field.height;
  assert.ok(lanes.some(({ band }) => band.far < lane && lane < band.near));
  assert.ok(near > front.bottom);
  const x = (left.left + left.right) / 2;
  assert.ok(pointHidden(x, mid, mid, bags));
  assert.ok(!pointHidden(x, mid, near, bags));
});

test('Г+ сохраняет двор, жерди и бочки по обе стороны дороги', () => {
  const { field, track } = villageView;
  const { marks, barrels, brick, kiln } = villageCover();
  const [cottage, shed, manor] = marks.fieldFacades;
  const [dry, live] = marks.trees;
  assert.ok(
    shed.y < dry.y &&
      dry.y < cottage.y &&
      cottage.y < manor.y &&
      manor.y < live.y,
  );
  const [left, ...row] = barrels;
  const rails = rangePicture.ground.rails(field.width, field.height);
  for (const posts of [rails.left, rails.right]) {
    assert.ok(Math.abs(posts[0].y / field.height - marks.rocks[0].y) < 0.01);
    assert.ok(
      Math.abs(posts.at(-1).y / field.height - marks.shorts[0].y) < 0.01,
    );
  }
  assert.ok(
    rails.left.some(
      ({ x, y, w }) =>
        x < left.right &&
        x + w > left.left &&
        field.y + y < left.bottom &&
        field.y + y > left.top,
    ),
  );
  const lawn = picketFrame(marks.pickets[0], field);
  assert.ok(lawn.x0 + lawn.span < left.left);
  assert.ok(field.y + marks.townSigns[0].y * field.height > lawn.feet);
  const { w } = buildingBox(manor, field);
  let edge = manor.x * field.width + w / 2;
  assert.equal(row.length, 3);
  for (const barrel of row) {
    assert.ok(
      Math.abs(barrel.bottom - (field.y + manor.y * field.height)) <= 0.5,
    );
    assert.ok(barrel.left > edge && barrel.left - edge < 5);
    edge = barrel.right;
  }
  assert.ok(edge < field.width && row[0].bottom <= kiln.top);
  const [rock] = marks.rocks;
  assert.ok(rock.x * field.width < kiln.left && kiln.right < field.width);
  assert.ok(
    field.y + rock.y * field.height < brick.top && kiln.bottom <= brick.top,
  );
  assert.ok(brick.bottom <= wallTopY(track) && brick.right < field.width);
  assert.ok(
    brick.left > field.width / 2 + roadHalfWidth(brick.bottom - field.y),
  );
  for (const bush of marks.props) {
    assert.ok(
      Math.abs(bush.x - 0.5) * field.width >
        roadHalfWidth(bush.y * field.height),
    );
    assert.ok(field.y + bush.y * field.height < lawn.feet);
  }
});

test('У бочек Г+ после слома остаётся укрытие на месте нижнего обруча', (t) => {
  const texture = dummy();
  const scene = {
    add: { image: dummy },
    textures: { exists: () => true, get: () => texture },
  };
  const original = globalThis.ImageData;
  globalThis.ImageData = class {};
  t.after(() => {
    if (original === undefined) {
      delete globalThis.ImageData;
    } else {
      globalThis.ImageData = original;
    }
  });
  for (const [i, mark] of pictureMarks(rangePicture).barrels.entries()) {
    const barrel = new WoodBarrel(scene, i, mark, dummy());
    barrel.place(villageView.field);
    const { box, opaque } = barrel.shield();
    const x = (box.left + box.right) / 2;
    assert.ok(!opaque(box.left, box.top));
    assert.ok(opaque(x, box.top));
    const bottom = barrel.mask.slice(-6 * barrel.w);
    barrel.recall({ whole: false });
    barrel.place(villageView.field);
    const remains = barrel.shield();
    assert.deepEqual(remains.box, box);
    assert.ok(!remains.opaque(x, box.top));
    assert.ok(remains.opaque(x, box.bottom - 1));
    assert.deepEqual(barrel.mask.slice(-6 * barrel.w), bottom);
  }
});

test('Двор Г+ расширяется, блокпост, левая бочка и куст у дороги', () => {
  const source = pictureMarks(picture);
  const base = villageCover();
  const lastPost = (field) =>
    rangePicture.ground.rails(field.width, field.height).right.at(-1);
  const gap = base.bushes[1].x - lastPost(villageView.field).x;
  let cover;
  const { resize } = trackFixture(true, undefined, [
    { layout: (view) => (cover = villageCover(view)) },
  ]);
  for (const [w, h] of [
    [1280, 720],
    [1280, 800],
    [844, 390],
    [800, 360],
    [1024, 768],
    [1280, 720],
  ]) {
    const { field } = resize(w, h);
    const { left, visibleWidth } = windowFrame(w, h, 2);
    const x = (share) => localX(left + share * visibleWidth);
    const { marks, kiln, rock, barrels, brick, bags, bushes } = cover;
    for (const key of ['fieldFacades', 'trees', 'rocks', 'townSigns']) {
      for (const [i, mark] of marks[key].entries()) {
        close(yardX(field, mark.x), x(source[key][i].x));
      }
    }
    for (const i of [0, 2]) {
      close(bushes[i].x, x(source.props[i].x));
    }
    const edgeBush = bushes[3];
    close(edgeBush.x, x(0.875));
    assert.ok(edgeBush.flowering && edgeBush.h >= 23);
    assert.ok(rock.right + 3 < edgeBush.x - edgeBush.w / 2);
    assert.ok(edgeBush.x + edgeBush.w / 2 < kiln.left - 3);
    const bush = bushes[1];
    const post = lastPost(field);
    close(bush.x - post.x, gap);
    assert.ok(bush.x > post.x + post.w && bush.x + bush.w / 2 < brick.left);
    const lawn = picketFrame(marks.pickets[0], field);
    assert.ok(Math.abs(lawn.x0 - x(source.pickets[0].x)) <= 0.5);
    assert.ok(lawn.x0 + lawn.span < barrels[0].left);
    assert.ok(Math.abs(brick.right - x(0.97)) <= 1);
    assert.ok(Math.abs((kiln.left + kiln.right) / 2 - x(0.95)) <= 0.5);
    assert.ok(kiln.right < x(1) && barrels.at(-1).right < x(1));
    const size = (box) => [box.right - box.left, box.bottom - box.top];
    assert.deepEqual(size(barrels[0]), [17, 23]);
    const [, shed, manor] = marks.fieldFacades;
    const { w: width } = buildingBox(manor, field);
    // В узком дворе розовый дом может перекрыть край сарая, но не дверь.
    const box = buildingBox(shed, field);
    const door = planDoor(shed.kind, box.w, box.h);
    assert.ok(door);
    const doorRight = x(shed.x) - box.w / 2 + door.x + door.w;
    close(doorPath(shed, field).cx, doorRight - door.w / 2);
    assert.ok(doorRight < x(manor.x) - width / 2);
    let edge = x(manor.x) + width / 2;
    for (const barrel of barrels.slice(1)) {
      assert.deepEqual(size(barrel), [10, 14]);
      assert.ok(Math.abs(barrel.left - edge - 2) <= 0.5);
      edge = barrel.right;
    }
    const farHeight = size(barrels[1])[1];
    for (const box of [rock, kiln, brick]) {
      assert.ok(size(box)[1] >= 1.5 * farHeight);
    }
    assert.ok(rock.bottom < brick.top && kiln.bottom < brick.top);
    assert.deepEqual(
      bags.map((b) => b.box),
      base.bags.map((b) => b.box),
    );
    assert.deepEqual(barrels[0], base.barrels[0]);
  }
});

test('Штакетник Г+ даёт четыре доли независимо от ширины', () => {
  const [mark] = pictureMarks(rangePicture).pickets;
  assert.equal(new Set(mark.bays).size, 4);
  for (const width of [512, 800, 1200]) {
    const field = { ...villageView.field, width };
    assert.equal(
      bonusList(rangePicture, field).length,
      rangePicture.drops.length + 4,
    );
    assert.equal(
      breakableCount(rangePicture, field),
      breakableCount(rangePicture, villageView.field),
    );
  }
});

test('Вкладка Г+ переносит v1 в v2 без повторной раздачи и броска', () => {
  globalThis.window = { location: { search: '?picture=1-1' } };
  const game = new GameRuntime('range');
  setRuntime(game);
  const saved = new Map();
  globalThis.sessionStorage = {
    getItem: (key) => saved.get(key),
    setItem: (key, value) => saved.set(key, value),
  };
  const old = {
    v: 1,
    march: {
      level: 0,
      picture: 0,
      difficulty: 'easy',
      grenades: 3,
      score: 500,
    },
    paused: true,
    ratio: 0.3,
    wall: [2, 0, 3, 4, 5, 6, 7],
    pickets: [[true, false, true, true]],
    bag: [[], ['star']],
    drops: [{ kind: 'star', rx: 0.75, ry: 0.25 }],
  };
  const legacyKey = 'cabal-keep-range';
  const legacy = JSON.stringify({
    ...old,
    pickets: [[true, false, true, true, false, true, true]],
  });
  saved.set(legacyKey, legacy);
  saved.set(game.keepKey, JSON.stringify(old));
  const { kept } = bootstrapPlayInit();
  assert.equal(kept.v, 1);
  assert.deepEqual(kept.wall, [2, 0, 3, 5, 6, 7]);
  assert.equal(kept.paused, true);
  const timers = [];
  const scene = {
    add: { graphics: dummy, image: dummy, sprite: dummy },
    textures: { exists: () => true },
    tweens: {
      add: (config) => {
        timers.push(config);
        return dummy();
      },
    },
    cache: { audio: { exists: () => false } },
  };
  const lawn = new Pickets(
    scene,
    pictureMarks(rangePicture).pickets,
    dummy(),
    () => assert.fail('Секция уже сломана'),
  );
  lawn.paint = () => {};
  lawn.recall(kept.pickets);
  lawn.bind(villageView);
  assert.equal(lawn.shields().length, 3);
  const fences = new Fences(scene, rangePicture.fences);
  fences.recall(kept.wall);
  const bag = new DropBag([], 0);
  bag.recall(kept.bag);
  const grenades = new Grenades(scene, dummy());
  grenades.bind(villageView);
  grenades.setStock(kept.march.grenades);
  const pointer = { x: 155.5, y: 72 };
  grenades.throw({
    from: { x: 250, y: 260 },
    aimX: pointer.x,
    aimY: pointer.y,
  });
  timers[0].targets.t = 0.4;
  const drops = new Drops(scene, dummy(), () =>
    assert.fail('Подбор при загрузке'),
  );
  drops.recall(kept.drops);
  assert.equal(timers.length, 1);
  drops.spawn('grenades', 0.5, 0.3);
  timers[1].targets.fall = 0.25;
  writePlayKeep({
    seated: true,
    view: villageView,
    paused: true,
    march: kept.march,
    controls: { pointer },
    soldier: { note: () => ({ ratio: 0.3 }) },
    guns: { note: () => ({ weapon: 'rifle' }) },
    hud: { note: () => ({}), points: 500, livesLeft: 3 },
    hostiles: { note: () => ({}) },
    fences,
    grenades,
    drops,
    bag,
    fieldKeepSlots: [{ key: 'pickets', system: lawn }],
  });
  const next = readKeep();
  assert.equal(next.v, 2);
  assert.deepEqual([...saved.keys()], [legacyKey, 'cabal-keep-range-frame11']);
  assert.equal(saved.get(legacyKey), legacy);
  assert.deepEqual(next.aim, pointer);
  assert.equal(next.march.grenades, 2);
  assert.equal(next.march.score, 500);
  assert.equal(next.wall['stone-2'], 0);
  assert.equal(next.wall['rust-2'], 5);
  assert.equal(next.wall['rust-4'], 7);
  const wall = new Fences(scene, rangePicture.fences);
  wall.recall(Object.fromEntries(Object.entries(next.wall).reverse()));
  assert.deepEqual(wall.note(), fences.note());
  assert.deepEqual(next.pickets, {
    'lawn-1': picket.hp,
    'lawn-2': 0,
    'lawn-3': picket.hp,
    'lawn-4': picket.hp,
  });
  lawn.recall({ 'lawn-3': 1, 'lawn-2': 0 });
  assert.equal(lawn.note()['lawn-3'], 1);
  assert.equal(lawn.shields().length, 3);
  bag.recall(next.bag);
  assert.deepEqual([bag.take(), bag.take(), bag.take()], [[], ['star'], []]);
  const restored = new Grenades(scene, dummy());
  restored.bind(villageView);
  restored.recall(next.flights);
  assert.deepEqual(restored.note(), grenades.note());
  close(timers[2].duration, grenade.flightMs * 0.6);
  const again = new Drops(scene, dummy(), () =>
    assert.fail('Подбор при загрузке'),
  );
  again.recall(next.drops);
  assert.deepEqual(again.note(true), drops.note(true));
  assert.equal(timers.length, 4);
  close(timers[3].duration, pickup.fallMs * 0.75);
  assert.ok(matchesPicketRows(rangePicture, old.pickets));
  assert.ok(!matchesPicketRows(rangePicture, JSON.parse(legacy).pickets));
  setRuntime(new GameRuntime('battle'));
  assert.equal(readKeep(), null);
});

test('Узкий видимый пиксель между пробами креста принимает удар', () => {
  const box = { left: 0, top: 0, right: 10, bottom: 10 };
  const hits = [];
  const face = {
    box,
    depth: 1,
    path: [],
    sort: 0,
    solid: (x, y) => Math.floor(x) === 4 && Math.floor(y) === 7,
    wound: (x, y) => hits.push([x, y]),
  };
  strikeSpread(box, [face], true);
  assert.deepEqual(hits, [[4.5, 7.5]]);
  const cover = { ...face, depth: 2, wound: () => {} };
  strikeSpread(box, [face, cover], true);
  assert.equal(hits.length, 1);
});
