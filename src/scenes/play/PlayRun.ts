import Phaser from 'phaser';
import { marchFrom, type March } from '../../campaign/march';
import type { Picture } from '../../campaign/picture';
import type { Keep } from '../../keep';
import type { FrameLayout } from '../../layout';
import type { FieldBreakable, FieldKeepSlot } from '../../breakable';
import { Debris } from '../../gfx/debris';
import { Controls } from '../../gfx/input';
import { DropBag, Drops } from '../../gfx/drops';
import { Hostiles } from '../../gfx/hostiles';
import { Fences } from '../../gfx/fences';
import { Grenades } from '../../gfx/grenades';
import { WeaponFactory } from '../../guns';
import { FieldFacades } from '../../gfx/fieldFacades';
import { Hud } from '../../gfx/hud';
import { Props } from '../../gfx/props';
import { Rocks } from '../../gfx/rocks';
import { Ruins } from '../../gfx/ruins';
import { TownSigns } from '../../gfx/townSigns';
import { Sandbags } from '../../gfx/sandbag';
import { ShortFences } from '../../gfx/shortFence';
import { Rails } from '../../gfx/rails';
import { Pickets } from '../../gfx/pickets';
import { Stakes } from '../../gfx/stakes';
import { BarrelFactory } from '../../barrels';
import { Containers } from '../../containers';
import { Cranes } from '../../cranes';
import { DockHangars } from '../../dockHangars';
import { Boats } from '../../boats';
import { Trees } from '../../gfx/trees';
import { Jets } from '../../gfx/jets';
import { SheetMetals } from '../../gfx/sheetMetals';
import { Aim } from '../../gfx/aim';
import { Soldier } from '../../gfx/soldier';
import { Sparks } from '../../gfx/sparks';
import { Stage } from '../../gfx/stage';
import { bootstrapPlayInit } from './initState';
import { mountPlayWorld } from './mountWorld';
import { stepPlayFrame } from './stepFrame';
import { layoutPlayRun } from './playFrame';
import { onPopLevelSearch } from './playRange';
import { dropPlayWindow, onHidePage, pauseOnHidden } from './playWindow';

/**
 * Состояние кадра боя. Логика — в модулях play/*.ts.
 * Обновление страницы возвращает этот бой из вкладки.
 */
export class PlayRun {
  view!: FrameLayout;
  stage!: Stage;
  controls!: Controls;
  hud!: Hud;
  soldier!: Soldier;
  aim!: Aim;
  guns!: WeaponFactory;
  grenades!: Grenades;
  hostiles!: Hostiles;
  props!: Props;
  drops!: Drops;
  fieldFacades!: FieldFacades;
  rocks!: Rocks;
  ruins!: Ruins;
  townSigns!: TownSigns;
  fences!: Fences;
  shorts!: ShortFences;
  bags!: Sandbags;
  rails!: Rails;
  pickets!: Pickets;
  stakes!: Stakes;
  barrels!: BarrelFactory;
  containers!: Containers;
  cranes!: Cranes;
  dockHangars!: DockHangars;
  boats!: Boats;
  trees!: Trees;
  jets!: Jets;
  sheetMetal!: SheetMetals;
  fieldForStep!: FieldBreakable[];
  fieldForShots!: FieldBreakable[];
  fieldForCover!: FieldBreakable[];
  fieldForLayout!: FieldBreakable[];
  fieldForDraw!: FieldBreakable[];
  fieldKeepSlots!: FieldKeepSlot[];
  sparks!: Sparks;
  debris!: Debris;
  battleGfx!: Phaser.GameObjects.Graphics;
  fxGfx!: Phaser.GameObjects.Graphics;
  paused = false;
  windowBound = false;
  helpOpen = false;
  rangeOpen = false;
  choosing: 'restart' | null = null;
  enemyStrike = 1;
  cleared = false;
  clearWait = 0;
  /** Полигон, N. Гибель рисуется, очки и полоска с неё не идут. */
  quietKills = false;
  clearHold = 0;
  victoryText!: Phaser.GameObjects.Text;
  down: 'continue' | 'over' | null = null;
  deathSpent = false;
  handoff: March | null = null;
  settled = false;
  /** Последний уровень маршрута пройден. На кадре «ВЫ ПРОШЛИ ИГРУ». */
  beaten = false;
  march: March = marchFrom(undefined);
  rangeShotgunKey?: Phaser.Input.Keyboard.Key;
  rangeMachinegunKey?: Phaser.Input.Keyboard.Key;
  rangeBossKey?: Phaser.Input.Keyboard.Key;
  rangeWinKey?: Phaser.Input.Keyboard.Key;
  picture!: Picture;
  bag!: DropBag;
  kept: Keep | null = null;
  resumeClear = false;
  wantHelp = false;
  seated = false;
  keepTimer = 0;
  startBoss = false;
  levelSearch = '';

  readonly onHidePage = (): void => {
    onHidePage(this);
  };

  readonly onPopLevelSearch = (): void => {
    onPopLevelSearch(this);
  };

  readonly pauseOnHidden = (): void => {
    pauseOnHidden(this);
  };

  readonly dropWindow = (): void => {
    dropPlayWindow(this);
  };

  readonly layout = (): void => {
    layoutPlayRun(this);
  };

  constructor(readonly scene: Phaser.Scene) {}

  init(data?: object): void {
    Object.assign(this, bootstrapPlayInit(data));
  }

  create(): void {
    mountPlayWorld(this);
  }

  update(_time: number, delta: number): void {
    stepPlayFrame(this, delta);
  }
}
