import type { AudioManager } from '../../core/audio';

export type KupSoundEvent =
  | 'UI_CLICK'
  | 'PLAYER_STEP'
  | 'PLAYER_BLOCKED'
  | 'PORTAL_READY'
  | 'CUBE_ROTATE'
  | 'CUBE_LAND'
  | 'SEAL_COLLECT'
  | 'SEAL_LOCKED'
  | 'QUESTION_OPEN'
  | 'ANSWER_CORRECT'
  | 'ANSWER_INCORRECT'
  | 'HINT_OPEN'
  | 'LEVEL_COMPLETE'
  | 'SURPRISE_UNLOCK'
  | 'MEMORY_REVEAL'
  | 'PATH_PREVIEW'
  | 'COMMAND_ADD'
  | 'COMMAND_REMOVE'
  | 'COMMAND_EXECUTE'
  | 'COMMAND_ERROR'
  | 'SURPRISE_COMPLETE';

/** Minimum cooldown per event (ms) preventing harsh sound stacking during rapid movement */
const EVENT_COOLDOWN_MS: Partial<Record<KupSoundEvent, number>> = {
  PLAYER_STEP: 120,
  PLAYER_BLOCKED: 180,
  PORTAL_READY: 260,
  UI_CLICK: 55,
  COMMAND_ADD: 55,
  COMMAND_REMOVE: 55,
  PATH_PREVIEW: 150
};

/**
 * School-friendly procedural Web Audio synthesizer for 05 KÜP.
 * - Uses ONE lazy AudioContext, synchronized strictly to the shared AudioManager mute state.
 * - Zero background music, zero external files, zero third-party audio.
 * - Immediately silences active gain nodes when muted or disposed.
 */
export class KupAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeNodes = new Set<AudioScheduledSourceNode>();
  private lastPlayedAt = new Map<KupSoundEvent, number>();
  private unsubMute: () => void;
  private disposed = false;

  constructor(private sharedAudio: AudioManager) {
    this.unsubMute = sharedAudio.subscribe((muted) => {
      if (muted) this.stopAllActive();
    });
  }

  private ensureContext(): { ctx: AudioContext; out: GainNode } | null {
    if (this.disposed || this.sharedAudio.isMuted()) return null;
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.72;
      this.masterGain.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.masterGain ? { ctx: this.ctx, out: this.masterGain } : null;
  }

  private stopAllActive(): void {
    for (const node of this.activeNodes) {
      try {
        node.stop();
      } catch {
        // already stopped
      }
    }
    this.activeNodes.clear();
  }

  private tone(
    ctx: AudioContext,
    out: GainNode,
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0
  ): void {
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, start);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), start + duration);
    }
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + Math.min(0.015, duration * 0.3));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain);
    gain.connect(out);
    this.activeNodes.add(osc);
    osc.onended = () => {
      this.activeNodes.delete(osc);
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  public play(event: KupSoundEvent): void {
    if (this.disposed || this.sharedAudio.isMuted()) return;

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const cd = EVENT_COOLDOWN_MS[event] ?? 0;
    const last = this.lastPlayedAt.get(event) ?? 0;
    if (cd > 0 && nowMs - last < cd) return;
    this.lastPlayedAt.set(event, nowMs);

    const ready = this.ensureContext();
    if (!ready) return;
    const { ctx, out } = ready;

    switch (event) {
      case 'UI_CLICK':
        this.tone(ctx, out, 520, 460, 0.045, 'sine', 0.07);
        break;
      case 'PLAYER_STEP':
        this.tone(ctx, out, 195, 130, 0.04, 'triangle', 0.045);
        break;
      case 'PLAYER_BLOCKED':
        this.tone(ctx, out, 175, 120, 0.09, 'sine', 0.07);
        this.tone(ctx, out, 140, 110, 0.07, 'triangle', 0.04, 0.05);
        break;
      case 'PORTAL_READY':
        this.tone(ctx, out, 440, 587.33, 0.09, 'sine', 0.055);
        break;
      case 'CUBE_ROTATE':
        this.tone(ctx, out, 220, 330, 0.22, 'sine', 0.045);
        this.tone(ctx, out, 330, 260, 0.22, 'triangle', 0.03, 0.16);
        break;
      case 'CUBE_LAND':
        this.tone(ctx, out, 210, 125, 0.085, 'sine', 0.08);
        break;
      case 'SEAL_COLLECT':
        this.tone(ctx, out, 587.33, 587.33, 0.1, 'triangle', 0.08);
        this.tone(ctx, out, 880, 880, 0.16, 'sine', 0.09, 0.06);
        this.tone(ctx, out, 1174.66, 1174.66, 0.22, 'sine', 0.055, 0.12);
        break;
      case 'SEAL_LOCKED':
        this.tone(ctx, out, 300, 240, 0.11, 'triangle', 0.055);
        break;
      case 'QUESTION_OPEN':
        this.tone(ctx, out, 392, 523.25, 0.11, 'sine', 0.06);
        this.tone(ctx, out, 523.25, 659.25, 0.12, 'sine', 0.05, 0.07);
        break;
      case 'ANSWER_CORRECT':
        this.tone(ctx, out, 523.25, 523.25, 0.09, 'triangle', 0.08);
        this.tone(ctx, out, 659.25, 659.25, 0.12, 'triangle', 0.085, 0.07);
        this.tone(ctx, out, 783.99, 783.99, 0.2, 'sine', 0.08, 0.14);
        break;
      case 'ANSWER_INCORRECT':
        this.tone(ctx, out, 293.66, 246.94, 0.14, 'sine', 0.06);
        break;
      case 'HINT_OPEN':
        this.tone(ctx, out, 659.25, 783.99, 0.11, 'sine', 0.06);
        break;
      case 'LEVEL_COMPLETE':
        this.tone(ctx, out, 523.25, 523.25, 0.1, 'triangle', 0.08);
        this.tone(ctx, out, 659.25, 659.25, 0.1, 'triangle', 0.08, 0.08);
        this.tone(ctx, out, 783.99, 783.99, 0.12, 'triangle', 0.085, 0.16);
        this.tone(ctx, out, 1046.5, 1046.5, 0.28, 'sine', 0.08, 0.25);
        break;
      case 'SURPRISE_UNLOCK':
        this.tone(ctx, out, 440, 440, 0.08, 'sine', 0.07);
        this.tone(ctx, out, 554.37, 554.37, 0.08, 'sine', 0.07, 0.07);
        this.tone(ctx, out, 659.25, 659.25, 0.1, 'sine', 0.075, 0.14);
        this.tone(ctx, out, 880, 1046.5, 0.3, 'triangle', 0.08, 0.22);
        break;
      case 'MEMORY_REVEAL':
        this.tone(ctx, out, 493.88, 659.25, 0.16, 'sine', 0.055);
        break;
      case 'PATH_PREVIEW':
        this.tone(ctx, out, 698.46, 783.99, 0.07, 'sine', 0.032);
        break;
      case 'COMMAND_ADD':
        this.tone(ctx, out, 540, 620, 0.05, 'sine', 0.06);
        break;
      case 'COMMAND_REMOVE':
        this.tone(ctx, out, 420, 320, 0.06, 'sine', 0.055);
        break;
      case 'COMMAND_EXECUTE':
        this.tone(ctx, out, 392, 523.25, 0.09, 'triangle', 0.06);
        break;
      case 'COMMAND_ERROR':
        this.tone(ctx, out, 280, 210, 0.12, 'triangle', 0.065);
        this.tone(ctx, out, 210, 180, 0.13, 'sine', 0.05, 0.09);
        break;
      case 'SURPRISE_COMPLETE':
        this.tone(ctx, out, 523.25, 523.25, 0.09, 'triangle', 0.085);
        this.tone(ctx, out, 659.25, 659.25, 0.09, 'triangle', 0.085, 0.08);
        this.tone(ctx, out, 783.99, 783.99, 0.1, 'triangle', 0.09, 0.16);
        this.tone(ctx, out, 1046.5, 1046.5, 0.16, 'sine', 0.085, 0.24);
        this.tone(ctx, out, 1318.5, 1318.5, 0.34, 'sine', 0.07, 0.34);
        break;
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.stopAllActive();
    this.unsubMute();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
    }
  }
}
