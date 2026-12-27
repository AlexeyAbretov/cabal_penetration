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
          ? 'export default {Scenes:{Events:{}}, Textures:{FilterMode:{}}}'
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
const { villageView, sections, unit, groundMark } = await load('world/village');
const { placeBodies } = await load('infantry/place');
const { advanceGrunt, birthGrunt, patrolGrunt } = await load('infantry/march');
const { footOf } = await load('infantry/grunt');
const { motion11 } = await load('world/motion11');
const { pointHidden } = await load('cover');
const { buildingBox } = await load('gfx/houseDoor');
const { infantry, volley } = await load('constants');
const { motion, rollMove, soldierBox } = await load('constants');
const { wallTopY, movementScale } = await load('layout');
const { createPlayFrame, layoutPlayRun } = await load('scenes/play/playFrame');
const { gameRuntime, setRuntime } = await load('runtime');
const { Soldier } = await load('gfx/soldier');
const { ArmorVehicle } = await load('gfx/armorVehicle');
const { armorSpecs } = await load('armorSpec');
const { Fences } = await load('gfx/fences');
const { picture, rangePicture } = await load('campaign/levels/1_village/11');
const { segmentHitsBlock } = await load('hit');
const { fenceFrame, fenceInk } = await load('fenceSheet');
const { bindLandscapeInput, mouseInFrame } = await load('mobile-landscape');
const { TouchLayer } = await load('gfx/touch');
const { projectedBody } = await load('infantry/sheet');
const { drawBodies } = await load('infantry/paint');
const { recallShots, arriveShots, rifleOrigin } = await load('infantry/volley');
const { Drops, DropBag } = await load('gfx/drops');
const { Grenades } = await load('gfx/grenades');
const { Pickets } = await load('gfx/pickets');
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
    gap.fences.recall(projected ? motion11.gap : [8, 8, 8, 8, 0, 8, 8]);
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

test('Ширина техники за блокпостом Г+ и в прежнем кадре', () => {
  const scene = {
    textures: { exists: () => true },
    add: { graphics: () => ({ setDepth() {} }) },
  };
  const armor = new ArmorVehicle(scene, [], null, () => {});
  armor.bind(villageView);
  const { field } = villageView;
  for (const [kind, ink, far, near] of [
    ['tank', 116, 91, 103],
    ['btr', 96, 49, 55],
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
    const lane = rangePicture.wave.find((g) => g.kind === kind).band.far;
    for (const heading of [-1, 1]) {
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
          assert.equal(colors.length, 96);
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
  assert.equal(bootstrapPlayInit().picture, rangePicture);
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

  const house = pictureMarks(rangePicture).fieldFacades.find(
    (mark) => mark.kind === 'manor',
  );
  const { w, h } = buildingBox(house.w, house.h, house.y, field);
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

test('Пуля стартует во вспышке обоих листов на каждой линии', () => {
  for (const mark of motion11.patrols) {
    const body = patrolGrunt(mark, 1);
    placeBodies([body], [], villageView);
    for (const [look, fw, fh, px, py] of [
      [0, 32, 30, 13, 16],
      [1, 30, 33, 14, 19],
    ]) {
      body.look = look;
      const { x, y } = rifleOrigin(body);
      const h = body.drawHeight;
      const w = Math.round((fw * h) / fh);
      close(((x - Math.round(body.x - w / 2)) * fw) / w, px + 0.5);
      close(((y - Math.round(footOf(body)) + h) * fh) / h, py + 0.5);
    }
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

test('Маска пехоты совпадает с пикселями уменьшенной зеркальной позы', () => {
  const width = 32 * 7;
  const data = new Uint8ClampedArray(width * 30 * 4);
  data[(width * 6 + 32 + 3) * 4 + 3] = 255;
  const sheets = { pixels: new Map([[0, { width, data }]]) };
  const unit = {
    x: 42.7,
    y: 80.2,
    h: 15,
    drawHeight: 15,
    phase: 'run',
    look: 0,
    anim: 125,
    heading: -1,
  };
  const dots = [];
  const gfx = {
    clear() {},
    fillStyle() {},
    fillRect(x, y, w) {
      dots.push([x, y, w]);
    },
  };
  drawBodies(gfx, [unit], [], [], [], sheets);
  assert.equal(dots.length, 1);
  const [[x, y]] = dots;
  const mask = projectedBody(sheets, unit);
  assert.ok(mask.opaque(x + 0.5, y + 0.5));
  assert.ok(!mask.opaque(x + 1, y));
  assert.ok(!mask.opaque(x, y + 1));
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
