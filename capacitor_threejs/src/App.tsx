import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ProtocoloCinzaEngine } from './game/Scene3D';
import { MissionManager } from './game/MissionSystem';
import { MenuSystem } from './components/MenuSystem';
import {
  CameraMode,
  DiscoveredLanRoom,
  GameSettings,
  HudTelemetry,
  JoinRequest,
  MenuTab,
  MusicState,
  OnlineRoomInfo,
  OperatorClass,
  TimeOfDay,
} from './game/types';

const INITIAL_HUD: HudTelemetry = {
  inMenu: true,
  isPaused: false,
  fps: 60,
  timerText: 'LIVRE',
  policeScore: 120,
  fireScore: 90,
  syndicateScore: 75,
  pingMs: 14,
  networkMode: 'OFFLINE',
  networkStatus: 'IDLE',
  networkMessage: 'Offline — modo local com IA ativa.',
  roomLabel: 'PV-7777',
  isHost: true,
  playersOnline: 4,
  radioChannel: 'ESQUADRA',
  pttActive: false,
  gpsLabel: 'PORTO SUL • LOCAL',
  bodycamOn: false,
  cameraMode: 'TPS_CLOSE',
  cameraManualActive: false,
  timeOfDay: 'NOITE',
  operatorClass: 'BOMBEIRO',
  inVehicle: false,
  activeVehicleLabel: null,
  activeVehicleKind: null,
  nearVehicleLabel: null,
  nearFire: false,
  speedKmh: 0,
  rpmRatio: 0,
  nitroOrWater: 100,
  integrity: 100,
  hp: 100,
  damageFlash: 0,
  sirenOn: false,
  isDrifting: false,
  animState: 'IDLE',
  playerX: -0.85,
  playerZ: 2.0,
  playerYaw: 0.35,
  cameraYaw: 0.35,
  activeObjective: 'Apague os focos no Porto',
  missionLabel: 'Modo Livre',
  missionProgressText: '0/120',
  missionRewardCredits: 0,
  missionBanner: null,
  credits: 500,
  blips: [],
  firesActive: 3,
};

const CAMERA_LABELS: Record<CameraMode, string> = {
  COCKPIT: 'INTERIOR 3D',
  TPS_CLOSE: 'OMBRO GTA',
  TPS_FAR: 'CHASE CAM',
  CINEMATIC: 'CINEMA',
};

function drawMinimap(canvas: HTMLCanvasElement, hud: HudTelemetry, rotateWithPlayer: boolean) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const cx = w / 2;
  const cy = h / 2;
  const scale = 0.50;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#09111f';
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.translate(cx, cy);
  if (rotateWithPlayer) {
    // Rotate world under the player so forward (camera heading) always points UP!
    ctx.rotate(hud.cameraYaw - Math.PI);
  }

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 3.5;
  for (const r of [-144, -96, -48, 0, 48, 96, 144]) {
    const rx = (r - hud.playerX) * scale;
    const rz = (r - hud.playerZ) * scale;
    ctx.beginPath();
    ctx.moveTo(rx, -160);
    ctx.lineTo(rx, 160);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-160, rz);
    ctx.lineTo(160, rz);
    ctx.stroke();
  }

  // Harbor ocean south edge
  const seaY = (162 - hud.playerZ) * scale;
  ctx.fillStyle = '#0c4a6e';
  ctx.fillRect(-190, seaY, 380, 140);

  for (const b of hud.blips) {
    const bx = (b.x - hud.playerX) * scale;
    const bz = (b.z - hud.playerZ) * scale;
    if (Math.hypot(bx, bz) > w * 0.48) continue;
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.arc(bx, bz, b.size * 0.75, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle North indicator dot when map rotates
  if (rotateWithPlayer) {
    ctx.fillStyle = '#ef4444';
    ctx.font = 'bold 8px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('N', 0, -w * 0.41);
  }
  ctx.restore();

  // Player directional arrow
  ctx.save();
  ctx.translate(cx, cy);
  if (!rotateWithPlayer) {
    ctx.rotate(Math.PI - hud.playerYaw);
  }
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(0, -6.5);
  ctx.lineTo(-4.5, 5);
  ctx.lineTo(4.5, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

async function copyTextReliably(text: string): Promise<boolean> {
  const bridge = (window as unknown as { AndroidBridge?: { copyToClipboard?: (t: string) => boolean } })
    .AndroidBridge;
  if (bridge?.copyToClipboard) {
    try {
      return Boolean(bridge.copyToClipboard(text));
    } catch {
      // fall through
    }
  }
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through
    }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export const App: React.FC = () => {
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hudFilesInputRef = useRef<HTMLInputElement | null>(null);
  const engineRef = useRef<ProtocoloCinzaEngine | null>(null);

  const [hud, setHud] = useState<HudTelemetry>(INITIAL_HUD);
  const [menuTab, setMenuTab] = useState<MenuTab>('HOME');
  const [selectedClass, setSelectedClass] = useState<OperatorClass>('BOMBEIRO');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('NOITE');
  const selectedClassRef = useRef<OperatorClass>('BOMBEIRO');
  const timeOfDayRef = useRef<TimeOfDay>('NOITE');
  selectedClassRef.current = selectedClass;
  timeOfDayRef.current = timeOfDay;

  const fallbackMissions = useMemo(() => new MissionManager().missions, []);
  const [settings, setSettings] = useState<GameSettings>({
    quality: 'MEDIO',
    fpsCap: 60,
    cameraSensitivity: 1.0,
    hudScale: 1.0,
    sfxVolume: 0.65,
    voiceVolume: 0.85,
    musicVolume: 0.65,
    wsServerUrl: '',
    gpsEnabled: true,
    minimapRotate: true,
  });
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const [musicDrawerOpen, setMusicDrawerOpen] = useState(false);
  const [musicState, setMusicState] = useState<MusicState>({
    tracksCount: 0,
    currentIndex: 0,
    currentTitle: 'Nenhuma faixa carregada',
    isPlaying: false,
    isLoading: false,
    errorMessage: null,
    volume: 0.65,
    muted: false,
    broadcasting: false,
    folderName: 'Nenhuma pasta selecionada',
  });
  const [onlineRooms, setOnlineRooms] = useState<OnlineRoomInfo[]>([]);
  const [discoveredLanRooms, setDiscoveredLanRooms] = useState<DiscoveredLanRoom[]>([]);
  const [joinRequests, setJoinRequests] = useState<JoinRequest[]>([]);
  const [waitingApproval, setWaitingApproval] = useState(false);
  const [approvalStatus, setApprovalStatus] = useState<string | null>(null);

  const [initialRoomCode, setInitialRoomCode] = useState<string | undefined>(undefined);
  const [steerUi, setSteerUi] = useState<number>(0);
  const [gasPressed, setGasPressed] = useState(false);
  const [brakePressed, setBrakePressed] = useState(false);

  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const joyPointerId = useRef<number | null>(null);
  const joyCenter = useRef({ x: 0, y: 0 });
  const camPointerId = useRef<number | null>(null);
  const camLastPos = useRef({ x: 0, y: 0 });

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const r = params.get('room');
      const m = params.get('mode');
      if (r) {
        const clean = r.trim().toUpperCase();
        setInitialRoomCode(clean);
        if (m === 'ONLINE') setMenuTab('ONLINE');
        else if (m === 'LAN') setMenuTab('LAN');
      }
    } catch {
      // noop
    }
  }, []);

  useEffect(() => {
    const canvas = glCanvasRef.current;
    if (!canvas) return;
    const engine = new ProtocoloCinzaEngine(canvas, (nextHud) => {
      setHud(nextHud);
      if (minimapRef.current && !nextHud.inMenu) {
        drawMinimap(minimapRef.current, nextHud, settingsRef.current.minimapRotate);
      }
    });
    engineRef.current = engine;
    setOnlineRooms(engine.network.getOnlineRooms());
    engine.music.subscribe((ms) => setMusicState(ms));
    engine.network.setCallbacks({
      onJoinRequests: (reqs) => setJoinRequests(reqs),
      onRooms: (rooms) => setOnlineRooms(rooms),
      onLanRooms: (rooms) => setDiscoveredLanRooms(rooms),
      onApprovalState: (waiting, status, approved) => {
        setWaitingApproval(waiting);
        setApprovalStatus(status);
        if (approved) {
          engine.startFreeOrMission(null, selectedClassRef.current, timeOfDayRef.current);
        }
      },
      onRemoteAudioStream: (stream) => engine.music.attachRemoteBroadcastStream(stream),
      onStatus: (status, message) => {
        setHud((prev) => ({ ...prev, networkStatus: status, networkMessage: message }));
      },
    });
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Automatically scan Wi-Fi LAN hosts while the player views the LAN tab
  useEffect(() => {
    const net = engineRef.current?.network;
    if (!net) return;
    if (hud.inMenu && menuTab === 'LAN') {
      net.startLanDiscovery();
    } else {
      net.stopLanDiscovery();
    }
  }, [hud.inMenu, menuTab]);

  // Desktop keyboard controls (WASD + Shift + Space + E + C + F + Esc/P)
  useEffect(() => {
    const keys = new Set<string>();
    const syncKeys = () => {
      if (!engineRef.current) return;
      const moveX =
        (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) -
        (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const moveY =
        (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
        (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      engineRef.current.setInput({
        moveX,
        moveY,
        sprintOrDrift: keys.has('ShiftLeft') || keys.has('ShiftRight'),
        actionHeld: keys.has('Space'),
      });
    };
    const onDown = (e: KeyboardEvent) => {
      keys.add(e.code);
      if (e.code === 'KeyE') engineRef.current?.toggleEnterExitVehicle();
      if (e.code === 'KeyF') engineRef.current?.toggleSiren();
      if (e.code === 'KeyC') engineRef.current?.cycleCameraMode();
      if (e.code === 'Escape' || e.code === 'KeyP') engineRef.current?.togglePause();
      syncKeys();
    };
    const onUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
      syncKeys();
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  const handleUpdateSettings = (partial: Partial<GameSettings>) => {
    const next = { ...settings, ...partial };
    setSettings(next);
    engineRef.current?.applySettings(partial);
  };

  const handlePickMusicFiles = (files: FileList | null) => {
    const stream = engineRef.current?.music.loadFolderFiles(files) || null;
    if (stream) {
      engineRef.current?.network.attachMusicBroadcastStream(stream);
    }
  };

  const handleTryOpenFolderFSAPI = async (): Promise<boolean> => {
    if (!engineRef.current) return false;
    const res = await engineRef.current.music.openDirectoryWithFSAPI();
    if (res.stream) {
      engineRef.current.network.attachMusicBroadcastStream(res.stream);
    }
    return res.supported;
  };

  const handleBodycamToggle = async () => {
    const stream = await engineRef.current?.toggleBodycam();
    if (videoRef.current) {
      videoRef.current.srcObject = stream || null;
      if (stream) {
        try {
          await videoRef.current.play();
        } catch {
          // noop
        }
      }
    }
  };

  // Virtual Analog Joystick with Deadzone (0.12) & smooth curve
  const onJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    joyPointerId.current = e.pointerId;
    const rect = e.currentTarget.getBoundingClientRect();
    joyCenter.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoystick(e.clientX, e.clientY);
  };
  const onJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    updateJoystick(e.clientX, e.clientY);
  };
  const onJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    joyPointerId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    engineRef.current?.setInput({ moveX: 0, moveY: 0 });
  };
  const updateJoystick = (clientX: number, clientY: number) => {
    const maxR = 38;
    const deadzone = 0.12;
    const dx = clientX - joyCenter.current.x;
    const dy = clientY - joyCenter.current.y;
    const dist = Math.hypot(dx, dy);
    const clamp = dist > maxR ? maxR / dist : 1;
    const ox = dx * clamp;
    const oy = dy * clamp;
    setKnobOffset({ x: ox, y: oy });

    const normDist = Math.min(1, dist / maxR);
    if (normDist < deadzone) {
      engineRef.current?.setInput({ moveX: 0, moveY: 0 });
      return;
    }
    const scaled = Math.pow((normDist - deadzone) / (1 - deadzone), 1.35);
    const dirX = dx / (dist || 1);
    const dirY = -dy / (dist || 1);
    engineRef.current?.setInput({ moveX: dirX * scaled, moveY: dirY * scaled });
  };

  // Full 360° Yaw + Pitch Touch Look Camera (auto-returns to follow mode after 1.8s idle)
  const onCamDown = (e: React.PointerEvent<HTMLDivElement>) => {
    camPointerId.current = e.pointerId;
    camLastPos.current = { x: e.clientX, y: e.clientY };
  };
  const onCamMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (camPointerId.current !== e.pointerId) return;
    const dx = e.clientX - camLastPos.current.x;
    const dy = e.clientY - camLastPos.current.y;
    camLastPos.current = { x: e.clientX, y: e.clientY };
    engineRef.current?.adjustCamera360(-dx * 0.0085, dy * 0.0055);
  };
  const onCamUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (camPointerId.current === e.pointerId) camPointerId.current = null;
  };

  const actionLabel = hud.inVehicle
    ? selectedClass === 'BOMBEIRO'
      ? 'CANHÃO'
      : selectedClass === 'POLICIAL'
      ? 'BLOQUEIO'
      : 'NITRO'
    : selectedClass === 'BOMBEIRO'
    ? 'JATO/SOCAR'
    : 'SOCAR';

  return (
    <div className="game-shell">
      <canvas ref={glCanvasRef} className="gl-canvas" />

      {/* Universal Audio File Picker for Gameplay HUD Drawer (works on Android WebView SAF!) */}
      <input
        ref={hudFilesInputRef}
        type="file"
        multiple
        accept="audio/*"
        style={{ display: 'none' }}
        onChange={(e) => {
          handlePickMusicFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Red Damage Vignette Flash on crash / punch hit */}
      {hud.damageFlash > 0.02 && (
        <div
          className="damage-vignette"
          style={{ opacity: Math.min(0.75, hud.damageFlash * 0.72) }}
        />
      )}

      {/* Portrait Orientation Lock Prompt */}
      <div className="rotate-overlay">
        <div className="rotate-icon">📱</div>
        <div className="rotate-title">GIRE O CELULAR</div>
        <div className="rotate-sub">
          Protocolo Cinza: Porto Velho roda exclusivamente em 3D horizontal (paisagem).
        </div>
      </div>

      {/* Full Glassmorphism Menu overlaid on live 3D orbiting city */}
      {hud.inMenu && (
        <MenuSystem
          activeTab={menuTab}
          setActiveTab={setMenuTab}
          selectedClass={selectedClass}
          onSelectClass={(c) => {
            setSelectedClass(c);
            engineRef.current?.setOperatorClass(c);
          }}
          timeOfDay={timeOfDay}
          onSelectTimeOfDay={(t) => {
            setTimeOfDay(t);
            engineRef.current?.setTimeOfDay(t);
          }}
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          missions={
            engineRef.current?.missions.missions.length
              ? engineRef.current.missions.missions
              : fallbackMissions
          }
          completedMissionIds={engineRef.current?.missions.getCompletedSet() || new Set()}
          unlockedPhase={engineRef.current?.missions.getUnlockedPhase() || 1}
          credits={hud.credits}
          networkMode={hud.networkMode}
          networkStatus={hud.networkStatus}
          networkMessage={hud.networkMessage}
          activeRoomCode={hud.roomLabel}
          isHost={hud.isHost}
          onlineRooms={onlineRooms}
          discoveredLanRooms={discoveredLanRooms}
          nativeLanAvailable={engineRef.current?.network.hasNativeLanSupport() ?? false}
          localLanEndpoint={engineRef.current?.network.getLocalLanEndpoint() ?? null}
          joinRequests={joinRequests}
          waitingApproval={waitingApproval}
          approvalStatus={approvalStatus}
          musicState={musicState}
          onStartMission={(id) => engineRef.current?.startFreeOrMission(id, selectedClass, timeOfDay)}
          onStartFree={() => engineRef.current?.startFreeOrMission(null, selectedClass, timeOfDay)}
          onConnectLan={(code, host) => {
            // Keep player in the LAN tab so they immediately see status, room code, copy invite & reconnect!
            engineRef.current?.network.connectLan(code, host);
          }}
          onScanLan={() => engineRef.current?.network.startLanDiscovery()}
          onConnectLanByIp={(ip, port, code) => {
            engineRef.current?.network.connectLanByIp(ip, port, code);
          }}
          onHostOnline={(code, name) => {
            // Keep player in the ONLINE tab so they see room code, signaling status & approval alerts!
            engineRef.current?.network.hostOnlineRoom(code, name, selectedClass);
          }}
          onRequestJoinOnline={(code, name) => {
            engineRef.current?.network.requestJoinOnlineRoom(code, name, selectedClass);
          }}
          onCopyInvite={async () => {
            const text = engineRef.current?.network.getInviteText() || hud.roomLabel;
            return copyTextReliably(text);
          }}
          onGenerateP2PCode={async (code, mode) => {
            if (!engineRef.current) return { ok: false, code: '', message: 'Motor ainda inicializando.' };
            return engineRef.current.network.generateManualOfferCode(code, mode);
          }}
          onAcceptP2PCode={async (code) => {
            if (!engineRef.current) return { ok: false, message: 'Motor ainda inicializando.' };
            return engineRef.current.network.acceptManualSignalCode(code);
          }}
          onCopyText={copyTextReliably}
          initialRoomCode={initialRoomCode}
          onReconnectNetwork={() => engineRef.current?.network.reconnect()}
          onDisconnectNetwork={() => engineRef.current?.network.disconnect()}
          onApproveJoin={(id) => engineRef.current?.network.approveJoinRequest(id)}
          onDenyJoin={(id) => engineRef.current?.network.denyJoinRequest(id)}
          onSimulateJoinRequest={() => engineRef.current?.network.simulateIncomingJoinRequest()}
          onPickMusicFolder={handlePickMusicFiles}
          onPickMusicFiles={handlePickMusicFiles}
          onTryOpenFolderFSAPI={handleTryOpenFolderFSAPI}
          onClearMusicError={() => engineRef.current?.music.clearError()}
          onMusicPrev={() => engineRef.current?.music.prev()}
          onMusicToggle={() => engineRef.current?.music.togglePlayPause()}
          onMusicNext={() => engineRef.current?.music.next()}
          onMusicVolume={(v) => engineRef.current?.music.setVolume(v)}
          onMusicMute={() => engineRef.current?.music.toggleMute()}
        />
      )}

      {/* Active Gameplay Landscape HUD */}
      {!hud.inMenu && (
        <div className="hud-layer">
          {/* Full-screen 360° Yaw/Pitch drag surface behind buttons */}
          <div
            className="hud-touch-area"
            onPointerDown={onCamDown}
            onPointerMove={onCamMove}
            onPointerUp={onCamUp}
            onPointerCancel={onCamUp}
          />

          {/* Pause Modal Overlay */}
          {hud.isPaused && (
            <div className="pause-overlay">
              <div className="pause-card">
                <div className="brand-title" style={{ fontSize: 20, marginBottom: 4 }}>
                  JOGO PAUSADO
                </div>
                <div className="mission-sub" style={{ marginBottom: 12 }}>
                  {hud.networkMode !== 'OFFLINE'
                    ? `Sala ${hud.roomLabel} (${hud.networkStatus})`
                    : 'Modo Offline • Porto Velho do Sul'}
                </div>
                <button className="cta-start" onClick={() => engineRef.current?.togglePause()}>
                  ▶ CONTINUAR
                </button>
                <button className="menu-action-btn" onClick={() => engineRef.current?.restartCurrentMode()}>
                  🔄 REINICIAR PARTIDA
                </button>
                <button className="menu-action-btn" onClick={() => engineRef.current?.returnToMenu()}>
                  ☰ VOLTAR AO MENU
                </button>
              </div>
            </div>
          )}

          {/* Host Join Approval Live Alert in Gameplay */}
          {joinRequests.length > 0 && (
            <div className="live-approval-toast">
              <span>
                🔔 <strong>{joinRequests[0].playerName}</strong> quer entrar na sala ({joinRequests[0].operatorClass})
              </span>
              <button
                className="pill-btn active-runner"
                onClick={() => engineRef.current?.network.approveJoinRequest(joinRequests[0].requestId)}
              >
                APROVAR
              </button>
              <button
                className="pill-btn active-fire"
                onClick={() => engineRef.current?.network.denyJoinRequest(joinRequests[0].requestId)}
              >
                RECUSAR
              </button>
            </div>
          )}

          {/* Top-Left: Menu, Pause, Network Ping, Radio Channel & GPS */}
          <div className="hud-top-left">
            <div className="hud-chip-row">
              <button className="back-btn" onClick={() => engineRef.current?.returnToMenu()} aria-label="Menu">
                ☰
              </button>
              <button className="back-btn" onClick={() => engineRef.current?.togglePause()} aria-label="Pausar">
                ⏸
              </button>
              <div className="telemetry-pill">
                {hud.networkMode} {hud.pingMs}ms • {hud.playersOnline} JOG • {hud.fps} FPS
              </div>
              <button className="cam-toggle-btn" onClick={() => engineRef.current?.cycleRadioChannel()}>
                📻 {hud.radioChannel}
              </button>
            </div>
            <div className="gps-pill">
              📍 {hud.gpsLabel} • {hud.credits} CR
            </div>
          </div>

          {/* Top-Center: Scoreboard + Mission Progress */}
          <div className="hud-top-center">
            <div className="scoreboard">
              <span className="score-pol">POL {hud.policeScore}</span>
              <span className="score-timer">{hud.timerText}</span>
              <span className="score-fire">BMB {hud.fireScore}</span>
              <span className="score-sin">SIN {hud.syndicateScore}</span>
            </div>
            <div className="objective-pill">
              {hud.missionLabel} ({hud.missionProgressText}) • {hud.activeObjective}
            </div>
            {hud.missionBanner && <div className="mission-banner">{hud.missionBanner}</div>}
          </div>

          {/* Top-Right: Camera Cycle, Auto/Manual indicator, Music Drawer & On-Demand Bodycam PIP */}
          <div className="hud-top-right">
            <div className="hud-chip-row">
              <button className="cam-toggle-btn" onClick={() => engineRef.current?.cycleCameraMode()}>
                🎥 {CAMERA_LABELS[hud.cameraMode]} {hud.cameraManualActive ? '(LIVRE)' : ''}
              </button>
              <button
                className={`cam-toggle-btn ${musicDrawerOpen ? 'active' : ''}`}
                onClick={() => setMusicDrawerOpen(!musicDrawerOpen)}
              >
                🎵
              </button>
              <button
                className={`cam-toggle-btn ${hud.bodycamOn ? 'active' : ''}`}
                onClick={handleBodycamToggle}
              >
                {hud.bodycamOn ? '● CAM' : '📷 CAM'}
              </button>
            </div>

            {musicDrawerOpen && (
              <div className="hud-music-drawer">
                <div className="mission-title" style={{ fontSize: 10 }}>
                  {musicState.currentTitle}
                </div>
                {musicState.errorMessage && (
                  <div style={{ fontSize: 9, color: '#fca5a5' }}>⚠️ {musicState.errorMessage}</div>
                )}
                <div className="pill-row">
                  <button
                    className="pill-btn"
                    style={{ minWidth: 32 }}
                    onClick={() => hudFilesInputRef.current?.click()}
                  >
                    📂
                  </button>
                  <button
                    className="pill-btn"
                    style={{ minWidth: 32 }}
                    onClick={() => engineRef.current?.music.prev()}
                  >
                    ⏮
                  </button>
                  <button
                    className="pill-btn active-sky"
                    style={{ minWidth: 32 }}
                    onClick={() => engineRef.current?.music.togglePlayPause()}
                  >
                    {musicState.isPlaying ? '⏸' : '▶'}
                  </button>
                  <button
                    className="pill-btn"
                    style={{ minWidth: 32 }}
                    onClick={() => engineRef.current?.music.next()}
                  >
                    ⏭
                  </button>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={musicState.volume}
                  onChange={(e) => engineRef.current?.music.setVolume(parseFloat(e.target.value))}
                />
              </div>
            )}

            <div className="bodycam-pip" style={{ display: hud.bodycamOn ? 'block' : 'none' }}>
              <video ref={videoRef} playsInline muted />
              <span className="bodycam-rec">REC • 15FPS</span>
            </div>
          </div>

          {/* Bottom-Left: Steering Controls (when driving) OR Heading Joystick (on foot) + Rotating Radar Minimap */}
          <div className="hud-bottom-left">
            {hud.inVehicle ? (
              <div className="drive-steer-pad">
                <button
                  className={`drive-steer-btn ${steerUi < -0.1 ? 'active' : ''}`}
                  aria-label="Virar à esquerda"
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setSteerUi(-1);
                    engineRef.current?.setInput({ steer: -1 });
                  }}
                  onPointerUp={() => {
                    setSteerUi(0);
                    engineRef.current?.setInput({ steer: 0 });
                  }}
                  onPointerCancel={() => {
                    setSteerUi(0);
                    engineRef.current?.setInput({ steer: 0 });
                  }}
                  onPointerLeave={() => {
                    setSteerUi(0);
                    engineRef.current?.setInput({ steer: 0 });
                  }}
                >
                  ◀
                </button>
                <div
                  className="mini-wheel-indicator"
                  style={{ transform: `rotate(${steerUi * 42}deg)` }}
                  aria-hidden="true"
                >
                  ◉
                </div>
                <button
                  className={`drive-steer-btn ${steerUi > 0.1 ? 'active' : ''}`}
                  aria-label="Virar à direita"
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setSteerUi(1);
                    engineRef.current?.setInput({ steer: 1 });
                  }}
                  onPointerUp={() => {
                    setSteerUi(0);
                    engineRef.current?.setInput({ steer: 0 });
                  }}
                  onPointerCancel={() => {
                    setSteerUi(0);
                    engineRef.current?.setInput({ steer: 0 });
                  }}
                  onPointerLeave={() => {
                    setSteerUi(0);
                    engineRef.current?.setInput({ steer: 0 });
                  }}
                >
                  ▶
                </button>
              </div>
            ) : (
              <div
                className="joystick-base"
                onPointerDown={onJoyDown}
                onPointerMove={onJoyMove}
                onPointerUp={onJoyUp}
                onPointerCancel={onJoyUp}
              >
                <div
                  className="joystick-knob"
                  style={{
                    transform: `translate(calc(-50% + ${knobOffset.x}px), calc(-50% + ${knobOffset.y}px))`,
                  }}
                />
              </div>
            )}
            <div className="minimap-col">
              <div className="minimap-wrap">
                <canvas ref={minimapRef} width={84} height={84} />
              </div>
              <button
                className="minimap-toggle-btn"
                onClick={() => handleUpdateSettings({ minimapRotate: !settings.minimapRotate })}
              >
                {settings.minimapRotate ? '🧭 SEGUIR' : '🗺 NORTE'}
              </button>
            </div>
          </div>

          {/* Bottom-Right: Telemetry Card + Large Ergonomic Buttons */}
          <div className="hud-bottom-right">
            <div className="status-card">
              <div className="speed-row">
                <span className="speed-val">{hud.inVehicle ? hud.speedKmh : hud.animState}</span>
                {hud.inVehicle && (
                  <span className="gear-badge">
                    {brakePressed && hud.speedKmh <= 25
                      ? 'R'
                      : hud.speedKmh < 3
                      ? 'N'
                      : hud.speedKmh < 26
                      ? 'D1'
                      : hud.speedKmh < 52
                      ? 'D2'
                      : hud.speedKmh < 82
                      ? 'D3'
                      : hud.speedKmh < 115
                      ? 'D4'
                      : 'D5'}
                  </span>
                )}
                <span className="speed-unit">
                  {hud.inVehicle ? `KM/H • ${hud.activeVehicleLabel}` : `HP ${hud.hp}%`}
                </span>
              </div>
              <div className="bar-label">
                <span>{selectedClass === 'BOMBEIRO' ? 'ÁGUA' : 'NITRO'}</span>
                <span>{hud.nitroOrWater}%</span>
              </div>
              <div className="bar-track">
                <div className="bar-fill-nitro" style={{ width: `${hud.nitroOrWater}%` }} />
              </div>
              <div className="bar-label">
                <span>{hud.inVehicle ? 'VEÍCULO' : 'SAÚDE'}</span>
                <span>{hud.inVehicle ? hud.integrity : hud.hp}%</span>
              </div>
              <div className="bar-track">
                <div className="bar-fill-hp" style={{ width: `${hud.inVehicle ? hud.integrity : hud.hp}%` }} />
              </div>
            </div>

            {hud.inVehicle ? (
              <div className="drive-pedal-cluster">
                <div className="drive-aux-row">
                  <button
                    className={`act-btn ${hud.sirenOn ? 'danger' : ''}`}
                    onClick={() => engineRef.current?.toggleSiren()}
                  >
                    <span>🚨</span>
                    <span>{hud.sirenOn ? 'ON' : 'SIRENE'}</span>
                  </button>
                  <button
                    className="act-btn active"
                    onClick={() => {
                      setSteerUi(0);
                      setGasPressed(false);
                      setBrakePressed(false);
                      engineRef.current?.setInput({ throttle: 0, brake: 0, steer: 0 });
                      engineRef.current?.toggleEnterExitVehicle();
                    }}
                  >
                    <span>🚶</span>
                    <span>SAIR</span>
                  </button>
                  <button
                    className="act-btn"
                    onPointerDown={() => engineRef.current?.setInput({ sprintOrDrift: true })}
                    onPointerUp={() => engineRef.current?.setInput({ sprintOrDrift: false })}
                    onPointerCancel={() => engineRef.current?.setInput({ sprintOrDrift: false })}
                    onPointerLeave={() => engineRef.current?.setInput({ sprintOrDrift: false })}
                  >
                    <span>🛞</span>
                    <span>DRIFT</span>
                  </button>
                  <button
                    className="act-btn primary"
                    onPointerDown={() => {
                      engineRef.current?.setInput({ actionHeld: true });
                      engineRef.current?.triggerAttackOrAction();
                    }}
                    onPointerUp={() => engineRef.current?.setInput({ actionHeld: false })}
                    onPointerCancel={() => engineRef.current?.setInput({ actionHeld: false })}
                    onPointerLeave={() => engineRef.current?.setInput({ actionHeld: false })}
                  >
                    <span>🔥</span>
                    <span>{actionLabel}</span>
                  </button>
                </div>
                <div className="drive-pedal-row">
                  <button
                    className={`pedal-btn brake ${brakePressed ? 'pressed' : ''}`}
                    aria-label="Freio e Ré"
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      setBrakePressed(true);
                      engineRef.current?.setInput({ brake: 1 });
                    }}
                    onPointerUp={() => {
                      setBrakePressed(false);
                      engineRef.current?.setInput({ brake: 0 });
                    }}
                    onPointerCancel={() => {
                      setBrakePressed(false);
                      engineRef.current?.setInput({ brake: 0 });
                    }}
                    onPointerLeave={() => {
                      setBrakePressed(false);
                      engineRef.current?.setInput({ brake: 0 });
                    }}
                  >
                    <span className="pedal-icon">▼</span>
                    <span>FREIO / RÉ</span>
                  </button>
                  <button
                    className={`pedal-btn gas ${gasPressed ? 'pressed' : ''}`}
                    aria-label="Acelerar"
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      setGasPressed(true);
                      engineRef.current?.setInput({ throttle: 1 });
                    }}
                    onPointerUp={() => {
                      setGasPressed(false);
                      engineRef.current?.setInput({ throttle: 0 });
                    }}
                    onPointerCancel={() => {
                      setGasPressed(false);
                      engineRef.current?.setInput({ throttle: 0 });
                    }}
                    onPointerLeave={() => {
                      setGasPressed(false);
                      engineRef.current?.setInput({ throttle: 0 });
                    }}
                  >
                    <span className="pedal-icon">▲</span>
                    <span>ACELERAR</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="action-grid">
                <button
                  className={`act-btn ${hud.pttActive ? 'danger' : ''}`}
                  onPointerDown={() => engineRef.current?.setPttActive(true)}
                  onPointerUp={() => engineRef.current?.setPttActive(false)}
                  onPointerCancel={() => engineRef.current?.setPttActive(false)}
                >
                  <span>🎙</span>
                  <span>{hud.pttActive ? 'NO AR' : 'PTT'}</span>
                </button>

                <button
                  className={`act-btn ${hud.sirenOn ? 'danger' : ''}`}
                  onClick={() => engineRef.current?.toggleSiren()}
                >
                  <span>🚨</span>
                  <span>{hud.sirenOn ? 'ON' : 'SIRENE'}</span>
                </button>

                <button
                  className={`act-btn ${hud.nearVehicleLabel ? 'active' : ''}`}
                  onClick={() => engineRef.current?.toggleEnterExitVehicle()}
                >
                  <span>🚗</span>
                  <span>{hud.nearVehicleLabel ? 'ROUBAR' : 'ENTRAR'}</span>
                </button>

                <button
                  className="act-btn"
                  onPointerDown={() => engineRef.current?.setInput({ sprintOrDrift: true })}
                  onPointerUp={() => engineRef.current?.setInput({ sprintOrDrift: false })}
                  onPointerCancel={() => engineRef.current?.setInput({ sprintOrDrift: false })}
                >
                  <span>⚡</span>
                  <span>CORRER</span>
                </button>

                <button
                  className="act-btn primary"
                  style={{ gridColumn: 'span 2' }}
                  onPointerDown={() => {
                    engineRef.current?.setInput({ actionHeld: true });
                    engineRef.current?.triggerAttackOrAction();
                  }}
                  onPointerUp={() => engineRef.current?.setInput({ actionHeld: false })}
                  onPointerCancel={() => engineRef.current?.setInput({ actionHeld: false })}
                >
                  <span>👊</span>
                  <span>{actionLabel}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
