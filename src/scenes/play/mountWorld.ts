import Phaser from 'phaser';
import { difficultyById } from '../../difficulty';
import {
  bonusList,
  breakableCount,
  pictureMarks,
} from '../../campaign/picture';
import { route } from '../../campaign/route';
import { bossTheme, cssColor, stageTheme } from '../../constants';
import { palette } from '../../palette';
import { fenceKinds, registerFenceAnims } from '../../fenceSheet';
import { registerSandbagAnim } from '../../sandbagSheet';
import { registerShortFenceAnim } from '../../shortFenceSheet';
import { breakableBlast } from '../../breakable';
import { BarrelFactory } from '../../barrels';
import { Containers } from '../../containers';
import { Cranes } from '../../cranes';
import { DockHangars } from '../../dockHangars';
import { Boats } from '../../boats';
import { Jets } from '../../gfx/jets';
import { SheetMetals } from '../../gfx/sheetMetals';
import { Controls } from '../../gfx/input';
import { Debris } from '../../gfx/debris';
import { DropBag, Drops } from '../../gfx/drops';
import { openHostiles } from '../../gfx/hostiles';
import { gameRuntime } from '../../runtime';
import { Fences } from '../../gfx/fences';
import { Grenades } from '../../gfx/grenades';
import { WeaponFactory } from '../../guns';
import { FieldFacades } from '../../gfx/fieldFacades';
import { Hud } from '../../gfx/hud';
import { Props } from '../../gfx/props';
import { plainAt } from '../../ground';
import { Pickets } from '../../gfx/pickets';
import { Stakes } from '../../gfx/stakes';
import { Rocks } from '../../gfx/rocks';
import { Ruins } from '../../gfx/ruins';
import { TownSigns } from '../../gfx/townSigns';
import { Rails } from '../../gfx/rails';
import { Sandbags } from '../../gfx/sandbag';
import { ShortFences } from '../../gfx/shortFence';
import { Trees } from '../../gfx/trees';
import { Aim } from '../../gfx/aim';
import { Soldier } from '../../gfx/soldier';
import { Sparks } from '../../gfx/sparks';
import { Stage } from '../../gfx/stage';
import { refitScreen } from '../../screenFit';
import { localX, unit, villageView } from '../../world/village';
import { motion11 } from '../../world/motion11';
import { frameLayout } from '../../layout';
import { writeLevelSearch } from '../../levelSearch';
import { holdPauseSound, releasePausedEffects } from '../../pauseSound';
import {
  playBossTheme,
  playGameOverSound,
  playStageTheme,
} from '../../stageTheme';
import type { PlayRun } from './PlayRun';
import { attachSoldierSheet } from './soldierSheet';
import {
  blastFrontWall,
  grenadeOnOpenGround,
  grenadeOnWater,
  grenadeSplashScale,
  onRightClick,
} from './combat';
import { openAtBoss } from './playBossEntry';
import { onKill } from './playKill';
import { rememberBoss } from './playResume';
import { applyPlayKept, openPlayHold, writePlayKeep } from './playKeep';
import { spillAt, takeDrop } from './playDrops';
import {
  covers,
  drawBattle,
  createPlayFrame,
  wireFieldBreakables,
} from './playFrame';
import { completeNewGame, completeToMenu } from './playComplete';
import {
  acceptRestart,
  pickDifficulty,
  quitToMainMenu,
  remountRange,
  setHelp,
  setPaused,
  setRange,
  startOver,
} from './playMenus';
import { armVictory } from './playVictory';
import { bindPlayWindow } from './playWindow';

/** Собрать объекты кадра, HUD и привязать ввод. */
export function mountPlayWorld(run: PlayRun): void {
  // pauseAll победы живёт в общем менеджере. Новый кадр его снимает.
  if (gameRuntime().isRange) {
    refitScreen(run.scene.game);
  }
  run.scene.anims.resumeAll();
  run.scene.cameras.main.setBackgroundColor(palette.black);
  run.sparks = new Sparks();
  run.debris = new Debris(run.scene);
  run.stage = new Stage(run.scene);
  run.battleGfx = run.scene.add.graphics().setDepth(4);
  run.fxGfx = run.scene.add.graphics().setDepth(4.6);
  run.victoryText = run.scene.add
    .text(0, 0, 'ПОБЕДА', {
      fontFamily: 'Consolas, "Courier New", monospace',
      fontSize: '64px',
      color: cssColor(palette.ink),
      stroke: cssColor(palette.black),
      strokeThickness: 8,
    })
    .setOrigin(0.5)
    .setDepth(7)
    .setVisible(false);
  run.guns = new WeaponFactory(run.scene);
  run.aim = new Aim(run.scene);
  run.soldier = new Soldier(run.scene);
  run.hud = new Hud(run.scene, run.stage.hud);
  run.hud.setPauseMenu(
    {
      resume: () => {
        if (run.paused) {
          setPaused(run, false);
        }
      },
      restart: () => startOver(run),
      menu: () => quitToMainMenu(run),
    },
    !gameRuntime().isRange,
  );
  run.hud.setDifficultyMenu((id) => pickDifficulty(run, id));
  run.hud.setCompleteMenu({
    menu: () => completeToMenu(run),
    restart: () => completeNewGame(run),
  });
  run.hud.setContinue(() => {
    if (run.down) {
      acceptRestart(run);
    }
  });
  run.hud.setHelpMenu(() => {
    if (run.helpOpen) {
      setHelp(run, false);
    }
  });
  run.hud.setRangeMenu({
    close: () => {
      if (run.rangeOpen) {
        setRange(run, false);
      }
    },
    enemies: () => remountRange(run),
  });
  run.grenades = new Grenades(run.scene, run.sparks);
  run.grenades.setStock(run.march.grenades);
  run.hud.setGrenades(run.grenades.count());
  run.drops = new Drops(run.scene, run.sparks, (kind) => takeDrop(run, kind));
  const opened = gameRuntime().projectedVillage
    ? villageView.field
    : frameLayout(
        Math.floor(run.scene.scale.gameSize.width),
        Math.floor(run.scene.scale.gameSize.height),
      ).field;
  run.bag = new DropBag(
    bonusList(run.picture, opened),
    breakableCount(run.picture, opened),
  );
  const scatter = (score: number, rx: number, ry: number): void => {
    run.hud.addScore(score);
    spillAt(run, run.bag.take(), rx, ry);
  };
  const earth = run.picture.ground?.at ?? plainAt;
  const marks = pictureMarks(run.picture);
  run.props = new Props(
    run.scene,
    marks.props,
    earth,
    run.sparks,
    run.debris,
    scatter,
  );
  if (marks.shorts.length > 0) {
    registerShortFenceAnim(run.scene);
  }
  run.shorts = new ShortFences(
    run.scene,
    marks.shorts,
    run.debris,
    scatter,
    earth,
  );
  if (marks.sandbags.length > 0) {
    registerSandbagAnim(run.scene);
  }
  run.bags = new Sandbags(
    run.scene,
    marks.sandbags,
    run.debris,
    scatter,
    earth,
  );
  run.rails = new Rails(
    run.scene,
    marks.rails,
    run.stage.field,
    scatter,
    (width, height) => run.stage.railLayout(width, height),
  );
  run.sheetMetal = new SheetMetals(
    run.scene,
    marks.sheetMetal,
    run.stage.field,
    run.debris,
    scatter,
  );
  run.barrels = new BarrelFactory(
    run.scene,
    marks.barrels,
    run.stage.field,
    run.debris,
    scatter,
  );
  run.containers = new Containers(
    run.scene,
    marks.containers,
    run.stage.field,
    earth,
    run.debris,
    scatter,
  );
  run.cranes = new Cranes(
    run.scene,
    marks.cranes,
    run.stage.field,
    run.debris,
    scatter,
  );
  run.dockHangars = new DockHangars(
    run.scene,
    marks.dockHangars,
    run.stage.field,
    earth,
    run.debris,
    scatter,
  );
  run.boats = new Boats(
    run.scene,
    marks.boats,
    run.stage.field,
    run.debris,
    scatter,
  );
  run.trees = new Trees(run.scene, marks.trees, scatter);
  run.jets = new Jets(
    run.scene,
    marks.jets,
    run.stage.field,
    run.debris,
    scatter,
  );
  run.pickets = new Pickets(run.scene, marks.pickets, run.stage.field, scatter);
  run.stakes = new Stakes(run.scene, marks.stakes, run.stage.field, (score) => {
    run.hud.addScore(score);
  });
  const difficulty = difficultyById(run.march.difficulty);
  const level = route[run.march.level];
  const pictures = level?.pictures.length ?? 0;
  const boss = run.march.picture + 1 >= pictures ? (level?.boss ?? null) : null;
  const hostileMount = openHostiles(
    run.scene,
    run.picture,
    run.sparks,
    run.debris,
    (points, rx, ry) => onKill(run, points, rx, ry),
    difficulty,
    boss,
    (points, rx, ry) => {
      onKill(run, points, rx, ry, false);
      armVictory(run);
    },
    gameRuntime().withoutEnemies,
    () => {
      playBossTheme(run.scene, level?.bossTheme ?? bossTheme);
      rememberBoss(run);
    },
  );
  run.hostiles = hostileMount.layer;
  run.enemyStrike = hostileMount.strike;
  run.fieldFacades = new FieldFacades(
    run.scene,
    marks.fieldFacades,
    run.stage.field,
    earth,
    run.debris,
    scatter,
  );
  run.rocks = new Rocks(run.scene, marks.rocks, earth, run.debris, scatter);
  run.ruins = new Ruins(
    run.scene,
    marks.ruins,
    run.stage.field,
    earth,
    run.debris,
    (score) => run.hud.addScore(score),
  );
  run.townSigns = new TownSigns(
    run.scene,
    marks.townSigns,
    run.stage.field,
    run.debris,
    (score) => run.hud.addScore(score),
  );
  registerFenceAnims(run.scene, fenceKinds(run.picture.fences));
  run.fences = new Fences(run.scene, run.picture.fences, run.debris, earth);
  wireFieldBreakables(run);
  run.grenades.setGroundProbe((x, y) => grenadeOnOpenGround(run, x, y));
  run.grenades.setWaterProbe((x, y) => grenadeOnWater(run, x, y));
  run.grenades.setSplashScale((x, y) => grenadeSplashScale(run, x, y));
  run.grenades.onLand((x, y) => {
    if (run.cleared) {
      return;
    }
    run.hostiles.blast(x, y, covers(run));
    breakableBlast(run.fieldForStep, x, y);
    blastFrontWall(run, x, y);
  });
  run.controls = new Controls(run.scene, () => onRightClick(run));
  if (gameRuntime().isRange) {
    const keyboard = run.scene.input.keyboard;
    if (keyboard) {
      run.rangeShotgunKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ONE);
      run.rangeMachinegunKey = keyboard.addKey(
        Phaser.Input.Keyboard.KeyCodes.TWO,
      );
      run.rangeBossKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.B);
      run.rangeWinKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.N);
      keyboard.addCapture(Phaser.Input.Keyboard.KeyCodes.ONE);
      keyboard.addCapture(Phaser.Input.Keyboard.KeyCodes.TWO);
      keyboard.addCapture(Phaser.Input.Keyboard.KeyCodes.B);
      keyboard.addCapture(Phaser.Input.Keyboard.KeyCodes.N);
    }
  }
  run.hud.setQuota(run.hostiles.quota());
  run.hud.carry(run.march.score, run.march.lives);
  if (run.down) {
    playGameOverSound(run.scene);
  }
  if (run.kept) {
    applyPlayKept(run, run.kept);
  } else if (gameRuntime().motion11) {
    run.fences.recall(motion11.gap);
    run.controls.restoreAim({ ...motion11.aim });
    const layer = run.scene.add
      .image(localX(0), 0, motion11.backdrop)
      .setOrigin(0, 0)
      .setScale(1 / unit);
    run.stage.sky.add(layer);
  }

  createPlayFrame(run);
  run.scene.scale.on(Phaser.Scale.Events.RESIZE, run.layout, run);
  if (run.startBoss && !run.kept) {
    openAtBoss(run);
    drawBattle(run);
  }
  openPlayHold(run);
  bindPlayWindow(run);
  void attachSoldierSheet(run);
  run.seated = true;
  if (gameRuntime().isRange) {
    run.levelSearch = window.location.search;
    writeLevelSearch(run.march.level, run.march.picture);
  }
  writePlayKeep(run);
  run.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    releasePausedEffects(run.scene);
  });
  holdPauseSound(run.scene, run.paused);
  if (run.beaten || run.down) {
    return;
  }
  const levelTheme = level?.theme ?? stageTheme;
  if (run.hostiles.fightingBoss()) {
    playBossTheme(run.scene, level?.bossTheme ?? bossTheme);
  } else {
    playStageTheme(run.scene, levelTheme);
  }
}
