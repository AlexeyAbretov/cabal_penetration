import Phaser from 'phaser';
import { palette } from '../../palette';
import { readNum, readRecord, type HpPhase } from '../../fieldSnapshot';
import { woundStage } from '../woundStage';
import { easeIn } from './mask';

export type FacadePhase = 'up' | 'collapse' | 'scrap' | 'down';

type Noted = { hp: number; phase: string };

type Recalled = {
  phase: FacadePhase;
  hp: number;
  maxHp: number;
  stage: number;
};

type Flashed = {
  flash: number;
  phase: string;
  image: { setTint(tint: number): void; clearTint(): void };
};

type Wounded = {
  phase: string;
  hp: number;
  flash: number;
  maxHp: number;
  stage: number;
};

type Swaying = {
  clock: number;
  collapse: number;
  dust: number;
  w: number;
  phase: FacadePhase;
  image: {
    x: number;
    y: number;
    clearTint(): void;
    setVisible(value: boolean): void;
  };
};

type Standing = {
  phase: FacadePhase;
  root: Phaser.GameObjects.Container;
};

/** Снимок живых, лома и уже ушедших под экран. */
export function notePhases(units: readonly Noted[]): HpPhase[] {
  return units.map((unit) => ({
    hp: unit.hp,
    phase:
      unit.phase === 'down' ? 'down' : unit.phase === 'up' ? 'up' : 'scrap',
  }));
}

/** Восстановить фазу и hp. Обрушение в снимке уже лом. */
export function recallPhases(
  units: readonly Recalled[],
  data: unknown,
  blasts: number,
): void {
  if (!Array.isArray(data)) {
    return;
  }
  data.forEach((item, index) => {
    const unit = units[index];
    const row = readRecord(item);
    if (!unit || !row) {
      return;
    }
    const phase = row.phase;
    if (phase === 'down') {
      unit.phase = 'down';
      unit.hp = 0;
      return;
    }
    if (phase === 'scrap') {
      unit.phase = 'scrap';
      unit.hp = 0;
      unit.stage = blasts - 1;
      return;
    }
    if (phase !== 'up') {
      return;
    }
    const hp = readNum(row.hp);
    if (hp === null) {
      return;
    }
    unit.phase = 'up';
    unit.hp = Math.min(unit.maxHp, Math.max(0, hp));
    unit.stage = woundStage(unit.hp, unit.maxHp, blasts);
  });
}

/** Вспышка попадания и тинт, пока фаза ещё рисует стену. */
export function tickFlash(unit: Flashed, delta: number): void {
  unit.flash = Math.max(0, unit.flash - delta);
  if (unit.phase !== 'up' && unit.phase !== 'collapse') {
    return;
  }
  if (unit.flash > 0) {
    unit.image.setTint(palette.ink);
  } else {
    unit.image.clearTint();
  }
}

/**
 * Минус hp, вспышка 80 мс, стадия. Ноль hp отдаёт обрушение.
 * Брызги рисует вызывающий.
 */
export function applyWound(
  unit: Wounded,
  amount: number,
  blasts: number,
  spray: (killing: boolean) => void,
  collapse: () => void,
  restage: () => void,
): void {
  if (unit.phase !== 'up' || amount <= 0) {
    return;
  }
  unit.hp -= amount;
  unit.flash = 80;
  const killing = unit.hp <= 0;
  spray(killing);
  if (killing) {
    collapse();
    return;
  }
  const stage = woundStage(unit.hp, unit.maxHp, blasts);
  if (stage === unit.stage) {
    return;
  }
  unit.stage = stage;
  restage();
}

/**
 * Часы, покачивание, оседание, пыль раз в 100 мс.
 * На полном обрушении стена гаснет, лом дорисовывает вызывающий.
 */
export function advanceCollapse(
  unit: Swaying,
  delta: number,
  collapseMs: number,
  wobbleAmp: number,
  sink: () => void,
  dust: () => void,
  finish: () => void,
): void {
  unit.clock += delta;
  unit.collapse += delta / collapseMs;
  unit.dust += delta;
  const t = Math.min(1, unit.collapse);
  const amp = Math.max(1, Math.round(unit.w * wobbleAmp));
  const fade = 1 - easeIn(t);
  unit.image.x = Math.round(Math.sin(unit.clock * 0.046) * amp * fade);
  unit.image.y = Math.round(
    Math.sin(unit.clock * 0.037) * Math.max(1, amp * 0.5) * fade,
  );
  sink();
  while (unit.dust >= 100) {
    unit.dust -= 100;
    dust();
  }
  if (unit.collapse < 1) {
    return;
  }
  unit.phase = 'scrap';
  unit.image.clearTint();
  unit.image.setVisible(false);
  unit.image.x = 0;
  unit.image.y = 0;
  finish();
}

/** Живые уходят под экран. Лом и обрушение не трогаем. */
export function fallStanding(
  units: readonly Standing[],
  sink: (index: number, root: Phaser.GameObjects.Container) => void,
): void {
  units.forEach((unit, index) => {
    if (unit.phase !== 'up') {
      return;
    }
    unit.phase = 'down';
    sink(index, unit.root);
  });
}

/** Дома и печи падают одинаково: вниз, с наклоном, с задержкой по индексу. */
export function tweenFacadeFall(
  scene: Phaser.Scene,
  index: number,
  root: Phaser.GameObjects.Container,
): void {
  scene.tweens.add({
    targets: root,
    y: root.y + 180,
    angle: index % 2 === 0 ? 10 : -8,
    duration: 680,
    delay: index * 100,
    ease: 'Quad.easeIn',
  });
}
