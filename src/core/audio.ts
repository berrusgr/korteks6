type SoundEffect = 'click' | 'select' | 'start' | 'success' | 'error';

type MuteListener = (muted: boolean) => void;

export class AudioManager {
  private ctx: AudioContext | null = null;
  private muted = false;
  private listeners = new Set<MuteListener>();

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    this.listeners.forEach((listener) => listener(this.muted));
    if (!this.muted) {
      this.play('click');
    }
    return this.muted;
  }

  public subscribe(listener: MuteListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public play(effect: SoundEffect): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    switch (effect) {
      case 'click':
        this.tone(ctx, 520, 0.05, 'sine', 0.06, now);
        break;
      case 'select':
        this.tone(ctx, 440, 0.07, 'triangle', 0.08, now);
        this.tone(ctx, 660, 0.08, 'triangle', 0.07, now + 0.05);
        break;
      case 'start':
        this.tone(ctx, 392, 0.08, 'sine', 0.08, now);
        this.tone(ctx, 523.25, 0.08, 'sine', 0.08, now + 0.07);
        this.tone(ctx, 659.25, 0.12, 'sine', 0.09, now + 0.14);
        break;
      case 'success':
        this.tone(ctx, 523.25, 0.09, 'triangle', 0.09, now);
        this.tone(ctx, 659.25, 0.09, 'triangle', 0.09, now + 0.08);
        this.tone(ctx, 783.99, 0.18, 'triangle', 0.1, now + 0.16);
        break;
      case 'error':
        this.tone(ctx, 260, 0.12, 'sawtooth', 0.05, now);
        this.tone(ctx, 200, 0.16, 'sawtooth', 0.05, now + 0.1);
        break;
    }
  }

  private tone(
    ctx: AudioContext,
    frequency: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    startTime: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }
}

export const audioManager = new AudioManager();
