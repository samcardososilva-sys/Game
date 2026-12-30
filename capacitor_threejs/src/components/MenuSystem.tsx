import React, { useRef, useState } from 'react';
import {
  DiscoveredLanRoom,
  GameSettings,
  GraphicsQuality,
  JoinRequest,
  MenuTab,
  MissionDef,
  MusicState,
  NetworkStatus,
  OnlineRoomInfo,
  OperatorClass,
  TimeOfDay,
} from '../game/types';

interface MenuSystemProps {
  activeTab: MenuTab;
  setActiveTab: (tab: MenuTab) => void;
  selectedClass: OperatorClass;
  onSelectClass: (c: OperatorClass) => void;
  timeOfDay: TimeOfDay;
  onSelectTimeOfDay: (t: TimeOfDay) => void;
  settings: GameSettings;
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
  missions: MissionDef[];
  completedMissionIds: Set<number>;
  unlockedPhase: number;
  credits: number;
  networkMode: 'OFFLINE' | 'LAN' | 'ONLINE';
  networkStatus: NetworkStatus;
  networkMessage: string;
  activeRoomCode: string;
  isHost: boolean;
  onlineRooms: OnlineRoomInfo[];
  discoveredLanRooms: DiscoveredLanRoom[];
  nativeLanAvailable: boolean;
  localLanEndpoint: string | null;
  joinRequests: JoinRequest[];
  waitingApproval: boolean;
  approvalStatus: string | null;
  musicState: MusicState;
  onStartMission: (missionId: number) => void;
  onStartFree: () => void;
  onConnectLan: (roomCode: string, asHost: boolean) => void;
  onScanLan: () => void;
  onConnectLanByIp: (hostIp: string, port: number, roomCode: string) => void;
  onHostOnline: (roomCode: string, roomName: string) => void;
  onRequestJoinOnline: (roomCode: string, playerName: string) => void;
  onCopyInvite: () => Promise<boolean>;
  onGenerateP2PCode: (roomCode: string, mode: 'LAN' | 'ONLINE') => Promise<{ ok: boolean; code: string; message: string }>;
  onAcceptP2PCode: (code: string) => Promise<{ ok: boolean; answerCode?: string; message: string }>;
  onCopyText: (text: string) => Promise<boolean>;
  initialRoomCode?: string;
  onReconnectNetwork: () => void;
  onDisconnectNetwork: () => void;
  onApproveJoin: (requestId: string) => void;
  onDenyJoin: (requestId: string) => void;
  onSimulateJoinRequest: () => void;
  onPickMusicFolder: (files: FileList | null) => void;
  onPickMusicFiles: (files: FileList | null) => void;
  onTryOpenFolderFSAPI: () => Promise<boolean>;
  onClearMusicError: () => void;
  onMusicPrev: () => void;
  onMusicToggle: () => void;
  onMusicNext: () => void;
  onMusicVolume: (vol: number) => void;
  onMusicMute: () => void;
}

const STATUS_BADGE: Record<NetworkStatus, { label: string; cls: string }> = {
  IDLE: { label: 'OFFLINE', cls: 'net-idle' },
  CONNECTING: { label: 'CONECTANDO...', cls: 'net-connecting' },
  CONNECTED: { label: 'CONECTADO', cls: 'net-connected' },
  RECONNECTING: { label: 'RECONECTANDO...', cls: 'net-connecting' },
  FALLBACK_LOCAL: { label: 'FALLBACK LOCAL', cls: 'net-fallback' },
  ERROR: { label: 'ERRO DE REDE', cls: 'net-error' },
};

export const MenuSystem: React.FC<MenuSystemProps> = ({
  activeTab,
  setActiveTab,
  selectedClass,
  onSelectClass,
  timeOfDay,
  onSelectTimeOfDay,
  settings,
  onUpdateSettings,
  missions,
  completedMissionIds,
  unlockedPhase,
  credits,
  networkMode,
  networkStatus,
  networkMessage,
  activeRoomCode,
  isHost,
  onlineRooms,
  discoveredLanRooms,
  nativeLanAvailable,
  localLanEndpoint,
  joinRequests,
  waitingApproval,
  approvalStatus,
  musicState,
  onStartMission,
  onStartFree,
  onConnectLan,
  onScanLan,
  onConnectLanByIp,
  onHostOnline,
  onRequestJoinOnline,
  onCopyInvite,
  onGenerateP2PCode,
  onAcceptP2PCode,
  onCopyText,
  initialRoomCode,
  onReconnectNetwork,
  onDisconnectNetwork,
  onApproveJoin,
  onDenyJoin,
  onSimulateJoinRequest,
  onPickMusicFolder,
  onPickMusicFiles,
  onTryOpenFolderFSAPI,
  onClearMusicError,
  onMusicPrev,
  onMusicToggle,
  onMusicNext,
  onMusicVolume,
  onMusicMute,
}) => {
  const [selectedPhase, setSelectedPhase] = useState(1);
  const [lanRoom, setLanRoom] = useState(initialRoomCode || 'PV-7777');
  const [manualHostIp, setManualHostIp] = useState('');
  const [onlineCode, setOnlineCode] = useState(initialRoomCode || 'ON-2026');
  const [onlineName, setOnlineName] = useState('Porto Velho Tático');
  const [playerName, setPlayerName] = useState('OPERADOR');
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);
  const [p2pOutCode, setP2pOutCode] = useState('');
  const [p2pInCode, setP2pInCode] = useState('');
  const [p2pFeedback, setP2pFeedback] = useState<string | null>(null);
  const [p2pBusy, setP2pBusy] = useState(false);

  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const filesInputRef = useRef<HTMLInputElement | null>(null);

  const phaseMissions = missions.filter((m) => m.phase === selectedPhase);
  const isBusyConnecting = networkStatus === 'CONNECTING' || networkStatus === 'RECONNECTING';
  const badge = STATUS_BADGE[networkStatus];

  const handleCopy = async () => {
    const ok = await onCopyInvite();
    setCopiedMsg(ok ? 'Convite copiado!' : 'Copie manualmente o código: ' + activeRoomCode);
    window.setTimeout(() => setCopiedMsg(null), 2400);
  };

  const handleGenerateP2P = async (room: string, mode: 'LAN' | 'ONLINE') => {
    setP2pBusy(true);
    setP2pFeedback('Gerando Código P2P...');
    const res = await onGenerateP2PCode(room, mode);
    setP2pBusy(false);
    if (res.ok && res.code) {
      setP2pOutCode(res.code);
      const copied = await onCopyText(res.code);
      setP2pFeedback(copied ? '✅ Código P2P gerado e copiado! Envie ao amigo.' : '✅ Código P2P gerado! Toque em COPIAR abaixo.');
    } else {
      setP2pFeedback(`⚠️ ${res.message}`);
    }
  };

  const handleAcceptP2P = async () => {
    setP2pBusy(true);
    setP2pFeedback('Processando Código P2P...');
    const res = await onAcceptP2PCode(p2pInCode);
    setP2pBusy(false);
    if (res.ok && res.answerCode) {
      setP2pOutCode(res.answerCode);
      const copied = await onCopyText(res.answerCode);
      setP2pFeedback(copied ? '✅ Resposta P2P copiada! Envie de volta ao Host.' : '✅ Resposta P2P gerada! Copie e envie ao Host.');
    } else if (res.ok) {
      setP2pFeedback(`✅ ${res.message}`);
    } else {
      setP2pFeedback(`⚠️ ${res.message}`);
    }
  };

  // CRITICAL: Trigger file picker SYNCHRONOUSLY inside user gesture so WebView & mobile Chrome NEVER block it!
  const handleOpenFolderClick = () => {
    const supportsDirPicker =
      typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';
    if (supportsDirPicker) {
      void onTryOpenFolderFSAPI().then((handled) => {
        if (!handled) {
          filesInputRef.current?.click();
        }
      });
    } else {
      // On Android WebView & mobile browsers, webkitdirectory often fails silently — open multi-audio SAF directly!
      filesInputRef.current?.click();
    }
  };

  const handleOpenFolderLegacy = () => {
    if (folderInputRef.current) {
      folderInputRef.current.click();
    }
  };

  const renderP2PBox = (room: string, mode: 'LAN' | 'ONLINE') => (
    <div className="p2p-box">
      <div className="section-label">CONEXÃO DIRETA 2 CELULARES (SEM SERVIDOR / P2P)</div>
      <div className="pill-row">
        <button
          className="pill-btn active-sky"
          disabled={p2pBusy}
          onClick={() => void handleGenerateP2P(room, mode)}
        >
          🔑 GERAR CÓDIGO P2P
        </button>
        {p2pOutCode && (
          <button
            className="pill-btn active-runner"
            onClick={() =>
              void onCopyText(p2pOutCode).then((ok) =>
                setP2pFeedback(ok ? '✅ Código copiado!' : 'Selecione e copie o texto abaixo.')
              )
            }
          >
            📋 COPIAR CÓDIGO
          </button>
        )}
      </div>
      {p2pOutCode && (
        <textarea
          className="lan-input p2p-textarea"
          readOnly
          value={p2pOutCode}
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
      <textarea
        className="lan-input p2p-textarea"
        placeholder="Cole aqui o Código P2P recebido do amigo..."
        value={p2pInCode}
        onChange={(e) => setP2pInCode(e.target.value)}
      />
      <button
        className="pill-btn active-police"
        disabled={p2pBusy || !p2pInCode.trim()}
        onClick={() => void handleAcceptP2P()}
      >
        🤝 CONECTAR CÓDIGO P2P
      </button>
      {p2pFeedback && <div className="net-status-msg" style={{ color: '#bae6fd' }}>{p2pFeedback}</div>}
    </div>
  );

  const renderRoomStatusCard = () => (
    <div className="net-status-card">
      <div className="net-status-top">
        <span className={`net-status-pill ${badge.cls}`}>{badge.label}</span>
        {networkMode !== 'OFFLINE' && (
          <span className="room-code-badge">
            SALA: <strong>{activeRoomCode}</strong> ({isHost ? 'HOST' : 'CONVIDADO'})
          </span>
        )}
      </div>
      <div className="net-status-msg">{networkMessage}</div>
      {copiedMsg && <div className="copied-hint">✅ {copiedMsg}</div>}
      {networkMode !== 'OFFLINE' && (
        <div className="pill-row" style={{ marginTop: 6 }}>
          <button className="pill-btn active-sky" onClick={handleCopy}>
            📋 COPIAR CONVITE
          </button>
          <button className="pill-btn" onClick={onReconnectNetwork} disabled={isBusyConnecting}>
            🔄 RECONECTAR
          </button>
          <button className="pill-btn active-fire" onClick={onDisconnectNetwork}>
            ✖ DESCONECTAR
          </button>
          <button className="pill-btn active-runner" onClick={onStartFree}>
            ▶ ENTRAR EM 3D
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="lobby-overlay">
      {/* Folder picker fallback (WebKit / Chromium desktop) */}
      <input
        ref={folderInputRef}
        type="file"
        multiple
        accept="audio/*"
        style={{ display: 'none' }}
        // @ts-expect-error webkitdirectory supported by Chromium
        webkitdirectory="true"
        onChange={(e) => {
          onPickMusicFolder(e.target.files);
          e.target.value = '';
        }}
      />
      {/* Universal Multi-Audio Picker (Web mobile + Android WebView SAF OnShowFileChooser!) */}
      <input
        ref={filesInputRef}
        type="file"
        multiple
        accept="audio/*"
        style={{ display: 'none' }}
        onChange={(e) => {
          onPickMusicFiles(e.target.files);
          e.target.value = '';
        }}
      />

      <div className="lobby-panel menu-wide">
        <div className="menu-header">
          <div>
            <div className="lobby-brand">
              <span className="brand-title">PROTOCOLO CINZA</span>
              <span className="brand-badge">3D GTA</span>
            </div>
            <div className="brand-sub">
              PORTO VELHO DO SUL • {credits} CR • {completedMissionIds.size}/120 MISSÕES
            </div>
          </div>
          {activeTab !== 'HOME' && (
            <button className="mini-back-btn" onClick={() => setActiveTab('HOME')}>
              ← MENU
            </button>
          )}
        </div>

        {/* Navigation Tab Bar */}
        <div className="menu-tabs">
          {(
            [
              ['HOME', 'INÍCIO'],
              ['MISSOES', 'FASES (120)'],
              ['LAN', 'LAN WI-FI'],
              ['ONLINE', 'ONLINE'],
              ['GARAGEM', 'GARAGEM'],
              ['MUSICA', 'MÚSICA'],
              ['CONFIG', 'CONFIG'],
            ] as [MenuTab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              className={`tab-btn ${activeTab === id ? 'active' : ''}`}
              onClick={() => setActiveTab(id)}
            >
              {label}
            </button>
          ))}
        </div>

        {/* HOME */}
        {activeTab === 'HOME' && (
          <div className="menu-body">
            <div className="home-grid">
              <button className="cta-start" onClick={() => setActiveTab('MISSOES')}>
                🎯 JOGAR / FASES (120 MISSÕES)
              </button>
              <button className="menu-action-btn" onClick={() => setActiveTab('LAN')}>
                📶 SALA LAN (WI-FI LOCAL)
              </button>
              <button className="menu-action-btn" onClick={() => setActiveTab('ONLINE')}>
                🌐 SALAS ONLINE (+ APROVAÇÃO HOST)
              </button>
              <button className="menu-action-btn" onClick={onStartFree}>
                🏙 MODO LIVRE / OFFLINE
              </button>
              <button className="menu-action-btn" onClick={() => setActiveTab('GARAGEM')}>
                🚒 GARAGEM &amp; OPERADORES
              </button>
              <button className="menu-action-btn" onClick={() => setActiveTab('MUSICA')}>
                🎵 MÚSICA LOCAL ({musicState.tracksCount})
              </button>
            </div>
            <div className="pill-row" style={{ marginTop: 8 }}>
              {(['DIA', 'POR_DO_SOL', 'NOITE'] as TimeOfDay[]).map((t) => (
                <button
                  key={t}
                  className={`pill-btn ${timeOfDay === t ? 'active-sky' : ''}`}
                  onClick={() => onSelectTimeOfDay(t)}
                >
                  {t === 'DIA' ? '☀️ DIA' : t === 'POR_DO_SOL' ? '🌅 PÔR DO SOL' : '🌧️ NOITE'}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 12 PHASES / 120 MISSIONS */}
        {activeTab === 'MISSOES' && (
          <div className="menu-body">
            <div className="phase-strip">
              {Array.from({ length: 12 }, (_, i) => i + 1).map((p) => {
                const locked = p > unlockedPhase;
                return (
                  <button
                    key={p}
                    className={`phase-btn ${selectedPhase === p ? 'active' : ''} ${locked ? 'locked' : ''}`}
                    onClick={() => setSelectedPhase(p)}
                  >
                    F{p} {locked ? '🔒' : ''}
                  </button>
                );
              })}
            </div>
            <div className="mission-list">
              {phaseMissions.map((m) => {
                const done = completedMissionIds.has(m.id);
                return (
                  <div key={m.id} className="mission-card">
                    <div style={{ flex: 1 }}>
                      <div className="mission-title">
                        {done ? '✅ ' : ''}#{m.id} {m.title}
                      </div>
                      <div className="mission-sub">
                        {m.briefing} • +{m.rewardCredits} CR • {m.timeLimitSec}s
                      </div>
                    </div>
                    <button
                      className="pill-btn active-fire"
                      style={{ flex: 'none', minWidth: 74 }}
                      onClick={() => onStartMission(m.id)}
                    >
                      {done ? 'REJOGAR' : 'INICIAR'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* WI-FI LAN */}
        {activeTab === 'LAN' && (
          <div className="menu-body">
            <div className="section-label">
              {nativeLanAvailable
                ? 'REDE LOCAL ANDROID ATIVA (DESCOBERTA AUTOMÁTICA WI-FI / HOTSPOT)'
                : 'MODO NAVEGADOR — NO APK ANDROID A DESCOBERTA WI-FI É AUTOMÁTICA'}
            </div>
            <input
              className="lan-input"
              value={lanRoom}
              onChange={(e) => setLanRoom(e.target.value.toUpperCase())}
              placeholder="Código da sala (ex.: PV-7777)"
              maxLength={24}
            />
            <div className="pill-row" style={{ marginTop: 6 }}>
              <button
                className="cta-start"
                style={{ flex: 1 }}
                disabled={isBusyConnecting}
                onClick={() => onConnectLan(lanRoom, true)}
              >
                {isBusyConnecting ? 'CRIANDO...' : 'CRIAR SALA LAN (HOST)'}
              </button>
              <button
                className="menu-action-btn"
                style={{ flex: 1 }}
                onClick={onScanLan}
              >
                📡 BUSCAR HOSTS
              </button>
            </div>
            {localLanEndpoint && (
              <div className="info-note" style={{ borderColor: '#22c55e', color: '#bbf7d0' }}>
                📡 Seu Host LAN está transmitindo em: <strong>{localLanEndpoint}</strong>
              </div>
            )}
            {renderRoomStatusCard()}

            <div className="section-label" style={{ marginTop: 4 }}>
              HOSTS ENCONTRADOS NO WI-FI ({discoveredLanRooms.length})
            </div>
            {discoveredLanRooms.length === 0 ? (
              <div className="info-note">
                {nativeLanAvailable
                  ? 'Procurando celulares na mesma rede Wi-Fi ou roteador do celular... Peça ao Host para tocar em "CRIAR SALA LAN".'
                  : 'No navegador não há varredura Wi-Fi automática. No APK Android, os hosts aparecem aqui sozinhos!'}
              </div>
            ) : (
              <div className="mission-list" style={{ maxHeight: 96 }}>
                {discoveredLanRooms.map((r) => (
                  <div key={`${r.hostIp}:${r.port}`} className="mission-card">
                    <div style={{ flex: 1 }}>
                      <div className="mission-title">
                        📶 SALA {r.roomCode} • {r.hostName}
                      </div>
                      <div className="mission-sub">
                        {r.hostIp}:{r.port} • {r.players} jogador(es)
                      </div>
                    </div>
                    <button
                      className="pill-btn active-runner"
                      style={{ flex: 'none', minWidth: 82 }}
                      onClick={() => onConnectLanByIp(r.hostIp, r.port, r.roomCode)}
                    >
                      ENTRAR
                    </button>
                  </div>
                ))}
              </div>
            )}

            {nativeLanAvailable && (
              <div className="pill-row" style={{ marginTop: 4 }}>
                <input
                  className="lan-input"
                  style={{ flex: 1 }}
                  value={manualHostIp}
                  onChange={(e) => setManualHostIp(e.target.value)}
                  placeholder="Conectar por IP (ex.: 192.168.1.15)"
                />
                <button
                  className="pill-btn active-police"
                  style={{ flex: 'none', minWidth: 96 }}
                  disabled={!manualHostIp.trim()}
                  onClick={() => {
                    const [ip, portStr] = manualHostIp.trim().split(':');
                    const port = parseInt(portStr || '8765', 10) || 8765;
                    onConnectLanByIp(ip, port, lanRoom);
                  }}
                >
                  CONECTAR IP
                </button>
              </div>
            )}

            {renderP2PBox(lanRoom, 'LAN')}
          </div>
        )}

        {/* ONLINE + HOST APPROVAL */}
        {activeTab === 'ONLINE' && (
          <div className="menu-body">
            <div className="section-label">CRIAR SALA ONLINE (WEBRTC + WEBSOCKET + APROVAÇÃO DO HOST)</div>
            <div className="pill-row">
              <input
                className="lan-input"
                style={{ flex: 1 }}
                value={onlineName}
                onChange={(e) => setOnlineName(e.target.value)}
                placeholder="Nome da sala"
              />
              <input
                className="lan-input"
                style={{ width: 100 }}
                value={onlineCode}
                onChange={(e) => setOnlineCode(e.target.value.toUpperCase())}
                placeholder="Código"
              />
            </div>
            <div className="pill-row" style={{ marginTop: 4 }}>
              <button
                className="cta-start"
                style={{ flex: 1 }}
                disabled={isBusyConnecting}
                onClick={() => onHostOnline(onlineCode, onlineName)}
              >
                {isBusyConnecting ? 'CONECTANDO...' : 'CRIAR COMO HOST'}
              </button>
              <button className="pill-btn active-sky" onClick={onSimulateJoinRequest}>
                TESTAR ALERTA
              </button>
            </div>

            {renderRoomStatusCard()}
            {renderP2PBox(onlineCode, 'ONLINE')}

            {joinRequests.length > 0 && (
              <div className="approval-box">
                <div className="section-label" style={{ color: '#facc15' }}>
                  SOLICITAÇÕES PENDENTES ({joinRequests.length})
                </div>
                {joinRequests.map((req) => (
                  <div key={req.requestId} className="approval-row">
                    <span>
                      <strong>{req.playerName}</strong> ({req.operatorClass})
                    </span>
                    <div className="pill-row" style={{ flex: 'none' }}>
                      <button className="pill-btn active-runner" onClick={() => onApproveJoin(req.requestId)}>
                        APROVAR
                      </button>
                      <button className="pill-btn active-fire" onClick={() => onDenyJoin(req.requestId)}>
                        RECUSAR
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="section-label" style={{ marginTop: 6 }}>SALAS ONLINE DISPONÍVEIS</div>
            <input
              className="lan-input"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              placeholder="Seu apelido"
              style={{ marginBottom: 4 }}
            />
            {waitingApproval && <div className="info-note" style={{ color: '#facc15' }}>⏳ {approvalStatus}</div>}
            <div className="mission-list" style={{ maxHeight: 96 }}>
              {onlineRooms.map((r) => (
                <div key={r.id} className="mission-card">
                  <div style={{ flex: 1 }}>
                    <div className="mission-title">
                      {r.isPrivate ? '🔒 ' : '🌐 '}
                      {r.name} ({r.id})
                    </div>
                    <div className="mission-sub">
                      Host: {r.hostName} • {r.players}/{r.maxPlayers} • {r.pingMs}ms • {r.mode}
                    </div>
                  </div>
                  <button
                    className="pill-btn active-police"
                    style={{ flex: 'none', minWidth: 86 }}
                    disabled={isBusyConnecting}
                    onClick={() => onRequestJoinOnline(r.id, playerName)}
                  >
                    PEDIR ENTRADA
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* GARAGE & OPERATORS */}
        {activeTab === 'GARAGEM' && (
          <div className="menu-body">
            <div className="section-label">ESCOLHA A CLASSE DO OPERADOR 3D</div>
            <div className="pill-row">
              <button
                className={`pill-btn ${selectedClass === 'BOMBEIRO' ? 'active-fire' : ''}`}
                onClick={() => onSelectClass('BOMBEIRO')}
              >
                🚒 BOMBEIRO
              </button>
              <button
                className={`pill-btn ${selectedClass === 'POLICIAL' ? 'active-police' : ''}`}
                onClick={() => onSelectClass('POLICIAL')}
              >
                🚓 POLICIAL
              </button>
              <button
                className={`pill-btn ${selectedClass === 'CORREDOR' ? 'active-runner' : ''}`}
                onClick={() => onSelectClass('CORREDOR')}
              >
                🏎️ CORREDOR
              </button>
            </div>
            <div className="info-note">
              Frota disponível nas ruas para dirigir ou roubar: <strong>Viatura SUV</strong>,{' '}
              <strong>Caminhão de Bombeiros</strong>, <strong>Cupê Esportivo</strong>, <strong>Sedã Civil</strong>,{' '}
              <strong>Caminhão de Carga</strong> e <strong>Ônibus Urbano</strong> — todos com pintura automotiva,
              interior 3D e volante funcional!
            </div>
            <button className="cta-start" onClick={onStartFree}>
              ▶ SAIR DA GARAGEM EM 3D
            </button>
          </div>
        )}

        {/* LOCAL FOLDER & FILES MUSIC PLAYER */}
        {activeTab === 'MUSICA' && (
          <div className="menu-body">
            <div className="section-label">
              MÚSICA DO DISPOSITIVO ({musicState.folderName})
            </div>
            <div className="pill-row">
              <button className="cta-start" style={{ flex: 1 }} onClick={() => filesInputRef.current?.click()}>
                🎵 ESCOLHER ÁUDIOS (APK / CELULAR)
              </button>
              <button className="menu-action-btn" style={{ flex: 1 }} onClick={handleOpenFolderClick}>
                📂 ABRIR PASTA
              </button>
              <button className="pill-btn" style={{ flex: 'none', minWidth: 96 }} onClick={handleOpenFolderLegacy}>
                📁 PASTA PC
              </button>
            </div>
            {musicState.isLoading && (
              <div className="info-note" style={{ color: '#38bdf8' }}>
                ⏳ Carregando faixas de áudio...
              </div>
            )}
            {musicState.errorMessage && (
              <div className="error-inline">
                <span>⚠️ {musicState.errorMessage}</span>
                <button className="pill-btn" style={{ flex: 'none', minWidth: 28 }} onClick={onClearMusicError}>
                  OK
                </button>
              </div>
            )}
            <div className="music-box">
              <div className="mission-title">
                🎵 {musicState.currentTitle} (
                {musicState.tracksCount > 0 ? `${musicState.currentIndex + 1}/${musicState.tracksCount}` : '0'})
              </div>
              <div className="pill-row" style={{ marginTop: 6 }}>
                <button className="pill-btn" onClick={onMusicPrev}>
                  ⏮ ANT
                </button>
                <button className="pill-btn active-sky" onClick={onMusicToggle}>
                  {musicState.isPlaying ? '⏸ PAUSAR' : '▶ TOCAR'}
                </button>
                <button className="pill-btn" onClick={onMusicNext}>
                  ⏭ PULAR
                </button>
                <button
                  className={`pill-btn ${musicState.muted ? 'active-fire' : ''}`}
                  onClick={onMusicMute}
                >
                  {musicState.muted ? '🔇 MUDO' : '🔊 SOM'}
                </button>
              </div>
              <div className="slider-row">
                <span>Volume da Música (independente)</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={musicState.volume}
                  onChange={(e) => onMusicVolume(parseFloat(e.target.value))}
                />
                <span>{Math.round(musicState.volume * 100)}%</span>
              </div>
            </div>
          </div>
        )}

        {/* SETTINGS */}
        {activeTab === 'CONFIG' && (
          <div className="menu-body">
            <div className="section-label">GRÁFICOS, FPS &amp; MINIMAPA</div>
            <div className="pill-row">
              {(['BAIXO', 'MEDIO', 'ALTO'] as GraphicsQuality[]).map((q) => (
                <button
                  key={q}
                  className={`pill-btn ${settings.quality === q ? 'active-runner' : ''}`}
                  onClick={() => onUpdateSettings({ quality: q })}
                >
                  {q}
                </button>
              ))}
              {([30, 60] as (30 | 60)[]).map((fps) => (
                <button
                  key={fps}
                  className={`pill-btn ${settings.fpsCap === fps ? 'active-sky' : ''}`}
                  onClick={() => onUpdateSettings({ fpsCap: fps })}
                >
                  {fps} FPS
                </button>
              ))}
            </div>
            <div className="pill-row">
              <button
                className={`pill-btn ${settings.minimapRotate ? 'active-sky' : ''}`}
                onClick={() => onUpdateSettings({ minimapRotate: true })}
              >
                🧭 MINIMAPA: SEGUIR (ROTATIVO)
              </button>
              <button
                className={`pill-btn ${!settings.minimapRotate ? 'active-sky' : ''}`}
                onClick={() => onUpdateSettings({ minimapRotate: false })}
              >
                🗺️ MINIMAPA: NORTE FIXO
              </button>
            </div>
            <div className="slider-row">
              <span>Sensibilidade 360°</span>
              <input
                type="range"
                min={0.4}
                max={2.0}
                step={0.1}
                value={settings.cameraSensitivity}
                onChange={(e) => onUpdateSettings({ cameraSensitivity: parseFloat(e.target.value) })}
              />
              <span>{settings.cameraSensitivity.toFixed(1)}x</span>
            </div>
            <div className="slider-row">
              <span>Volume Motor / Efeitos</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.sfxVolume}
                onChange={(e) => onUpdateSettings({ sfxVolume: parseFloat(e.target.value) })}
              />
              <span>{Math.round(settings.sfxVolume * 100)}%</span>
            </div>
            <div className="slider-row">
              <span>Volume Música</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.musicVolume}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  onUpdateSettings({ musicVolume: v });
                  onMusicVolume(v);
                }}
              />
              <span>{Math.round(settings.musicVolume * 100)}%</span>
            </div>
            <div className="section-label">SERVIDOR WEBSOCKET ONLINE (SINALIZAÇÃO)</div>
            <input
              className="lan-input"
              value={settings.wsServerUrl}
              onChange={(e) => onUpdateSettings({ wsServerUrl: e.target.value })}
              placeholder="wss://seu-servidor-sinalizacao"
            />
          </div>
        )}
      </div>
    </div>
  );
};
