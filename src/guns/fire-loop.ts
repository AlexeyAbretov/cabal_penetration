import Phaser from 'phaser';

/**
 * Петля автомата и пулемёта, пока кнопка зажата.
 * Хвост гасится коротко, без щелчка.
 */
export class FireLoop {
  private stream: AudioBufferSourceNode | null = null;
  private streamGain: GainNode | null = null;
  /** Запасной путь, если браузер без Web Audio. */
  private fallback: Phaser.Sound.BaseSound | null = null;
  private fallbackKey: string | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly clipKey: string,
    private readonly rate: number,
    private readonly volume: number,
  ) {
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.hush();
      this.fallback?.destroy();
    });
  }

  /**
   * Спуск отпущен, кувырок, пауза, смена картинки. Хвост гасится коротко, без
   * щелчка.
   */
  hush(): void {
    const source = this.stream;
    const gain = this.streamGain;
    this.stream = null;
    this.streamGain = null;
    if (source && gain && 'context' in this.scene.sound) {
      const now = this.scene.sound.context.currentTime;
      const release = 0.012;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(0, now + release);
      source.stop(now + release);
    }
    if (this.fallback?.isPlaying) {
      this.fallback.stop();
    }
    this.fallbackKey = null;
  }

  /**
   * Крутится, пока зажат спуск. Узел Web Audio, чтобы стык был в том же
   * сэмпле.
   */
  roar(): void {
    if (this.stream || this.fallback?.isPlaying) {
      return;
    }
    const key = this.clipKey;
    const rate = this.rate;
    const cached = this.scene.cache.audio.get(key);
    const sound = this.scene.sound;
    if (cached instanceof AudioBuffer && 'context' in sound) {
      const source = sound.context.createBufferSource();
      source.buffer = cached;
      source.loop = true;
      source.playbackRate.value = rate;
      const gain = sound.context.createGain();
      gain.gain.value = this.volume;
      source.connect(gain);
      gain.connect(sound.destination);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        // Обрыв контекста кончает узел. Иначе спуск думает, что петля жива.
        if (this.stream === source) {
          this.stream = null;
          this.streamGain = null;
        }
      };
      source.start();
      this.stream = source;
      this.streamGain = gain;
      return;
    }
    if (!this.scene.cache.audio.exists(key)) {
      return;
    }
    if (this.fallback && this.fallbackKey !== key) {
      this.fallback.destroy();
      this.fallback = null;
      this.fallbackKey = null;
    }
    if (!this.fallback) {
      this.fallback = sound.add(key, {
        loop: true,
        rate,
        volume: this.volume,
      });
      this.fallbackKey = key;
    }
    this.fallback.play();
  }
}
