import Phaser from 'phaser';
import {
  afterPicture,
  marchFrom,
  marchPicture,
  openMarch,
  restartLevel,
  type March,
} from '../campaign/march';
import { readKeep, storeFresh, storeKeep, type Keep } from '../keep';
import { route } from '../campaign/route';
import { difficultyById } from '../difficulty';
import { bonusList, breakableCount, type Picture } from '../campaign/picture';
import {
  circleHitsRect,
  hitBox,
  resolveColumnHit,
  type FlightBlock,
  type HitBox,
} from '../combat';
import {
  bonus,
  cssColor,
  fivek,
  grenade,
  grenadeBoom,
  grenadeDrop,
  grenadeFly,
  grenadeThrow,
  gunFire,
  hitFlash,
  hud,
  medal,
  palette,
  pickup,
  plaqueDrop,
  rapidDrop,
  rapidFire,
  shotgunFire,
  spreadDrop,
  star,
  starDrop,
  tenk,
  ton,
  weapons,
  type DropKind,
} from '../constants';
import type { FenceKind, FenceMark } from '../types/fence';
import { infantryLooks } from '../infantrySheet';
import type { Cover } from '../cover';
import { loadExplosion } from '../explosionSheet';
import { aimBounds, frameLayout, type FrameLayout } from '../layout';
import {
  loadFenceSheets,
  loadSandbag,
  loadShortFence,
  registerFenceAnims,
  registerSandbagAnim,
  registerShortFenceAnim,
} from '../fenceSheet';
import { treeBrokenAsset, treeWoodAsset } from './play/treeWood';
import { Aim } from './play/aim';
import { Barrels } from './play/barrels';
import { Controls } from './play/input';
import { touchGrenade, type TouchChrome } from './play/touch';
import { Debris } from './play/debris';
import { DropBag, Drops } from './play/drops';
import { Hostiles, openHostiles } from './play/hostiles';
import { gameRuntime } from '../runtime';
import { Fences } from './play/fences';
import { Grenades } from './play/grenades';
import { Gun, type ShotMark } from './play/gun';
import { Houses } from './play/houses';
import { Kilns } from './play/kilns';
import { Hud, hudIcons } from './play/hud';
import { Props } from './play/props';
import { plainAt } from './play/seat';
import { Pickets } from './play/pickets';
import { Rocks } from './play/rocks';
import { Arches } from './play/arches';
import { archIntactAsset } from './play/archSheet';
import { Stairs } from './play/stairs';
import { stairIntactAsset } from './play/stairSheet';
import { Rails } from './play/rails';
import { Sandbags } from './play/sandbag';
import { ShortFences } from './play/shortFence';
import { Trees } from './play/trees';
import {
  registerSoldierAnims,
  soldierSheet,
  soldierSheetReady,
} from '../soldierSheet';
import { soldierDead, soldierDeath } from '../soldierDeath';
import { Soldier } from './play/soldier';
import { Sparks } from './play/sparks';
import { Stage } from './play/stage';
import { FrontWall } from './play/wall';

/**
 * Картинка из маршрута. Гранаты, счёт и жизни приходят с захода, ствол — нет.
 * Куст, ящик, короткий кирпич, мешки, заборы у дороги, бочки, печь, камень,
 * деревья и секции штакетника роняют на дорожку пачку, ствол или звезду.
 * Подбор телом.
 * Дерево колет очередь, граната валит сразу. Щепки с места удара, у живого ещё
 * листья и куча по ширине кроны. Ствол не пропадает: пень на месте ствола,
 * крона лежит рядом, сторона падения зеркалится.
 * Дом колет очередь и четыре гранаты. Попадание сыплет ошметками с места
 * удара. На четвёртой он трясётся и уходит в землю, пыль стоит у цоколя лома,
 * лом остаётся. Обрушение от игрока берёт бонус из списка картинки. Пустая
 * полоска дом не трогает и бонус не даёт.
 * Печь колет очередь и четыре гранаты, как дом: кирпич с места удара, тряска,
 * уход в землю, пыль у подошвы, лом остаётся. Прямой низ закрывает газон.
 * Камень колет очередь, граната разбивает сразу. Крошка с места удара. Куча
 * руин остаётся. Прямой низ закрывает газон.
 * Удар — прямоугольник креста: частый уже, широкий шире и ниже, и больнее. Оба
 * держат десять секунд и сгорают на конце сцены.
 * Танк-прямоугольник ест полоску. Очки за него и за крупные объекты выше, чем
 * за зелёного.
 * Глубина сзади вперёд: небо и дома, крона живого дерева, замах, дорожка,
 * кусты и ящики, зелёные и танк,
 * стена, дроп, солдат, очередь, прицел, рамка.
 * Обновление страницы возвращает этот бой из вкладки. Закрытая вкладка его
 * забывает.
 */
export class Play extends Phaser.Scene {
  private view!: FrameLayout;
  private stage!: Stage;
  private controls!: Controls;
  private hud!: Hud;
  private soldier!: Soldier;
  private aim!: Aim;
  private gun!: Gun;
  private wall!: FrontWall;
  private grenades!: Grenades;
  private hostiles!: Hostiles;
  private props!: Props;
  private drops!: Drops;
  private houses!: Houses;
  private kilns!: Kilns;
  private rocks!: Rocks;
  private stairs!: Stairs;
  private arches!: Arches;
  private fences!: Fences;
  private shorts!: ShortFences;
  private bags!: Sandbags;
  private rails!: Rails;
  private pickets!: Pickets;
  private barrels!: Barrels;
  private trees!: Trees;
  private sparks!: Sparks;
  private debris!: Debris;
  private battleGfx!: Phaser.GameObjects.Graphics;
  private paused = false;
  /**
   * Слушатели окна сняты вместе со сценой. Иначе пауза после смены картинки
   * бьёт в старый бой.
   */
  private windowBound = false;
  /** Подсказка по кнопкам. Бой стоит, меню паузы под ней не снимается. */
  private helpOpen = false;
  /** Старт без выбора или «Новая игра» на паузе. Бой в это время стоит. */
  private choosing: 'start' | 'restart' | null = null;
  /** Сколько жизней снимает одна вражеская пуля. */
  private enemyStrike = 1;
  private cleared = false;
  private clearWait = 0;
  private clearHold = 0;
  private victoryText!: Phaser.GameObjects.Text;
  private down: 'continue' | 'over' | null = null;
  /** Нулевая жизнь: после трупа выходит надпись, сам он остаётся. */
  private deathSpent = false;
  private handoff: March | null = null;
  private settled = false;
  private march: March = marchFrom(undefined);
  /** Полигон: «1» — дроп широкого ствола у креста. */
  private rangeSpreadKey?: Phaser.Input.Keyboard.Key;
  private picture!: Picture;
  private bag!: DropBag;
  /**
   * Полная запись вкладки. Пусто, если картинка только что сменилась или
   * сохранения нет.
   */
  private kept: Keep | null = null;
  /**
   * Победа уже была на экране. finish ставит её после раскладки, иначе он
   * выходит сразу.
   */
  private resumeClear = false;
  private wantHelp = false;
  /** Объекты боя уже есть, запись можно снять. */
  private seated = false;
  private keepTimer = 0;
  private readonly hidePage = (): void => {
    this.writeKeep();
  };

  constructor() {
    super('Play');
  }

  preload(): void {
    for (const look of infantryLooks) {
      if (!this.textures.exists(look.key)) this.load.image(look.key, look.url);
    }
    if (!this.textures.exists(treeWoodAsset.key))
      this.load.image(treeWoodAsset.key, treeWoodAsset.url);
    if (!this.textures.exists(treeBrokenAsset.key))
      this.load.image(treeBrokenAsset.key, treeBrokenAsset.url);
    if (
      this.picture.stairs.length > 0 &&
      !this.textures.exists(stairIntactAsset.key)
    )
      this.load.image(stairIntactAsset.key, stairIntactAsset.url);
    if (
      this.picture.arches.length > 0 &&
      !this.textures.exists(archIntactAsset.key)
    )
      this.load.image(archIntactAsset.key, archIntactAsset.url);
    if (!this.textures.exists(hudIcons.heart))
      this.load.image(hudIcons.heart, hudIcons.heartUrl);
    if (!this.textures.exists(hudIcons.grenade))
      this.load.image(hudIcons.grenade, hudIcons.grenadeUrl);
    if (!this.textures.exists(touchGrenade.key))
      this.load.image(touchGrenade.key, touchGrenade.url);
    if (!this.textures.exists(grenadeFly.key))
      this.load.image(grenadeFly.key, grenadeFly.url);
    if (!this.textures.exists(grenadeDrop.key))
      this.load.image(grenadeDrop.key, grenadeDrop.url);
    if (!this.textures.exists(spreadDrop.key))
      this.load.image(spreadDrop.key, spreadDrop.url);
    if (!this.textures.exists(rapidDrop.key))
      this.load.image(rapidDrop.key, rapidDrop.url);
    if (!this.textures.exists(starDrop.key))
      this.load.image(starDrop.key, starDrop.url);
    if (!this.textures.exists(plaqueDrop.key))
      this.load.image(plaqueDrop.key, plaqueDrop.url);
    if (!this.textures.exists(soldierDeath.key)) {
      this.load.spritesheet(soldierDeath.key, soldierDeath.url, {
        frameWidth: soldierDeath.frameWidth,
        frameHeight: soldierDeath.frameHeight,
      });
    }
    if (!this.textures.exists(soldierDead.key))
      this.load.image(soldierDead.key, soldierDead.url);
    if (!this.textures.exists(hitFlash.key)) {
      this.load.spritesheet(hitFlash.key, hitFlash.url, {
        frameWidth: hitFlash.frameWidth,
        frameHeight: hitFlash.frameHeight,
      });
    }
    loadExplosion(this);
    loadFenceSheets(this, fenceKinds(this.picture.fences));
    if (this.picture.shorts.length > 0) loadShortFence(this);
    if (this.picture.sandbags.length > 0) loadSandbag(this);
    if (!this.cache.audio.exists(gunFire.key))
      this.load.audio(gunFire.key, gunFire.url);
    if (!this.cache.audio.exists(rapidFire.key))
      this.load.audio(rapidFire.key, rapidFire.url);
    if (!this.cache.audio.exists(shotgunFire.key))
      this.load.audio(shotgunFire.key, shotgunFire.url);
    if (!this.cache.audio.exists(grenadeThrow.key))
      this.load.audio(grenadeThrow.key, grenadeThrow.url);
    if (!this.cache.audio.exists(grenadeBoom.key))
      this.load.audio(grenadeBoom.key, grenadeBoom.url);
  }

  init(data?: object): void {
    const handoff = isMarch(data);
    const kept = handoff ? null : readKeep();
    this.kept = kept && !kept.fresh ? kept : null;
    this.march = handoff
      ? marchFrom(data)
      : kept
        ? kept.march
        : marchFrom(data);
    const runtime = gameRuntime();
    if (runtime.skipDifficultyMenu && !difficultyById(this.march.difficulty)) {
      this.march = { ...this.march, difficulty: runtime.defaultDifficulty };
    }
    if (handoff) storeFresh(this.march);
    this.picture = marchPicture(this.march);
    const dead = deadHold(this.kept);
    if (dead) this.choosing = null;
    else if (this.kept) this.choosing = this.kept.choosing;
    else if (runtime.skipDifficultyMenu) this.choosing = null;
    else this.choosing = difficultyById(this.march.difficulty) ? null : 'start';
    this.paused = this.kept !== null && dead === null && this.kept.paused;
    this.helpOpen = false;
    this.wantHelp =
      this.kept !== null &&
      this.kept.help &&
      dead === null &&
      this.choosing !== 'start';
    this.cleared = false;
    this.resumeClear = this.kept !== null && dead === null && this.kept.cleared;
    this.clearWait = this.kept && !this.resumeClear ? this.kept.clearWait : 0;
    this.clearHold = this.kept?.clearHold ?? 0;
    this.down = dead;
    this.deathSpent = dead !== null;
    this.handoff = null;
    this.settled = this.resumeClear && (this.kept?.settled ?? false);
    this.seated = false;
    this.keepTimer = 0;
  }

  create(): void {
    // pauseAll победы живёт в общем менеджере. Новый кадр его снимает.
    this.anims.resumeAll();
    this.cameras.main.setBackgroundColor(palette.black);
    this.wall = new FrontWall(this.picture.wall);
    this.sparks = new Sparks();
    this.debris = new Debris(this);
    this.stage = new Stage(this);
    this.battleGfx = this.add.graphics().setDepth(4);
    this.victoryText = this.add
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
    this.gun = new Gun(this);
    this.aim = new Aim(this);
    this.soldier = new Soldier(this);
    this.hud = new Hud(this, this.stage.hud);
    const level = route[this.march.level];
    this.hud.setPictures(
      level?.pictures.map((row) => row.id) ?? [this.picture.id],
      this.march.picture,
      (index) => this.jumpPicture(index),
    );
    this.hud.setPauseMenu({
      resume: () => {
        if (this.paused) this.setPaused(false);
      },
      restart: () => this.startOver(),
    });
    this.hud.setDifficultyMenu((id) => this.pickDifficulty(id));
    this.hud.setContinue(() => {
      if (this.down) this.acceptRestart();
    });
    this.hud.setHelpMenu(() => {
      if (this.helpOpen) this.setHelp(false);
    });
    this.grenades = new Grenades(this, this.sparks);
    this.grenades.setStock(this.march.grenades);
    this.hud.setGrenades(this.grenades.count());
    this.drops = new Drops(this, this.sparks, (kind) => this.takeDrop(kind));
    const opened = frameLayout(
      Math.floor(this.scale.gameSize.width),
      Math.floor(this.scale.gameSize.height),
    ).field;
    this.bag = new DropBag(
      bonusList(this.picture, opened),
      breakableCount(this.picture, opened),
      this.picture.id,
    );
    const scatter = (score: number, rx: number, ry: number): void => {
      this.hud.addScore(score);
      this.drops.spawn(this.bag.take(), rx, ry);
    };
    this.props = new Props(this, this.picture.props, this.sparks, scatter);
    const earth = this.picture.ground?.at ?? plainAt;
    if (this.picture.shorts.length > 0) registerShortFenceAnim(this);
    this.shorts = new ShortFences(
      this,
      this.picture.shorts,
      this.debris,
      scatter,
      earth,
    );
    if (this.picture.sandbags.length > 0) registerSandbagAnim(this);
    this.bags = new Sandbags(
      this,
      this.picture.sandbags,
      this.debris,
      scatter,
      earth,
    );
    this.rails = new Rails(
      this,
      this.picture.rails,
      this.stage.field,
      scatter,
      (width, height) => this.stage.railLayout(width, height),
    );
    this.barrels = new Barrels(
      this,
      this.picture.barrels,
      this.stage.field,
      scatter,
    );
    this.trees = new Trees(this, this.picture.trees, scatter);
    this.pickets = new Pickets(
      this,
      this.picture.pickets,
      this.stage.field,
      scatter,
    );
    const difficulty = difficultyById(this.march.difficulty);
    const hostileMount = openHostiles(
      this,
      this.picture,
      this.sparks,
      (points, rx, ry) => this.onKill(points, rx, ry),
      (count) => this.onGone(count),
      difficulty,
    );
    this.hostiles = hostileMount.layer;
    this.enemyStrike = hostileMount.strike;
    this.houses = new Houses(
      this,
      this.picture.houses,
      this.stage.field,
      earth,
      this.debris,
      scatter,
    );
    this.kilns = new Kilns(
      this,
      this.picture.kilns,
      earth,
      this.debris,
      scatter,
    );
    this.rocks = new Rocks(
      this,
      this.picture.rocks,
      earth,
      this.debris,
      scatter,
    );
    this.stairs = new Stairs(
      this,
      this.picture.stairs,
      this.stage.field,
      earth,
      this.debris,
      scatter,
    );
    this.arches = new Arches(
      this,
      this.picture.arches,
      this.stage.field,
      earth,
      this.debris,
      scatter,
    );
    registerFenceAnims(this, fenceKinds(this.picture.fences));
    this.fences = new Fences(
      this,
      this.picture.fences,
      this.picture.wall,
      this.debris,
      earth,
    );
    this.grenades.onLand((x, y) => {
      if (this.cleared) return;
      this.hostiles.blast(x, y, this.covers());
      this.props.blast(x, y);
      this.shorts.blast(x, y);
      this.bags.blast(x, y);
      this.rails.blast(x, y);
      this.barrels.blast(x, y);
      this.trees.blast(x, y);
      this.pickets.blast(x, y);
      this.houses.blast(x, y);
      this.kilns.blast(x, y);
      this.rocks.blast(x, y);
      this.stairs.blast(x, y);
      this.arches.blast(x, y);
      this.blastFrontWall(x, y);
    });
    this.controls = new Controls(this, () => this.onRightClick());
    if (gameRuntime().withoutEnemies) {
      const keyboard = this.input.keyboard;
      if (keyboard) {
        this.rangeSpreadKey = keyboard.addKey(
          Phaser.Input.Keyboard.KeyCodes.ONE,
        );
        keyboard.addCapture(Phaser.Input.Keyboard.KeyCodes.ONE);
      }
    }
    this.hud.setQuota(this.hostiles.quota());
    this.hud.carry(this.march.score, this.march.lives);
    if (this.kept) this.applyKept(this.kept);

    this.scale.on(Phaser.Scale.Events.RESIZE, this.layout, this);
    this.layout();
    if (!this.kept) {
      // Центр секции, не стык. Стык у дыры читается как «стою в проломе».
      this.soldier.standInColumn(
        Math.min(4, Math.max(0, this.picture.wall.length - 1)),
      );
      this.placeSoldier();
    }
    this.openHold();
    this.bindWindow();
    void this.attachSoldierSheet();
    this.seated = true;
    this.writeKeep();
  }

  /**
   * Лист необязателен. Нет файла или размер не контракт — остаётся
   * прямоугольник,
   * загрузчик Phaser при этом не ругается на пустой путь.
   */
  private async attachSoldierSheet(): Promise<void> {
    let response: Response;
    try {
      response = await fetch(soldierSheet.url, { method: 'HEAD' });
    } catch {
      return;
    }
    if (!response.ok) return;
    const type = response.headers.get('content-type') ?? '';
    if (type.includes('text/html')) return;
    if (this.textures.exists(soldierSheet.key)) {
      this.mountSoldierSheet();
      return;
    }
    this.load.spritesheet(soldierSheet.key, soldierSheet.url, {
      frameWidth: soldierSheet.frameWidth,
      frameHeight: soldierSheet.frameHeight,
    });
    this.load.once(Phaser.Loader.Events.COMPLETE, () =>
      this.mountSoldierSheet(),
    );
    this.load.start();
  }

  private mountSoldierSheet(): void {
    if (!soldierSheetReady(this)) {
      if (!this.textures.exists(soldierSheet.key)) return;
      const source = this.textures.get(soldierSheet.key).getSourceImage();
      const width = soldierSheet.frameWidth * soldierSheet.columns;
      const height = soldierSheet.frameHeight * soldierSheet.rows;
      console.warn(
        `Лист солдата ${source.width}×${source.height},`,
        `контракт ${width}×${height}.`,
      );
      return;
    }
    registerSoldierAnims(this);
    this.soldier.useSheet();
  }

  update(_time: number, delta: number): void {
    this.controls.setChrome(this.touchChrome());
    if (this.handoff) {
      const next = this.handoff;
      this.handoff = null;
      this.gun.quiet();
      this.scene.restart(next);
      return;
    }
    this.keepStep(delta);
    const helpPressed = this.controls.helpPressed();
    if (
      helpPressed &&
      !this.down &&
      this.clearWait <= 0 &&
      !this.cleared &&
      this.choosing !== 'start'
    ) {
      this.setHelp(!this.helpOpen);
    }
    if (this.choosing) {
      this.gun.quiet();
      this.controls.sample();
      if (this.helpOpen && this.controls.escPressed()) this.setHelp(false);
      else if (this.choosing === 'restart' && this.controls.escPressed()) {
        this.choosing = null;
        this.hud.setHold('pause');
      }
      return;
    }
    if (this.cleared) {
      this.gun.quiet();
      if (this.paused && this.controls.escPressed()) this.setPaused(false);
      this.victoryText.setVisible(!this.paused);
      if (!this.paused) this.stepClear(Math.min(delta, 50));
      this.drawBattle();
      return;
    }
    if (
      this.controls.escPressed() &&
      !this.down &&
      (this.paused || this.clearWait <= 0)
    ) {
      if (this.helpOpen) this.setHelp(false);
      else this.setPaused(!this.paused);
    }
    if (this.paused || this.down || this.helpOpen) {
      this.gun.quiet();
      this.controls.sample();
      return;
    }
    this.spawnRangeSpreadDrop();
    this.grenades.step(Math.min(delta, 50));

    const input = this.controls.sample(this.soldier.rolling);
    const pointer = this.controls.pointer;
    const step = Math.min(delta, 50);
    this.aim.step(step);
    if (this.soldier.dying) {
      this.gun.quiet();
      this.soldier.advanceDeath(step);
    } else {
      if (pointer) this.aim.aimAt(pointer.x, pointer.y, aimBounds(this.view));
      if (input.grenadePressed) this.throwGrenade();
      if (this.soldier.tryRoll(input)) this.gun.interrupt(input.firing);
      if (this.soldier.rolling) this.soldier.advanceRoll(step);
      else
        this.soldier.step(
          step,
          input,
          input.firing && this.gun.acceptsTrigger(),
          this.aim.x,
          this.aim.y,
        );
    }

    this.hostiles.step(
      step,
      this.soldier.column(),
      this.view,
      this.wall,
      this.soldier.body().x,
    );
    if (this.cleared) {
      this.gun.quiet();
      this.stepClear(step);
      this.drawBattle();
      return;
    }
    const weaponSpent =
      !this.soldier.dying &&
      this.gun.step(step, {
        rolling: this.soldier.rolling,
        triggerDown: input.firing,
        aimX: this.aim.x,
        aimY: this.aim.y,
        muzzlePoint: () => this.soldier.barrelPoint(),
        gripPoint: () => this.soldier.gripPoint(),
        bodyCovers: (x, y) => this.soldier.covers(x, y),
        onShot: (from, at, mark) => {
          this.aim.flash();
          this.resolvePlayerShot(from, at, mark);
        },
      });
    if (weaponSpent) this.restoreRifle();
    if (this.cleared) {
      this.gun.quiet();
      this.stepClear(step);
      this.drawBattle();
      return;
    }
    const blocks = this.flightBlocks();
    for (const shot of this.hostiles.arrive(
      step,
      this.view,
      this.wall,
      blocks,
    )) {
      if (this.down || this.handoff) break;
      if (shot.fence !== null) {
        this.stopOnFence(shot.fence, shot.x, shot.y);
        continue;
      }
      this.resolveIncoming(shot.column, shot.x, shot.y);
    }
    this.soldier.setAlpha(this.soldier.dying ? 1 : this.hud.stepHurt(step));
    this.sparks.step(step);
    this.debris.step(step);
    this.props.step(step);
    this.shorts.step(step);
    this.bags.step(step);
    this.rails.step(step);
    this.barrels.step(step);
    this.trees.step(step);
    this.pickets.step(step);
    this.houses.step(step);
    this.kilns.step(step);
    this.rocks.step(step);
    this.stairs.step(step);
    this.arches.step(step);
    this.drops.step(this.view, this.soldier.body());
    this.stepVictoryWait(step);
    this.drawBattle();
    this.settleDeath();
  }

  /**
   * Смена картинки из рамки. Счёт, жизни и гранаты остаются, ствол сгорает
   * вместе со сценой.
   */
  private jumpPicture(index: number): void {
    if (
      index === this.march.picture ||
      this.handoff ||
      this.cleared ||
      this.clearWait > 0 ||
      this.down ||
      this.choosing ||
      this.helpOpen
    ) {
      return;
    }
    const level = route[this.march.level];
    if (!level || index < 0 || index >= level.pictures.length) return;
    this.handoff = {
      ...this.march,
      picture: index,
      lives: this.hud.livesLeft,
      score: this.hud.points,
      grenades: this.grenades.count(),
    };
    this.gun.quiet();
  }

  private onRightClick(): void {
    if (
      !this.view ||
      this.paused ||
      this.helpOpen ||
      this.choosing ||
      this.cleared ||
      this.down
    )
      return;
    const pointer = this.controls.pointer;
    if (!pointer) return;
    this.aim.aimAt(pointer.x, pointer.y, aimBounds(this.view));
    this.throwGrenade();
  }

  private layout(): void {
    const width = Math.floor(this.scale.gameSize.width);
    const height = Math.floor(this.scale.gameSize.height);
    this.cameras.resize(width, height);
    this.view = frameLayout(width, height);
    this.stage.paint(this.view, this.picture.ground ?? null);
    this.soldier.bind(this.view, this.wall);
    this.grenades.bind(this.view);
    this.houses.place(this.view);
    this.kilns.place(this.view);
    this.rocks.place(this.view);
    this.stairs.place(this.view);
    this.arches.place(this.view);
    this.hostiles.bind(this.view);
    this.props.bind(this.view);
    this.shorts.bind(this.view);
    this.bags.bind(this.view);
    this.rails.bind(this.view);
    this.barrels.bind(this.view);
    this.trees.bind(this.view);
    this.pickets.bind(this.view);
    this.fences.sync(this.view, this.wall);
    this.placeSoldier();
    this.controls.setFrame(
      width,
      height,
      aimBounds(this.view),
      this.view.hud.y,
    );
    const pointer = this.controls.pointer;
    if (pointer) {
      this.aim.aimAt(pointer.x, pointer.y, aimBounds(this.view));
    } else {
      const field = this.view.field;
      this.aim.aimAt(
        field.x + field.width / 2,
        field.y + field.height / 2,
        aimBounds(this.view),
      );
    }
    this.hud.draw(this.view, width, height);
    this.victoryText.setPosition(width / 2, this.view.hud.y / 2);
    this.victoryText.setFontSize(
      `${Math.max(48, Math.round(this.view.hud.y * 0.12))}px`,
    );
    this.drawBattle();
  }

  private placeSoldier(): void {
    this.soldier.place();
  }

  /**
   * Разрыв снимает переднюю стену, если кладка входит в круг. Пустое место
   * рядом стену не берёт.
   */
  private blastFrontWall(x: number, y: number): void {
    const doomed = new Set(this.fences.blastColumns(x, y, grenade.blastRadius));
    const sheet = this.fences.columns();
    for (let column = 0; column < this.wall.count(); column += 1) {
      if (sheet.has(column)) continue;
      const face = this.wall.stoneRect(this.view, column);
      if (!face || !circleHitsRect(x, y, grenade.blastRadius, face)) continue;
      doomed.add(column);
    }
    const geom = this.wall.geom(this.view);
    const mid = geom.top + geom.height / 2;
    for (const column of doomed) {
      this.breakCover(column, this.wall.columnCenter(this.view, column), mid);
    }
  }

  private throwGrenade(): void {
    this.grenades.throw({
      paused: this.paused || this.helpOpen,
      rolling: this.soldier.rolling,
      from: this.soldier.muzzlePoint(),
      aimX: this.aim.x,
      aimY: this.aim.y,
    });
    this.hud.setGrenades(this.grenades.count());
  }

  /**
   * Прямоугольник креста бьёт всех, кто в него попал. Узкий выстрел, поймавший
   * гранату
   * на луче, до поля не доходит. Широкий снимает гранаты в кресте и всё равно
   * бьёт.
   */
  private resolvePlayerShot(
    from: { x: number; y: number },
    at: { x: number; y: number },
    shot: ShotMark,
  ): void {
    if (this.cleared || !this.view) return;
    const box = hitBox(at.x, at.y, shot.reach, shot.reachY);
    const along = this.grenades.intercept(from.x, from.y, at.x, at.y);
    const inCross = this.grenades.sweep(box);
    if (shot.reach <= weapons.rifle.reach && (along || inCross)) return;
    const covers = this.covers();
    this.hostiles.hit(box, shot.damage, covers);
    this.props.hit(box, shot.damage);
    this.shorts.hit(box, shot.damage);
    this.bags.hit(box, shot.damage);
    this.rails.hit(box, shot.damage);
    this.barrels.hit(box, shot.damage);
    this.trees.hit(box, shot.damage);
    this.pickets.hit(box, shot.damage);
    this.houses.hit(box, shot.damage);
    this.kilns.hit(box, shot.damage);
    this.rocks.hit(box, shot.damage);
    this.stairs.hit(box, shot.damage);
    this.arches.hit(box, shot.damage);
    this.chipCover(box, shot.damage, at);
  }

  /** Каждая секция стены, чья кладка входит в крест, теряет удар ствола. */
  private chipCover(
    box: HitBox,
    amount: number,
    at: { x: number; y: number },
  ): void {
    const hit = new Set<number>();
    for (const column of this.fences.hitColumns(box)) hit.add(column);
    const sheet = this.fences.columns();
    for (const column of this.wall.hitColumns(this.view, box)) {
      if (!sheet.has(column)) hit.add(column);
    }
    for (const column of hit) {
      this.strikeCover(column, at.x, at.y, amount);
    }
  }

  /** Лист сыплет свою крошку. Голая стена оставляет крест. */
  private strikeCover(
    column: number,
    x: number,
    y: number,
    amount: number,
  ): void {
    const sheet = this.fences.columns().has(column);
    const flashX = this.wall.columnCenter(this.view, column);
    const verdict = this.wall.chip(
      column,
      flashX,
      y,
      this.sparks,
      amount,
      !sheet,
    );
    if (sheet && verdict !== 'miss')
      this.fences.spray(column, x, y, verdict === 'down');
  }

  /** Граната снимает секцию. У листа вместо вспышки — осколки по лицу. */
  private breakCover(column: number, x: number, y: number): void {
    const sheet = this.fences.columns().has(column);
    const fell = this.wall.ruin(column, x, y, this.sparks, !sheet);
    if (sheet && fell) this.fences.spray(column, x, y, true);
  }

  /**
   * Кладка передней стены. Лист — по чернилам, голая секция — по лицу колонки.
   */
  private flightBlocks(): FlightBlock[] {
    const blocks = this.fences.blocks();
    const sheet = this.fences.columns();
    for (let column = 0; column < this.wall.count(); column += 1) {
      if (sheet.has(column)) continue;
      const face = this.wall.stoneRect(this.view, column);
      if (!face) continue;
      blocks.push({
        column,
        left: face.left,
        right: face.right,
        top: face.top,
        bottom: face.bottom,
      });
    }
    return blocks;
  }

  /**
   * Пуля упёрлась в секцию по пути. Целая кладка колется, ролик только гасит
   * полёт.
   */
  private stopOnFence(column: number, x: number, y: number): void {
    const standing = this.wall.up(column);
    this.strikeCover(column, x, y, 1);
    if (!standing) this.sparks.add(x, y, 120, 'puff');
  }

  private resolveIncoming(column: number, atX: number, atY: number): void {
    const section = this.fences.sectionAt(atX);
    const cover = section !== null && this.wall.up(section);
    const bare =
      !this.fences.columns().has(column) &&
      this.wall.covers(this.view, column, atX);
    const wallUp = cover || bare;
    const body = this.soldier.hurtBox();
    const reached =
      atX >= body.left &&
      atX <= body.right &&
      atY >= body.top &&
      atY <= body.bottom;
    const verdict = resolveColumnHit({
      wallUp,
      reached,
      invulnerable: this.soldier.rolling || this.soldier.dying || this.hud.hurt,
    });
    const point = cover
      ? { x: atX, y: this.wall.geom(this.view).top }
      : { x: atX, y: atY };
    if (verdict === 'wall') {
      this.strikeCover(section ?? column, point.x, point.y, 1);
      return;
    }
    this.sparks.add(point.x, point.y, 120, 'puff');
    if (verdict === 'hurt' && this.enemyStrike > 0)
      this.onLifeLost(this.enemyStrike);
  }

  /**
   * Попадание снимает сердца. Пока число больше нуля, солдат стоит и мигает.
   * Нуль — падение, затем «ДАЛЬШЕ». Волна остаётся до надписи.
   */
  private onLifeLost(lives: number): void {
    if (this.down || this.handoff || this.clearWait > 0 || this.soldier.dying)
      return;
    const spent = this.hud.hurtSoldier(lives, true);
    this.march.lives = this.hud.livesLeft;
    this.march.score = this.hud.points;
    this.march.grenades = this.grenades.count();
    if (!spent) return;
    this.gun.quiet();
    this.gun.interrupt(true);
    this.deathSpent = true;
    if (this.soldier.fall(this.soldier.lookDir())) return;
    this.openDeathScreen();
  }

  /** Труп полежал на нуле сердец. Надпись, тело остаётся. */
  private settleDeath(): void {
    if (!this.soldier.deathSettled || this.down) return;
    if (!this.deathSpent) {
      this.soldier.rise();
      this.hud.startBlink();
      return;
    }
    this.openDeathScreen();
  }

  private openDeathScreen(): void {
    this.gun.quiet();
    if (this.march.continues > 0) {
      this.down = 'continue';
      this.hud.setHold('continue', this.march.continues);
    } else {
      this.down = 'over';
      this.hud.setHold('over');
    }
    this.holdMotion(true);
  }

  /**
   * «Новая игра» на паузе открывает выбор сложности. Esc возвращает к паузе.
   */
  private startOver(): void {
    if (!this.paused || this.handoff || this.choosing) return;
    this.choosing = 'restart';
    this.hud.setHold('difficulty');
    this.gun.quiet();
  }

  /**
   * Выбор на старте или из «Новой игры». Заход начинается с первой картинки.
   */
  private pickDifficulty(id: string): void {
    if (!this.choosing || this.handoff || !difficultyById(id)) return;
    this.handoff = openMarch(id);
    this.gun.quiet();
  }

  /**
   * «ДАЛЬШЕ» на нуле жизней. Счёт, гранаты и жизни со старта, картинка первая в
   * уровне.
   */
  private acceptRestart(): void {
    this.handoff = restartLevel(this.march);
    this.gun.quiet();
  }

  /** Кадр замер. Через три секунды следующая картинка или лишняя жизнь. */
  private stepClear(delta: number): void {
    if (this.settled) return;
    this.clearHold += delta;
    if (this.clearHold < hud.victoryMs) return;
    this.march.lives = this.hud.livesLeft;
    this.march.score = this.hud.points;
    this.march.grenades = this.grenades.count();
    const next = afterPicture(this.march);
    this.march = next.march;
    if (next.done) {
      this.settled = true;
      this.hud.carry(this.march.score, this.march.lives);
      return;
    }
    this.handoff = this.march;
  }

  private onKill(points: number, rx: number, ry: number): void {
    this.hud.addScore(points);
    this.spill(rx, ry);
    if (this.cleared) return;
    if (this.hud.eat()) this.armVictory();
  }

  /**
   * Доля этого убийства. Пустая ничего не роняет. Несколько падают рядом, не в
   * одну точку.
   */
  private spill(rx: number, ry: number): void {
    const kinds = this.hostiles.takeKillDrops();
    const step = 0.1;
    kinds.forEach((kind, index) => {
      const shift = (index - (kinds.length - 1) / 2) * step;
      this.drops.spawn(kind, Math.min(0.94, Math.max(0.06, rx + shift)), ry);
    });
  }

  /** Грузовик уехал или кузов не высадился. Очков нет. */
  private onGone(count: number): void {
    if (this.cleared) return;
    if (this.hud.release(count)) this.armVictory();
  }

  /** Полоска пуста. Секунда на вспышку и щепу, потом кадр замирает. */
  private armVictory(): void {
    if (this.cleared || this.clearWait > 0) return;
    this.clearWait = hud.victoryStunMs;
  }

  private stepVictoryWait(delta: number): void {
    if (this.clearWait <= 0) return;
    this.clearWait -= delta;
    if (this.clearWait > 0) return;
    this.clearWait = 0;
    this.finish();
  }

  /** Полигон: широкий ствол падает у прицела. */
  private spawnRangeSpreadDrop(): void {
    if (
      !this.rangeSpreadKey ||
      !Phaser.Input.Keyboard.JustDown(this.rangeSpreadKey)
    )
      return;
    const field = this.view.field;
    const rx = Phaser.Math.Clamp(
      (this.aim.x - field.x) / field.width,
      0.06,
      0.94,
    );
    const ry = Phaser.Math.Clamp(
      (this.aim.y - field.y) / field.height,
      0.12,
      0.75,
    );
    this.drops.spawn('spread', rx, ry);
  }

  private takeDrop(kind: DropKind): void {
    if (kind === 'grenades') {
      this.grenades.add(pickup.grenades);
      this.hud.setGrenades(this.grenades.count());
      return;
    }
    if (kind === 'star') {
      this.hud.addScore(star.score);
      return;
    }
    if (kind === 'bonus') {
      this.hud.addScore(bonus.score);
      return;
    }
    if (kind === 'medal') {
      this.hud.addScore(medal.score);
      return;
    }
    if (kind === 'ton') {
      this.hud.addScore(ton.score);
      return;
    }
    if (kind === 'fivek') {
      this.hud.addScore(fivek.score);
      return;
    }
    if (kind === 'tenk') {
      this.hud.addScore(tenk.score);
      return;
    }
    this.gun.equip(kind);
    this.aim.setWeapon(kind);
    this.hud.setWeapon(kind);
  }

  /**
   * Десять секунд вышли или сцена кончилась: крест и значок снова от автомата.
   */
  private restoreRifle(): void {
    this.aim.setWeapon('rifle');
    this.hud.setWeapon('rifle');
  }

  /**
   * Что закрывает дальнюю пехоту. За этим она не получает урон и не рисуется
   * поверх. Сломанное дерево тоже.
   */
  private covers(): Cover[] {
    return [
      ...this.houses.shields(),
      ...this.trees.shields(),
      ...this.barrels.shields(),
      ...this.rocks.shields(),
      ...this.stairs.shields(),
      ...this.arches.shields(),
      ...this.kilns.shields(),
      ...this.props.shields(),
      ...this.shorts.shields(),
      ...this.bags.shields(),
      ...this.rails.shields(),
      ...this.pickets.shields(),
    ];
  }

  private finish(): void {
    if (this.cleared) return;
    this.cleared = true;
    this.hostiles.freeze();
    this.gun.burn();
    this.restoreRifle();
    this.drops.freeze();
    this.holdMotion(true);
    this.victoryText.setVisible(true);
  }

  private drawBattle(): void {
    if (!this.view) return;
    const gfx = this.battleGfx;
    gfx.clear();
    this.props.draw();
    this.hostiles.draw(this.covers());
    this.fences.sync(this.view, this.wall);
    this.wall.draw(gfx, this.view, this.fences.columns());
    this.drops.draw(this.view);
    this.soldier.draw();
    const blocks = this.flightBlocks();
    this.hostiles.drawBullets(gfx, this.view, this.wall, blocks);
    this.grenades.draw(gfx);
    this.sparks.draw(gfx);
    this.debris.draw();
    this.rails.draw();
    this.barrels.draw();
    this.trees.draw();
    this.pickets.draw();
    this.houses.draw();
    this.kilns.draw();
    this.stairs.draw();
    this.arches.draw();
  }

  /** Палец: бой, пауза, смерть. На первом выборе сложности слоя нет. */
  private touchChrome(): TouchChrome {
    if (this.cleared || this.choosing === 'start') return 'off';
    if (this.down) return 'down';
    if (this.choosing === 'restart' || this.paused) return 'pause';
    return 'play';
  }

  private setPaused(paused: boolean): void {
    this.paused = paused;
    this.hud.setHold(paused ? 'pause' : null);
    if (paused) this.holdMotion(true);
    else if (!this.cleared) this.holdMotion(false);
  }

  /**
   * Твины сцены, общий менеджер анимаций и очаги.
   * Свой update их не глушит, поэтому пауза держит их здесь.
   */
  private holdMotion(frozen: boolean): void {
    if (frozen) {
      this.tweens.pauseAll();
      this.anims.pauseAll();
      this.eachEmitter((emitter) => emitter.pause());
      return;
    }
    this.tweens.resumeAll();
    this.anims.resumeAll();
    this.eachEmitter((emitter) => emitter.resume());
  }

  private eachEmitter(
    visit: (emitter: Phaser.GameObjects.Particles.ParticleEmitter) => void,
  ): void {
    for (const child of this.children.list) {
      if (child instanceof Phaser.GameObjects.Particles.ParticleEmitter) {
        visit(child);
      }
    }
  }

  private bindWindow(): void {
    this.game.events.on(Phaser.Core.Events.BLUR, this.pauseOnBlur, this);
    this.game.events.on(Phaser.Core.Events.HIDDEN, this.pauseOnBlur, this);
    window.addEventListener('pagehide', this.hidePage);
    window.addEventListener('beforeunload', this.hidePage);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.dropWindow, this);
    this.windowBound = true;
    if (document.hidden || !document.hasFocus()) this.pauseOnBlur();
  }

  private dropWindow(): void {
    this.seated = false;
    this.windowBound = false;
    window.removeEventListener('pagehide', this.hidePage);
    window.removeEventListener('beforeunload', this.hidePage);
    this.game.events.off(Phaser.Core.Events.BLUR, this.pauseOnBlur, this);
    this.game.events.off(Phaser.Core.Events.HIDDEN, this.pauseOnBlur, this);
    this.scale.off(Phaser.Scale.Events.RESIZE, this.layout, this);
  }

  /**
   * Окно потеряло фокус или вкладка ушла в фон. Та же пауза, что и Esc.
   * Возврат фокуса её не снимает. Смерть и выбор сложности уже держат свой
   * экран.
   */
  private pauseOnBlur(): void {
    if (
      !this.windowBound ||
      this.paused ||
      this.choosing ||
      this.down ||
      this.handoff
    )
      return;
    this.input.keyboard?.resetKeys();
    this.gun.interrupt(true);
    this.gun.quiet();
    this.setPaused(true);
  }

  /**
   * Запись вкладки на объекты, которые сцена уже собрала. Раскладка потом их
   * рисует.
   */
  private applyKept(kept: Keep): void {
    this.hud.recall(kept.slain, kept.quota, kept.hurt);
    if (!this.resumeClear && !this.down) {
      this.gun.recall(kept.weapon, kept.holdLeft);
      this.aim.setWeapon(kept.weapon);
      this.hud.setWeapon(kept.weapon);
    }
    this.soldier.standShare(kept.ratio, kept.kneel && !this.down);
    if (this.down) this.soldier.lie(kept.angle);
    this.wall.recall(kept.wall);
    this.fences.recall(this.wall);
    this.houses.recall(kept.houses);
    this.kilns.recall(kept.kilns);
    this.rocks.recall(kept.rocks);
    this.stairs.recall(kept.stairs ?? []);
    this.arches.recall(kept.arches ?? []);
    this.trees.recall(kept.trees);
    this.barrels.recall(kept.barrels);
    this.props.recall(kept.props);
    this.shorts.recall(kept.shorts);
    this.bags.recall(kept.bags);
    this.rails.recall(kept.rails);
    this.pickets.recall(kept.pickets);
    this.bag.recall(kept.bag);
    this.hostiles.recall({
      enemyBag: kept.enemyBag,
      infantry: kept.infantry,
      enemies: kept.enemies,
      slain: kept.slain,
    });
    this.drops.recall(kept.drops);
  }

  /**
   * Пауза, смерть, победа и помощь — после раскладки, когда рамка уже знает
   * размер.
   */
  private openHold(): void {
    if (this.choosing) {
      this.hud.setHold('difficulty');
      this.holdMotion(true);
    } else if (this.down) {
      this.hud.setHold(this.down, this.march.continues);
      this.holdMotion(true);
    } else if (this.resumeClear) {
      this.finish();
      if (this.paused) this.setPaused(true);
    } else if (this.paused) {
      this.setPaused(true);
    }
    if (this.wantHelp) this.setHelp(true);
  }

  private keepStep(delta: number): void {
    if (!this.seated || this.handoff) return;
    this.keepTimer += delta;
    if (this.keepTimer < 400) return;
    this.keepTimer = 0;
    this.writeKeep();
  }

  /** Снимок боя. Обновление страницы читает его, пока вкладка не закрыта. */
  private writeKeep(): void {
    if (!this.seated || this.handoff) return;
    const pose = this.soldier.note();
    const gun = this.gun.note();
    const bar = this.hud.note();
    storeKeep({
      v: 1,
      fresh: false,
      march: {
        ...this.march,
        lives: this.hud.livesLeft,
        score: this.hud.points,
        grenades: this.grenades.count() + this.grenades.flying(),
      },
      paused: this.paused,
      help: this.helpOpen,
      choosing: this.choosing,
      down: this.down,
      cleared: this.cleared,
      settled: this.settled,
      clearWait: Math.max(0, this.clearWait),
      clearHold: Math.max(0, this.clearHold),
      angle: pose.angle,
      hurt: bar.hurt,
      slain: bar.slain,
      quota: bar.quota,
      weapon: gun.weapon,
      holdLeft: gun.holdLeft,
      ratio: pose.ratio,
      kneel: pose.kneel,
      wall: this.wall.note(),
      houses: this.houses.note(),
      kilns: this.kilns.note(),
      rocks: this.rocks.note(),
      stairs: this.stairs.note(),
      arches: this.arches.note(),
      trees: this.trees.note(),
      barrels: this.barrels.note(),
      props: this.props.note(),
      shorts: this.shorts.note(),
      bags: this.bags.note(),
      rails: this.rails.note(),
      pickets: this.pickets.note(),
      drops: this.drops.note(),
      bag: this.bag.note(),
      ...this.hostiles.note(),
    });
  }

  /** Список клавиш или жестов. Поверх паузы бой так и остаётся на паузе. */
  private setHelp(open: boolean): void {
    if (open === this.helpOpen) return;
    this.helpOpen = open;
    this.hud.setHelp(open, this.controls.fingerHints());
    if (open) {
      this.holdMotion(true);
      return;
    }
    if (!this.paused && !this.choosing && !this.down) this.holdMotion(false);
  }
}

function fenceKinds(marks: readonly FenceMark[]): FenceKind[] {
  return [...new Set(marks.map((mark) => mark.kind))];
}

/**
 * scene.restart приносит заход. Первый запуск страницы — нет, его читает
 * вкладка.
 */
function isMarch(data: unknown): boolean {
  if (!data || typeof data !== 'object') return false;
  const row = data as Partial<March>;
  return typeof row.level === 'number' && typeof row.picture === 'number';
}

/**
 * Нуль жизней посреди падения ещё без надписи. После обновления сразу «ДАЛЬШЕ».
 */
function deadHold(kept: Keep | null): 'continue' | 'over' | null {
  if (!kept) return null;
  if (kept.down) return kept.down;
  if (kept.cleared || kept.choosing !== null || kept.march.lives > 0)
    return null;
  return kept.march.continues > 0 ? 'continue' : 'over';
}
