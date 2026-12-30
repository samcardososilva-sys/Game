import { MissionCategory, MissionDef, MissionGoalType, MissionRuntimeState, OperatorClass, VehicleKind } from './types';

const STORAGE_KEY = 'protocolo_cinza_mission_progress_v1';

const SECTOR_NAMES = [
  'Centro Cívico',
  'Docas do Sul',
  'Viaduto Norte',
  'Distrito Industrial',
  'Terminal de Carga',
  'Orla Portuária',
  'Avenida Central',
  'Estação de Ônibus',
  'Pátio de Contêineres',
  'Complexo Alfandegário',
  'Torre de Controle',
  'Operação Protocolo Cinza',
];

const POLICE_TEMPLATES: { title: string; brief: string; goal: MissionGoalType; req: number }[] = [
  { title: 'Bloqueio Tático', brief: 'Chegue ao cruzamento indicado com a sirene ligada e contenha a área.', goal: 'REACH_ZONE', req: 1 },
  { title: 'Interceptação Rápida', brief: 'Impeça os suspeitos no setor usando sua viatura ou combate corpo a corpo.', goal: 'STOP_SUSPECTS', req: 2 },
  { title: 'Escolta de Comboio', brief: 'Avance rapidamente até o ponto de encontro para liberar o comboio.', goal: 'REACH_ZONE', req: 1 },
  { title: 'Cerco no Porto', brief: 'Neutralize ou afaste agitadores próximos às docas.', goal: 'STOP_SUSPECTS', req: 3 },
];

const FIRE_TEMPLATES: { title: string; brief: string; goal: MissionGoalType; req: number }[] = [
  { title: 'Foco Industrial', brief: 'Use o jato d’água (a pé ou no caminhão) para extinguir os focos.', goal: 'EXTINGUISH', req: 1 },
  { title: 'Contenção Química', brief: 'Apague rapidamente os focos de incêndio na avenida portuária.', goal: 'EXTINGUISH', req: 2 },
  { title: 'Resgate em Fumaça', brief: 'Alcance a zona crítica para abrir corredor seguro aos civis.', goal: 'REACH_ZONE', req: 1 },
  { title: 'Incêndio Múltiplo', brief: 'Controle todos os focos ativos antes que o tempo acabe.', goal: 'EXTINGUISH', req: 3 },
];

const RUNNER_TEMPLATES: { title: string; brief: string; goal: MissionGoalType; req: number; veh?: VehicleKind }[] = [
  { title: 'Fuga em Alta Velocidade', brief: 'Atinge mais de 75 km/h com o veículo para despistar a patrulha.', goal: 'ESCAPE_SPEED', req: 1 },
  { title: 'Roubo de Carga', brief: 'Roube ou entre em um Caminhão de Carga e leve até o ponto verde.', goal: 'STEAL_DELIVER', req: 1, veh: 'CARGO_TRUCK' },
  { title: 'Linha de Fuga Urbana', brief: 'Assuma o controle de um Ônibus Urbano e alcance o terminal sul.', goal: 'STEAL_DELIVER', req: 1, veh: 'CITY_BUS' },
  { title: 'Exfiltração Noturna', brief: 'Roube um veículo rápido e chegue ao ponto de extração.', goal: 'STEAL_DELIVER', req: 1, veh: 'RUNNER_COUPE' },
];

const WAYPOINTS: [number, number][] = [
  [0, 32],
  [24, 24],
  [-48, 0],
  [48, 0],
  [0, -48],
  [0, 48],
  [-48, 48],
  [48, 48],
  [-96, 0],
  [96, 0],
  [0, -96],
  [0, 96],
  [-120, -120],
  [120, -120],
  [72, 120],
  [-72, 120],
  [118, -28],
  [-96, 96],
];

/** Builds all 120 progressive missions grouped into 12 phases (10 missions per phase). */
export function generateAllMissions(): MissionDef[] {
  const list: MissionDef[] = [];
  for (let phase = 1; phase <= 12; phase++) {
    const sector = SECTOR_NAMES[phase - 1];
    for (let idx = 1; idx <= 10; idx++) {
      const id = (phase - 1) * 10 + idx;
      const wp = WAYPOINTS[(id + phase) % WAYPOINTS.length];
      const mod = (idx - 1) % 3;

      let category: MissionCategory;
      let recommendedClass: OperatorClass;
      let title: string;
      let briefing: string;
      let goalType: MissionGoalType;
      let requiredCount: number;
      let targetVehicleKind: VehicleKind | undefined;

      if (mod === 0) {
        const t = FIRE_TEMPLATES[(phase + idx) % FIRE_TEMPLATES.length];
        category = 'BOMBEIRO';
        recommendedClass = 'BOMBEIRO';
        title = `${sector}: ${t.title}`;
        briefing = t.brief;
        goalType = t.goal;
        requiredCount = Math.min(3, t.req);
      } else if (mod === 1) {
        const t = POLICE_TEMPLATES[(phase + idx) % POLICE_TEMPLATES.length];
        category = 'POLICIA';
        recommendedClass = 'POLICIAL';
        title = `${sector}: ${t.title}`;
        briefing = t.brief;
        goalType = t.goal;
        requiredCount = t.req + Math.floor((phase - 1) / 5);
      } else {
        const t = RUNNER_TEMPLATES[(phase + idx) % RUNNER_TEMPLATES.length];
        category = 'CORREDOR';
        recommendedClass = 'CORREDOR';
        title = `${sector}: ${t.title}`;
        briefing = t.brief;
        goalType = t.goal;
        requiredCount = t.req;
        targetVehicleKind = t.veh;
      }

      list.push({
        id,
        phase,
        indexInPhase: idx,
        title,
        briefing,
        category,
        recommendedClass,
        goalType,
        targetX: wp[0],
        targetZ: wp[1],
        targetVehicleKind,
        requiredCount,
        timeLimitSec: Math.max(75, 165 - phase * 4),
        rewardCredits: 150 + phase * 45 + idx * 15,
      });
    }
  }
  return list;
}

interface PersistedProgress {
  completedIds: number[];
  unlockedPhase: number;
  credits: number;
}

export class MissionManager {
  readonly missions: MissionDef[] = generateAllMissions();
  private completedIds = new Set<number>();
  private unlockedPhase = 1;
  private credits = 500;
  private active: MissionDef | null = null;
  private progress = 0;
  private remainingSec = 180;
  private banner: string | null = null;
  private bannerTimer = 0;

  constructor() {
    this.load();
  }

  private load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<PersistedProgress>;
      if (Array.isArray(parsed.completedIds)) {
        this.completedIds = new Set(parsed.completedIds.filter((n) => typeof n === 'number'));
      }
      if (typeof parsed.unlockedPhase === 'number') {
        this.unlockedPhase = Math.max(1, Math.min(12, parsed.unlockedPhase));
      }
      if (typeof parsed.credits === 'number') {
        this.credits = Math.max(0, parsed.credits);
      }
    } catch {
      // Ignore storage restrictions
    }
  }

  private save() {
    try {
      const data: PersistedProgress = {
        completedIds: Array.from(this.completedIds),
        unlockedPhase: this.unlockedPhase,
        credits: this.credits,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage restrictions
    }
  }

  startMission(id: number): MissionDef | null {
    const found = this.missions.find((m) => m.id === id);
    if (!found) return null;
    this.active = found;
    this.progress = 0;
    this.remainingSec = found.timeLimitSec;
    this.banner = `Fase ${found.phase} — Missão ${found.id}/120 iniciada!`;
    this.bannerTimer = 3.5;
    return found;
  }

  startNextAvailable(): MissionDef {
    const next = this.missions.find((m) => m.phase <= this.unlockedPhase && !this.completedIds.has(m.id)) || this.missions[0];
    return this.startMission(next.id)!;
  }

  clearActive() {
    this.active = null;
    this.progress = 0;
  }

  getActive(): MissionDef | null {
    return this.active;
  }

  tick(dt: number): boolean {
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.banner = null;
    }
    if (!this.active) return false;
    this.remainingSec = Math.max(0, this.remainingSec - dt);
    if (this.remainingSec === 0) {
      this.banner = `Tempo esgotado na Missão ${this.active.id}. Tentando novamente...`;
      this.bannerTimer = 3.5;
      this.remainingSec = this.active.timeLimitSec;
      this.progress = 0;
    }
    return false;
  }

  advanceGoal(type: MissionGoalType, amount = 1): MissionDef | null {
    if (!this.active || this.active.goalType !== type) return null;
    this.progress = Math.min(this.active.requiredCount, this.progress + amount);
    if (this.progress >= this.active.requiredCount) {
      return this.completeCurrent();
    }
    return null;
  }

  private completeCurrent(): MissionDef | null {
    if (!this.active) return null;
    const finished = this.active;
    if (!this.completedIds.has(finished.id)) {
      this.completedIds.add(finished.id);
    }
    this.credits += finished.rewardCredits;

    const phaseDone = this.missions
      .filter((m) => m.phase === finished.phase)
      .every((m) => this.completedIds.has(m.id));
    if (phaseDone && finished.phase < 12) {
      this.unlockedPhase = Math.max(this.unlockedPhase, finished.phase + 1);
    } else if (finished.indexInPhase >= 3 && finished.phase < 12) {
      // Allow smooth campaign progression after completing key missions in a phase
      this.unlockedPhase = Math.max(this.unlockedPhase, finished.phase + 1);
    }

    this.banner = `✓ Missão ${finished.id}/120 concluída! +${finished.rewardCredits} CR`;
    this.bannerTimer = 4.5;
    this.save();

    // Auto-queue next mission cleanly
    const next = this.missions.find((m) => m.id === finished.id + 1);
    this.active = next || null;
    this.progress = 0;
    this.remainingSec = next ? next.timeLimitSec : 0;
    return finished;
  }

  getRuntimeState(): MissionRuntimeState {
    return {
      activeMission: this.active,
      progress: this.progress,
      goal: this.active ? this.active.requiredCount : 1,
      remainingSec: this.remainingSec,
      completedIds: Array.from(this.completedIds),
      unlockedPhase: this.unlockedPhase,
      credits: this.credits,
      lastCompletionText: this.banner,
    };
  }

  getPhaseLabel(): string {
    if (!this.active) return 'Modo Livre';
    return `Fase ${this.active.phase} — Missão ${this.active.id}/120`;
  }

  getProgressText(): string {
    if (!this.active) return `${this.completedIds.size}/120 concluídas`;
    return `${this.progress}/${this.active.requiredCount}`;
  }

  getBanner(): string | null {
    return this.banner;
  }

  getCredits(): number {
    return this.credits;
  }

  getCompletedSet(): Set<number> {
    return this.completedIds;
  }

  getUnlockedPhase(): number {
    return this.unlockedPhase;
  }

  getRemainingSec(): number {
    return this.remainingSec;
  }
}
