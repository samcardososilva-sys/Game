import {
  CharacterAnimState,
  DiscoveredLanRoom,
  JoinRequest,
  LanPeerState,
  NetworkStatus,
  OnlineRoomInfo,
  OperatorClass,
  RadioChannel,
  VehicleKind,
} from './types';

interface AndroidLanBridge {
  getLocalLanIp?: () => string;
  lanStartHost?: (roomCode: string, hostName: string) => string;
  lanConnectHost?: (hostIp: string, port: number, roomCode: string) => string;
  lanSend?: (jsonPayload: string) => boolean;
  lanStartDiscovery?: () => void;
  lanStopDiscovery?: () => void;
  lanStop?: () => void;
}

function getLanBridge(): AndroidLanBridge | null {
  if (typeof window === 'undefined') return null;
  const b = (window as unknown as { AndroidBridge?: AndroidLanBridge }).AndroidBridge;
  return b && typeof b.lanStartHost === 'function' ? b : null;
}

interface SyncPacket {
  type:
    | 'STATE'
    | 'PING'
    | 'PONG'
    | 'JOIN_REQUEST'
    | 'JOIN_APPROVED'
    | 'JOIN_DENIED'
    | 'ROOM_LIST'
    | 'RTC_OFFER'
    | 'RTC_ANSWER'
    | 'RTC_ICE';
  senderId: string;
  targetPlayerId?: string;
  ts: number;
  room: string;
  channel?: RadioChannel;
  state?: LanPeerState;
  request?: JoinRequest;
  rooms?: OnlineRoomInfo[];
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}

export type NetworkMode = 'OFFLINE' | 'LAN' | 'ONLINE';

/**
 * Dual Multiplayer Engine with explicit NetworkStatus state machine:
 * 1) LAN (Wi-Fi Local / abas no mesmo navegador): WebRTC DataChannel + AudioTrack (DJ/PTT)
 *    with real SDP/ICE signaling over BroadcastChannel + automatic local fallback notice.
 * 2) Online (Internet): Configurable WebSocket signaling with exponential reconnect backoff,
 *    explicit FALLBACK_LOCAL messaging if unreachable, and Host Approval (APROVAR / RECUSAR).
 */
export class NetworkManager {
  readonly localId: string;
  mode: NetworkMode = 'OFFLINE';
  roomCode = 'PV-7777';
  isHost = true;
  radioChannel: RadioChannel = 'ESQUADRA';
  wsUrl = '';

  private status: NetworkStatus = 'IDLE';
  private statusMessage = 'Offline — modo local com IA ativa.';
  private isConnecting = false;
  private reconnectAttempts = 0;
  private reconnectTimer: number | null = null;
  private lastWsRoom: string | null = null;
  private wsEverOpened = false;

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
    {
      id: 'BR-SP-01',
      name: 'Porto Velho Operação Noturna',
      hostName: 'CMD_SILVA',
      players: 3,
      maxPlayers: 12,
      mode: 'PVPVE',
      isPrivate: false,
      pingMs: 28,
    },
    {
      id: 'BR-RO-02',
      name: 'Docas Drift & Fuga',
      hostName: 'CORVO_77',
      players: 5,
      maxPlayers: 8,
      mode: 'LIVRE',
      isPrivate: false,
      pingMs: 36,
    },
    {
      id: 'BR-RJ-03',
      name: 'Esquadrão Bombeiro Privado',
      hostName: 'CAP_LUANA',
      players: 2,
      maxPlayers: 6,
      mode: 'MISSOES',
      isPrivate: true,
      pingMs: 42,
    },
  ];

  private onJoinRequestCb?: (requests: JoinRequest[]) => void;
  private onApprovalStateCb?: (waiting: boolean, status: string | null, approved: boolean) => void;
  private onRoomsCb?: (rooms: OnlineRoomInfo[]) => void;
  private onLanRoomsCb?: (rooms: DiscoveredLanRoom[]) => void;
  private onRemoteAudioStreamCb?: (stream: MediaStream) => void;
  private onStatusCb?: (status: NetworkStatus, message: string) => void;
  private discoveredLanRooms: DiscoveredLanRoom[] = [];
  private localLanEndpoint: string | null = null;
  private nativeLanActive = false;

  constructor() {
    this.localId = `op-${Math.random().toString(36).slice(2, 8)}`;
    this.initBots();
    this.attachNativeLanGlobals();
  }

  private attachNativeLanGlobals() {
    if (typeof window === 'undefined') return;
    const w = window as unknown as {
      __onLanPacket?: (json: string) => void;
      __onLanRooms?: (roomsJson: string) => void;
      __onLanStatus?: (statusJson: string) => void;
    };
    w.__onLanPacket = (json: string) => {
      try {
        const pkt = JSON.parse(json) as SyncPacket;
        this.handlePacket(pkt);
      } catch {
        // ignore malformed packet
      }
    };
    w.__onLanRooms = (roomsJson: string) => {
      try {
        const parsed = JSON.parse(roomsJson) as DiscoveredLanRoom[];
        this.discoveredLanRooms = Array.isArray(parsed) ? parsed : [];
        this.onLanRoomsCb?.(this.discoveredLanRooms);
      } catch {
        // ignore
      }
    };
    w.__onLanStatus = (statusJson: string) => {
      try {
        const ev = JSON.parse(statusJson) as { status: string; message: string };
        if (ev.status === 'ERROR') this.setStatus('ERROR', ev.message);
        else if (ev.status === 'CONNECTED' || ev.status === 'CONECTADO' || ev.status === 'HOST_ATIVO') {
          this.setStatus('CONNECTED', ev.message);
        }
      } catch {
        // ignore
      }
    };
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

  private setStatus(next: NetworkStatus, message: string) {
    this.status = next;
    this.statusMessage = message;
    this.onStatusCb?.(next, message);
  }

  getStatus(): NetworkStatus {
    return this.status;
  }

  getStatusMessage(): string {
    return this.statusMessage;
  }

  setCallbacks(opts: {
    onJoinRequests?: (requests: JoinRequest[]) => void;
    onApprovalState?: (waiting: boolean, status: string | null, approved: boolean) => void;
    onRooms?: (rooms: OnlineRoomInfo[]) => void;
    onLanRooms?: (rooms: DiscoveredLanRoom[]) => void;
    onRemoteAudioStream?: (stream: MediaStream) => void;
    onStatus?: (status: NetworkStatus, message: string) => void;
  }) {
    this.onJoinRequestCb = opts.onJoinRequests;
    this.onApprovalStateCb = opts.onApprovalState;
    this.onRoomsCb = opts.onRooms;
    this.onLanRoomsCb = opts.onLanRooms;
    this.onRemoteAudioStreamCb = opts.onRemoteAudioStream;
    this.onStatusCb = opts.onStatus;
    this.onStatusCb?.(this.status, this.statusMessage);
    this.onLanRoomsCb?.(this.discoveredLanRooms);
  }

  hasNativeLanSupport(): boolean {
    return getLanBridge() !== null;
  }

  getLocalLanEndpoint(): string | null {
    return this.localLanEndpoint;
  }

  getDiscoveredLanRooms(): DiscoveredLanRoom[] {
    return this.discoveredLanRooms;
  }

  startLanDiscovery() {
    const bridge = getLanBridge();
    bridge?.lanStartDiscovery?.();
  }

  stopLanDiscovery() {
    const bridge = getLanBridge();
    bridge?.lanStopDiscovery?.();
  }

  connectLanByIp(hostIp: string, port: number, roomCode: string): { ok: boolean; message: string } {
    const bridge = getLanBridge();
    if (!bridge?.lanConnectHost) {
      return { ok: false, message: 'Descoberta LAN nativa disponível apenas no APK Android.' };
    }
    const cleanCode = (roomCode || 'PV-7777').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24) || 'PV-7777';
    const cleanIp = (hostIp || '').trim();
    if (!cleanIp) {
      return { ok: false, message: 'Informe o IP do celular Host (ex.: 192.168.1.15).' };
    }
    this.disconnect(true);
    this.mode = 'LAN';
    this.isHost = false;
    this.roomCode = cleanCode;
    this.nativeLanActive = true;
    this.localLanEndpoint = `${cleanIp}:${port || 8765}`;
    this.setStatus('CONNECTING', `Conectando ao Host LAN ${cleanCode} (${this.localLanEndpoint})...`);
    try {
      const res = JSON.parse(bridge.lanConnectHost(cleanIp, port || 8765, cleanCode)) as { ok: boolean; message?: string };
      if (!res.ok) {
        this.nativeLanActive = false;
        this.setStatus('ERROR', res.message || 'Falha ao conectar no Host LAN.');
        return { ok: false, message: res.message || 'Falha ao conectar.' };
      }
      window.setTimeout(() => {
        this.sendRaw({ type: 'PING', senderId: this.localId, ts: Date.now(), room: cleanCode });
      }, 350);
      return { ok: true, message: `Conectando em ${this.localLanEndpoint}...` };
    } catch {
      this.nativeLanActive = false;
      this.setStatus('ERROR', 'Erro ao chamar ponte LAN nativa.');
      return { ok: false, message: 'Erro ao chamar ponte LAN nativa.' };
    }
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

  getInviteUrl(): string {
    try {
      const base = window.location.origin + window.location.pathname;
      const modeLabel = this.mode === 'ONLINE' ? 'ONLINE' : 'LAN';
      return `${base}?room=${encodeURIComponent(this.roomCode)}&mode=${modeLabel}`;
    } catch {
      return `?room=${this.roomCode}&mode=${this.mode === 'ONLINE' ? 'ONLINE' : 'LAN'}`;
    }
  }

  getInviteText(): string {
    const modeLabel = this.mode === 'ONLINE' ? 'ONLINE' : 'LAN';
    return `Protocolo Cinza: Porto Velho | Modo ${modeLabel} | Sala: ${this.roomCode} | Link: ${this.getInviteUrl()}`;
  }

  /** Wait briefly for ICE candidates so a self-contained P2P SDP code can be copied across ANY two devices! */
  private waitIceGathering(pc: RTCPeerConnection, timeoutMs = 2200): Promise<void> {
    if (pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => {
        window.clearTimeout(timer);
        pc.removeEventListener('icegatheringstatechange', onState);
        resolve();
      };
      const onState = () => {
        if (pc.iceGatheringState === 'complete') done();
      };
      const timer = window.setTimeout(done, timeoutMs);
      pc.addEventListener('icegatheringstatechange', onState);
    });
  }

  /** Generates a portable P2P Offer Code (works across two separate phones/PCs without any backend server!). */
  async generateManualOfferCode(roomCode: string, mode: 'LAN' | 'ONLINE'): Promise<{ ok: boolean; code: string; message: string }> {
    const clean = (roomCode || this.roomCode || 'PV-7777').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24) || 'PV-7777';
    if (this.mode !== mode || !this.isHost || !this.pc) {
      if (mode === 'LAN') this.connectLan(clean, true);
      else this.hostOnlineRoom(clean, `Sala ${clean}`, 'POLICIAL');
    }
    if (!this.pc) {
      return { ok: false, code: '', message: 'WebRTC indisponível neste dispositivo/WebView.' };
    }
    try {
      this.setStatus('CONNECTING', `Gerando Código P2P da sala ${this.roomCode}...`);
      const offer = await this.pc.createOffer();
      await this.pc.setLocalDescription(offer);
      await this.waitIceGathering(this.pc, 2200);
      const payload = {
        v: 1,
        type: 'OFFER' as const,
        room: this.roomCode,
        mode: this.mode,
        sdp: this.pc.localDescription,
      };
      const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
      this.setStatus('CONNECTED', `Código P2P gerado! Envie ao amigo para ele colar em "CONECTAR CÓDIGO P2P".`);
      return { ok: true, code: encoded, message: 'Código P2P copiado/pronto para enviar ao amigo!' };
    } catch (err) {
      const msg = `Erro ao gerar Código P2P: ${err instanceof Error ? err.message : 'indisponível'}`;
      this.setStatus('ERROR', msg);
      return { ok: false, code: '', message: msg };
    }
  }

  /** Accepts either a Host's OFFER code (returns an ANSWER code to send back) or a Guest's ANSWER code (finishes P2P!). */
  async acceptManualSignalCode(rawCode: string): Promise<{ ok: boolean; answerCode?: string; message: string }> {
    const trimmed = (rawCode || '').trim();
    if (!trimmed) {
      return { ok: false, message: 'Cole um Código P2P válido primeiro.' };
    }
    try {
      const decoded = JSON.parse(decodeURIComponent(escape(atob(trimmed)))) as {
        v: number;
        type: 'OFFER' | 'ANSWER';
        room: string;
        mode: 'LAN' | 'ONLINE';
        sdp: RTCSessionDescriptionInit;
      };
      if (!decoded || !decoded.sdp || !decoded.room) {
        return { ok: false, message: 'Código P2P inválido ou corrompido.' };
      }

      if (decoded.type === 'OFFER') {
        this.disconnect(true);
        this.mode = decoded.mode === 'ONLINE' ? 'ONLINE' : 'LAN';
        this.roomCode = decoded.room;
        this.isHost = false;
        this.waitingForApproval = false;
        this.setupBroadcastChannel(decoded.room);
        const rtcOk = this.setupPeerConnection(false);
        if (!rtcOk || !this.pc) {
          return { ok: false, message: 'WebRTC indisponível neste dispositivo.' };
        }
        await this.pc.setRemoteDescription(decoded.sdp);
        const answer = await this.pc.createAnswer();
        await this.pc.setLocalDescription(answer);
        await this.waitIceGathering(this.pc, 2200);
        const ansPayload = {
          v: 1,
          type: 'ANSWER' as const,
          room: this.roomCode,
          mode: this.mode,
          sdp: this.pc.localDescription,
        };
        const answerCode = btoa(unescape(encodeURIComponent(JSON.stringify(ansPayload))));
        this.setStatus('CONNECTING', `Resposta P2P gerada para sala ${this.roomCode}. Envie este código de volta ao Host!`);
        return { ok: true, answerCode, message: 'Resposta P2P gerada! Envie de volta ao Host para conectar.' };
      }

      if (decoded.type === 'ANSWER') {
        if (!this.pc) {
          return { ok: false, message: 'Crie a sala e gere o Código P2P do Host primeiro.' };
        }
        await this.pc.setRemoteDescription(decoded.sdp);
        this.setStatus('CONNECTED', `Código de resposta aceito! Finalizando conexão P2P na sala ${this.roomCode}...`);
        return { ok: true, message: 'Conectando diretamente via WebRTC P2P!' };
      }

      return { ok: false, message: 'Tipo de código P2P desconhecido.' };
    } catch {
      return { ok: false, message: 'Não foi possível ler o código P2P. Verifique se copiou inteiro.' };
    }
  }

  connectLan(roomCode: string, asHost: boolean): { ok: boolean; roomCode: string; message: string } {
    if (this.isConnecting) {
      return { ok: false, roomCode: this.roomCode, message: 'Conexão já em andamento...' };
    }
    const cleanCode = (roomCode || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24);
    const finalCode = cleanCode || `PV-${Math.floor(1000 + Math.random() * 9000)}`;

    this.disconnect(true);
    this.isConnecting = true;
    this.mode = 'LAN';
    this.isHost = asHost;
    this.roomCode = finalCode;
    this.setStatus('CONNECTING', `Abrindo canal LAN ${finalCode}...`);

    try {
      const bridge = getLanBridge();
      if (asHost && bridge?.lanStartHost) {
        const res = JSON.parse(bridge.lanStartHost(finalCode, `HOST-${this.localId.slice(-2).toUpperCase()}`)) as {
          ok: boolean;
          ip: string;
          port: number;
          roomCode: string;
        };
        if (res.ok) {
          this.nativeLanActive = true;
          this.localLanEndpoint = `${res.ip}:${res.port}`;
          const msg = `HOST LAN ${finalCode} ONLINE em ${this.localLanEndpoint}! Outros celulares no mesmo Wi-Fi encontram sua sala automaticamente.`;
          this.setStatus('CONNECTED', msg);
          this.isConnecting = false;
          return { ok: true, roomCode: finalCode, message: msg };
        }
      }

      if (!asHost && bridge?.lanStartDiscovery) {
        bridge.lanStartDiscovery();
        const match = this.discoveredLanRooms.find((r) => r.roomCode === finalCode);
        if (match) {
          this.isConnecting = false;
          const r = this.connectLanByIp(match.hostIp, match.port, match.roomCode);
          return { ok: r.ok, roomCode: finalCode, message: r.message };
        }
      }

      const bcOk = this.setupBroadcastChannel(finalCode);
      const rtcOk = this.setupPeerConnection(asHost);

      if (asHost && rtcOk) {
        void this.createAndSendOffer();
      }

      this.isConnecting = false;
      if (bcOk || rtcOk) {
        const role = asHost ? 'HOST criado' : 'Buscando Host';
        const transport = bcOk && rtcOk ? 'WebRTC + Canal Local' : bcOk ? 'Canal Local' : 'WebRTC P2P';
        const msg = bridge
          ? `${role} LAN ${finalCode}. Aguardando beacon Wi-Fi de outro celular (ou informe o IP manualmente abaixo).`
          : `${role} LAN ${finalCode} (${transport}). Mesma janela conecta automático; para 2 celulares diferentes use o APK Android (descoberta Wi-Fi automática) ou "GERAR CÓDIGO P2P".`;
        this.setStatus(asHost ? 'CONNECTED' : 'CONNECTING', msg);
        // Ping peers immediately so joiner discovers host quickly
        this.sendRaw({ type: 'PING', senderId: this.localId, ts: Date.now(), room: finalCode });
        return { ok: true, roomCode: finalCode, message: msg };
      }

      const fallbackMsg = `LAN ${finalCode} em fallback local (sem suporte a WebRTC/BroadcastChannel neste WebView). IA ativa.`;
      this.setStatus('FALLBACK_LOCAL', fallbackMsg);
      return { ok: true, roomCode: finalCode, message: fallbackMsg };
    } catch (err) {
      this.isConnecting = false;
      const errMsg = `Falha ao iniciar LAN: ${err instanceof Error ? err.message : 'erro desconhecido'}`;
      this.setStatus('ERROR', errMsg);
      return { ok: false, roomCode: finalCode, message: errMsg };
    }
  }

  hostOnlineRoom(
    roomCode: string,
    roomName: string,
    operatorClass: OperatorClass
  ): { ok: boolean; roomCode: string; message: string } {
    if (this.isConnecting) {
      return { ok: false, roomCode: this.roomCode, message: 'Já conectando à sala...' };
    }
    const cleanCode = (roomCode || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24);
    const finalCode = cleanCode || `ON-${Math.floor(1000 + Math.random() * 9000)}`;

    this.disconnect(true);
    this.isConnecting = true;
    this.mode = 'ONLINE';
    this.isHost = true;
    this.roomCode = finalCode;
    this.reconnectAttempts = 0;

    this.onlineRooms = [
      {
        id: finalCode,
        name: (roomName || `Sala ${finalCode}`).trim().slice(0, 40),
        hostName: `HOST-${this.localId.slice(-2).toUpperCase()}`,
        players: 1,
        maxPlayers: 12,
        mode: 'PVPVE',
        isPrivate: false,
        pingMs: 22,
      },
      ...this.onlineRooms.filter((r) => r.id !== finalCode),
    ];
    this.onRoomsCb?.(this.onlineRooms);

    this.setupBroadcastChannel(finalCode);
    this.setupPeerConnection(true);
    this.setStatus('CONNECTING', `Conectando sala Online ${finalCode} ao servidor de sinalização...`);
    this.setupWebSocket(finalCode);

    this.sendRaw({
      type: 'ROOM_LIST',
      senderId: this.localId,
      ts: Date.now(),
      room: finalCode,
      rooms: this.onlineRooms,
    });
    this.isConnecting = false;
    void operatorClass;

    return {
      ok: true,
      roomCode: finalCode,
      message: `Sala Online ${finalCode} criada como HOST. Aguardando sinalização...`,
    };
  }

  requestJoinOnlineRoom(roomCode: string, playerName: string, operatorClass: OperatorClass): boolean {
    if (this.isConnecting) return false;
    const finalCode = (roomCode || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24);
    if (!finalCode) {
      this.setStatus('ERROR', 'Informe um código de sala válido antes de solicitar entrada.');
      return false;
    }

    this.disconnect(true);
    this.isConnecting = true;
    this.mode = 'ONLINE';
    this.isHost = false;
    this.roomCode = finalCode;
    this.reconnectAttempts = 0;
    this.waitingForApproval = true;
    this.approvalStatus = `Aguardando aprovação do Host na sala ${finalCode}...`;
    this.onApprovalStateCb?.(true, this.approvalStatus, false);
    this.setStatus('CONNECTING', this.approvalStatus);

    this.setupBroadcastChannel(finalCode);
    this.setupPeerConnection(false);
    this.setupWebSocket(finalCode);

    const req: JoinRequest = {
      requestId: `req-${Date.now()}`,
      playerId: this.localId,
      playerName: (playerName || '').trim() || `OPERADOR-${this.localId.slice(-2).toUpperCase()}`,
      operatorClass,
      ts: Date.now(),
    };
    this.sendRaw({
      type: 'JOIN_REQUEST',
      senderId: this.localId,
      ts: Date.now(),
      room: finalCode,
      request: req,
    });
    this.isConnecting = false;
    return true;
  }

  reconnect() {
    if (this.mode === 'OFFLINE') {
      this.setStatus('IDLE', 'Offline — crie ou entre em uma sala primeiro.');
      return;
    }
    this.reconnectAttempts = 0;
    if (this.mode === 'LAN') {
      this.connectLan(this.roomCode, this.isHost);
    } else if (this.isHost) {
      const existing = this.onlineRooms.find((r) => r.id === this.roomCode);
      this.hostOnlineRoom(this.roomCode, existing?.name || `Sala ${this.roomCode}`, 'POLICIAL');
    } else {
      this.setStatus('RECONNECTING', `Reconectando à sala ${this.roomCode}...`);
      this.setupWebSocket(this.roomCode);
    }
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
    if (this.pc) {
      void this.createAndSendOffer(req.playerId);
    }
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

  /** Helper so Host can preview/test the real approval alert flow without a second device */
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

  private setupBroadcastChannel(room: string): boolean {
    if (typeof BroadcastChannel === 'undefined') return false;
    try {
      this.bc = new BroadcastChannel(`protocolo-cinza-net-${room}`);
      this.bc.onmessage = (ev: MessageEvent<SyncPacket>) => this.handlePacket(ev.data);
      return true;
    } catch {
      this.bc = null;
      return false;
    }
  }

  private setupWebSocket(room: string) {
    this.lastWsRoom = room;
    this.clearReconnectTimer();

    if (!this.wsUrl || !/^wss?:\/\//i.test(this.wsUrl)) {
      this.setStatus(
        'CONNECTED',
        `Sala ${room} criada (HOST P2P pronto!). Use "GERAR CÓDIGO P2P" para conectar outro aparelho ou informe um WSS em CONFIG.`
      );
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      this.setStatus(
        'FALLBACK_LOCAL',
        `Sem internet detectada. Sala ${room} ativa em fallback local (BroadcastChannel + IA).`
      );
      return;
    }

    try {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;
      this.wsEverOpened = false;

      const openTimeout = window.setTimeout(() => {
        if (ws.readyState === WebSocket.CONNECTING) {
          try {
            ws.close();
          } catch {
            // noop
          }
          if (this.mode === 'ONLINE') {
            this.setStatus(
              'FALLBACK_LOCAL',
              `Servidor WSS não respondeu (${this.wsUrl}). Sala ${room} ativa em fallback local (BroadcastChannel + IA).`
            );
          }
        }
      }, 4500);

      ws.onopen = () => {
        window.clearTimeout(openTimeout);
        this.wsEverOpened = true;
        this.reconnectAttempts = 0;
        if (this.ws !== ws) return;
        this.setStatus(
          'CONNECTED',
          `Online conectado (${this.roomCode}) via ${this.wsUrl}`
        );
        ws.send(JSON.stringify({ type: 'PING', senderId: this.localId, ts: Date.now(), room }));
        if (this.isHost) {
          this.sendRaw({
            type: 'ROOM_LIST',
            senderId: this.localId,
            ts: Date.now(),
            room,
            rooms: this.onlineRooms,
          });
        }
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
        window.clearTimeout(openTimeout);
        if (this.mode === 'ONLINE') {
          this.setStatus(
            'FALLBACK_LOCAL',
            `Falha no WSS (${this.wsUrl}). Mantendo sala ${room} em modo fallback local + IA.`
          );
        }
      };

      ws.onclose = () => {
        window.clearTimeout(openTimeout);
        if (this.ws === ws) this.ws = null;
        if (this.mode !== 'ONLINE') return;
        if (this.wsEverOpened && this.reconnectAttempts < 3) {
          this.reconnectAttempts++;
          const delay = 1200 * this.reconnectAttempts;
          this.setStatus(
            'RECONNECTING',
            `Conexão perdida. Reconectando (${this.reconnectAttempts}/3)...`
          );
          this.reconnectTimer = window.setTimeout(() => {
            if (this.mode === 'ONLINE' && this.lastWsRoom) {
              this.setupWebSocket(this.lastWsRoom);
            }
          }, delay);
        } else if (this.status !== 'FALLBACK_LOCAL') {
          this.setStatus(
            'FALLBACK_LOCAL',
            `Servidor WSS desconectado. Sala ${room} rodando em fallback local (BroadcastChannel + IA).`
          );
        }
      };
    } catch (err) {
      this.ws = null;
      this.setStatus(
        'FALLBACK_LOCAL',
        `Erro ao abrir WebSocket (${err instanceof Error ? err.message : 'indisponível'}). Fallback local ativo.`
      );
    }
  }

  private clearReconnectTimer() {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private setupPeerConnection(isInitiator: boolean): boolean {
    if (typeof RTCPeerConnection === 'undefined') return false;
    try {
      const iceServers: RTCIceServer[] =
        this.mode === 'ONLINE' ? [{ urls: 'stun:stun.l.google.com:19302' }] : [];
      this.pc = new RTCPeerConnection({ iceServers });

      this.pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          this.sendRaw({
            type: 'RTC_ICE',
            senderId: this.localId,
            ts: Date.now(),
            room: this.roomCode,
            candidate: ev.candidate.toJSON(),
          });
        }
      };

      this.pc.onconnectionstatechange = () => {
        const st = this.pc?.connectionState;
        if (st === 'connected') {
          this.setStatus('CONNECTED', `P2P WebRTC conectado na sala ${this.roomCode}!`);
        } else if (st === 'failed') {
          this.setStatus('FALLBACK_LOCAL', `WebRTC P2P falhou; mantendo sincronia local na sala ${this.roomCode}.`);
        }
      };

      if (isInitiator) {
        const dc = this.pc.createDataChannel('protocolo-cinza-sync', { ordered: false, maxRetransmits: 0 });
        this.attachDataChannel(dc);
      } else {
        this.pc.ondatachannel = (ev) => this.attachDataChannel(ev.channel);
      }

      this.pc.ontrack = (ev) => {
        if (ev.streams && ev.streams[0]) {
          this.onRemoteAudioStreamCb?.(ev.streams[0]);
        }
      };
      return true;
    } catch {
      this.pc = null;
      return false;
    }
  }

  private async createAndSendOffer(targetPlayerId?: string) {
    if (!this.pc) return;
    try {
      const offer = await this.pc.createOffer();
      await this.pc.setLocalDescription(offer);
      this.sendRaw({
        type: 'RTC_OFFER',
        senderId: this.localId,
        targetPlayerId,
        ts: Date.now(),
        room: this.roomCode,
        sdp: offer,
      });
    } catch {
      // Safe fallback when signaling peer is not yet ready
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
    this.dc.onopen = () => {
      this.setStatus('CONNECTED', `DataChannel P2P aberto na sala ${this.roomCode}!`);
    };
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
    if (packet.targetPlayerId && packet.targetPlayerId !== this.localId) return;

    if (packet.type === 'STATE' && packet.state) {
      if (this.mode === 'ONLINE' && !this.isHost && this.waitingForApproval) return;
      this.remotePeers.set(packet.senderId, { ...packet.state, ts: Date.now() });
      if (this.status === 'CONNECTING' || this.status === 'FALLBACK_LOCAL') {
        this.setStatus('CONNECTED', `Conectado a ${this.remotePeers.size} jogador(es) na sala ${this.roomCode}.`);
      }
    } else if (packet.type === 'PING') {
      this.sendRaw({ type: 'PONG', senderId: this.localId, ts: packet.ts, room: this.roomCode });
      if (this.isHost && this.pc && this.dc?.readyState !== 'open') {
        void this.createAndSendOffer(packet.senderId);
      }
    } else if (packet.type === 'PONG') {
      this.pingMs = Math.max(4, Math.min(280, Math.round(Date.now() - packet.ts)));
      if (this.mode === 'LAN' && !this.isHost && this.status === 'CONNECTING') {
        this.setStatus('CONNECTED', `Host LAN ${this.roomCode} encontrado (${this.pingMs}ms)!`);
      }
    } else if (packet.type === 'RTC_OFFER' && packet.sdp && this.pc && !this.isHost) {
      void (async () => {
        try {
          await this.pc!.setRemoteDescription(packet.sdp!);
          const answer = await this.pc!.createAnswer();
          await this.pc!.setLocalDescription(answer);
          this.sendRaw({
            type: 'RTC_ANSWER',
            senderId: this.localId,
            targetPlayerId: packet.senderId,
            ts: Date.now(),
            room: this.roomCode,
            sdp: answer,
          });
        } catch {
          // Ignore stale SDP offer
        }
      })();
    } else if (packet.type === 'RTC_ANSWER' && packet.sdp && this.pc && this.isHost) {
      void this.pc.setRemoteDescription(packet.sdp).catch(() => {});
    } else if (packet.type === 'RTC_ICE' && packet.candidate && this.pc) {
      void this.pc.addIceCandidate(packet.candidate).catch(() => {});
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
      this.setStatus('CONNECTED', `Aprovado pelo Host na sala ${this.roomCode}!`);
    } else if (packet.type === 'JOIN_DENIED' && packet.targetPlayerId === this.localId) {
      this.waitingForApproval = false;
      this.approvalStatus = 'Entrada recusada pelo Host.';
      this.onApprovalStateCb?.(false, this.approvalStatus, false);
      this.disconnect();
      this.setStatus('ERROR', 'Sua entrada foi recusada pelo Host.');
    } else if (packet.type === 'ROOM_LIST' && packet.rooms) {
      this.onlineRooms = packet.rooms;
      this.onRoomsCb?.(this.onlineRooms);
    }
  }

  private sendRaw(packet: SyncPacket) {
    const raw = JSON.stringify(packet);
    if (this.nativeLanActive) {
      const bridge = getLanBridge();
      if (bridge?.lanSend) {
        try {
          bridge.lanSend(raw);
        } catch {
          // noop
        }
      }
    }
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

  disconnect(silent = false) {
    this.clearReconnectTimer();
    this.isConnecting = false;
    if (this.dc) {
      try {
        this.dc.close();
      } catch {
        /* noop */
      }
      this.dc = null;
    }
    if (this.pc) {
      try {
        this.pc.close();
      } catch {
        /* noop */
      }
      this.pc = null;
    }
    if (this.ws) {
      const oldWs = this.ws;
      this.ws = null;
      try {
        oldWs.onclose = null;
        oldWs.onerror = null;
        oldWs.close();
      } catch {
        /* noop */
      }
    }
    if (this.bc) {
      try {
        this.bc.close();
      } catch {
        /* noop */
      }
      this.bc = null;
    }
    this.remotePeers.clear();
    this.pendingJoinRequests = [];
    this.waitingForApproval = false;
    this.nativeLanActive = false;
    this.localLanEndpoint = null;
    getLanBridge()?.lanStop?.();
    this.mode = 'OFFLINE';
    if (!silent) {
      this.setStatus('IDLE', 'Desconectado — modo offline com IA ativa.');
    }
  }
}
