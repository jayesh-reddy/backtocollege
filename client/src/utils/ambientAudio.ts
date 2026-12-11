/**
 * Synthesized warm, nostalgic ambient chord pad using Web Audio API.
 * Muted by default; fades smoothly and auto-pauses whenever an uploaded video plays.
 */
class NostalgicAmbientEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private timer: number | null = null;
  private activeOscillators: OscillatorNode[] = [];
  private userEnabled = false;
  private pausedForVideo = false;
  private chordIndex = 0;

  // Warm nostalgic Fmaj9 -> Dm9 -> Bbmaj9 -> C6 chord progression
  private chords = [
    [174.61, 220.0, 261.63, 329.63, 392.0],
    [146.83, 220.0, 261.63, 329.63, 349.23],
    [116.54, 174.61, 220.0, 261.63, 293.66],
    [130.81, 196.0, 220.0, 261.63, 329.63],
  ];

  private ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 920;
      this.masterGain.connect(filter);
      filter.connect(this.ctx.destination);
    }
  }

  private playNextChord() {
    if (!this.ctx || !this.masterGain || !this.userEnabled || this.pausedForVideo) return;
    const now = this.ctx.currentTime;
    const notes = this.chords[this.chordIndex % this.chords.length];
    this.chordIndex += 1;

    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const noteGain = this.ctx.createGain();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime((i - 2) * 3.5, now);

      noteGain.gain.setValueAtTime(0.0001, now);
      noteGain.gain.exponentialRampToValueAtTime(0.055 / notes.length, now + 1.4);
      noteGain.gain.exponentialRampToValueAtTime(0.0001, now + 5.6);

      osc.connect(noteGain);
      noteGain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 5.8);
      this.activeOscillators.push(osc);
    });
  }

  public setEnabled(enabled: boolean) {
    this.userEnabled = enabled;
    if (enabled) {
      this.ensureContext();
      if (this.ctx?.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (!this.pausedForVideo) {
        this.startLoop();
      }
    } else {
      this.stopLoop();
    }
  }

  public setVideoPlaying(isPlaying: boolean) {
    this.pausedForVideo = isPlaying;
    if (!this.userEnabled) return;
    if (isPlaying) {
      this.stopLoop();
    } else {
      this.startLoop();
    }
  }

  private startLoop() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(0.45, now, 0.5);

    if (this.timer === null) {
      this.playNextChord();
      this.timer = window.setInterval(() => this.playNextChord(), 4800);
    }
  }

  private stopLoop() {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.25);
    }
  }
}

export const ambientAudio = new NostalgicAmbientEngine();
