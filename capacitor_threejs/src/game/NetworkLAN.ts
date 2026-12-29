import { LanPeerState, OperatorClass } from './types';

interface SyncPacket {
  type: 'STATE' | 'PING' | 'PONG' | 'EVENT';
  senderId: string;
  ts: number;
  room: string;
  state?: LanPeerState;
  event?: string;
}

/**
 * Dual-transport LAN/Multiplayer Sync Layer:
 * 1) Real WebRTC DataChannel (supports manual LAN SDP offer/answer exchange or local signaling).
 * 2) BroadcastChannel fallback for zero-server multi-tab LAN testing.
 * 3) Autonomous AI Bots so Solo / Co-op / PvPvE always feel alive immediately.
 */
export class NetworkLAN {
  readonly localId: string;
  private room = 'PV-7777';
  private bc: BroadcastChannel | null = null;
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private remotePeers = new Map<string, LanPeerState>();
  private bots: LanPeerState[] = [];
  private pingMs = 14;
  private lastPingAt = 0;
  private botTimer = 0;
  private onPeersCallback?: (peers: LanPeerState[], pingMs: number) => void;

  constructor() {
    this.localId = `op-${Math.random().toString(36).slice(2, 8)}`;
    this.initBots();
  }

  private initBots() {
    this.bots = [
      {
        id: 'bot-fire-02',
        callsign: 'BOMBEIRO-02',
        operatorClass: 'BOMBEIRO',
        x: -12,
        z: 26,
        yaw: 0,
        inVehicle: false,
        sirenOn: false,
        isBot: true,
        ts: Date.now(),
      },
      {
        id: 'bot-pol-03',
        callsign: 'POLICIAL-03',
        operatorClass: 'POLICIAL',
        x: 6.5,
        z: -16,
        yaw: Math.PI,
        inVehicle: true,
        sirenOn: true,
        isBot: true,
        ts: Date.now(),
      },
      {
        id: 'bot-run-07',
        callsign: 'CORVO-07',
        operatorClass: 'CORREDOR',
        x: -36,
        z: -12,
        yaw: Math.PI * 0.5,
        inVehicle: false,
        sirenOn: false,
        isBot: true,
        ts: Date.now(),
      },
    ];
  }

  connect(roomCode: string, onPeers: (peers: LanPeerState[], pingMs: number) => void) {
    this.disconnect();
    this.room = (roomCode || 'PV-7777').trim().toUpperCase().slice(0, 24);
    this.onPeersCallback = onPeers;

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.bc = new BroadcastChannel(`protocolo-cinza-lan-${this.room}`);
        this.bc.onmessage = (ev: MessageEvent<SyncPacket>) => {
          this.handlePacket(ev.data);
        };
      } catch {
        this.bc = null;
      }
    }

    // Prepare real WebRTC PeerConnection (ready for LAN SDP exchange via DataChannel)
    if (typeof RTCPeerConnection !== 'undefined') {
      try {
        this.pc = new RTCPeerConnection({ iceServers: [] });
        this.pc.ondatachannel = (event) => {
          this.attachDataChannel(event.channel);
        };
      } catch {
        this.pc = null;
      }
    }
  }

  private attachDataChannel(channel: RTCDataChannel) {
    this.dc = channel;
    this.dc.onmessage = (ev) => {
      try {
        const packet = JSON.parse(String(ev.data)) as SyncPacket;
        this.handlePacket(packet);
      } catch {
        // Ignore malformed packet
      }
    };
  }

  async createLanOffer(): Promise<string> {
    if (!this.pc) return '';
    const channel = this.pc.createDataChannel('protocolo-cinza-sync', { ordered: false, maxRetransmits: 0 });
    this.attachDataChannel(channel);
    const offer = await this.pc.createOffer();
    await this.pc.setLocalDescription(offer);
    return JSON.stringify(this.pc.localDescription);
  }

  async acceptLanOffer(sdpJson: string): Promise<string> {
    if (!this.pc) return '';
    const desc = JSON.parse(sdpJson) as RTCSessionDescriptionInit;
    await this.pc.setRemoteDescription(desc);
    const answer = await this.pc.createAnswer();
    await this.pc.setLocalDescription(answer);
    return JSON.stringify(this.pc.localDescription);
  }

  async finalizeLanAnswer(sdpJson: string): Promise<void> {
    if (!this.pc) return;
    const desc = JSON.parse(sdpJson) as RTCSessionDescriptionInit;
    await this.pc.setRemoteDescription(desc);
  }

  private handlePacket(packet: SyncPacket) {
    if (!packet || packet.senderId === this.localId || packet.room !== this.room) return;
    if (packet.type === 'STATE' && packet.state) {
      this.remotePeers.set(packet.senderId, { ...packet.state, ts: Date.now() });
    } else if (packet.type === 'PING') {
      this.sendRaw({ type: 'PONG', senderId: this.localId, ts: packet.ts, room: this.room });
    } else if (packet.type === 'PONG') {
      this.pingMs = Math.max(2, Math.min(250, Math.round(Date.now() - packet.ts)));
    }
  }

  private sendRaw(packet: SyncPacket) {
    if (this.dc && this.dc.readyState === 'open') {
      try {
        this.dc.send(JSON.stringify(packet));
      } catch {
        // Ignore transient channel error
      }
    }
    if (this.bc) {
      try {
        this.bc.postMessage(packet);
      } catch {
        // Ignore closed channel
      }
    }
  }

  sendLocalState(
    operatorClass: OperatorClass,
    x: number,
    z: number,
    yaw: number,
    inVehicle: boolean,
    sirenOn: boolean
  ) {
    const state: LanPeerState = {
      id: this.localId,
      callsign: `${operatorClass.slice(0, 3)}-${this.localId.slice(-2).toUpperCase()}`,
      operatorClass,
      x,
      z,
      yaw,
      inVehicle,
      sirenOn,
      isBot: false,
      ts: Date.now(),
    };
    this.sendRaw({ type: 'STATE', senderId: this.localId, ts: Date.now(), room: this.room, state });

    if (Date.now() - this.lastPingAt > 2500) {
      this.lastPingAt = Date.now();
      this.sendRaw({ type: 'PING', senderId: this.localId, ts: Date.now(), room: this.room });
    }
  }

  stepBots(dt: number, fireTarget: { x: number; z: number } | null): LanPeerState[] {
    this.botTimer += dt;
    const now = Date.now();

    // Evict stale LAN peers (> 5s silent)
    for (const [id, peer] of this.remotePeers.entries()) {
      if (now - peer.ts > 5000) this.remotePeers.delete(id);
    }

    // Move AI bot teammates/rivals around Porto Velho avenues
    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      if (b.operatorClass === 'BOMBEIRO' && fireTarget) {
        const dx = fireTarget.x - b.x;
        const dz = fireTarget.z - b.z;
        const d = Math.hypot(dx, dz);
        if (d > 6.5) {
          b.yaw = Math.atan2(dx, dz);
          b.x += (dx / d) * 4.2 * dt;
          b.z += (dz / d) * 4.2 * dt;
        } else {
          b.yaw = Math.atan2(dx, dz);
        }
      } else if (b.operatorClass === 'POLICIAL') {
        // Patrol central avenue loop
        const angle = this.botTimer * 0.24 + i;
        const tx = Math.sin(angle) * 48;
        const tz = Math.cos(angle) * 48;
        b.yaw = Math.atan2(tx - b.x, tz - b.z);
        b.x += (tx - b.x) * Math.min(1, dt * 1.4);
        b.z += (tz - b.z) * Math.min(1, dt * 1.4);
      } else {
        // Syndicate runner weaving along harbor/avenues
        const angle = -this.botTimer * 0.31 + i * 2.1;
        const tx = Math.cos(angle) * 32;
        const tz = Math.sin(angle) * 48;
        b.yaw = Math.atan2(tx - b.x, tz - b.z);
        b.x += (tx - b.x) * Math.min(1, dt * 1.6);
        b.z += (tz - b.z) * Math.min(1, dt * 1.6);
      }
      b.ts = now;
    }

    const combined = [...Array.from(this.remotePeers.values()), ...this.bots];
    if (this.onPeersCallback) {
      this.onPeersCallback(combined, this.getPingMs());
    }
    return combined;
  }

  getPeers(): LanPeerState[] {
    return [...Array.from(this.remotePeers.values()), ...this.bots];
  }

  getPingMs(): number {
    if (this.dc && this.dc.readyState === 'open') return this.pingMs;
    if (this.remotePeers.size > 0) return this.pingMs;
    return 12 + Math.floor(Math.sin(this.botTimer * 2) * 3 + 3);
  }

  disconnect() {
    if (this.dc) {
      try {
        this.dc.close();
      } catch {
        // noop
      }
      this.dc = null;
    }
    if (this.pc) {
      try {
        this.pc.close();
      } catch {
        // noop
      }
      this.pc = null;
    }
    if (this.bc) {
      try {
        this.bc.close();
      } catch {
        // noop
      }
      this.bc = null;
    }
    this.remotePeers.clear();
  }
}
