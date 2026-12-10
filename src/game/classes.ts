import {
  EquipmentItem,
  FirefighterActionMetrics,
  FirefighterClassId,
  FirefighterPerkId,
  SpecialtyKind,
} from './types';

export interface FirefighterClassDefinition {
  id: FirefighterClassId;
  name: string;
  shortName: string;
  specialty: SpecialtyKind;
  accentColor: string;
  description: string;
  bonuses: string[];
  loadoutLabel: string;
}

export interface SkillNodeDefinition {
  id: FirefighterPerkId;
  name: string;
  description: string;
  effectSummary: string;
  category: 'general' | FirefighterClassId;
  tier: 1 | 2 | 3;
  cost: number;
  requires?: FirefighterPerkId;
}

export const FIREFIGHTER_CLASSES: Record<FirefighterClassId, FirefighterClassDefinition> = {
  combatente: {
    id: 'combatente',
    name: 'Combatente',
    shortName: 'Combatente',
    specialty: 'firefighting',
    accentColor: '#38BDF8',
    description:
      'Linha de frente de ataque direto. Maximiza a supressão com mangueira, rescaldo e linhas de contenção.',
    bonuses: [
      'Mangueira com poder 3 de supressão e sem deixar brasas em chamas intensas',
      'Equipa Mangueira de Combate + Extintor Portátil (2 cargas) + EPR',
      'Acesso à árvore de Jato, Rescaldo Preciso e Contenção Avançada',
    ],
    loadoutLabel: 'Mangueira · Extintor (2) · EPR',
  },
  busca_salvamento: {
    id: 'busca_salvamento',
    name: 'Busca e Salvamento',
    shortName: 'Busca/Salv.',
    specialty: 'search_rescue',
    accentColor: '#F59E0B',
    description:
      'Exploração tática sob visibilidade zero. Alcance visual estendido e câmera térmica aprimorada para localizar vítimas.',
    bonuses: [
      '+1 alcance de visão e raio 4 na Câmera Térmica através de fumaça e paredes',
      'Equipa Câmera Térmica (3 cargas) + Halligan + Extintor (1 carga) + EPR',
      'Acesso à árvore de Visão em Fumaça, Varredura Ampla e Localização Imediata',
    ],
    loadoutLabel: 'Câmera Térmica (3) · Halligan · Extintor · EPR',
  },
  salvamento_tecnico: {
    id: 'salvamento_tecnico',
    name: 'Salvamento Técnico',
    shortName: 'Salv. Técnico',
    specialty: 'breaching',
    accentColor: '#F97316',
    description:
      'Abertura forçada de acessos, remoção rápida de escombros e rompimento de divisórias sem comprometer a estrutura.',
    bonuses: [
      'Arrombamento, remoção de escombros e abertura de paredes por apenas 1 PA',
      'Equipa Machado + Halligan + Extintor Portátil (2 cargas) + EPR',
      'Acesso à árvore de Arrombamento, Desobstrução Rápida e Leitura Estrutural',
    ],
    loadoutLabel: 'Machado · Halligan · Extintor (2) · EPR',
  },
  aph: {
    id: 'aph',
    name: 'APH',
    shortName: 'APH',
    specialty: 'paramedic',
    accentColor: '#22C55E',
    description:
      'Atendimento Pré-Hospitalar em zona quente. Estabiliza vítimas críticas, recupera colegas feridos e acelera a extração.',
    bonuses: [
      'Atendimento APH reforçado (+30% vitalidade vítimas / +40 HP colegas) e transporte por 1 PA',
      'Equipa Kit APH + Extintor Portátil (2 cargas) + EPR',
      'Acesso à árvore de Triagem Avançada, Estabilização Intensiva e Extração Especializada',
    ],
    loadoutLabel: 'Kit APH · Extintor (2) · EPR',
  },
  produtos_perigosos: {
    id: 'produtos_perigosos',
    name: 'Produtos Perigosos',
    shortName: 'Prod. Perig.',
    specialty: 'hazmat',
    accentColor: '#A855F7',
    description:
      'Especialista em gás, eletricidade e agentes químicos. Identifica zonas críticas e isola válvulas, quadros e tanques com segurança.',
    bonuses: [
      'Imune a choques em pisos energizados, -40% dano por gás e isolamento eficaz de válvulas/tanques',
      'Equipa Detector Multigás + Extintor Químico (3 cargas) + Halligan + EPR',
      'Acesso à árvore de Identificação Química, Isolamento Técnico e Traje Nível A',
    ],
    loadoutLabel: 'Detector Multigás · Extintor (3) · Halligan · EPR',
  },
};

export const FIREFIGHTER_CLASS_LIST: FirefighterClassDefinition[] = [
  FIREFIGHTER_CLASSES.combatente,
  FIREFIGHTER_CLASSES.busca_salvamento,
  FIREFIGHTER_CLASSES.salvamento_tecnico,
  FIREFIGHTER_CLASSES.aph,
  FIREFIGHTER_CLASSES.produtos_perigosos,
];

export const SKILL_CATALOG: Record<FirefighterPerkId, SkillNodeDefinition> = {
  // === 6 GENERAL SKILLS (Preserved for full backward compatibility) ===
  veteran_hose: {
    id: 'veteran_hose',
    name: 'Jato de Contenção',
    description: 'Combate com mangueira/extintor ganha +1 de poder de supressão e linha protegida dura 2 turnos.',
    effectSummary: '+1 supressão · Contenção 2 turnos',
    category: 'general',
    tier: 1,
    cost: 1,
  },
  iron_lungs: {
    id: 'iron_lungs',
    name: 'Controle Respiratório',
    description: 'Consumo de ar do EPR reduzido em 35% sob fumaça densa ou gás.',
    effectSummary: '-35% consumo de ar EPR',
    category: 'general',
    tier: 1,
    cost: 1,
  },
  risk_sense: {
    id: 'risk_sense',
    name: 'Leitura de Risco',
    description: 'Resiste a choques elétricos em pisos energizados e ao usar água próximo a curtos.',
    effectSummary: 'Imunidade a choque elétrico',
    category: 'general',
    tier: 1,
    cost: 1,
  },
  fast_extract: {
    id: 'fast_extract',
    name: 'Extração Ágil',
    description: 'Transporta vítimas por apenas 1 PA por célula e estabiliza +15% de vitalidade adicional.',
    effectSummary: 'Transporte 1 PA · +15% APH',
    category: 'general',
    tier: 1,
    cost: 1,
  },
  rapid_breach: {
    id: 'rapid_breach',
    name: 'Entrada Forçada',
    description: 'Arromba portas, rompe divisórias e remove escombros sem dano estrutural adicional.',
    effectSummary: 'Rompimento sem dano estrutural',
    category: 'general',
    tier: 1,
    cost: 1,
  },
  tactical_ap: {
    id: 'tactical_ap',
    name: 'Condicionamento Elite',
    description: 'Aumenta a reserva base de ação operacional para 5 PA por turno.',
    effectSummary: '5 PA base por turno',
    category: 'general',
    tier: 2,
    cost: 1,
  },

  // === COMBATENTE TREE ===
  comb_jet_control: {
    id: 'comb_jet_control',
    name: 'Controle de Jato',
    description: 'Estende o alcance da mangueira para 3 células em linha livre e dispersa fumaça ao extinguir chamas.',
    effectSummary: 'Mangueira alcance 3 · Dispersa fumaça',
    category: 'combatente',
    tier: 1,
    cost: 1,
  },
  comb_overhaul: {
    id: 'comb_overhaul',
    name: 'Rescaldo Preciso',
    description: 'Elimina automaticamente brasas residuais ao combater fogo e resfria -10% do calor corporal do bombeiro.',
    effectSummary: 'Zero reignição · -10% calor ao apagar',
    category: 'combatente',
    tier: 2,
    cost: 1,
    requires: 'comb_jet_control',
  },
  comb_master_line: {
    id: 'comb_master_line',
    name: 'Contenção Avançada',
    description: 'Linha de Contenção (Proteger) dura +2 turnos extras e extingue chamas até Nv.2 na célula protegida.',
    effectSummary: '+2 turnos contenção · Apaga Nv.2 ao proteger',
    category: 'combatente',
    tier: 3,
    cost: 2,
    requires: 'comb_overhaul',
  },

  // === BUSCA E SALVAMENTO TREE ===
  sr_smoke_vision: {
    id: 'sr_smoke_vision',
    name: 'Exploração sob Fumaça',
    description: 'Mantém +1 célula de visão mesmo em ambientes tomados por fumaça densa ou crítica.',
    effectSummary: '+1 visão em fumaça densa/crítica',
    category: 'busca_salvamento',
    tier: 1,
    cost: 1,
  },
  sr_thermal_sweep: {
    id: 'sr_thermal_sweep',
    name: 'Varredura Térmica Ampla',
    description: 'Amplia o raio da Câmera Térmica em +2 células e adiciona +1 carga máxima ao equipamento.',
    effectSummary: '+2 raio térmico · +1 carga câmera',
    category: 'busca_salvamento',
    tier: 2,
    cost: 1,
    requires: 'sr_smoke_vision',
  },
  sr_quick_locate: {
    id: 'sr_quick_locate',
    name: 'Localização Imediata',
    description: 'A Câmera Térmica confirma e revela vítimas diretamente no mapa sem exigir ação extra de Buscar.',
    effectSummary: 'Térmica revela vítimas imediatamente',
    category: 'busca_salvamento',
    tier: 3,
    cost: 2,
    requires: 'sr_thermal_sweep',
  },

  // === SALVAMENTO TÉCNICO TREE ===
  tech_forced_entry: {
    id: 'tech_forced_entry',
    name: 'Arrombamento Avançado',
    description: 'Permite arrombar portas, janelas e divisórias por 1 PA mesmo sem carregar machado.',
    effectSummary: 'Arrombar 1 PA sem ferramenta',
    category: 'salvamento_tecnico',
    tier: 1,
    cost: 1,
  },
  tech_rubble_clear: {
    id: 'tech_rubble_clear',
    name: 'Desobstrução e Escoramento',
    description: 'Ao remover escombros, escora a área e recupera +1 ponto de integridade estrutural do imóvel.',
    effectSummary: 'Remover escombros recupera +1 estrutura',
    category: 'salvamento_tecnico',
    tier: 2,
    cost: 1,
    requires: 'tech_forced_entry',
  },
  tech_structural_read: {
    id: 'tech_structural_read',
    name: 'Leitura Estrutural',
    description: 'Rompimentos internos não reduzem a integridade estrutural e reduzem em 1 o dano local da célula.',
    effectSummary: 'Zero dano ao abrir paredes · Reforça setor',
    category: 'salvamento_tecnico',
    tier: 3,
    cost: 2,
    requires: 'tech_rubble_clear',
  },

  // === APH TREE ===
  aph_triage: {
    id: 'aph_triage',
    name: 'Triagem Avançada',
    description: 'Aumenta em +15% a vitalidade restaurada em vítimas e +15 HP no socorro a bombeiros feridos.',
    effectSummary: '+15% vitalidade vítimas · +15 HP aliados',
    category: 'aph',
    tier: 1,
    cost: 1,
  },
  aph_field_stabilize: {
    id: 'aph_field_stabilize',
    name: 'Estabilização Intensiva',
    description: 'Vítimas estabilizadas por este profissional sofrem 70% menos desgaste ambiental por turno.',
    effectSummary: '-70% desgaste em vítimas estabilizadas',
    category: 'aph',
    tier: 2,
    cost: 1,
    requires: 'aph_triage',
  },
  aph_rapid_evac: {
    id: 'aph_rapid_evac',
    name: 'Extração Especializada',
    description: 'Move-se carregando vítimas por 1 PA por célula sem acumular exaustão física no transporte.',
    effectSummary: 'Transporte 1 PA · Zero fadiga ao carregar',
    category: 'aph',
    tier: 3,
    cost: 2,
    requires: 'aph_field_stabilize',
  },

  // === PRODUTOS PERIGOSOS TREE ===
  haz_detect: {
    id: 'haz_detect',
    name: 'Identificação de Substâncias',
    description: 'Detector revela automaticamente vazamentos de gás, quadros elétricos e tanques químicos a até 3 células.',
    effectSummary: 'Detecta gás/elétrico/químico (raio 3)',
    category: 'produtos_perigosos',
    tier: 1,
    cost: 1,
  },
  haz_containment: {
    id: 'haz_containment',
    name: 'Isolamento Técnico',
    description: 'Ação Isolar funciona a até 2 células, purga todo o gás do cômodo e devolve +1 PA (1x por turno).',
    effectSummary: 'Isolar alcance 2 · Purga gás · +1 PA',
    category: 'produtos_perigosos',
    tier: 2,
    cost: 1,
    requires: 'haz_detect',
  },
  haz_suit_shield: {
    id: 'haz_suit_shield',
    name: 'Proteção Química Nível A',
    description: 'Imune a choques elétricos, reduz em 60% o dano por gás/fumaça tóxica e em 30% o uso de ar em zonas químicas.',
    effectSummary: 'Imune a choque · -60% dano gás · -30% ar',
    category: 'produtos_perigosos',
    tier: 3,
    cost: 2,
    requires: 'haz_containment',
  },
};

export function getClassSkillTree(classId: FirefighterClassId): SkillNodeDefinition[] {
  return Object.values(SKILL_CATALOG)
    .filter((s) => s.category === classId)
    .sort((a, b) => a.tier - b.tier);
}

export function getGeneralSkills(): SkillNodeDefinition[] {
  return Object.values(SKILL_CATALOG).filter((s) => s.category === 'general');
}

export function canUnlockSkill(
  unlockedPerks: FirefighterPerkId[],
  skillPoints: number,
  activeClassId: FirefighterClassId,
  skillId: FirefighterPerkId,
): { ok: boolean; reason?: string } {
  const node = SKILL_CATALOG[skillId];
  if (!node) return { ok: false, reason: 'Habilidade inválida.' };
  if (unlockedPerks.includes(skillId)) return { ok: false, reason: 'Já adquirida.' };
  if (node.category !== 'general' && node.category !== activeClassId) {
    return { ok: false, reason: `Exclusiva da classe ${FIREFIGHTER_CLASSES[node.category].name}.` };
  }
  if (node.requires && !unlockedPerks.includes(node.requires)) {
    return { ok: false, reason: `Requer "${SKILL_CATALOG[node.requires].name}".` };
  }
  if (skillPoints < node.cost) {
    return { ok: false, reason: `Requer ${node.cost} ponto(s) de habilidade.` };
  }
  return { ok: true };
}

export function createEmptyActionMetrics(): FirefighterActionMetrics {
  return {
    firesReduced: 0,
    embersCleared: 0,
    containmentPlaced: 0,
    victimsLocated: 0,
    victimsRescued: 0,
    victimsStabilized: 0,
    hazardsIsolated: 0,
    accessesBreached: 0,
    rubbleCleared: 0,
    thermalScans: 0,
  };
}

export function createEquipmentForClass(
  classId: FirefighterClassId,
  unitNumber: number,
  perks: FirefighterPerkId[] = [],
): EquipmentItem[] {
  const n = unitNumber;
  const extraThermal = perks.includes('sr_thermal_sweep') ? 1 : 0;

  switch (classId) {
    case 'combatente':
      return [
        { id: `eq_hose_${n}`, kind: 'hose', name: 'Mangueira de Combate', shortName: 'Mangueira' },
        { id: `eq_ext_${n}`, kind: 'extinguisher', name: 'Extintor Portátil', shortName: 'Extintor', charges: 2, maxCharges: 2 },
        { id: `eq_scba_${n}`, kind: 'scba', name: 'EPR (Proteção Respiratória)', shortName: 'EPR', active: true },
      ];
    case 'busca_salvamento':
      return [
        {
          id: `eq_therm_${n}`,
          kind: 'thermal_camera',
          name: 'Câmera Térmica',
          shortName: 'Câm. Térmica',
          charges: 3 + extraThermal,
          maxCharges: 3 + extraThermal,
        },
        { id: `eq_hall_${n}`, kind: 'halligan', name: 'Ferramenta Halligan', shortName: 'Halligan' },
        { id: `eq_ext_${n}`, kind: 'extinguisher', name: 'Extintor Portátil', shortName: 'Extintor', charges: 1, maxCharges: 1 },
        { id: `eq_scba_${n}`, kind: 'scba', name: 'EPR (Proteção Respiratória)', shortName: 'EPR', active: true },
      ];
    case 'salvamento_tecnico':
      return [
        { id: `eq_axe_${n}`, kind: 'axe', name: 'Machado de Bombeiro', shortName: 'Machado' },
        { id: `eq_hall_${n}`, kind: 'halligan', name: 'Ferramenta Halligan', shortName: 'Halligan' },
        { id: `eq_ext_${n}`, kind: 'extinguisher', name: 'Extintor Portátil', shortName: 'Extintor', charges: 2, maxCharges: 2 },
        { id: `eq_scba_${n}`, kind: 'scba', name: 'EPR (Proteção Respiratória)', shortName: 'EPR', active: true },
      ];
    case 'aph':
      return [
        { id: `eq_med_${n}`, kind: 'medkit', name: 'Kit APH / Primeiros Socorros', shortName: 'Kit APH' },
        { id: `eq_ext_${n}`, kind: 'extinguisher', name: 'Extintor Portátil', shortName: 'Extintor', charges: 2, maxCharges: 2 },
        { id: `eq_scba_${n}`, kind: 'scba', name: 'EPR (Proteção Respiratória)', shortName: 'EPR', active: true },
      ];
    case 'produtos_perigosos':
      return [
        { id: `eq_gasdet_${n}`, kind: 'gas_detector', name: 'Detector Multigás', shortName: 'Detector' },
        { id: `eq_ext_${n}`, kind: 'extinguisher', name: 'Extintor Químico PQS', shortName: 'Extintor', charges: 3, maxCharges: 3 },
        { id: `eq_hall_${n}`, kind: 'halligan', name: 'Chave / Halligan Isolante', shortName: 'Halligan' },
        { id: `eq_scba_${n}`, kind: 'scba', name: 'EPR Nível A', shortName: 'EPR', active: true },
      ];
  }
}

export function inferClassIdFromLegacy(
  specialtyLabel?: string,
  specialty?: SpecialtyKind,
  fallbackIndex = 0,
): FirefighterClassId {
  if (specialty === 'firefighting') return 'combatente';
  if (specialty === 'search_rescue') return 'busca_salvamento';
  if (specialty === 'breaching') return 'salvamento_tecnico';
  if (specialty === 'paramedic') return 'aph';
  if (specialty === 'hazmat') return 'produtos_perigosos';

  const label = (specialtyLabel ?? '').toLowerCase();
  if (label.includes('perig') || label.includes('quím') || label.includes('risco')) return 'produtos_perigosos';
  if (label.includes('combate') || label.includes('incêndio')) return 'combatente';
  if (label.includes('busca') || label.includes('salvamento')) return 'busca_salvamento';
  if (label.includes('arromb') || label.includes('interven')) return 'salvamento_tecnico';
  if (label.includes('aph') || label.includes('médic')) return 'aph';

  const defaults: FirefighterClassId[] = ['combatente', 'busca_salvamento', 'salvamento_tecnico', 'aph'];
  return defaults[fallbackIndex % defaults.length];
}
