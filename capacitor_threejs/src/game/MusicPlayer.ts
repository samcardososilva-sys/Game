import { MusicState } from './types';

interface TrackEntry {
  title: string;
  url: string;
  file: File;
}

/**
 * Local Folder Music Player with sequential queue, skip/prev/play-pause,
 * independent volume control (separate from SFX/Voice), and MediaStream export
 * for WebRTC room broadcasting when playing as Host/DJ.
 */
export class MusicPlayer {
  private audio = new Audio();
  private tracks: TrackEntry[] = [];
  private index = 0;
  private volume = 0.65;
  private muted = false;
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
  }

  subscribe(cb: (state: MusicState) => void) {
    this.onChange = cb;
    cb(this.getState());
  }

  private emit() {
    this.onChange?.(this.getState());
  }

  private ensureAudioGraph(): MediaStream | null {
    if (this.sourceConnected && this.mediaDest) return this.mediaDest.stream;
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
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

  loadFolderFiles(fileList: FileList | null): MediaStream | null {
    if (!fileList || fileList.length === 0) return null;
    // Release old object URLs
    for (const t of this.tracks) {
      URL.revokeObjectURL(t.url);
    }
    const audioFiles: TrackEntry[] = [];
    let inferredFolder = 'Pasta do Celular';
    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      if (!file.type.startsWith('audio/') && !/\.(mp3|wav|ogg|m4a|flac|aac)$/i.test(file.name)) continue;
      const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || '';
      if (rel.includes('/')) {
        inferredFolder = rel.split('/')[0] || inferredFolder;
      }
      audioFiles.push({
        title: file.name.replace(/\.[^.]+$/, ''),
        url: URL.createObjectURL(file),
        file,
      });
    }
    audioFiles.sort((a, b) => a.title.localeCompare(b.title));
    this.tracks = audioFiles;
    this.index = 0;
    this.folderName = audioFiles.length > 0 ? inferredFolder : 'Sem áudios na pasta';

    if (audioFiles.length > 0) {
      this.audio.src = audioFiles[0].url;
      this.broadcasting = true;
      const stream = this.ensureAudioGraph();
      this.play();
      this.emit();
      return stream;
    }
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
    } catch {
      // Autoplay deferred until next gesture
    }
    this.emit();
  }

  pause() {
    this.audio.pause();
    this.emit();
  }

  togglePlayPause() {
    if (this.tracks.length === 0) return;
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
    if (this.gainNode) {
      this.gainNode.gain.value = this.muted ? 0 : this.volume;
    } else {
      this.audio.volume = this.muted ? 0 : this.volume;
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
    const remoteAudio = new Audio();
    remoteAudio.srcObject = stream;
    remoteAudio.volume = this.muted ? 0 : this.volume;
    void remoteAudio.play().catch(() => {});
  }

  getState(): MusicState {
    return {
      tracksCount: this.tracks.length,
      currentIndex: this.index,
      currentTitle: this.tracks[this.index]?.title || 'Nenhuma faixa carregada',
      isPlaying: !this.audio.paused && this.tracks.length > 0,
      volume: this.volume,
      muted: this.muted,
      broadcasting: this.broadcasting && this.tracks.length > 0,
      folderName: this.folderName,
    };
  }

  dispose() {
    this.audio.pause();
    for (const t of this.tracks) {
      URL.revokeObjectURL(t.url);
    }
    this.tracks = [];
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }
}

/** Lightweight independent procedural SFX engine (engine hum, punch thud, impact crash, siren). */
export class SfxEngine {
  private ctx: AudioContext | null = null;
  private sfxVolume = 0.65;

  setVolume(v: number) {
    this.sfxVolume = Math.max(0, Math.min(1, v));
  }

  private ensure(): AudioContext | null {
    if (this.sfxVolume <= 0.01) return null;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
      return this.ctx;
    }
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
      return this.ctx;
    } catch {
      return null;
    }
  }

  playImpact(intensity = 0.7) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.16);
    gain.gain.setValueAtTime(0.22 * this.sfxVolume * Math.min(1, intensity), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  playPunch() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.1);
    gain.gain.setValueAtTime(0.25 * this.sfxVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  dispose() {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
