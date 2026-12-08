import Phaser from 'phaser';

/**
 * Браузер глушит Web Audio, когда звук идёт в другой вкладке
 * или в другой программе, и сам его не возвращает.
 * Контекст при этом часто остаётся running.
 * Короткий suspend и сразу resume снова открывают выход.
 * Свой suspend Phaser на blur с этим гоняется и оставляет тишину.
 */

const armed = new WeakSet<AudioContext>();

type WakeSound = Phaser.Sound.WebAudioSoundManager & {
  onGameVisible?: () => void;
  locked: boolean;
};

let revive: (scene: Phaser.Scene) => void = () => {};

export function bindAudioWake(
  game: Phaser.Game,
  onRevive: (scene: Phaser.Scene) => void,
): void {
  revive = onRevive;
  const arm = (): void => {
    const sound = wakeSound(game);
    if (!sound || armed.has(sound.context)) {
      return;
    }
    armed.add(sound.context);
    watch(game, sound);
  };
  arm();
  if (!game.isBooted) {
    game.events.once(Phaser.Core.Events.READY, arm);
  }
}

function wakeSound(game: Phaser.Game): WakeSound | null {
  const sound = game.sound as { context?: unknown };
  if (!(sound.context instanceof AudioContext)) {
    return null;
  }
  return sound as WakeSound;
}

function watch(game: Phaser.Game, sound: WakeSound): void {
  const context = sound.context;
  if (sound.onGameVisible) {
    game.events.off(Phaser.Core.Events.VISIBLE, sound.onGameVisible, sound);
  }
  sound.pauseOnBlur = false;

  let own = false;
  let heard = context.state === 'running';
  let fromOutside = false;
  let away = false;
  let queued = false;
  let lastDone = 0;
  let tail = Promise.resolve();

  const enqueue = (job: () => Promise<void>): void => {
    tail = tail.then(job).catch(() => undefined);
  };

  const scheduleKick = (): void => {
    const state = context.state as string;
    if (!heard && state !== 'running') {
      return;
    }
    if (queued) {
      return;
    }
    if (performance.now() - lastDone < 200 && state === 'running') {
      return;
    }
    queued = true;
    enqueue(async () => {
      try {
        await wake();
      } finally {
        queued = false;
        lastDone = performance.now();
      }
    });
  };

  const wake = async (): Promise<void> => {
    if (context.state === 'closed') {
      return;
    }
    if (document.hidden) {
      await release();
      return;
    }
    const wasLocked = sound.locked;
    own = true;
    sound.locked = true;
    try {
      const state = context.state as string;
      if (state === 'interrupted') {
        await context.resume().catch(() => undefined);
        return;
      }
      if (state === 'running') {
        await context.suspend().catch(() => undefined);
      }
      if ((context.state as string) === 'closed' || document.hidden) {
        return;
      }
      rejoin(sound);
      await context.resume().catch(() => undefined);
      if (context.state === 'running') {
        heard = true;
      }
      reviveLater(game);
    } finally {
      own = false;
      sound.locked = wasLocked;
    }
  };

  const release = async (): Promise<void> => {
    if (context.state !== 'running') {
      return;
    }
    own = true;
    try {
      await context.suspend().catch(() => undefined);
    } finally {
      own = false;
    }
  };

  context.addEventListener('statechange', () => {
    const state = context.state as string;
    if (state === 'running') {
      heard = true;
    }
    if (own) {
      return;
    }
    if (state === 'interrupted') {
      fromOutside = true;
      return;
    }
    if (document.hidden) {
      return;
    }
    if (state === 'suspended' || fromOutside) {
      fromOutside = false;
      scheduleKick();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      enqueue(() => release());
      return;
    }
    scheduleKick();
  });

  window.addEventListener('blur', () => {
    away = true;
  });

  window.addEventListener('focus', () => {
    if (document.hidden || !away) {
      return;
    }
    away = false;
    scheduleKick();
  });

  window.addEventListener('pageshow', () => {
    scheduleKick();
  });

  navigator.mediaDevices?.addEventListener('devicechange', () => {
    if (!document.hidden) {
      scheduleKick();
    }
  });

  const gesture = (): void => {
    if (document.hidden || context.state === 'running') {
      return;
    }
    scheduleKick();
  };
  window.addEventListener('pointerdown', gesture);
  window.addEventListener('keydown', gesture);
}

function rejoin(sound: WakeSound): void {
  const node = sound.masterVolumeNode;
  try {
    node.disconnect();
    node.connect(sound.context.destination);
  } catch {
    // Узел уже снят. Следующий resume откроет выход заново.
  }
}

function reviveLater(game: Phaser.Game): void {
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      const scene = game.scene.getScene('Game');
      if (!scene?.scene.isActive()) {
        return;
      }
      revive(scene);
    });
  });
}
