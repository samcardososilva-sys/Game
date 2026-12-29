import React, { useRef, useState } from 'react';
import {
  GameSettings,
  GraphicsQuality,
  JoinRequest,
  MenuTab,
  MissionDef,
  MusicState,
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
  onlineRooms: OnlineRoomInfo[];
  joinRequests: JoinRequest[];
  waitingApproval: boolean;
  approvalStatus: string | null;
  musicState: MusicState;
  onStartMission: (missionId: number) => void;
  onStartFree: () => void;
  onConnectLan: (roomCode: string, asHost: boolean) => void;
  onHostOnline: (roomCode: string, roomName: string) => void;
  onRequestJoinOnline: (roomCode: string, playerName: string) => void;
  onApproveJoin: (requestId: string) => void;
  onDenyJoin: (requestId: string) => void;
  onSimulateJoinRequest: () => void;
  onPickMusicFolder: (files: FileList | null) => void;
  onMusicPrev: () => void;
  onMusicToggle: () => void;
  onMusicNext: () => void;
  onMusicVolume: (vol: number) => void;
  onMusicMute: () => void;
}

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
  onlineRooms,
  joinRequests,
  waitingApproval,
  approvalStatus,
  musicState,
  onStartMission,
  onStartFree,
  onConnectLan,
  onHostOnline,
  onRequestJoinOnline,
  onApproveJoin,
  onDenyJoin,
  onSimulateJoinRequest,
  onPickMusicFolder,
  onMusicPrev,
  onMusicToggle,
  onMusicNext,
  onMusicVolume,
  onMusicMute,
}) => {
  const [selectedPhase, setSelectedPhase] = useState(1);
  const [lanRoom, setLanRoom] = useState('PV-7777');
  const [onlineCode, setOnlineCode] = useState('ON-2026');
  const [onlineName, setOnlineName] = useState('Porto Velho Tático');
  const [playerName, setPlayerName] = useState('OPERADOR');
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  const phaseMissions = missions.filter((m) => m.phase === selectedPhase);

  return (
    <div className="lobby-overlay">
      {/* Hidden Folder Picker Input for Local Phone Music */}
      <input
        ref={folderInputRef}
        type="file"
        multiple
        accept="audio/*"
        style={{ display: 'none' }}
        // @ts-expect-error webkitdirectory is supported by Chromium / Android WebView
        webkitdirectory="true"
        onChange={(e) => onPickMusicFolder(e.target.files)}
      />

      <div className="lobby-panel menu-wide">
        <div className="menu-header">
          <div>
            <div className="lobby-brand">
              <span className="brand-title">PROTOCOLO CINZA</span>
              <span className="brand-badge">3D GTA</span>
            </div>
            <div className="brand-sub">PORTO VELHO DO SUL • {credits} CR • {completedMissionIds.size}/120 MISSÕES</div>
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
            <div className="section-label">CONEXÃO DIRETA WI-FI DOMÉSTICO (WEBRTC + BROADCAST FALLBACK)</div>
            <input
              className="lan-input"
              value={lanRoom}
              onChange={(e) => setLanRoom(e.target.value.toUpperCase())}
              placeholder="Código da sala ou IP LAN (ex.: PV-7777)"
              maxLength={24}
            />
            <div className="pill-row" style={{ marginTop: 8 }}>
              <button className="cta-start" style={{ flex: 1 }} onClick={() => onConnectLan(lanRoom, true)}>
                CRIAR SALA LAN (HOST)
              </button>
              <button className="menu-action-btn" style={{ flex: 1 }} onClick={() => onConnectLan(lanRoom, false)}>
                ENTRAR NA SALA LAN
              </button>
            </div>
            <div className="info-note">
              Todos os jogadores conectados na mesma sala veem o personagem 3D exato, animações (andar, correr, socar, roubar/entrar e dirigir veículos) e colisões em tempo real.
            </div>
          </div>
        )}

        {/* ONLINE + HOST APPROVAL */}
        {activeTab === 'ONLINE' && (
          <div className="menu-body">
            <div className="section-label">CRIAR SALA ONLINE (EXIGE APROVAÇÃO DO HOST)</div>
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
            <div className="pill-row" style={{ marginTop: 6 }}>
              <button className="cta-start" style={{ flex: 1 }} onClick={() => onHostOnline(onlineCode, onlineName)}>
                CRIAR COMO HOST
              </button>
              <button className="pill-btn active-sky" onClick={onSimulateJoinRequest}>
                TESTAR ALERTA APROVAÇÃO
              </button>
            </div>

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

            <div className="section-label" style={{ marginTop: 8 }}>SALAS ONLINE DISPONÍVEIS</div>
            <input
              className="lan-input"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              placeholder="Seu apelido"
              style={{ marginBottom: 6 }}
            />
            {waitingApproval && <div className="info-note" style={{ color: '#facc15' }}>⏳ {approvalStatus}</div>}
            <div className="mission-list" style={{ maxHeight: 112 }}>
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
              Frota disponível nas ruas para dirigir ou roubar: <strong>Viatura SUV</strong>, <strong>Caminhão de Bombeiros</strong>, <strong>Cupê Esportivo</strong>, <strong>Sedã Civil</strong>, <strong>Caminhão de Carga</strong> e <strong>Ônibus Urbano</strong> — todos com interior 3D e volante funcional!
            </div>
            <button className="cta-start" onClick={onStartFree}>
              ▶ SAIR DA GARAGEM EM 3D
            </button>
          </div>
        )}

        {/* LOCAL FOLDER MUSIC PLAYER */}
        {activeTab === 'MUSICA' && (
          <div className="menu-body">
            <div className="section-label">PASTA DE MÚSICAS DO CELULAR ({musicState.folderName})</div>
            <button className="cta-start" onClick={() => folderInputRef.current?.click()}>
              📂 ESCOLHER PASTA DE MÚSICAS
            </button>
            <div className="music-box">
              <div className="mission-title">
                🎵 {musicState.currentTitle} ({musicState.tracksCount > 0 ? `${musicState.currentIndex + 1}/${musicState.tracksCount}` : '0'})
              </div>
              <div className="pill-row" style={{ marginTop: 6 }}>
                <button className="pill-btn" onClick={onMusicPrev}>⏮ ANT</button>
                <button className="pill-btn active-sky" onClick={onMusicToggle}>
                  {musicState.isPlaying ? '⏸ PAUSAR' : '▶ TOCAR'}
                </button>
                <button className="pill-btn" onClick={onMusicNext}>⏭ PULAR</button>
                <button className={`pill-btn ${musicState.muted ? 'active-fire' : ''}`} onClick={onMusicMute}>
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
            <div className="section-label">GRÁFICOS &amp; FPS</div>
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
