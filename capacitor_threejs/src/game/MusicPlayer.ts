import { MusicState } from './types';

interface TrackEntry {
  title: string;
  url: string;
  file: File;
}

const AUDIO_EXT_RE = /\.(mp3|wav|ogg|m4a|flac|aac|opus|webm)$/i;

interface DirectoryHandleLike {
  name?: string;
  values: () => AsyncIterable<{ kind: string; name: string; getFile?: () => Promise<File> }>;
}

/**
 * Local Folder & Multi-File Music Player supporting:
 * - File System Access API (showDirectoryPicker) on supported desktop/modern browsers
 * - <input type="file" accept="audio/*" multiple> + webkitdirectory fallback (works in Android WebView SAF!)
 * - Proper URL.createObjectURL revocation, loading & error feedback, volume/mute/skip/prev/play-pause
 * - MediaStream export for WebRTC room DJ broadcasting + remote stream lifecycle cleanup
 */
export class MusicPlayer {
  private audio = new Audio();
  private remoteAudioEl: HTMLAudioElement | null = null;
  private tracks: TrackEntry[] = [];
  private index = 0;
  private volume = 0.65;
  private muted = false;
  private isLoading = false;
  private errorMessage: string | null = null;
  private folderName = 'Nenhuma pasta selecionada';
  private broadcasting = false;
  private audioCtx: AudioContext | null = null;
  private gainNode: GainNode | null = null;
  private mediaDest: MediaStreamAudioDestinationNode | null = null;
  private sourceConnected = false;
  private onChange?: (state: MusicState) => void;

  constructor() {
    this.audio.preload = 'auto';
    this.audio.volume = this.volume;
    this.audio.addEventListener('ended', () => {
      this.next();
    });
    this.audio.addEventListener('error', () => {
      if (this.tracks.length > 0) {
        this.errorMessage = `Não foi possível reproduzir "${this.tracks[this.index]?.title || 'faixa'}".`;
        this.emit();
      }
    });
  }

  subscribe(cb: (state: MusicState) => void) {
    this.onChange = cb;
    cb(this.getState());
  }

  private emit() {
    this.onChange?.(this.getState());
  }

  clearError() {
    this.errorMessage = null;
    this.emit();
  }

  private ensureAudioGraph(): MediaStream | null {
    if (this.sourceConnected && this.mediaDest) return this.mediaDest.stream;
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.audioCtx = new Ctx();
      const source = this.audioCtx.createMediaElementSource(this.audio);
      this.gainNode = this.audioCtx.createGain();
      this.gainNode.gain.value = this.muted ? 0 : this.volume;
      this.mediaDest = this.audioCtx.createMediaStreamDestination();
      source.connect(this.gainNode);
      this.gainNode.connect(this.audioCtx.destination);
      this.gainNode.connect(this.mediaDest);
      this.sourceConnected = true;
      return this.mediaDest.stream;
    } catch {
      return null;
    }
  }

  private revokeTracks() {
    for (const t of this.tracks) {
      try {
        URL.revokeObjectURL(t.url);
      } catch {
        // noop
      }
    }
  }

  /**
   * Tries modern File System Access API (`showDirectoryPicker`) when supported.
   * Returns `{ supported, stream }` so the UI can cleanly fall back to `<input>` when unsupported.
   */
  async openDirectoryWithFSAPI(): Promise<{ supported: boolean; cancelled?: boolean; stream: MediaStream | null }> {
    const picker = (window as unknown as { showDirectoryPicker?: (opts?: unknown) => Promise<DirectoryHandleLike> })
      .showDirectoryPicker;
    if (typeof picker !== 'function') {
      return { supported: false, stream: null };
    }

    this.isLoading = true;
    this.errorMessage = null;
    this.emit();

    try {
      const dirHandle = await picker({ mode: 'read' });
      const files: File[] = [];
      for await (const entry of dirHandle.values()) {
        if (entry.kind === 'file' && entry.getFile && AUDIO_EXT_RE.test(entry.name)) {
          const f = await entry.getFile();
          files.push(f);
        }
      }
      if (files.length === 0) {
        this.isLoading = false;
        this.errorMessage = 'Nenhum arquivo de áudio encontrado nessa pasta (.mp3, .wav, .ogg, .m4a, .flac, .aac).';
        this.folderName = dirHandle.name || 'Pasta vazia';
        this.emit();
        return { supported: true, stream: null };
      }
      const stream = this.loadFilesArray(files, dirHandle.name || 'Pasta Selecionada');
      return { supported: true, stream };
    } catch (err) {
      this.isLoading = false;
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      if (!isAbort) {
        this.errorMessage = `Falha ao abrir pasta: ${err instanceof Error ? err.message : 'acesso negado'}`;
      }
      this.emit();
      return { supported: true, cancelled: isAbort, stream: null };
    }
  }

  loadFolderFiles(fileList: FileList | null): MediaStream | null {
    if (!fileList || fileList.length === 0) {
      this.isLoading = false;
      this.emit();
      return null;
    }

    this.isLoading = true;
    this.errorMessage = null;
    this.emit();

    const files: File[] = [];
    let inferredFolder = fileList.length === 1 ? 'Arquivo do Dispositivo' : `${fileList.length} faixas selecionadas`;
    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      if (!file.type.startsWith('audio/') && !AUDIO_EXT_RE.test(file.name)) continue;
      const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || '';
      if (rel.includes('/')) {
        inferredFolder = rel.split('/')[0] || inferredFolder;
      }
      files.push(file);
    }

    return this.loadFilesArray(files, inferredFolder);
  }

  private loadFilesArray(files: File[], label: string): MediaStream | null {
    this.revokeTracks();
    const entries: TrackEntry[] = [];
    for (const file of files) {
      try {
        entries.push({
          title: file.name.replace(/\.[^.]+$/, ''),
          url: URL.createObjectURL(file),
          file,
        });
      } catch {
        // Skip unreadable file entry
      }
    }

    entries.sort((a, b) => a.title.localeCompare(b.title));
    this.tracks = entries;
    this.index = 0;
    this.isLoading = false;
    this.folderName = entries.length > 0 ? label : 'Sem áudios compatíveis';

    if (entries.length > 0) {
      this.errorMessage = null;
      this.audio.src = entries[0].url;
      this.broadcasting = true;
      const stream = this.ensureAudioGraph();
      void this.play();
      this.emit();
      return stream;
    }

    this.errorMessage = 'Nenhum áudio compatível selecionado (.mp3, .wav, .ogg, .m4a, .flac, .aac).';
    this.emit();
    return null;
  }

  async play() {
    if (this.tracks.length === 0) return;
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      try {
        await this.audioCtx.resume();
      } catch {
        // noop
      }
    }
    try {
      await this.audio.play();
      this.errorMessage = null;
    } catch {
      this.errorMessage = 'Toque em ▶ PLAY novamente para liberar o áudio neste dispositivo.';
    }
    this.emit();
  }

  pause() {
    this.audio.pause();
    this.emit();
  }

  togglePlayPause() {
    if (this.tracks.length === 0) {
      this.errorMessage = 'Escolha uma pasta ou arquivos de áudio primeiro.';
      this.emit();
      return;
    }
    if (this.audio.paused) {
      void this.play();
    } else {
      this.pause();
    }
  }

  next() {
    if (this.tracks.length === 0) return;
    this.index = (this.index + 1) % this.tracks.length;
    this.audio.src = this.tracks[this.index].url;
    void this.play();
    this.emit();
  }

  prev() {
    if (this.tracks.length === 0) return;
    this.index = (this.index - 1 + this.tracks.length) % this.tracks.length;
    this.audio.src = this.tracks[this.index].url;
    void this.play();
    this.emit();
  }

  setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    const effective = this.muted ? 0 : this.volume;
    if (this.gainNode) {
      this.gainNode.gain.value = effective;
    } else {
      this.audio.volume = effective;
    }
    if (this.remoteAudioEl) {
      this.remoteAudioEl.volume = effective;
    }
    this.emit();
  }

  toggleMute() {
    this.muted = !this.muted;
    this.setVolume(this.volume);
  }

  getBroadcastStream(): MediaStream | null {
    return this.mediaDest ? this.mediaDest.stream : null;
  }

  attachRemoteBroadcastStream(stream: MediaStream) {
    if (this.remoteAudioEl) {
      this.remoteAudioEl.pause();
      this.remoteAudioEl.srcObject = null;
    }
    const remoteAudio = new Audio();
    remoteAudio.srcObject = stream;
    remoteAudio.volume = this.muted ? 0 : this.volume;
    this.remoteAudioEl = remoteAudio;
    void remoteAudio.play().catch(() => {});
  }

  getState(): MusicState {
    return {
      tracksCount: this.tracks.length,
      currentIndex: this.index,
      currentTitle: this.tracks[this.index]?.title || 'Nenhuma faixa carregada',
      isPlaying: !this.audio.paused && this.tracks.length > 0,
      isLoading: this.isLoading,
      errorMessage: this.errorMessage,
      volume: this.volume,
      muted: this.muted,
      broadcasting: this.broadcasting && this.tracks.length > 0,
      folderName: this.folderName,
    };
  }

  dispose() {
    this.audio.pause();
    this.audio.src = '';
    if (this.remoteAudioEl) {
      this.remoteAudioEl.pause();
      this.remoteAudioEl.srcObject = null;
      this.remoteAudioEl = null;
    }
    this.revokeTracks();
    this.tracks = [];
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }
}

/** Full multi-layered procedural SFX engine: engine RPM, two-tone siren, drift screech, rain bed, water jet, thunder, door slam, impact & fanfare. */
export class SfxEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private sfxVolume = 0.65;

  // Continuous modulated stems
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private driftGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private waterGain: GainNode | null = null;
  private sirenPhase = 0;

  setVolume(v: number) {
    this.sfxVolume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.sfxVolume, this.ctx.currentTime, 0.04);
    }
  }

  private ensure(): AudioContext | null {
    if (this.sfxVolume <= 0.01) return null;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
      return this.ctx;
    }
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.sfxVolume;
      this.masterGain.connect(this.ctx.destination);

      // Shared white noise buffer for rain, drift screech, water jet, thunder & metal crunch
      const len = this.ctx.sampleRate * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      this.initContinuousStems();
      return this.ctx;
    } catch {
      return null;
    }
  }

  private initContinuousStems() {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const ctx = this.ctx;

    // 1. Dynamic Vehicle Engine (dual sawtooth/triangle + lowpass filter)
    const engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 340;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 52;
    this.engineSubOsc = ctx.createOscillator();
    this.engineSubOsc.type = 'triangle';
    this.engineSubOsc.frequency.value = 26;
    this.engineOsc.connect(engFilter);
    this.engineSubOsc.connect(engFilter);
    engFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);
    this.engineOsc.start();
    this.engineSubOsc.start();

    // 2. Two-Tone Emergency Siren
    this.sirenGain = ctx.createGain();
    this.sirenGain.gain.value = 0;
    this.sirenOsc = ctx.createOscillator();
    this.sirenOsc.type = 'triangle';
    this.sirenOsc.frequency.value = 660;
    this.sirenOsc.connect(this.sirenGain);
    this.sirenGain.connect(this.masterGain);
    this.sirenOsc.start();

    // 3. Filtered Tire Drift Screech
    const driftSrc = ctx.createBufferSource();
    driftSrc.buffer = this.noiseBuffer;
    driftSrc.loop = true;
    const driftFilter = ctx.createBiquadFilter();
    driftFilter.type = 'bandpass';
    driftFilter.frequency.value = 1850;
    driftFilter.Q.value = 6.5;
    this.driftGain = ctx.createGain();
    this.driftGain.gain.value = 0;
    driftSrc.connect(driftFilter);
    driftFilter.connect(this.driftGain);
    this.driftGain.connect(this.masterGain);
    driftSrc.start();

    // 4. Rain & Harbor Ambience Bed
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = this.noiseBuffer;
    rainSrc.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 950;
    rainFilter.Q.value = 0.6;
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0;
    rainSrc.connect(rainFilter);
    rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.masterGain);
    rainSrc.start();

    // 5. High-Pressure Water Jet Hiss
    const waterSrc = ctx.createBufferSource();
    waterSrc.buffer = this.noiseBuffer;
    waterSrc.loop = true;
    const waterFilter = ctx.createBiquadFilter();
    waterFilter.type = 'highpass';
    waterFilter.frequency.value = 1200;
    this.waterGain = ctx.createGain();
    this.waterGain.gain.value = 0;
    waterSrc.connect(waterFilter);
    waterFilter.connect(this.waterGain);
    this.waterGain.connect(this.masterGain);
    waterSrc.start();
  }

  /** Call once per frame from Scene3D (no allocation when silent/unlocked). */
  updateContinuous(
    dt: number,
    inVehicle: boolean,
    speedNorm: number,
    drifting: boolean,
    sirenOn: boolean,
    raining: boolean,
    waterJetActive: boolean,
    nitroActive: boolean
  ) {
    if (
      !this.ctx ||
      !this.engineGain ||
      !this.engineOsc ||
      !this.engineSubOsc ||
      !this.sirenGain ||
      !this.sirenOsc ||
      !this.driftGain ||
      !this.rainGain ||
      !this.waterGain
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    const clampedSpeed = Math.max(0, Math.min(1.5, speedNorm));

    const targetEngGain = inVehicle ? 0.065 + clampedSpeed * 0.065 : 0;
    const baseFreq = 46 + clampedSpeed * 115 + (nitroActive ? 34 : 0);
    this.engineGain.gain.setTargetAtTime(targetEngGain, now, 0.05);
    this.engineOsc.frequency.setTargetAtTime(baseFreq, now, 0.05);
    this.engineSubOsc.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.05);

    if (sirenOn) {
      this.sirenPhase += dt * 3.8;
      const freq = 640 + Math.sin(this.sirenPhase) * 230;
      this.sirenOsc.frequency.setTargetAtTime(freq, now, 0.04);
      this.sirenGain.gain.setTargetAtTime(0.055, now, 0.05);
    } else {
      this.sirenGain.gain.setTargetAtTime(0, now, 0.06);
    }

    this.driftGain.gain.setTargetAtTime(inVehicle && drifting ? 0.095 : 0, now, 0.04);
    this.rainGain.gain.setTargetAtTime(raining ? 0.042 : 0, now, 0.25);
    this.waterGain.gain.setTargetAtTime(waterJetActive ? 0.08 : 0, now, 0.05);
  }

  unlock() {
    this.ensure();
  }

  playImpact(intensity = 0.7) {
    const ctx = this.ensure();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const vol = Math.min(1, intensity);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.22);
    gain.gain.setValueAtTime(0.28 * vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.25);

    if (this.noiseBuffer) {
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const flt = ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.value = 650;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.22 * vol, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      n.connect(flt);
      flt.connect(ng);
      ng.connect(this.masterGain);
      n.start(now);
      n.stop(now + 0.18);
    }
  }

  playPunch() {
    const ctx = this.ensure();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.11);
    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playDoorSlam() {
    const ctx = this.ensure();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.09);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  playThunder() {
    const ctx = this.ensure();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const n = ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(260, now);
    flt.frequency.exponentialRampToValueAtTime(75, now + 1.8);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.18);
    g.gain.exponentialRampToValueAtTime(0.001, now + 2.2);
    n.connect(flt);
    flt.connect(g);
    g.connect(this.masterGain);
    n.start(now);
    n.stop(now + 2.3);
  }

  playMissionComplete() {
    const ctx = this.ensure();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.085;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.44);
    });
  }

  dispose() {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
