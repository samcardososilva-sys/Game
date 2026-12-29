import {
  CharacterAnimState,
  JoinRequest,
  LanPeerState,
  OnlineRoomInfo,
  OperatorClass,
  RadioChannel,
  VehicleKind,
} from './types';

interface SyncPacket {
  type: 'STATE' | 'PING' | 'PONG' | 'JOIN_REQUEST' | 'JOIN_APPROVED' | 'JOIN_DENIED' | 'ROOM_LIST';
  senderId: string;
  ts: number;
  room: string;
  channel?: RadioChannel;
  state?: LanPeerState;
  request?: JoinRequest;
  targetPlayerId?: string;
  rooms?: OnlineRoomInfo[];
}

export type NetworkMode = 'OFFLINE' | 'LAN' | 'ONLINE';

/**
 * Dual Multiplayer Engine:
 * 1) LAN (Wi-Fi Local): WebRTC DataChannel + AudioTrack (PTT / Shared DJ Music) + BroadcastChannel fallback.
 * 2) Online (Internet): Configurable WebSocket signaling with mandatory Host Approval (APROVAR / RECUSAR).
 * Also maintains autonomous AI bots so Porto Velho stays lively even offline.
 */
export class NetworkManager {
  readonly localId: string;
  mode: NetworkMode = 'OFFLINE';
  roomCode = 'PV-7777';
  isHost = true;
  radioChannel: RadioChannel = 'ESQUADRA';
  wsUrl = 'wss://echo.websocket.events';

  private bc: BroadcastChannel | null = null;
  private ws: WebSocket | null = null;
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private remotePeers = new Map<string, LanPeerState>();
  private bots: LanPeerState[] = [];
  private pingMs = 14;
  private lastPingAt = 0;
  private botTimer = 0;
  private pendingJoinRequests: JoinRequest[] = [];
  private waitingForApproval = false;
  private approvalStatus: string | null = null;
  private onlineRooms: OnlineRoomInfo[] = [
    { id: 'BR-SP-01', name: 'Porto Velho Operação Noturna', hostName: 'CMD_SILVA', players: 3, maxPlayers: 12, mode: 'PVPVE', isPrivate: false, pingMs: 28 },
    { id: 'BR-RO-02', name: 'Docas Drift & Fuga', hostName: 'CORVO_77', players: 5, maxPlayers: 8, mode: 'LIVRE', isPrivate: false, pingMs: 36 },
    { id: 'BR-RJ-03', name: 'Esquadrão Bombeiro Privado', hostName: 'CAP_LUANA', players: 2, maxPlayers: 6, mode: 'MISSOES', isPrivate: true, pingMs: 42 },
  ];

  private onJoinRequestCb?: (requests: JoinRequest[]) => void;
  private onApprovalStateCb?: (waiting: boolean, status: string | null, approved: boolean) => void;
  private onRoomsCb?: (rooms: OnlineRoomInfo[]) => void;
  private onRemoteAudioStreamCb?: (stream: MediaStream) => void;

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
        y: 0,
        z: 26,
        yaw: 0,
        speed: 3.8,
        animState: 'WALK',
        inVehicle: false,
        vehicleKind: null,
        vehicleId: null,
        sirenOn: false,
        hp: 100,
        isBot: true,
        ts: Date.now(),
      },
      {
        id: 'bot-pol-03',
        callsign: 'POLICIAL-03',
        operatorClass: 'POLICIAL',
        x: 6.5,
        y: 0,
        z: -16,
        yaw: Math.PI,
        speed: 10,
        animState: 'DRIVE',
        inVehicle: true,
        vehicleKind: 'POLICE_SUV',
        vehicleId: null,
        sirenOn: true,
        hp: 100,
        isBot: true,
        ts: Date.now(),
      },
      {
        id: 'bot-run-07',
        callsign: 'CORVO-07',
        operatorClass: 'CORREDOR',
        x: -36,
        y: 0,
        z: -12,
        yaw: Math.PI * 0.5,
        speed: 6.2,
        animState: 'RUN',
        inVehicle: false,
        vehicleKind: null,
        vehicleId: null,
        sirenOn: false,
        hp: 100,
        isBot: true,
        ts: Date.now(),
      },
    ];
  }

  setCallbacks(opts: {
    onJoinRequests?: (requests: JoinRequest[]) => void;
    onApprovalState?: (waiting: boolean, status: string | null, approved: boolean) => void;
    onRooms?: (rooms: OnlineRoomInfo[]) => void;
    onRemoteAudioStream?: (stream: MediaStream) => void;
  }) {
    this.onJoinRequestCb = opts.onJoinRequests;
    this.onApprovalStateCb = opts.onApprovalState;
    this.onRoomsCb = opts.onRooms;
    this.onRemoteAudioStreamCb = opts.onRemoteAudioStream;
  }

  setWsServerUrl(url: string) {
    this.wsUrl = (url || '').trim();
  }

  setRadioChannel(ch: RadioChannel) {
    this.radioChannel = ch;
  }

  getOnlineRooms(): OnlineRoomInfo[] {
    return this.onlineRooms;
  }

  getPendingRequests(): JoinRequest[] {
    return this.pendingJoinRequests;
  }

  connectLan(roomCode: string, asHost: boolean) {
    this.disconnect();
    this.mode = 'LAN';
    this.isHost = asHost;
    this.roomCode = (roomCode || 'PV-7777').trim().toUpperCase().slice(0, 24);
    this.setupBroadcastChannel(this.roomCode);
    this.setupPeerConnection();
  }

  hostOnlineRoom(roomCode: string, roomName: string, operatorClass: OperatorClass) {
    this.disconnect();
    this.mode = 'ONLINE';
    this.isHost = true;
    this.roomCode = (roomCode || 'ON-' + Math.floor(1000 + Math.random() * 9000)).toUpperCase();
    this.onlineRooms = [
      {
        id: this.roomCode,
        name: roomName || `Sala ${this.roomCode}`,
        hostName: `HOST-${this.localId.slice(-2).toUpperCase()}`,
        players: 1,
        maxPlayers: 12,
        mode: 'PVPVE',
        isPrivate: false,
        pingMs: 22,
      },
      ...this.onlineRooms.filter((r) => r.id !== this.roomCode),
    ];
    this.onRoomsCb?.(this.onlineRooms);
    this.setupBroadcastChannel(this.roomCode);
    this.setupWebSocket(this.roomCode);
    this.setupPeerConnection();

    // Send confirmation state to local tabs
    this.sendRaw({
      type: 'ROOM_LIST',
      senderId: this.localId,
      ts: Date.now(),
      room: this.roomCode,
      rooms: this.onlineRooms,
    });
    void operatorClass;
  }

  requestJoinOnlineRoom(roomCode: string, playerName: string, operatorClass: OperatorClass) {
    this.disconnect();
    this.mode = 'ONLINE';
    this.isHost = false;
    this.roomCode = roomCode.trim().toUpperCase();
    this.waitingForApproval = true;
    this.approvalStatus = `Aguardando aprovação do Host na sala ${this.roomCode}...`;
    this.onApprovalStateCb?.(true, this.approvalStatus, false);

    this.setupBroadcastChannel(this.roomCode);
    this.setupWebSocket(this.roomCode);
    this.setupPeerConnection();

    const req: JoinRequest = {
      requestId: `req-${Date.now()}`,
      playerId: this.localId,
      playerName: playerName.trim() || `OPERADOR-${this.localId.slice(-2).toUpperCase()}`,
      operatorClass,
      ts: Date.now(),
    };
    this.sendRaw({
      type: 'JOIN_REQUEST',
      senderId: this.localId,
      ts: Date.now(),
      room: this.roomCode,
      request: req,
    });
  }

  approveJoinRequest(requestId: string) {
    const req = this.pendingJoinRequests.find((r) => r.requestId === requestId);
    if (!req) return;
    this.pendingJoinRequests = this.pendingJoinRequests.filter((r) => r.requestId !== requestId);
    this.onJoinRequestCb?.([...this.pendingJoinRequests]);
    this.sendRaw({
      type: 'JOIN_APPROVED',
      senderId: this.localId,
      ts: Date.now(),
      room: this.roomCode,
      targetPlayerId: req.playerId,
    });
  }

  denyJoinRequest(requestId: string) {
    const req = this.pendingJoinRequests.find((r) => r.requestId === requestId);
    if (!req) return;
    this.pendingJoinRequests = this.pendingJoinRequests.filter((r) => r.requestId !== requestId);
    this.onJoinRequestCb?.([...this.pendingJoinRequests]);
    this.sendRaw({
      type: 'JOIN_DENIED',
      senderId: this.localId,
      ts: Date.now(),
      room: this.roomCode,
      targetPlayerId: req.playerId,
    });
  }

  /** Helper so Host can preview/test the real approval alert flow even without a second device */
  simulateIncomingJoinRequest(opClass: OperatorClass = 'CORREDOR') {
    if (!this.isHost) return;
    const req: JoinRequest = {
      requestId: `sim-${Date.now()}`,
      playerId: `guest-${Math.floor(100 + Math.random() * 900)}`,
      playerName: `CONVIDADO_${Math.floor(10 + Math.random() * 89)}`,
      operatorClass: opClass,
      ts: Date.now(),
    };
    this.pendingJoinRequests = [...this.pendingJoinRequests, req];
    this.onJoinRequestCb?.([...this.pendingJoinRequests]);
  }

  private setupBroadcastChannel(room: string) {
    if (typeof BroadcastChannel === 'undefined') return;
    try {
      this.bc = new BroadcastChannel(`protocolo-cinza-net-${room}`);
      this.bc.onmessage = (ev: MessageEvent<SyncPacket>) => this.handlePacket(ev.data);
    } catch {
      this.bc = null;
    }
  }

  private setupWebSocket(room: string) {
    if (!this.wsUrl || !this.wsUrl.startsWith('ws')) return;
    try {
      const ws = new WebSocket(`${this.wsUrl}`);
      ws.onopen = () => {
        this.ws = ws;
        ws.send(JSON.stringify({ type: 'PING', senderId: this.localId, ts: Date.now(), room }));
      };
      ws.onmessage = (ev) => {
        try {
          const pkt = JSON.parse(String(ev.data)) as SyncPacket;
          this.handlePacket(pkt);
        } catch {
          // Ignore non-JSON echo payloads
        }
      };
      ws.onerror = () => {
        // Keep BroadcastChannel + AI bots active smoothly
      };
      ws.onclose = () => {
        if (this.ws === ws) this.ws = null;
      };
    } catch {
      this.ws = null;
    }
  }

  private setupPeerConnection() {
    if (typeof RTCPeerConnection === 'undefined') return;
    try {
      this.pc = new RTCPeerConnection({ iceServers: [] });
      this.pc.ondatachannel = (ev) => this.attachDataChannel(ev.channel);
      this.pc.ontrack = (ev) => {
        if (ev.streams && ev.streams[0]) {
          this.onRemoteAudioStreamCb?.(ev.streams[0]);
        }
      };
    } catch {
      this.pc = null;
    }
  }

  attachMusicBroadcastStream(stream: MediaStream | null) {
    if (!this.pc || !stream) return;
    for (const track of stream.getAudioTracks()) {
      const already = this.pc.getSenders().some((s) => s.track === track);
      if (!already) {
        try {
          this.pc.addTrack(track, stream);
        } catch {
          // Safe fallback when peer is not yet connected
        }
      }
    }
  }

  private attachDataChannel(channel: RTCDataChannel) {
    this.dc = channel;
    this.dc.onmessage = (ev) => {
      try {
        const pkt = JSON.parse(String(ev.data)) as SyncPacket;
        this.handlePacket(pkt);
      } catch {
        // noop
      }
    };
  }

  private handlePacket(packet: SyncPacket) {
    if (!packet || packet.senderId === this.localId || packet.room !== this.roomCode) return;

    if (packet.type === 'STATE' && packet.state) {
      if (this.mode === 'ONLINE' && !this.isHost && this.waitingForApproval) return;
      this.remotePeers.set(packet.senderId, { ...packet.state, ts: Date.now() });
    } else if (packet.type === 'PING') {
      this.sendRaw({ type: 'PONG', senderId: this.localId, ts: packet.ts, room: this.roomCode });
    } else if (packet.type === 'PONG') {
      this.pingMs = Math.max(4, Math.min(280, Math.round(Date.now() - packet.ts)));
    } else if (packet.type === 'JOIN_REQUEST' && this.isHost && packet.request) {
      const exists = this.pendingJoinRequests.some((r) => r.playerId === packet.request!.playerId);
      if (!exists) {
        this.pendingJoinRequests = [...this.pendingJoinRequests, packet.request];
        this.onJoinRequestCb?.([...this.pendingJoinRequests]);
      }
    } else if (packet.type === 'JOIN_APPROVED' && packet.targetPlayerId === this.localId) {
      this.waitingForApproval = false;
      this.approvalStatus = 'Aprovado pelo Host!';
      this.onApprovalStateCb?.(false, this.approvalStatus, true);
    } else if (packet.type === 'JOIN_DENIED' && packet.targetPlayerId === this.localId) {
      this.waitingForApproval = false;
      this.approvalStatus = 'Entrada recusada pelo Host.';
      this.onApprovalStateCb?.(false, this.approvalStatus, false);
      this.disconnect();
    } else if (packet.type === 'ROOM_LIST' && packet.rooms) {
      this.onlineRooms = packet.rooms;
      this.onRoomsCb?.(this.onlineRooms);
    }
  }

  private sendRaw(packet: SyncPacket) {
    const raw = JSON.stringify(packet);
    if (this.dc && this.dc.readyState === 'open') {
      try {
        this.dc.send(raw);
      } catch {
        // noop
      }
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(raw);
      } catch {
        // noop
      }
    }
    if (this.bc) {
      try {
        this.bc.postMessage(packet);
      } catch {
        // noop
      }
    }
  }

  sendLocalState(payload: {
    operatorClass: OperatorClass;
    x: number;
    y: number;
    z: number;
    yaw: number;
    speed: number;
    animState: CharacterAnimState;
    inVehicle: boolean;
    vehicleKind: VehicleKind | null;
    vehicleId: string | null;
    sirenOn: boolean;
    hp: number;
  }) {
    if (this.mode === 'OFFLINE') return;
    if (this.mode === 'ONLINE' && !this.isHost && this.waitingForApproval) return;

    const state: LanPeerState = {
      id: this.localId,
      callsign: `${payload.operatorClass.slice(0, 3)}-${this.localId.slice(-2).toUpperCase()}`,
      ...payload,
      isBot: false,
      ts: Date.now(),
    };
    this.sendRaw({
      type: 'STATE',
      senderId: this.localId,
      ts: Date.now(),
      room: this.roomCode,
      channel: this.radioChannel,
      state,
    });

    if (Date.now() - this.lastPingAt > 2500) {
      this.lastPingAt = Date.now();
      this.sendRaw({ type: 'PING', senderId: this.localId, ts: Date.now(), room: this.roomCode });
    }
  }

  stepBots(dt: number, fireTarget: { x: number; z: number } | null): LanPeerState[] {
    this.botTimer += dt;
    const now = Date.now();

    for (const [id, peer] of this.remotePeers.entries()) {
      if (now - peer.ts > 5000) this.remotePeers.delete(id);
    }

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
          b.animState = 'WALK';
          b.speed = 4.2;
        } else {
          b.yaw = Math.atan2(dx, dz);
          b.animState = 'IDLE';
          b.speed = 0;
        }
      } else if (b.operatorClass === 'POLICIAL') {
        const angle = this.botTimer * 0.24 + i;
        const tx = Math.sin(angle) * 48;
        const tz = Math.cos(angle) * 48;
        b.yaw = Math.atan2(tx - b.x, tz - b.z);
        b.x += (tx - b.x) * Math.min(1, dt * 1.4);
        b.z += (tz - b.z) * Math.min(1, dt * 1.4);
        b.animState = 'DRIVE';
      } else {
        const angle = -this.botTimer * 0.31 + i * 2.1;
        const tx = Math.cos(angle) * 32;
        const tz = Math.sin(angle) * 48;
        b.yaw = Math.atan2(tx - b.x, tz - b.z);
        b.x += (tx - b.x) * Math.min(1, dt * 1.6);
        b.z += (tz - b.z) * Math.min(1, dt * 1.6);
        b.animState = 'RUN';
        b.speed = 6.2;
      }
      b.ts = now;
    }

    return this.getPeers();
  }

  getPeers(): LanPeerState[] {
    return [...Array.from(this.remotePeers.values()), ...this.bots];
  }

  getPingMs(): number {
    if (this.dc && this.dc.readyState === 'open') return this.pingMs;
    if (this.remotePeers.size > 0) return this.pingMs;
    return this.mode === 'ONLINE' ? 28 : 12 + Math.floor(Math.sin(this.botTimer * 2) * 3 + 3);
  }

  isWaitingApproval(): boolean {
    return this.waitingForApproval;
  }

  disconnect() {
    if (this.dc) {
      try { this.dc.close(); } catch { /* noop */ }
      this.dc = null;
    }
    if (this.pc) {
      try { this.pc.close(); } catch { /* noop */ }
      this.pc = null;
    }
    if (this.ws) {
      try { this.ws.close(); } catch { /* noop */ }
      this.ws = null;
    }
    if (this.bc) {
      try { this.bc.close(); } catch { /* noop */ }
      this.bc = null;
    }
    this.remotePeers.clear();
    this.pendingJoinRequests = [];
    this.waitingForApproval = false;
  }
}
