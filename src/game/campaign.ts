import {
  canUnlockSkill,
  createEmptyActionMetrics,
  createEquipmentForClass,
  FIREFIGHTER_CLASSES,
  inferClassIdFromLegacy,
  SKILL_CATALOG,
} from './classes';
import {
  CommandGrade,
  Firefighter,
  FirefighterClassId,
  FirefighterPerkId,
  SquadTeam,
  TacticalGameState,
} from './types';

export interface PerkDefinition {
  id: FirefighterPerkId;
  name: string;
  description: string;
}

/**
 * Backward-compatible catalog view including all 6 original general perks + 15 class-tree skills.
 */
export const PERK_CATALOG: Record<FirefighterPerkId, PerkDefinition> = Object.fromEntries(
  Object.entries(SKILL_CATALOG).map(([k, v]) => [
    k,
    { id: v.id, name: v.name, description: v.description },
  ]),
) as Record<FirefighterPerkId, PerkDefinition>;

export interface RosterMember {
  id: string;
  number: number;
  name: string;
  rank: string;
  callsign: string;
  classId: FirefighterClassId;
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

export interface CampaignHumanMetrics {
  victimsRescued: number;
  victimsStabilized: number;
  victimsReferredForCare: number;
  victimsLost: number;
  firefightersInjured: number;
  firefightersSidelined: number;
  treatmentsRequired: number;
}

export type StationUpgradeId = 'abt_locker_plus';

export interface StationUpgradeDefinition {
  id: StationUpgradeId;
  name: string;
  shortName: string;
  cost: number;
  description: string;
  effectSummary: string;
}

export const STATION_UPGRADE_CATALOG: Record<StationUpgradeId, StationUpgradeDefinition> = {
  abt_locker_plus: {
    id: 'abt_locker_plus',
    name: 'Armário ABT Expandido (ABT+)',
    shortName: 'ABT Locker+',
    cost: 40,
    description:
      'Reorganiza os compartimentos laterais da ABT-04 com estoque dobrado de equipamentos extras e tanque de espuma LGE ampliado.',
    effectSummary: '+1 unidade extra de cada item no armário ABT e tanque LGE de 180 L.',
  },
};

export interface CampaignState {
  version?: number;
  day: number;
  reputation: number;
  hardcoreMode: boolean;
  trainingUsedThisCycle: boolean;
  stationUpgrades?: StationUpgradeId[];
  roster: RosterMember[];
  completedMissions: Record<string, MissionHistoryEntry>;
  humanMetrics?: CampaignHumanMetrics;
  operationsLog: string[];
}

const CAMPAIGN_STORAGE_KEY = 'comando_incendio_campaign_v2';
const GRADE_ORDER: Record<CommandGrade, number> = { S: 5, A: 4, B: 3, C: 2, F: 1 };
export const CLASS_CHANGE_REPUTATION_COST = 15;

/**
 * 4 additional qualified shift/reserve firefighters available for expanded dispatch (up to 8 total).
 * Kept separate from the 4 core starting roster slots to preserve legacy campaign saves.
 */
export const DISPATCH_RESERVE_ROSTER: RosterMember[] = [
  {
    id: 'ff_5',
    number: 5,
    name: 'Sd. Lucas Nogueira',
    rank: 'Soldado',
    callsign: '5 · Lucas',
    classId: 'combatente',
    archetype: 'Apoio de Linha Pesada',
    bio: 'Especialista em ataque combinado e sustentação de linha de mangueira em ocorrências prolongadas.',
    accentColor: '#60A5FA',
    specialtyLabel: FIREFIGHTER_CLASSES.combatente.name,
    preferredSquad: 'alfa',
    xp: 20,
    level: 1,
    skillPoints: 0,
    perks: ['veteran_hose'],
    injuryMissionsRemaining: 0,
    kia: false,
    missionsCompleted: 0,
    victimsRescued: 0,
  },
  {
    id: 'ff_6',
    number: 6,
    name: 'Cb. Carla Mendes',
    rank: 'Cabo',
    callsign: '6 · Carla',
    classId: 'produtos_perigosos',
    archetype: 'Especialista HAZMAT & LGE',
    bio: 'Treinada em contenção de inflamáveis Classe B, aplicação de manta de espuma LGE e leitura multigás.',
    accentColor: '#A855F7',
    specialtyLabel: FIREFIGHTER_CLASSES.produtos_perigosos.name,
    preferredSquad: 'bravo',
    xp: 25,
    level: 1,
    skillPoints: 0,
    perks: ['haz_detect'],
    injuryMissionsRemaining: 0,
    kia: false,
    missionsCompleted: 0,
    victimsRescued: 0,
  },
  {
    id: 'ff_7',
    number: 7,
    name: 'Sd. Diego Ferreira',
    rank: 'Soldado',
    callsign: '7 · Diego',
    classId: 'busca_salvamento',
    archetype: 'Resgatista de Altura',
    bio: 'Atua em varredura térmica e extração de vítimas por escadas e janelas em edificações de múltiplos andares.',
    accentColor: '#FBBF24',
    specialtyLabel: FIREFIGHTER_CLASSES.busca_salvamento.name,
    preferredSquad: 'alfa',
    xp: 15,
    level: 1,
    skillPoints: 0,
    perks: ['fast_extract'],
    injuryMissionsRemaining: 0,
    kia: false,
    missionsCompleted: 0,
    victimsRescued: 0,
  },
  {
    id: 'ff_8',
    number: 8,
    name: 'Sgt. Renata Souza',
    rank: 'Sargento',
    callsign: '8 · Renata',
    classId: 'salvamento_tecnico',
    archetype: 'Chefe de Arrombamento',
    bio: 'Coordena aberturas forçadas, ventilação tática e estabilização estrutural em incêndios de grande porte.',
    accentColor: '#FB923C',
    specialtyLabel: FIREFIGHTER_CLASSES.salvamento_tecnico.name,
    preferredSquad: 'bravo',
    xp: 35,
    level: 1,
    skillPoints: 0,
    perks: ['rapid_breach'],
    injuryMissionsRemaining: 0,
    kia: false,
    missionsCompleted: 0,
    victimsRescued: 0,
  },
];

export function createInitialCampaignState(): CampaignState {
  return {
    version: 3,
    day: 1,
    reputation: 100,
    hardcoreMode: false,
    trainingUsedThisCycle: false,
    stationUpgrades: [],
    roster: [
      {
        id: 'ff_1',
        number: 1,
        name: 'Sgt. Marcos Silva',
        rank: 'Sargento',
        callsign: '1 · Marcos',
        classId: 'combatente',
        archetype: 'Veterano de Combate',
        bio: '18 anos de linha de frente. Excepcional na mangueira e rescaldo, mas sente o desgaste físico em calor prolongado.',
        accentColor: '#38BDF8',
        specialtyLabel: FIREFIGHTER_CLASSES.combatente.name,
        preferredSquad: 'alfa',
        xp: 40,
        level: 1,
        skillPoints: 1,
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
        classId: 'busca_salvamento',
        archetype: 'Especialista em Salvamento',
        bio: 'Referência em busca sob visibilidade zero com câmera térmica e extração segura de moradores.',
        accentColor: '#F59E0B',
        specialtyLabel: FIREFIGHTER_CLASSES.busca_salvamento.name,
        preferredSquad: 'bravo',
        xp: 30,
        level: 1,
        skillPoints: 1,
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
        classId: 'salvamento_tecnico',
        archetype: 'Novato Vigoroso',
        bio: 'Recém-formado com ótimo preparo físico e coragem para arrombamentos, ainda ganhando experiência tática.',
        accentColor: '#F97316',
        specialtyLabel: FIREFIGHTER_CLASSES.salvamento_tecnico.name,
        preferredSquad: 'alfa',
        xp: 0,
        level: 1,
        skillPoints: 1,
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
        classId: 'aph',
        archetype: 'Avaliadora de Riscos & APH',
        bio: 'Combina triagem médica em campo com leitura técnica de instalações elétricas, gás e colapsos.',
        accentColor: '#22C55E',
        specialtyLabel: FIREFIGHTER_CLASSES.aph.name,
        preferredSquad: 'bravo',
        xp: 20,
        level: 1,
        skillPoints: 1,
        perks: ['risk_sense'],
        injuryMissionsRemaining: 0,
        kia: false,
        missionsCompleted: 0,
        victimsRescued: 0,
      },
    ],
    completedMissions: {},
    humanMetrics: {
      victimsRescued: 0,
      victimsStabilized: 0,
      victimsReferredForCare: 0,
      victimsLost: 0,
      firefightersInjured: 0,
      firefightersSidelined: 0,
      treatmentsRequired: 0,
    },
    operationsLog: [
      'Estação 01 ativa. Defina a classe e as habilidades de cada bombeiro antes de despachar a guarnição.',
    ],
  };
}

/**
 * Safely migrates any v2 / pre-class saved CampaignState without erasing XP, perks, records, or roster state.
 */
export function migrateCampaignState(rawParsed: Partial<CampaignState> | null | undefined): CampaignState {
  const fallback = createInitialCampaignState();
  if (!rawParsed || typeof rawParsed !== 'object') return fallback;

  const rawList = Array.isArray(rawParsed.roster) ? rawParsed.roster : [];

  const migratedRoster: RosterMember[] = fallback.roster.map((def, idx) => {
    const matched =
      rawList.find((r) => (r as Partial<RosterMember>)?.id === def.id) ?? rawList[idx];
    const rawItem = (matched ?? {}) as Partial<RosterMember> & { specialty?: string };
    const validClassId: FirefighterClassId =
      rawItem.classId && FIREFIGHTER_CLASSES[rawItem.classId]
        ? rawItem.classId
        : inferClassIdFromLegacy(
            rawItem.specialtyLabel,
            rawItem.specialty as Parameters<typeof inferClassIdFromLegacy>[1],
            idx,
          );
    const classDef = FIREFIGHTER_CLASSES[validClassId];
    const validPerks: FirefighterPerkId[] = Array.isArray(rawItem.perks)
      ? rawItem.perks.filter((p): p is FirefighterPerkId => Boolean(SKILL_CATALOG[p as FirefighterPerkId]))
      : [...def.perks];

    return {
      id: typeof rawItem.id === 'string' ? rawItem.id : def.id,
      number: typeof rawItem.number === 'number' ? rawItem.number : def.number,
      name: typeof rawItem.name === 'string' ? rawItem.name : def.name,
      rank: typeof rawItem.rank === 'string' ? rawItem.rank : def.rank,
      callsign: typeof rawItem.callsign === 'string' ? rawItem.callsign : def.callsign,
      classId: validClassId,
      archetype: typeof rawItem.archetype === 'string' ? rawItem.archetype : def.archetype,
      bio: typeof rawItem.bio === 'string' ? rawItem.bio : def.bio,
      accentColor: typeof rawItem.accentColor === 'string' ? rawItem.accentColor : def.accentColor,
      specialtyLabel: classDef.name,
      preferredSquad: rawItem.preferredSquad === 'bravo' ? 'bravo' : 'alfa',
      xp: typeof rawItem.xp === 'number' && Number.isFinite(rawItem.xp) ? rawItem.xp : def.xp,
      level: typeof rawItem.level === 'number' && rawItem.level >= 1 ? rawItem.level : def.level,
      skillPoints: typeof rawItem.skillPoints === 'number' && rawItem.skillPoints >= 0 ? rawItem.skillPoints : def.skillPoints,
      perks: validPerks,
      injuryMissionsRemaining:
        typeof rawItem.injuryMissionsRemaining === 'number' ? Math.max(0, rawItem.injuryMissionsRemaining) : 0,
      kia: Boolean(rawItem.kia),
      missionsCompleted: typeof rawItem.missionsCompleted === 'number' ? rawItem.missionsCompleted : 0,
      victimsRescued: typeof rawItem.victimsRescued === 'number' ? rawItem.victimsRescued : 0,
    };
  });

  return {
    version: 3,
    day: typeof rawParsed.day === 'number' ? rawParsed.day : fallback.day,
    reputation: typeof rawParsed.reputation === 'number' ? rawParsed.reputation : fallback.reputation,
    hardcoreMode: Boolean(rawParsed.hardcoreMode),
    trainingUsedThisCycle: Boolean(rawParsed.trainingUsedThisCycle),
    stationUpgrades: Array.isArray(rawParsed.stationUpgrades)
      ? rawParsed.stationUpgrades.filter(
          (u): u is StationUpgradeId => Boolean(STATION_UPGRADE_CATALOG[u as StationUpgradeId]),
        )
      : [],
    roster: migratedRoster,
    completedMissions:
      rawParsed.completedMissions && typeof rawParsed.completedMissions === 'object'
        ? rawParsed.completedMissions
        : {},
    humanMetrics: {
      victimsRescued:
        typeof rawParsed.humanMetrics?.victimsRescued === 'number'
          ? rawParsed.humanMetrics.victimsRescued
          : 0,
      victimsStabilized:
        typeof rawParsed.humanMetrics?.victimsStabilized === 'number'
          ? rawParsed.humanMetrics.victimsStabilized
          : 0,
      victimsReferredForCare:
        typeof rawParsed.humanMetrics?.victimsReferredForCare === 'number'
          ? rawParsed.humanMetrics.victimsReferredForCare
          : 0,
      victimsLost:
        typeof rawParsed.humanMetrics?.victimsLost === 'number'
          ? rawParsed.humanMetrics.victimsLost
          : 0,
      firefightersInjured:
        typeof rawParsed.humanMetrics?.firefightersInjured === 'number'
          ? rawParsed.humanMetrics.firefightersInjured
          : 0,
      firefightersSidelined:
        typeof rawParsed.humanMetrics?.firefightersSidelined === 'number'
          ? rawParsed.humanMetrics.firefightersSidelined
          : 0,
      treatmentsRequired:
        typeof rawParsed.humanMetrics?.treatmentsRequired === 'number'
          ? rawParsed.humanMetrics.treatmentsRequired
          : 0,
    },
    operationsLog: Array.isArray(rawParsed.operationsLog)
      ? rawParsed.operationsLog.slice(0, 12)
      : fallback.operationsLog,
  };
}

export function loadCampaignState(): CampaignState {
  if (typeof window === 'undefined') return createInitialCampaignState();
  try {
    const raw = window.localStorage.getItem(CAMPAIGN_STORAGE_KEY);
    if (!raw) return createInitialCampaignState();
    const parsed = JSON.parse(raw) as Partial<CampaignState>;
    return migrateCampaignState(parsed);
  } catch {
    return createInitialCampaignState();
  }
}

export function saveCampaignState(campaign: CampaignState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CAMPAIGN_STORAGE_KEY, JSON.stringify({ ...campaign, version: 3 }));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function resetCampaignState(): CampaignState {
  const fresh = createInitialCampaignState();
  saveCampaignState(fresh);
  return fresh;
}

export function toggleCampaignHardcore(campaign: CampaignState): CampaignState {
  const next: CampaignState = {
    ...campaign,
    hardcoreMode: !campaign.hardcoreMode,
  };
  saveCampaignState(next);
  return next;
}

export function getDispatchCandidateRoster(campaign: CampaignState): RosterMember[] {
  const coreIds = new Set(campaign.roster.map((m) => m.id));
  const reserves = DISPATCH_RESERVE_ROSTER.filter((r) => !coreIds.has(r.id)).map((r) => ({
    ...r,
    perks: [...r.perks],
  }));
  return [...campaign.roster, ...reserves];
}

export function hasStationUpgrade(
  campaign: CampaignState | undefined,
  upgradeId: StationUpgradeId,
): boolean {
  return Boolean(campaign?.stationUpgrades?.includes(upgradeId));
}

export function purchaseStationUpgrade(
  campaign: CampaignState,
  upgradeId: StationUpgradeId,
): CampaignState {
  const def = STATION_UPGRADE_CATALOG[upgradeId];
  if (!def) return campaign;
  if (hasStationUpgrade(campaign, upgradeId)) return campaign;
  if (campaign.reputation < def.cost) return campaign;

  const next: CampaignState = {
    ...campaign,
    reputation: campaign.reputation - def.cost,
    stationUpgrades: [...(campaign.stationUpgrades ?? []), upgradeId],
    operationsLog: [
      `Dia ${campaign.day}: Melhoria adquirida — ${def.name} (-${def.cost} prestígio).`,
      ...campaign.operationsLog,
    ].slice(0, 12),
  };
  saveCampaignState(next);
  return next;
}

export function deductCampaignReputation(
  campaign: CampaignState,
  amount: number,
  reason: string,
): CampaignState {
  const safeAmount = Math.max(0, Math.floor(amount));
  if (safeAmount <= 0) return campaign;
  const next: CampaignState = {
    ...campaign,
    reputation: Math.max(0, campaign.reputation - safeAmount),
    operationsLog: [
      `Dia ${campaign.day}: ${reason} (-${safeAmount} prestígio).`,
      ...campaign.operationsLog,
    ].slice(0, 12),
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

/**
 * Re-qualifies a firefighter into another of the 5 operational classes at the Quartel.
 * Uses the daily training slot if available, or 15 reputation for an extra certification.
 * Never erases XP, level, skill points, or already-unlocked general/class perks.
 */
export function changeFirefighterClassAtStation(
  campaign: CampaignState,
  ffId: string,
  newClassId: FirefighterClassId,
): CampaignState {
  const member = campaign.roster.find((r) => r.id === ffId);
  const targetClass = FIREFIGHTER_CLASSES[newClassId];
  if (!member || member.kia || !targetClass || member.classId === newClassId) {
    return campaign;
  }

  const usesFreeTraining = !campaign.trainingUsedThisCycle;
  if (!usesFreeTraining && campaign.reputation < CLASS_CHANGE_REPUTATION_COST) {
    return campaign;
  }

  const next: CampaignState = {
    ...campaign,
    trainingUsedThisCycle: true,
    reputation: usesFreeTraining
      ? campaign.reputation
      : campaign.reputation - CLASS_CHANGE_REPUTATION_COST,
    roster: campaign.roster.map((r) =>
      r.id === ffId
        ? {
            ...r,
            classId: newClassId,
            specialtyLabel: targetClass.name,
          }
        : r,
    ),
    operationsLog: [
      `Dia ${campaign.day}: ${member.name} foi requalificado para a classe ${targetClass.name}${
        usesFreeTraining ? ' (treinamento do ciclo).' : ` (-${CLASS_CHANGE_REPUTATION_COST} prestígio).`
      }`,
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
  if (!member || member.kia) return campaign;

  const check = canUnlockSkill(member.perks, member.skillPoints, member.classId, perkId);
  if (!check.ok) return campaign;

  const skill = SKILL_CATALOG[perkId];
  const next: CampaignState = {
    ...campaign,
    roster: campaign.roster.map((r) =>
      r.id === ffId
        ? {
            ...r,
            skillPoints: r.skillPoints - skill.cost,
            perks: [...r.perks, perkId],
          }
        : r,
    ),
    operationsLog: [
      `Dia ${campaign.day}: ${member.name} desbloqueou "${skill.name}" (-${skill.cost} pt).`,
      ...campaign.operationsLog,
    ].slice(0, 12),
  };
  saveCampaignState(next);
  return next;
}

export function recruitReplacementForKia(campaign: CampaignState, ffId: string): CampaignState {
  const member = campaign.roster.find((r) => r.id === ffId);
  if (!member || !member.kia) return campaign;
  const classDef = FIREFIGHTER_CLASSES[member.classId] ?? FIREFIGHTER_CLASSES.combatente;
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
            specialtyLabel: classDef.name,
            xp: 0,
            level: 1,
            skillPoints: 1,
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
 * Hydrates a fresh mission's firefighters with their chosen Quartel class, equipment loadout,
 * XP, level, perks, squad, and persistent injuries.
 */
export function applyRosterToMissionFirefighters(
  baseFirefighters: Firefighter[],
  campaign: CampaignState,
): Firefighter[] {
  return baseFirefighters.map((ff) => {
    const member = campaign.roster.find((r) => r.id === ff.id);
    if (!member) return { ...ff, actionMetrics: createEmptyActionMetrics() };

    const classDef = FIREFIGHTER_CLASSES[member.classId] ?? FIREFIGHTER_CLASSES.combatente;
    const hasExtraAp = member.perks.includes('tactical_ap');
    const isInjured = member.injuryMissionsRemaining > 0;
    const baseMaxAp = hasExtraAp ? 5 : ff.maxAp;
    const finalMaxAp = isInjured ? Math.max(3, baseMaxAp - 1) : baseMaxAp;

    return {
      ...ff,
      name: member.name,
      callsign: member.callsign,
      classId: classDef.id,
      archetype: member.archetype,
      bio: member.bio,
      specialty: classDef.specialty,
      specialtyLabel: classDef.name,
      specialtyDesc: classDef.description,
      squad: member.preferredSquad,
      xp: member.xp,
      level: member.level,
      perks: [...member.perks],
      equipment: createEquipmentForClass(classDef.id, member.number, member.perks),
      health: isInjured ? 70 : 100,
      status: isInjured ? 'injured' : 'operational',
      maxAp: finalMaxAp,
      ap: finalMaxAp,
      actionMetrics: createEmptyActionMetrics(),
    };
  });
}

/**
 * Applies post-mission consequences (individualized XP, level-ups, persistent injuries,
 * hardcore loss, reputation, records) to the persistent CampaignState.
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

    const earnedXp = outcome.individualXp?.[member.id]?.totalXp ?? outcome.xpEarnedPerFirefighter;
    let xp = member.xp + (kia ? 0 : earnedXp);
    let level = member.level;
    let skillPoints = member.skillPoints;
    while (xp >= level * 100) {
      xp -= level * 100;
      level += 1;
      skillPoints += 1;
    }

    const individualRescues = unit.actionMetrics?.victimsRescued ?? 0;

    return {
      ...member,
      xp,
      level,
      skillPoints,
      injuryMissionsRemaining: injury,
      kia,
      missionsCompleted: member.missionsCompleted + (outcome.result === 'victory' ? 1 : 0),
      victimsRescued: member.victimsRescued + individualRescues,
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

  const prevHuman = campaign.humanMetrics ?? {
    victimsRescued: 0,
    victimsStabilized: 0,
    victimsReferredForCare: 0,
    victimsLost: 0,
    firefightersInjured: 0,
    firefightersSidelined: 0,
    treatmentsRequired: 0,
  };
  const hr = outcome.humanReport;
  const newlySidelined = updatedRoster.filter((m) => m.injuryMissionsRemaining > 0 && !m.kia).length;
  const nextHumanMetrics: CampaignHumanMetrics = {
    victimsRescued: prevHuman.victimsRescued + (hr?.victimsRescued ?? outcome.victimsRescued),
    victimsStabilized: prevHuman.victimsStabilized + (hr?.victimsStabilized ?? 0),
    victimsReferredForCare: prevHuman.victimsReferredForCare + (hr?.victimsReferredForCare ?? 0),
    victimsLost: prevHuman.victimsLost + (hr?.victimsLost ?? outcome.victimsLost),
    firefightersInjured: prevHuman.firefightersInjured + outcome.firefightersInjured + outcome.firefightersDown,
    firefightersSidelined: prevHuman.firefightersSidelined + (hr?.firefightersSidelined ?? newlySidelined),
    treatmentsRequired: newlySidelined,
  };

  const treatmentNote =
    newlySidelined > 0 ? ` · ${newlySidelined} bombeiro(s) aguardam tratamento no Quartel` : '';
  const summary = `Dia ${campaign.day}: ${state.mission.title} — ${outcome.classification} (Nota ${outcome.grade}, ${outcome.victimsRescued}/${outcome.victimsTotal} vítimas${treatmentNote}).`;

  const next: CampaignState = {
    ...campaign,
    version: 3,
    day: campaign.day + 1,
    reputation: Math.max(0, campaign.reputation + repDelta),
    trainingUsedThisCycle: false,
    roster: updatedRoster,
    completedMissions: {
      ...campaign.completedMissions,
      [state.mission.id]: nextHist,
    },
    humanMetrics: nextHumanMetrics,
    operationsLog: [summary, ...campaign.operationsLog].slice(0, 12),
  };
  saveCampaignState(next);
  return next;
}
