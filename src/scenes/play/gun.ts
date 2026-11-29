import Phaser from 'phaser';
import {
  gunFire,
  palette,
  rapidFire,
  shotgunFire,
  weaponHoldMs,
  weapons,
  type WeaponId,
} from '../../constants';

export type ShotMark = {
  damage: number;
  reach: number;
  reachY: number;
};

type ShotFrame = {
  rolling: boolean;
  triggerDown: boolean;
  aimX: number;
  aimY: number;
  muzzlePoint: () => { x: number; y: number };
  gripPoint: () => { x: number; y: number };
  bodyCovers: (x: number, y: number) => boolean;
  onShot: (
    from: { x: number; y: number },
    at: { x: number; y: number },
    mark: ShotMark,
  ) => void;
};

/**
 * Очередь. Кувырок её обрывает. Временный ствол держит десять секунд, автомат —
 * всегда.
 */
export class Gun {
  /** Очередь не переживает кувырок: кнопку надо отпустить и нажать снова. */
  private blockFire = false;
  private fireCooldown = 0;
  private muzzleLife = 0;
  private holdLeft = 0;
  private weapon: WeaponId = 'rifle';
  private readonly gfx: Phaser.GameObjects.Graphics;
  /** Под солдатом и только по прозрачным пикселям кадра. */
  private readonly barrel: Phaser.GameObjects.Graphics;
  private readonly scene: Phaser.Scene;
  /**
   * Крутится, пока зажат спуск. Узел Web Audio, чтобы стык был в том же сэмпле.
   */
  private stream: AudioBufferSourceNode | null = null;
  private streamGain: GainNode | null = null;
  /** Запасной путь, если браузер без Web Audio. */
  private fallback: Phaser.Sound.BaseSound | null = null;
  private fallbackKey: string | null = null;
  private loopKey: string | null = null;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.gfx = scene.add.graphics().setDepth(4.6);
    this.barrel = scene.add.graphics().setDepth(4.4);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.quiet();
      this.fallback?.destroy();
    });
  }

  /**
   * Частый или широкий на десять секунд. Повторный подбор начинает срок заново.
   */
  equip(kind: Exclude<WeaponId, 'rifle'>): void {
    this.weapon = kind;
    this.fireCooldown = 0;
    this.holdLeft = weaponHoldMs;
    if (kind === 'spread') this.hushStream();
    else this.syncLoopKey();
  }

  note(): { weapon: WeaponId; holdLeft: number } {
    return { weapon: this.weapon, holdLeft: Math.max(0, this.holdLeft) };
  }

  /**
   * Тот же ствол и остаток десяти секунд. На границе картинки сцена его не
   * зовёт.
   */
  recall(weapon: WeaponId, holdLeft: number): void {
    if (weapon === 'rifle' || holdLeft <= 0) {
      this.weapon = 'rifle';
      this.holdLeft = 0;
      this.syncLoopKey();
      return;
    }
    this.weapon = weapon;
    this.holdLeft = holdLeft;
    this.syncLoopKey();
  }

  /**
   * Граница сцены. Оба временных ствола сгорают, даже если десять секунд не
   * вышли.
   */
  burn(): void {
    this.weapon = 'rifle';
    this.fireCooldown = 0;
    this.holdLeft = 0;
    this.syncLoopKey();
  }

  /**
   * Сброс очереди в кадр, когда кувырок только начался. Язык гаснет вместе с
   * ней.
   */
  interrupt(triggerHeld: boolean): void {
    this.fireCooldown = 0;
    if (triggerHeld) this.blockFire = true;
  }

  /**
   * Зажатая после кувырка кнопка очередь не продолжает. Вспышка листа ждёт
   * нового нажатия.
   */
  acceptsTrigger(): boolean {
    return !this.blockFire;
  }

  /** true — десять секунд вышли в этом кадре, в руках снова автомат. */
  step(delta: number, frame: ShotFrame): boolean {
    const expired = this.stepHold(delta);
    this.stepFire(delta, frame);
    this.stepMuzzle(delta, frame);
    return expired;
  }

  private stepHold(delta: number): boolean {
    if (this.weapon === 'rifle') return false;
    this.holdLeft -= delta;
    if (this.holdLeft > 0) return false;
    this.weapon = 'rifle';
    this.fireCooldown = 0;
    this.holdLeft = 0;
    this.syncLoopKey();
    return true;
  }

  /** Только петля автомата. Вспышку и язык не трогаем. */
  private hushStream(): void {
    const source = this.stream;
    const gain = this.streamGain;
    this.stream = null;
    this.streamGain = null;
    this.loopKey = null;
    if (source && gain && 'context' in this.scene.sound) {
      const now = this.scene.sound.context.currentTime;
      const release = 0.012;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(0, now + release);
      source.stop(now + release);
    }
    if (this.fallback?.isPlaying) this.fallback.stop();
    this.fallbackKey = null;
  }

  /**
   * Спуск отпущен, кувырок, пауза, смена картинки. Хвост гасится коротко, без
   * щелчка.
   */
  quiet(): void {
    this.hushStream();
    this.muzzleLife = 0;
    this.gfx.clear();
    this.barrel.clear();
  }

  private stepFire(delta: number, frame: ShotFrame): void {
    const down = frame.triggerDown;
    if (frame.rolling) {
      if (down) this.blockFire = true;
      this.quiet();
      return;
    }
    if (this.blockFire) {
      if (!down) {
        this.blockFire = false;
        this.fireCooldown = 0;
      }
      this.quiet();
      return;
    }
    if (!down) {
      this.fireCooldown = 0;
      this.quiet();
      return;
    }

    this.roar();
    this.fireCooldown -= delta;
    if (this.fireCooldown > 0) return;
    this.shoot(frame);
    this.fireCooldown = weapons[this.weapon].intervalMs;
  }

  private fireLoop(): typeof gunFire | typeof rapidFire {
    return this.weapon === 'rapid' ? rapidFire : gunFire;
  }

  /** Смена ствола при зажатом спуске — другая петля. */
  private syncLoopKey(): void {
    if (this.weapon === 'spread') {
      this.hushStream();
      return;
    }
    const key = this.fireLoop().key;
    if (this.loopKey !== null && this.loopKey !== key) this.hushStream();
  }

  /**
   * Петля автомата и частого ствола, пока кнопка зажата. Широкий стреляет
   * отдельными выстрелами.
   */
  private roar(): void {
    if (this.weapon === 'spread') {
      this.hushStream();
      return;
    }
    const loop = this.fireLoop();
    const rate = this.weapon === 'rapid' ? rapidFire.loopRate : 1;
    this.syncLoopKey();
    if (this.stream || this.fallback?.isPlaying) return;
    const cached = this.scene.cache.audio.get(loop.key);
    const sound = this.scene.sound;
    if (cached instanceof AudioBuffer && 'context' in sound) {
      const source = sound.context.createBufferSource();
      source.buffer = cached;
      source.loop = true;
      source.playbackRate.value = rate;
      const gain = sound.context.createGain();
      source.connect(gain);
      gain.connect(sound.destination);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
      };
      source.start();
      this.stream = source;
      this.streamGain = gain;
      this.loopKey = loop.key;
      return;
    }
    if (!this.scene.cache.audio.exists(loop.key)) return;
    if (this.fallback && this.fallbackKey !== loop.key) {
      this.fallback.destroy();
      this.fallback = null;
      this.fallbackKey = null;
    }
    if (!this.fallback) {
      this.fallback = sound.add(loop.key, { loop: true, rate });
      this.fallbackKey = loop.key;
    }
    this.fallback.play();
    this.loopKey = loop.key;
  }

  private shoot(frame: ShotFrame): void {
    const spec = weapons[this.weapon];
    if (
      this.weapon === 'spread' &&
      this.scene.cache.audio.exists(shotgunFire.key)
    ) {
      this.scene.sound.play(shotgunFire.key);
    }
    const muzzle = frame.muzzlePoint();
    frame.onShot(
      muzzle,
      { x: frame.aimX, y: frame.aimY },
      {
        damage: spec.damage,
        reach: spec.reach,
        reachY: spec.reachY,
      },
    );
    this.muzzleLife = weapons[this.weapon].muzzleFlashMs;
  }

  /**
   * Вспышка держится всю очередь. На сам выстрел она чуть длиннее, без паузы
   * между пулями.
   */
  private stepMuzzle(delta: number, frame: ShotFrame): void {
    this.muzzleLife = Math.max(0, this.muzzleLife - delta);
    this.gfx.clear();
    this.barrel.clear();
    if (frame.rolling || !frame.triggerDown || this.blockFire) return;
    const muzzle = frame.muzzlePoint();
    this.drawBarrel(frame.gripPoint(), muzzle, frame.bodyCovers);
    const hot = this.muzzleLife > 0;
    if (this.weapon === 'spread' && !hot) return;
    if (this.weapon === 'spread') {
      this.drawTongue(
        muzzle,
        frame.aimX,
        frame.aimY,
        true,
        spreadFlashAlong,
        spreadFlashAcross,
      );
    } else {
      this.drawTongue(muzzle, frame.aimX, frame.aimY, hot);
    }
  }

  /**
   * Чёрное дуло от тела до белого ядра. По непрозрачным пикселям кадра не
   * кладётся.
   */
  private drawBarrel(
    from: { x: number; y: number },
    to: { x: number; y: number },
    covered: (x: number, y: number) => boolean,
  ): void {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return;
    const steps = Math.max(1, Math.round(dist));
    this.barrel.fillStyle(palette.black, 1);
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const x = Math.round(from.x + dx * t);
      const y = Math.round(from.y + dy * t);
      if (
        covered(x, y) ||
        covered(x + 1, y) ||
        covered(x, y + 1) ||
        covered(x + 1, y + 1)
      )
        continue;
      this.barrel.fillRect(x, y, 2, 2);
    }
  }

  /** Четыре кадра вспышки. Белое ядро у дула, луч смотрит вправо на рисунке. */
  private drawTongue(
    from: { x: number; y: number },
    aimX: number,
    aimY: number,
    hot: boolean,
    along = 1,
    across = 1,
  ): void {
    const dx = aimX - from.x;
    const dy = aimY - from.y;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;
    const px = -uy;
    const py = ux;
    const rate = hot ? 40 : 70;
    const frame =
      flashFrames[Math.floor(this.scene.time.now / rate) % flashFrames.length];
    const gfx = this.gfx;
    const aAlong = Math.max(1, Math.round(along));
    const aAcross = Math.max(1, Math.round(across));
    const upscale = aAlong !== 1 || aAcross !== 1;
    for (const dot of frame.pixels) {
      gfx.fillStyle(dot.color, 1);
      if (!upscale) {
        gfx.fillRect(
          Math.round(from.x + dot.x * ux + dot.y * px),
          Math.round(from.y + dot.x * uy + dot.y * py),
          1,
          1,
        );
        continue;
      }
      for (let j = 0; j < aAcross; j += 1) {
        for (let i = 0; i < aAlong; i += 1) {
          const lx = dot.x * aAlong + i;
          const ly = dot.y * aAcross + j;
          gfx.fillRect(
            Math.round(from.x + lx * ux + ly * px),
            Math.round(from.y + lx * uy + ly * py),
            1,
            1,
          );
        }
      }
    }
  }
}

/** Цвета кадров вспышки, от тёмного к белому. Белое рисуется последним. */
const flashInk: Record<string, number> = {
  D: 0xc9281f,
  R: 0xf2561d,
  O: 0xff8a2a,
  Y: 0xffe26b,
  A: 0xfff3a6,
  W: 0xffffff,
};

const flashOrder = 'DROAYW';

/**
 * Широкий ствол: тот же язык, утолщён цельным блоком, без разъезжающихся рядов.
 */
const spreadFlashAlong = 1;
const spreadFlashAcross = 2;

/** Ядро — левый край белых пикселей. Плюс по x смотрит в выстрел. */
const flashSheets: { anchorX: number; anchorY: number; rows: string[] }[] = [
  {
    anchorX: 2,
    anchorY: 5.5,
    rows: [
      '.........RRR...........',
      '........RYYR...........',
      'RR....RRYYR............',
      'RYRRRRYAAR.............',
      'RAAAAAWWWYRRR..........',
      'RAWWWWWWWWAAYRRRRRRRRRR',
      'RAWWWWWWAAAAYRRRRRRRRRR',
      'RAAAAWWYRRRRR..........',
      'RYRRRYAR...............',
      'RR...RYYR..............',
      '......RRYR.............',
      '........R..............',
    ],
  },
  {
    anchorX: 2,
    anchorY: 6.5,
    rows: [
      '.........R..................',
      '.......RRR..................',
      '......RYYR..................',
      '.R...RYYR...................',
      'RYRRRYAR....................',
      'RAAAAWWYRRRRRRRR............',
      'RAWWWWWWAAAAAAAYRRRRRRRRRRRR',
      'RAWWWWWWWWAAAAAYRRRRRRRRRRRR',
      'RAAAAAWWWYRRRRRR............',
      'RYRRRRYAAR..................',
      'RR....RRYYR.................',
      '........RR..................',
    ],
  },
  {
    anchorX: 2,
    anchorY: 5.5,
    rows: [
      '........RR...............',
      '.......RYR...............',
      '.R...RRYYR...............',
      'RYRRRYAAR................',
      'RAAAAWWWYRRRRRR..........',
      'RAWWWWWWWAAAAAYRRRRRRRRRR',
      'RAWWWWWWWAAAAAYRRRRRRRRRR',
      'RAAAAAWWYRRRRRR..........',
      'RRRRRRYAR................',
      '......RYYR...............',
      '.......RRYR..............',
      '.........R...............',
    ],
  },
  {
    anchorX: 2,
    anchorY: 4.5,
    rows: [
      '........RR............',
      '.R....RRYR............',
      'RYRRRRYAR.............',
      'RAAAAAWWYRRRR.........',
      'RAWWWWWWWAAAYRRRRRRRRR',
      'RAWWWWWWWAAAYRRRRRRRRR',
      'RAAAAWWWYRRRR.........',
      'RYRRRYWAR.............',
      '.R...RYAR.............',
      '......RRYR............',
      '........RR............',
    ],
  },
];

const flashFrames = flashSheets.map((sheet) => {
  const pixels: { x: number; y: number; color: number; rank: number }[] = [];
  sheet.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) {
      const ink = flashInk[row[x]];
      if (ink === undefined) continue;
      pixels.push({
        x: x - sheet.anchorX,
        y: y - sheet.anchorY,
        color: ink,
        rank: flashOrder.indexOf(row[x]),
      });
    }
  });
  pixels.sort((a, b) => a.rank - b.rank);
  return { pixels };
});
