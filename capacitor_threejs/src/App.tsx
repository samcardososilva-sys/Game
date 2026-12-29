import React, { useEffect, useRef, useState } from 'react';
import { ProtocoloCinzaEngine } from './game/Scene3D';
import {
  GameMode,
  GraphicsQuality,
  HudTelemetry,
  OperatorClass,
  TimeOfDay,
} from './game/types';

const INITIAL_HUD: HudTelemetry = {
  inLobby: true,
  fps: 60,
  timerText: '05:00',
  policeScore: 120,
  fireScore: 90,
  syndicateScore: 75,
  pingMs: 14,
  playersOnline: 4,
  radioChannel: 'CH-01 BMB',
  pttActive: false,
  gpsLabel: 'PORTO SUL • LOCAL',
  bodycamOn: false,
  inVehicle: false,
  nearVehicleLabel: null,
  nearFire: false,
  speedKmh: 0,
  nitroOrWater: 100,
  integrity: 100,
  sirenOn: false,
  isDrifting: false,
  animState: 'IDLE',
  playerX: -3.8,
  playerZ: 6.0,
  playerYaw: Math.PI,
  activeObjective: 'Apague os focos no Porto',
  blips: [],
  firesActive: 3,
};

function drawMinimap(canvas: HTMLCanvasElement, hud: HudTelemetry) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const cx = w / 2;
  const cy = h / 2;
  const scale = 0.72; // px per world meter

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#09111f';
  ctx.fillRect(0, 0, w, h);

  // World roads (-48, 0, 48)
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 5;
  for (const r of [-48, 0, 48]) {
    const rx = cx + (r - hud.playerX) * scale;
    const rz = cy + (r - hud.playerZ) * scale;
    ctx.beginPath();
    ctx.moveTo(rx, 0);
    ctx.lineTo(rx, h);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, rz);
    ctx.lineTo(w, rz);
    ctx.stroke();
  }

  // Harbor sea border south (z > 88)
  const seaY = cy + (88 - hud.playerZ) * scale;
  if (seaY < h) {
    ctx.fillStyle = '#0c4a6e';
    ctx.fillRect(0, seaY, w, h - seaY);
  }

  // Blips (fires, vehicles, LAN peers, objective)
  for (const b of hud.blips) {
    const bx = cx + (b.x - hud.playerX) * scale;
    const bz = cy + (b.z - hud.playerZ) * scale;
    if (bx < 4 || bx > w - 4 || bz < 4 || bz > h - 4) continue;
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.arc(bx, bz, b.size * 0.75, 0, Math.PI * 2);
    ctx.fill();
  }

  // Player directional heading arrow
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(hud.playerYaw);
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.lineTo(-4.5, 5);
  ctx.lineTo(4.5, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export const App: React.FC = () => {
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const engineRef = useRef<ProtocoloCinzaEngine | null>(null);

  const [hud, setHud] = useState<HudTelemetry>(INITIAL_HUD);
  const [selectedClass, setSelectedClass] = useState<OperatorClass>('BOMBEIRO');
  const [selectedMode, setSelectedMode] = useState<GameMode>('PVPVE');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('NOITE');
  const [quality, setQuality] = useState<GraphicsQuality>('MEDIO');
  const [roomCode, setRoomCode] = useState('PV-7777');

  // Joystick visual knob offset
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const joyPointerId = useRef<number | null>(null);
  const joyCenter = useRef({ x: 0, y: 0 });
  const camPointerId = useRef<number | null>(null);
  const camLastX = useRef(0);

  // Initialize Three.js 3D Engine once
  useEffect(() => {
    const canvas = glCanvasRef.current;
    if (!canvas) return;
    const engine = new ProtocoloCinzaEngine(canvas, (nextHud) => {
      setHud(nextHud);
      if (minimapRef.current && !nextHud.inLobby) {
        drawMinimap(minimapRef.current, nextHud);
      }
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Desktop keyboard support (WASD + Shift + Space + E + F)
  useEffect(() => {
    const keys = new Set<string>();
    const syncKeys = () => {
      if (!engineRef.current) return;
      const moveX = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const moveY = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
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

  const handleClassSelect = (c: OperatorClass) => {
    setSelectedClass(c);
    engineRef.current?.setOperatorClass(c);
  };

  const handleSkySelect = (t: TimeOfDay) => {
    setTimeOfDay(t);
    engineRef.current?.setTimeOfDay(t);
  };

  const handleQualitySelect = (q: GraphicsQuality) => {
    setQuality(q);
    engineRef.current?.setQuality(q);
  };

  const handleStart = () => {
    engineRef.current?.startMatch(roomCode, selectedMode, selectedClass, timeOfDay, quality);
  };

  const handleBodycamToggle = async () => {
    const stream = await engineRef.current?.toggleBodycam();
    if (videoRef.current) {
      videoRef.current.srcObject = stream || null;
      if (stream) {
        try {
          await videoRef.current.play();
        } catch {
          // autoplay may be deferred until user gesture completes
        }
      }
    }
  };

  // Analog Joystick Pointer Handlers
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
    const dx = clientX - joyCenter.current.x;
    const dy = clientY - joyCenter.current.y;
    const dist = Math.hypot(dx, dy);
    const clamp = dist > maxR ? maxR / dist : 1;
    const ox = dx * clamp;
    const oy = dy * clamp;
    setKnobOffset({ x: ox, y: oy });
    engineRef.current?.setInput({ moveX: ox / maxR, moveY: -oy / maxR });
  };

  // Right-side Touch Drag Orbit Camera
  const onCamDown = (e: React.PointerEvent<HTMLDivElement>) => {
    camPointerId.current = e.pointerId;
    camLastX.current = e.clientX;
  };
  const onCamMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (camPointerId.current !== e.pointerId) return;
    const dx = e.clientX - camLastX.current;
    camLastX.current = e.clientX;
    engineRef.current?.adjustCameraYaw(-dx * 0.0085);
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
    ? 'JATO'
    : selectedClass === 'POLICIAL'
    ? 'CONTER'
    : 'FUMAÇA';

  return (
    <div className="game-shell">
      {/* Live 100% 3D Three.js Canvas */}
      <canvas ref={glCanvasRef} className="gl-canvas" />

      {/* Mandatory Landscape Prompt Overlay */}
      <div className="rotate-overlay">
        <div className="rotate-icon">📱</div>
        <div className="rotate-title">GIRE O CELULAR</div>
        <div className="rotate-sub">
          Protocolo Cinza: Porto Velho funciona exclusivamente em modo paisagem (horizontal) para melhor visão 3D em terceira pessoa.
        </div>
      </div>

      {/* Glassmorphism Lobby overlaid directly on live orbiting 3D Porto Velho city */}
      {hud.inLobby && (
        <div className="lobby-overlay">
          <div className="lobby-panel">
            <div>
              <div className="lobby-brand">
                <span className="brand-title">PROTOCOLO CINZA</span>
                <span className="brand-badge">3D WEBGL</span>
              </div>
              <div className="brand-sub">PORTO VELHO DO SUL • TERCEIRA PESSOA</div>
            </div>

            <div>
              <div className="section-label">CLASSE DO OPERADOR</div>
              <div className="pill-row">
                <button
                  className={`pill-btn ${selectedClass === 'BOMBEIRO' ? 'active-fire' : ''}`}
                  onClick={() => handleClassSelect('BOMBEIRO')}
                >
                  🚒 BOMBEIRO
                </button>
                <button
                  className={`pill-btn ${selectedClass === 'POLICIAL' ? 'active-police' : ''}`}
                  onClick={() => handleClassSelect('POLICIAL')}
                >
                  🚓 POLICIAL
                </button>
                <button
                  className={`pill-btn ${selectedClass === 'CORREDOR' ? 'active-runner' : ''}`}
                  onClick={() => handleClassSelect('CORREDOR')}
                >
                  🏎️ CORREDOR
                </button>
              </div>
            </div>

            <div>
              <div className="section-label">MODO &amp; CLIMA</div>
              <div className="pill-row">
                {(['PVPVE', 'COOP', 'PVP', 'LIVRE'] as GameMode[]).map((m) => (
                  <button
                    key={m}
                    className={`pill-btn ${selectedMode === m ? 'active-sky' : ''}`}
                    onClick={() => setSelectedMode(m)}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <div className="pill-row" style={{ marginTop: 6 }}>
                <button
                  className={`pill-btn ${timeOfDay === 'NOITE' ? 'active-sky' : ''}`}
                  onClick={() => handleSkySelect('NOITE')}
                >
                  🌧️ NOITE
                </button>
                <button
                  className={`pill-btn ${timeOfDay === 'DIA' ? 'active-sky' : ''}`}
                  onClick={() => handleSkySelect('DIA')}
                >
                  ☀️ DIA
                </button>
                {(['BAIXO', 'MEDIO', 'ALTO'] as GraphicsQuality[]).map((q) => (
                  <button
                    key={q}
                    className={`pill-btn ${quality === q ? 'active-runner' : ''}`}
                    onClick={() => handleQualitySelect(q)}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="section-label">SALA LAN / P2P (WEBRTC + BOTS IA)</div>
              <input
                className="lan-input"
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                placeholder="Ex.: PV-7777 ou IP LAN"
                maxLength={24}
              />
            </div>

            <button className="cta-start" onClick={handleStart}>
              ▶ INICIAR OPERAÇÃO 3D
            </button>
          </div>

          <div className="lobby-side-info">
            <strong>{selectedClass === 'BOMBEIRO' ? 'CORPO DE BOMBEIROS' : selectedClass === 'POLICIAL' ? 'POLÍCIA TÁTICA' : 'SINDICATO CORREDOR'}</strong>
            <br />
            {selectedClass === 'BOMBEIRO' && 'Farda refletiva, cilindro O₂ e caminhão com canhão d’água para apagar os focos do porto.'}
            {selectedClass === 'POLICIAL' && 'Viatura SUV com sirene e giroflex refletido no asfalto molhado. Contenha o sindicato.'}
            {selectedClass === 'CORREDOR' && 'Coupé turbinado com drift pesado, nitro e cortina de fumaça para despistar viaturas.'}
          </div>
        </div>
      )}

      {/* Active Gameplay Landscape HUD */}
      {!hud.inLobby && (
        <div className="hud-layer">
          <div
            className="hud-touch-area"
            onPointerDown={onCamDown}
            onPointerMove={onCamMove}
            onPointerUp={onCamUp}
            onPointerCancel={onCamUp}
          />

          {/* Top-Left: Back, LAN Telemetry & GPS */}
          <div className="hud-top-left">
            <div className="hud-chip-row">
              <button className="back-btn" onClick={() => engineRef.current?.returnToLobby()} aria-label="Voltar ao Lobby">
                ←
              </button>
              <div className="telemetry-pill">
                LAN {hud.pingMs}ms • {hud.playersOnline} JOG • {hud.fps} FPS • {hud.radioChannel}
              </div>
            </div>
            <div className="gps-pill">📍 {hud.gpsLabel}</div>
          </div>

          {/* Top-Center: 3-Faction Scoreboard & Timer */}
          <div className="hud-top-center">
            <div className="scoreboard">
              <span className="score-pol">POL {hud.policeScore}</span>
              <span className="score-timer">{hud.timerText}</span>
              <span className="score-fire">BMB {hud.fireScore}</span>
              <span className="score-sin">SIN {hud.syndicateScore}</span>
            </div>
            <div className="objective-pill">{hud.activeObjective}</div>
          </div>

          {/* Top-Right: On-Demand Bodycam PIP (OFF by default) */}
          <div className="hud-top-right">
            <button
              className={`cam-toggle-btn ${hud.bodycamOn ? 'active' : ''}`}
              onClick={handleBodycamToggle}
            >
              {hud.bodycamOn ? '● FECHAR BODYCAM' : '📷 BODYCAM PIP'}
            </button>
            <div className="bodycam-pip" style={{ display: hud.bodycamOn ? 'block' : 'none' }}>
              <video ref={videoRef} playsInline muted />
              <span className="bodycam-rec">REC • 15FPS</span>
            </div>
          </div>

          {/* Bottom-Left: Circular Radar Minimap + Analog Joystick */}
          <div className="hud-bottom-left">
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
            <div className="minimap-wrap">
              <canvas ref={minimapRef} width={84} height={84} />
            </div>
          </div>

          {/* Bottom-Right: Telemetry Card + Large Ergonomic Action Buttons */}
          <div className="hud-bottom-right">
            <div className="status-card">
              <div className="speed-row">
                <span className="speed-val">{hud.inVehicle ? hud.speedKmh : hud.animState === 'RUN' ? 'RUN' : 'A PÉ'}</span>
                <span className="speed-unit">{hud.inVehicle ? 'KM/H' : hud.firesActive + ' FOCOS'}</span>
              </div>
              <div className="bar-label">
                <span>{selectedClass === 'BOMBEIRO' ? 'ÁGUA' : 'NITRO'}</span>
                <span>{hud.nitroOrWater}%</span>
              </div>
              <div className="bar-track">
                <div className="bar-fill-nitro" style={{ width: `${hud.nitroOrWater}%` }} />
              </div>
              <div className="bar-label">
                <span>INTEGRIDADE</span>
                <span>{hud.integrity}%</span>
              </div>
              <div className="bar-track">
                <div className="bar-fill-hp" style={{ width: `${hud.integrity}%` }} />
              </div>
            </div>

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
                className={`act-btn ${hud.inVehicle || hud.nearVehicleLabel ? 'active' : ''}`}
                onClick={() => engineRef.current?.toggleEnterExitVehicle()}
              >
                <span>{hud.inVehicle ? '🚶' : '🚗'}</span>
                <span>{hud.inVehicle ? 'SAIR' : 'ENTRAR'}</span>
              </button>

              <button
                className="act-btn"
                onPointerDown={() => engineRef.current?.setInput({ sprintOrDrift: true })}
                onPointerUp={() => engineRef.current?.setInput({ sprintOrDrift: false })}
                onPointerCancel={() => engineRef.current?.setInput({ sprintOrDrift: false })}
              >
                <span>{hud.inVehicle ? '🛞' : '⚡'}</span>
                <span>{hud.inVehicle ? 'DRIFT' : 'CORRER'}</span>
              </button>

              <button
                className="act-btn primary"
                style={{ gridColumn: 'span 2' }}
                onPointerDown={() => {
                  engineRef.current?.setInput({ actionHeld: true });
                  engineRef.current?.triggerActionPulse();
                }}
                onPointerUp={() => engineRef.current?.setInput({ actionHeld: false })}
                onPointerCancel={() => engineRef.current?.setInput({ actionHeld: false })}
              >
                <span>{selectedClass === 'BOMBEIRO' ? '💦' : selectedClass === 'POLICIAL' ? '🛡' : '🔥'}</span>
                <span>{actionLabel}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
