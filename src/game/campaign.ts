import {
  CommandGrade,
  Firefighter,
  FirefighterPerkId,
  SquadTeam,
  TacticalGameState,
} from './types';

export interface PerkDefinition {
  id: FirefighterPerkId;
  name: string;
  description: string;
}

export const PERK_CATALOG: Record<FirefighterPerkId, PerkDefinition> = {
  veteran_hose: {
    id: 'veteran_hose',
    name: 'Jato de Contenção',
    description: 'Combate com mangueira/extintor ganha +1 de poder de supressão e linha protegida dura 2 turnos.',
  },
  iron_lungs: {
    id: 'iron_lungs',
    name: 'Controle Respiratório',
    description: 'Consumo de ar do EPR reduzido em 35% sob fumaça densa.',
  },
  risk_sense: {
    id: 'risk_sense',
    name: 'Leitura de Risco',
    description: 'Resiste a choques elétricos e isola registros/quadros sem risco adicional.',
  },
  fast_extract: {
    id: 'fast_extract',
    name: 'Extração Ágil',
    description: 'Transporta vítimas por apenas 1 PA por célula e estabiliza +15% vitalidade.',
  },
  rapid_breach: {
    id: 'rapid_breach',
    name: 'Entrada Forçada',
    description: 'Arromba portas, rompe divisórias e remove escombros por 1 PA sem dano estrutural extra.',
  },
  tactical_ap: {
    id: 'tactical_ap',
    name: 'Condicionamento Elite',
    description: 'Aumenta a reserva de ação operacional para 5 PA por turno.',
  },
};

export interface RosterMember {
  id: string;
  number: number;
  name: string;
  rank: string;
  callsign: string;
  archetype: string;
  bio: string;
  accentColor: string;
  specialtyLabel: string;
  preferredSquad: SquadTeam;
  xp: number;
  level: number;
  skillPoints: number;
  perks: FirefighterPerkId[];
  /** 0 = Apto; 1–2 = Ferido em recuperação (se escalado, entra com 70 HP e 3 PA) */
  injuryMissionsRemaining: number;
  /** Disponível apenas no Modo Rigoroso caso o bombeiro caia sem resgate */
  kia: boolean;
  missionsCompleted: number;
  victimsRescued: number;
}

export interface MissionHistoryEntry {
  bestGrade: CommandGrade;
  bestScore: number;
  bestTurns: number;
  runs: number;
}

export interface CampaignState {
  day: number;
  reputation: number;
  hardcoreMode: boolean;
  trainingUsedThisCycle: boolean;
  roster: RosterMember[];
  completedMissions: Record<string, MissionHistoryEntry>;
  operationsLog: string[];
}

const CAMPAIGN_STORAGE_KEY = 'comando_incendio_campaign_v2';
const GRADE_ORDER: Record<CommandGrade, number> = { S: 5, A: 4, B: 3, C: 2, F: 1 };

export function createInitialCampaignState(): CampaignState {
  return {
    day: 1,
    reputation: 100,
    hardcoreMode: false,
    trainingUsedThisCycle: false,
    roster: [
      {
        id: 'ff_1',
        number: 1,
        name: 'Sgt. Marcos Silva',
        rank: 'Sargento',
        callsign: '1 · Marcos',
        archetype: 'Veterano de Combate',
        bio: '18 anos de linha de frente. Excepcional na mangueira e rescaldo, mas sente o desgaste físico em calor prolongado.',
        accentColor: '#38BDF8',
        specialtyLabel: 'Combate a Incêndio',
        preferredSquad: 'alfa',
        xp: 40,
        level: 1,
        skillPoints: 0,
        perks: ['veteran_hose'],
        injuryMissionsRemaining: 0,
        kia: false,
        missionsCompleted: 0,
        victimsRescued: 0,
      },
      {
        id: 'ff_2',
        number: 2,
        name: 'Cb. Helena Costa',
        rank: 'Cabo',
        callsign: '2 · Helena',
        archetype: 'Especialista em Salvamento',
        bio: 'Referência em busca sob visibilidade zero com câmera térmica e extração segura de moradores.',
        accentColor: '#F59E0B',
        specialtyLabel: 'Busca e Salvamento',
        preferredSquad: 'bravo',
        xp: 30,
        level: 1,
        skillPoints: 0,
        perks: [],
        injuryMissionsRemaining: 0,
        kia: false,
        missionsCompleted: 0,
        victimsRescued: 0,
      },
      {
        id: 'ff_3',
        number: 3,
        name: 'Sd. Rafael Moura',
        rank: 'Soldado',
        callsign: '3 · Rafael',
        archetype: 'Novato Vigoroso',
        bio: 'Recém-formado com ótimo preparo físico e coragem para arrombamentos, ainda ganhando experiência tática.',
        accentColor: '#F97316',
        specialtyLabel: 'Intervenção e Arrombamento',
        preferredSquad: 'alfa',
        xp: 0,
        level: 1,
        skillPoints: 0,
        perks: ['rapid_breach'],
        injuryMissionsRemaining: 0,
        kia: false,
        missionsCompleted: 0,
        victimsRescued: 0,
      },
      {
        id: 'ff_4',
        number: 4,
        name: 'Sd. Beatriz Lima',
        rank: 'Soldado',
        callsign: '4 · Beatriz',
        archetype: 'Avaliadora de Riscos & APH',
        bio: 'Combina triagem médica em campo com leitura técnica de instalações elétricas, gás e colapsos.',
        accentColor: '#22C55E',
        specialtyLabel: 'APH e Gestão de Riscos',
        preferredSquad: 'bravo',
        xp: 20,
        level: 1,
        skillPoints: 0,
        perks: ['risk_sense'],
        injuryMissionsRemaining: 0,
        kia: false,
        missionsCompleted: 0,
        victimsRescued: 0,
      },
    ],
    completedMissions: {},
    operationsLog: [
      'Estação 01 ativa. Guarnição pronta para despacho sob informações preliminares.',
    ],
  };
}

export function loadCampaignState(): CampaignState {
  if (typeof window === 'undefined') return createInitialCampaignState();
  try {
    const raw = window.localStorage.getItem(CAMPAIGN_STORAGE_KEY);
    if (!raw) return createInitialCampaignState();
    const parsed = JSON.parse(raw) as Partial<CampaignState>;
    const fallback = createInitialCampaignState();
    return {
      day: typeof parsed.day === 'number' ? parsed.day : fallback.day,
      reputation: typeof parsed.reputation === 'number' ? parsed.reputation : fallback.reputation,
      hardcoreMode: Boolean(parsed.hardcoreMode),
      trainingUsedThisCycle: Boolean(parsed.trainingUsedThisCycle),
      roster: Array.isArray(parsed.roster) && parsed.roster.length === 4 ? parsed.roster : fallback.roster,
      completedMissions:
        parsed.completedMissions && typeof parsed.completedMissions === 'object'
          ? parsed.completedMissions
          : {},
      operationsLog: Array.isArray(parsed.operationsLog) ? parsed.operationsLog.slice(0, 12) : fallback.operationsLog,
    };
  } catch {
    return createInitialCampaignState();
  }
}

export function saveCampaignState(campaign: CampaignState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CAMPAIGN_STORAGE_KEY, JSON.stringify(campaign));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function toggleCampaignHardcore(campaign: CampaignState): CampaignState {
  const next: CampaignState = {
    ...campaign,
    hardcoreMode: !campaign.hardcoreMode,
  };
  saveCampaignState(next);
  return next;
}

export function treatFirefighterAtStation(campaign: CampaignState, ffId: string): CampaignState {
  const cost = 20;
  const member = campaign.roster.find((r) => r.id === ffId);
  if (!member || member.kia || member.injuryMissionsRemaining <= 0 || campaign.reputation < cost) {
    return campaign;
  }
  const next: CampaignState = {
    ...campaign,
    reputation: campaign.reputation - cost,
    roster: campaign.roster.map((r) =>
      r.id === ffId ? { ...r, injuryMissionsRemaining: 0 } : r,
    ),
    operationsLog: [
      `Dia ${campaign.day}: ${member.name} recebeu atendimento médico intensivo e voltou a ficar apto (-${cost} prestígio).`,
      ...campaign.operationsLog,
    ].slice(0, 12),
  };
  saveCampaignState(next);
  return next;
}

export function trainFirefighterAtStation(campaign: CampaignState, ffId: string): CampaignState {
  if (campaign.trainingUsedThisCycle) return campaign;
  const member = campaign.roster.find((r) => r.id === ffId);
  if (!member || member.kia) return campaign;

  let xp = member.xp + 50;
  let level = member.level;
  let skillPoints = member.skillPoints;
  while (xp >= level * 100) {
    xp -= level * 100;
    level += 1;
    skillPoints += 1;
  }

  const next: CampaignState = {
    ...campaign,
    trainingUsedThisCycle: true,
    roster: campaign.roster.map((r) =>
      r.id === ffId ? { ...r, xp, level, skillPoints } : r,
    ),
    operationsLog: [
      `Dia ${campaign.day}: ${member.name} concluiu simulado de treinamento (+50 XP${level > member.level ? ` · Nível ${level}!` : ''}).`,
      ...campaign.operationsLog,
    ].slice(0, 12),
  };
  saveCampaignState(next);
  return next;
}

export function unlockPerkForFirefighter(
  campaign: CampaignState,
  ffId: string,
  perkId: FirefighterPerkId,
): CampaignState {
  const member = campaign.roster.find((r) => r.id === ffId);
  if (!member || member.kia || member.skillPoints <= 0 || member.perks.includes(perkId)) {
    return campaign;
  }
  const next: CampaignState = {
    ...campaign,
    roster: campaign.roster.map((r) =>
      r.id === ffId
        ? {
            ...r,
            skillPoints: r.skillPoints - 1,
            perks: [...r.perks, perkId],
          }
        : r,
    ),
    operationsLog: [
      `Dia ${campaign.day}: ${member.name} desbloqueou a especialização "${PERK_CATALOG[perkId].name}".`,
      ...campaign.operationsLog,
    ].slice(0, 12),
  };
  saveCampaignState(next);
  return next;
}

export function recruitReplacementForKia(campaign: CampaignState, ffId: string): CampaignState {
  const member = campaign.roster.find((r) => r.id === ffId);
  if (!member || !member.kia) return campaign;
  const next: CampaignState = {
    ...campaign,
    roster: campaign.roster.map((r) =>
      r.id === ffId
        ? {
            ...r,
            name: `Sd. Recruta ${r.number}`,
            callsign: `${r.number} · Recruta`,
            archetype: 'Substituto de Emergência',
            bio: 'Recém-integrado à Estação 01 para recompor a guarnição após perda em serviço.',
            xp: 0,
            level: 1,
            skillPoints: 0,
            perks: [],
            injuryMissionsRemaining: 0,
            kia: false,
            missionsCompleted: 0,
            victimsRescued: 0,
          }
        : r,
    ),
    operationsLog: [
      `Dia ${campaign.day}: Novo recruta incorporado na vaga ${member.number} da Estação 01.`,
      ...campaign.operationsLog,
    ].slice(0, 12),
  };
  saveCampaignState(next);
  return next;
}

/**
 * Hydrates a fresh mission's firefighters with campaign XP, level, perks, squad, and persistent injuries.
 */
export function applyRosterToMissionFirefighters(
  baseFirefighters: Firefighter[],
  campaign: CampaignState,
): Firefighter[] {
  return baseFirefighters.map((ff) => {
    const member = campaign.roster.find((r) => r.id === ff.id);
    if (!member) return ff;

    const hasExtraAp = member.perks.includes('tactical_ap');
    const isInjured = member.injuryMissionsRemaining > 0;
    const baseMaxAp = hasExtraAp ? 5 : ff.maxAp;
    const finalMaxAp = isInjured ? Math.max(3, baseMaxAp - 1) : baseMaxAp;

    return {
      ...ff,
      name: member.name,
      callsign: member.callsign,
      archetype: member.archetype,
      bio: member.bio,
      squad: member.preferredSquad,
      xp: member.xp,
      level: member.level,
      perks: [...member.perks],
      health: isInjured ? 70 : 100,
      status: isInjured ? 'injured' : 'operational',
      maxAp: finalMaxAp,
      ap: finalMaxAp,
    };
  });
}

/**
 * Applies post-mission consequences (XP, level-ups, persistent injuries, hardcore loss, reputation, records)
 * to the persistent CampaignState.
 */
export function applyMissionOutcomeToCampaign(
  campaign: CampaignState,
  state: TacticalGameState,
): CampaignState {
  const outcome = state.outcome;
  if (!outcome) return campaign;

  const repDelta =
    outcome.grade === 'S'
      ? 45
      : outcome.grade === 'A'
        ? 30
        : outcome.grade === 'B'
          ? 20
          : outcome.grade === 'C'
            ? 10
            : -15;

  const updatedRoster = campaign.roster.map((member) => {
    const unit = state.firefighters.find((f) => f.id === member.id);
    if (!unit) return member;

    // Natural recovery if unit was healthy this mission
    let injury = Math.max(0, member.injuryMissionsRemaining - 1);
    let kia = member.kia;

    if (unit.status === 'incapacitated') {
      if (campaign.hardcoreMode) {
        kia = true;
      } else {
        injury = 2;
      }
    } else if (unit.status === 'injured' || unit.health <= 55) {
      injury = Math.max(injury, 1);
    }

    let xp = member.xp + (kia ? 0 : outcome.xpEarnedPerFirefighter);
    let level = member.level;
    let skillPoints = member.skillPoints;
    while (xp >= level * 100) {
      xp -= level * 100;
      level += 1;
      skillPoints += 1;
    }

    return {
      ...member,
      xp,
      level,
      skillPoints,
      injuryMissionsRemaining: injury,
      kia,
      missionsCompleted: member.missionsCompleted + (outcome.result === 'victory' ? 1 : 0),
      victimsRescued: member.victimsRescued + outcome.victimsRescued,
    };
  });

  const prevHist = campaign.completedMissions[state.mission.id];
  const nextHist: MissionHistoryEntry = {
    bestGrade:
      !prevHist || GRADE_ORDER[outcome.grade] > GRADE_ORDER[prevHist.bestGrade]
        ? outcome.grade
        : prevHist.bestGrade,
    bestScore: Math.max(prevHist?.bestScore ?? 0, outcome.score),
    bestTurns:
      outcome.result === 'victory'
        ? Math.min(prevHist?.bestTurns ?? 999, outcome.turnsTaken)
        : prevHist?.bestTurns ?? 999,
    runs: (prevHist?.runs ?? 0) + 1,
  };

  const summary = `Dia ${campaign.day}: ${state.mission.title} — ${outcome.classification} (Nota ${outcome.grade}, ${outcome.victimsRescued}/${outcome.victimsTotal} vítimas).`;

  const next: CampaignState = {
    ...campaign,
    day: campaign.day + 1,
    reputation: Math.max(0, campaign.reputation + repDelta),
    trainingUsedThisCycle: false,
    roster: updatedRoster,
    completedMissions: {
      ...campaign.completedMissions,
      [state.mission.id]: nextHist,
    },
    operationsLog: [summary, ...campaign.operationsLog].slice(0, 12),
  };
  saveCampaignState(next);
  return next;
}
