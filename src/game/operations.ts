import {
  applyRosterToMissionFirefighters,
  CampaignState,
  getDispatchCandidateRoster,
  hasStationUpgrade,
  STATION_UPGRADE_CATALOG,
} from './campaign';
import { createEmptyActionMetrics, createEquipmentForClass, FIREFIGHTER_CLASSES } from './classes';
import { appendTimelineEntry, createInitialCommandState, syncCommandAfterTurn } from './command';
import { computeFirefighterMaxAp, computeFirefighterOperationalCondition } from './humanFactors';
import { getEdge, manhattan } from './map';
import { createReinforcementFirefighter } from './missions';
import {
  AbtLockerItemSpec,
  ActionResult,
  DispatchBelief,
  DispatchReport,
  EquipmentItem,
  EquipmentKind,
  Firefighter,
  FirefighterClassId,
  GridPos,
  MissionConfig,
  MissionPreparationPlan,
  OperationsState,
  OperationTraceabilityReport,
  PreparationSummary,
  RadioMessage,
  RadioSender,
  ReconDiscovery,
  ReconDiscoveryCategory,
  SquadGroup,
  SupportRequestState,
  SupportResourceDefinition,
  SupportResourceKind,
  TacticalGameState,
  TraceabilityDecision,
  TurnEvent,
} from './types';
import { cloneWaterSystem, WATER_CONFIG } from './water';

/* =========================================================================
   1. ABT-04 PHYSICAL LOCKER INVENTORY & EXTERNAL SUPPORT CATALOG
   ========================================================================= */

export const ABT_LOCKER_INVENTORY: AbtLockerItemSpec[] = [
  {
    kind: 'thermal_camera',
    name: 'Câmera Térmica Reserva',
    shortName: 'Câm. Térmica',
    quantity: 1,
    charges: 2,
    description: 'Permite varredura térmica através de fumaça e paredes para localizar vítimas e focos ocultos.',
  },
  {
    kind: 'extinguisher',
    name: 'Extintor Portátil Reserva',
    shortName: 'Extintor',
    quantity: 2,
    charges: 2,
    description: 'Combate rápido a focos menores sem depender de linha de mangueira ou abastecimento.',
  },
  {
    kind: 'medkit',
    name: 'Kit APH Adicional',
    shortName: 'Kit APH',
    quantity: 1,
    description: 'Permite realizar triagem, contenção de hemorragias e estabilização em campo.',
  },
  {
    kind: 'gas_detector',
    name: 'Detector Multigás',
    shortName: 'Multigás',
    quantity: 1,
    description: 'Identifica vazamentos de gás, combustível e riscos elétricos em raio de 2 células.',
  },
  {
    kind: 'halligan',
    name: 'Ferramenta Halligan Reserva',
    shortName: 'Halligan',
    quantity: 1,
    description: 'Auxilia em aberturas forçadas de portas trancadas e remoção de obstáculos.',
  },
  {
    kind: 'hose',
    name: 'Lance de Mangueira Extra',
    shortName: 'Mangueira',
    quantity: 1,
    description: 'Permite que um segundo bombeiro arme linha de ataque ligada à ABT ou a um hidrante.',
  },
];

export const MAX_DISPATCH_CREW = 8;
export const BASE_FREE_DISPATCH_CREW = 4;
export const EXTRA_FIREFIGHTER_PRESTIGE_COST = 15;
export const PRE_SUPPORT_PRESTIGE_COST = 10;

export function getAbtLockerInventory(hasLockerPlus: boolean): AbtLockerItemSpec[] {
  return ABT_LOCKER_INVENTORY.map((spec) => ({
    ...spec,
    quantity: spec.quantity + (hasLockerPlus ? 1 : 0),
  }));
}

export interface DispatchCostItem {
  label: string;
  cost: number;
}

export interface DispatchCostBreakdown {
  totalCost: number;
  currentReputation: number;
  remainingReputation: number;
  affordable: boolean;
  extraCrewCount: number;
  preSupportCount: number;
  includesLockerPlusUpgrade: boolean;
  items: DispatchCostItem[];
}

export function computeDispatchPrestigeCost(
  plan: MissionPreparationPlan,
  mission: MissionConfig,
  campaign: CampaignState,
): DispatchCostBreakdown {
  const items: DispatchCostItem[] = [];
  const extraCrewCount = Math.max(0, plan.selectedRosterIds.length - BASE_FREE_DISPATCH_CREW);
  if (extraCrewCount > 0) {
    items.push({
      label: `Guarnição expandida (+${extraCrewCount} militar${extraCrewCount > 1 ? 'es' : ''})`,
      cost: extraCrewCount * EXTRA_FIREFIGHTER_PRESTIGE_COST,
    });
  }

  const initialSupports = buildInitialSupportsForMission(mission);
  const validPreSupports = plan.preRequestedSupports.filter(
    (kind) => initialSupports[kind]?.availableInScenario,
  );
  if (validPreSupports.length > 0) {
    items.push({
      label: `Apoio pré-acionado (${validPreSupports.length})`,
      cost: validPreSupports.length * PRE_SUPPORT_PRESTIGE_COST,
    });
  }

  const includesLockerPlusUpgrade = Boolean(
    plan.purchaseAbtLockerPlus && !hasStationUpgrade(campaign, 'abt_locker_plus'),
  );
  if (includesLockerPlusUpgrade) {
    items.push({
      label: STATION_UPGRADE_CATALOG.abt_locker_plus.shortName,
      cost: STATION_UPGRADE_CATALOG.abt_locker_plus.cost,
    });
  }

  const totalCost = items.reduce((sum, item) => sum + item.cost, 0);
  const currentReputation = campaign.reputation;
  const remainingReputation = currentReputation - totalCost;

  return {
    totalCost,
    currentReputation,
    remainingReputation,
    affordable: remainingReputation >= 0,
    extraCrewCount,
    preSupportCount: validPreSupports.length,
    includesLockerPlusUpgrade,
    items,
  };
}

export const SUPPORT_RESOURCE_CATALOG: Record<SupportResourceKind, SupportResourceDefinition> = {
  bombeiros: {
    kind: 'bombeiros',
    name: 'Reforço de Bombeiros (5º Militar)',
    shortName: 'Reforço',
    etaTurns: 2,
    description: 'Despacha o Sd. Lucas Nogueira em viatura leve de apoio para a Zona Segura.',
    operationalEffect: 'Adiciona 1 bombeiro operacional (4 PA, Extintor, Halligan e EPR) na Zona Segura.',
  },
  ambulancia: {
    kind: 'ambulancia',
    name: 'Ambulância USA / SAMU',
    shortName: 'Ambulância',
    etaTurns: 2,
    description: 'Unidade de suporte avançado posicionada na Zona Segura para recepção clínica.',
    operationalEffect:
      'Recebe e estabiliza vítimas evacuadas imediatamente e recupera fadiga/saúde de bombeiros na Zona Segura.',
  },
  caminhao_pipa: {
    kind: 'caminhao_pipa',
    name: 'Caminhão-Pipa / ABT Adicional',
    shortName: 'Pipa / ABT+',
    etaTurns: 3,
    description: 'Reserva hídrica móvel para reabastecer a viatura ABT-04 durante combates prolongados.',
    operationalEffect:
      'Reabastece +1.200 L na ABT-04 na chegada e mantém apoio de +300 L/turno pelos 2 turnos seguintes.',
  },
  energia: {
    kind: 'energia',
    name: 'Concessionária de Energia',
    shortName: 'Energia',
    etaTurns: 3,
    description: 'Equipe técnica para seccionamento remoto do ramal elétrico da edificação.',
    operationalEffect:
      'Desliga a alimentação elétrica dos quadros energizados e elimina risco de choque no cenário.',
  },
  policia: {
    kind: 'policia',
    name: 'Apoio Policial (Isolamento)',
    shortName: 'Polícia',
    etaTurns: 2,
    description: 'Guarnição policial para isolar o perímetro externo e colher relatos confiáveis de testemunhas.',
    operationalEffect:
      'Isola curiosos, acalma vítimas em pânico próximas às saídas e confirma relatos de testemunhas via rádio.',
  },
};

export const SUPPORT_RESOURCE_ORDER: SupportResourceKind[] = [
  'bombeiros',
  'ambulancia',
  'caminhao_pipa',
  'energia',
  'policia',
];

/* =========================================================================
   2. REALISTIC DISPATCH REPORTS & TIMED RADIO SCRIPTS (ALL 6 SCENARIOS)
   ========================================================================= */

interface ScenarioRadioCue {
  id: string;
  triggerTurn: number;
  sender: RadioSender;
  senderLabel: string;
  text: string;
  severity: 'info' | 'warning' | 'critical';
  requiresPolice?: boolean;
}

const SCENARIO_DISPATCH_REPORTS: Record<string, DispatchReport> = {
  residencia_almeida: {
    missionId: 'residencia_almeida',
    occurrenceCode: 'OC-01',
    occurrenceType: 'Incêndio em edificação residencial térrea',
    address: 'Rua das Acácias, 148 — Bairro Jardim Paulista',
    callTime: '21:42',
    callerOrigin: 'Chamado 193 · Vizinho da residência ao lado',
    callerStatement:
      '“Começou uma fumaça na cozinha dos Almeida há uns cinco minutos. Acho que os moradores já saíram pela porta da frente, mas não consegui ver direito por causa da fumaça.”',
    preliminaryVictims:
      'Solicitante acredita que o casal saiu, porém outra vizinha mencionou possível presença de uma criança ou idoso nos fundos.',
    knownRisks: [
      'Fumaça densa avançando da cozinha para o corredor central',
      'Rede elétrica residencial presumidamente energizada',
    ],
    dispatchedResources: [
      'Viatura ABT-04 (1.500 L · Bomba 600 L/min)',
      'Guarnição de 1ª Resposta (Estação 01)',
    ],
    unconfirmedInfo: [
      'Confirmação se realmente há moradores no interior e em qual cômodo',
      'Existência de botijão GLP ou produtos inflamáveis na área de serviço',
      'Condição das portas internas e rotas de saída',
    ],
    preliminaryBeliefs: [
      {
        id: 'res_all_out',
        claim: 'Vizinho informou que os moradores provavelmente já haviam saído pela frente.',
        status: 'unconfirmed',
      },
      {
        id: 'res_small_fire',
        claim: 'Relato inicial indicou foco restrito apenas à cozinha.',
        status: 'unconfirmed',
      },
      {
        id: 'res_no_gas',
        claim: 'Não foi informado botijão ou solvente próximo à área de serviço.',
        status: 'unconfirmed',
      },
    ],
  },
  padaria_central: {
    missionId: 'padaria_central',
    occurrenceCode: 'OC-02',
    occurrenceType: 'Incêndio em estabelecimento comercial em funcionamento',
    address: 'Av. Tiradentes, 620 — Centro Comercial',
    callTime: '06:18',
    callerOrigin: 'Chamado 193 · Funcionário da padaria',
    callerStatement:
      '“O forno a gás deu um estalo e pegou fogo perto dos sacos de farinha! Eu fechei o registro na saída e acho que só ficou um cliente perto do balcão.”',
    preliminaryVictims:
      'Funcionário estima no máximo 1 cliente no salão; não soube informar sobre o gerente no escritório dos fundos.',
    knownRisks: [
      'Instalação comercial de gás encanado na área do forno',
      'Parede de divisa contígua à Galeria Vizinha (risco de propagação lateral)',
    ],
    dispatchedResources: [
      'Viatura ABT-04 (1.500 L · Bomba 600 L/min)',
      'Guarnição de 1ª Resposta (Estação 01)',
    ],
    unconfirmedInfo: [
      'Se o registro de gás do forno foi realmente fechado',
      'Número real de clientes/funcionários no estoque e corredor de carga',
      'Situação do quadro trifásico e possível foco na parede divisória',
    ],
    preliminaryBeliefs: [
      {
        id: 'pad_gas_closed',
        claim: 'Funcionário afirmou ter fechado o registro de gás do forno ao evacuar.',
        status: 'unconfirmed',
      },
      {
        id: 'pad_one_victim',
        claim: 'Relato preliminar apontou apenas 1 cliente remanescente no salão.',
        status: 'unconfirmed',
      },
      {
        id: 'pad_no_neighbor',
        claim: 'Solicitante não percebeu propagação para a parede da galeria vizinha.',
        status: 'unconfirmed',
      },
    ],
  },
  deposito_vertice: {
    missionId: 'deposito_vertice',
    occurrenceCode: 'OC-03',
    occurrenceType: 'Incêndio em galpão industrial com carga mista',
    address: 'Rodovia Industrial km 4, Galpão 07 — Distrito Vértice',
    callTime: '14:55',
    callerOrigin: 'Chamado 193 · Porteiro do turno da tarde',
    callerStatement:
      '“Está queimando pilha de caixas de papelão no galpão principal. Disseram que os tambores químicos estão vazios e que a equipe do laboratório já foi avisada.”',
    preliminaryVictims:
      'Portaria suspeita de 2 operadores ainda no galpão ou laboratório; controle de ponto inacessível.',
    knownRisks: [
      'Subestação elétrica de alta potência no setor sul',
      'Grande carga térmica em prateleiras industriais',
    ],
    dispatchedResources: [
      'Viatura ABT-04 (1.800 L · Bomba 600 L/min)',
      'Guarnição de 1ª Resposta (Estação 01)',
    ],
    unconfirmedInfo: [
      'Presença de solventes inflamáveis ou vazamento na linha da caldeira',
      'Quantidade exata de trabalhadores no laboratório e galpão',
      'Estado da subestação elétrica e integridade dos acessos internos',
    ],
    preliminaryBeliefs: [
      {
        id: 'dep_no_chem',
        claim: 'Portaria informou apenas papelão queimando e tambores vazios.',
        status: 'unconfirmed',
      },
      {
        id: 'dep_boiler_ok',
        claim: 'Não houve menção inicial a vazamento de gás na caldeira.',
        status: 'unconfirmed',
      },
      {
        id: 'dep_two_workers',
        claim: 'Estimativa inicial de no máximo 2 operadores no interior.',
        status: 'unconfirmed',
      },
    ],
  },
  condominio_acacias: {
    missionId: 'condominio_acacias',
    occurrenceCode: 'OC-04',
    occurrenceType: 'Incêndio em edifício residencial multifamiliar',
    address: 'Alameda das Acácias, 90 — Bloco B, 1º Pavimento',
    callTime: '23:10',
    callerOrigin: 'Chamado 193 · Síndico do condomínio',
    callerStatement:
      '“O fogo começou no Apartamento 101. O corredor ainda parecia transitável e a casa de medidores de gás fica isolada no fundo, acredito que não foi afetada.”',
    preliminaryVictims:
      'Moradores dos apartamentos 102 e 103 não responderam ao interfone; possível idoso com mobilidade reduzida.',
    knownRisks: [
      'Propagação rápida de fumaça pelo corredor comum entre apartamentos',
      'Central de medidores de gás GLP no mesmo pavimento',
    ],
    dispatchedResources: [
      'Viatura ABT-04 (1.600 L · Bomba 600 L/min)',
      'Guarnição de 1ª Resposta (Estação 01)',
    ],
    unconfirmedInfo: [
      'Se o corredor comum está tomado por fumaça densa ou chamas',
      'Integridade da casa de medidores e quadro de distribuição',
      'Quantos moradores permaneceram trancados nos apartamentos 101, 102 e 103',
    ],
    preliminaryBeliefs: [
      {
        id: 'cond_corridor_clear',
        claim: 'Síndico informou que o corredor comum ainda estaria transitável.',
        status: 'unconfirmed',
      },
      {
        id: 'cond_gas_safe',
        claim: 'Relato inicial presumiu casa de medidores sem vazamento.',
        status: 'unconfirmed',
      },
    ],
  },
  posto_horizonte: {
    missionId: 'posto_horizonte',
    occurrenceCode: 'OC-05',
    occurrenceType: 'Incêndio em posto de combustíveis',
    address: 'Av. Perimetral Norte, 2.410 — Posto Horizonte',
    callTime: '17:26',
    callerOrigin: 'Chamado 193 · Frentista de plantão',
    callerStatement:
      '“Pegou fogo perto da loja de conveniência e do box de óleo! Acredito que não vazou combustível na pista das bombas, o pessoal saiu correndo.”',
    preliminaryVictims:
      'Possíveis clientes na loja de conveniência e mecânico no box de troca de óleo.',
    knownRisks: [
      'Proximidade direta com pista de bombas e pátio de tanques subterrâneos',
      'Risco crítico de ignição rápida em caso de vazamento de combustível',
    ],
    dispatchedResources: [
      'Viatura ABT-04 (1.800 L · Bomba 600 L/min)',
      'Guarnição de 1ª Resposta (Estação 01)',
    ],
    unconfirmedInfo: [
      'Existência real de combustível derramado na pista de bombas ou tanques',
      'Se a energia elétrica das bombas já foi seccionada',
      'Localização exata de clientes e funcionários no local',
    ],
    preliminaryBeliefs: [
      {
        id: 'posto_no_spill',
        claim: 'Frentista informou não acreditar em vazamento de combustível na pista.',
        status: 'unconfirmed',
      },
      {
        id: 'posto_shop_only',
        claim: 'Chamado inicial sugeriu incêndio contido próximo à conveniência.',
        status: 'unconfirmed',
      },
    ],
  },
  sitio_boa_vista: {
    missionId: 'sitio_boa_vista',
    occurrenceCode: 'OC-06',
    occurrenceType: 'Incêndio em vegetação com ameaça a edificações rurais',
    address: 'Estrada Vicinal Boa Vista, km 9 — Zona Rural',
    callTime: '15:40',
    callerOrigin: 'Chamado 193 · Caseiro da propriedade vizinha',
    callerStatement:
      '“O fogo no pasto seco começou longe da sede, acho que só queima mato baixo. Não sei se o proprietário já tirou todo mundo da casa e do galpão.”',
    preliminaryVictims:
      'Relato incerto sobre 2 pessoas na Casa Rural ou no Galpão Agrícola.',
    knownRisks: [
      'Vegetação seca contínua conduzindo frente de fogo por vento',
      'Ausência de hidrante urbano — abastecimento restrito a reservatórios rurais',
    ],
    dispatchedResources: [
      'Viatura ABT-04 (1.500 L · Bomba 600 L/min)',
      'Guarnição de 1ª Resposta (Estação 01)',
    ],
    unconfirmedInfo: [
      'Velocidade de avanço da linha de fogo em direção à Casa Rural e Galpão',
      'Presença de defensivos/combustível agrícola no galpão',
      'Localização e condições dos moradores da propriedade',
    ],
    preliminaryBeliefs: [
      {
        id: 'rural_far_fire',
        claim: 'Solicitante estimou fogo restrito ao pasto, distante das construções.',
        status: 'unconfirmed',
      },
      {
        id: 'rural_no_fuel',
        claim: 'Não foram informados inflamáveis armazenados no galpão agrícola.',
        status: 'unconfirmed',
      },
    ],
  },
  sobrado_aurora: {
    missionId: 'sobrado_aurora',
    occurrenceCode: 'OC-07',
    occurrenceType: 'Incêndio estrutural em sobrado de 2 pavimentos',
    address: 'Rua Aurora Paulista, 418 — Bairro Bela Vista',
    callTime: '21:18',
    callerOrigin: 'Chamado 193 · Vizinho da casa em frente',
    callerStatement:
      '“Saiu muita fumaça escura pelas janelas do segundo andar do sobrado! O pessoal gritou da sacada de cima dizendo que a escada está tomada pela fumaça.”',
    preliminaryVictims:
      'Relato de possíveis moradores isolados nos quartos do 2º pavimento; situação no térreo ainda incerta.',
    knownRisks: [
      'Edificação de 2 pavimentos com propagação vertical de fumaça pelo vão da escada',
      'Possíveis moradores retidos no 2º andar com acesso alternativo pela sacada',
      'Instalações de gás e energia ativas no pavimento térreo',
    ],
    dispatchedResources: [
      'Viatura ABT-04 (1.500 L · Escada Prolongável)',
      'Guarnição de 1ª Resposta (Estação 01)',
    ],
    unconfirmedInfo: [
      'Integridade da escada interna e intensidade das chamas no 1º pavimento',
      'Número exato de ocupantes na suíte e no escritório do 2º andar',
      'Se a porta do quarto/escritório superior está destrancada',
    ],
    preliminaryBeliefs: [
      {
        id: 'sob_ground_clear',
        claim: 'Solicitante supôs que o fogo estivesse concentrado apenas no 2º andar.',
        status: 'unconfirmed',
      },
      {
        id: 'sob_stair_passable',
        claim: 'Não foi confirmado se a escada interna permite acesso sem ataque prévio.',
        status: 'unconfirmed',
      },
    ],
  },
};

const SCENARIO_RADIO_SCRIPTS: Record<string, ScenarioRadioCue[]> = {
  residencia_almeida: [
    {
      id: 'res_t2_witness',
      triggerTurn: 2,
      sender: 'testemunha',
      senderLabel: 'Vizinha (Rua das Acácias)',
      text: 'Corrigindo o primeiro relato: o carro dos Almeida ainda está na garagem e ouvi gritos vindo dos quartos dos fundos!',
      severity: 'warning',
    },
    {
      id: 'res_t3_caller',
      triggerTurn: 3,
      sender: 'solicitante',
      senderLabel: 'CO-193 · Atualização',
      text: 'Solicitante confirmou que há um botijão P13 extra guardado na área de serviço atrás da cozinha. Atenção redobrada no setor.',
      severity: 'warning',
    },
    {
      id: 'res_police_clarify',
      triggerTurn: 2,
      sender: 'apoio',
      senderLabel: 'Polícia Militar · Perímetro',
      text: 'Perímetro isolado na rua. Vizinha confirmou duas pessoas dentro da casa: um adulto próximo ao quarto do casal e outra pessoa nos fundos.',
      severity: 'info',
      requiresPolice: true,
    },
  ],
  padaria_central: [
    {
      id: 'pad_t2_witness',
      triggerTurn: 2,
      sender: 'testemunha',
      senderLabel: 'Lojista Vizinho',
      text: 'A parede da nossa galeria está muito quente e começou a sair fumaça pelas frestas do estoque!',
      severity: 'critical',
    },
    {
      id: 'pad_t3_caller',
      triggerTurn: 3,
      sender: 'solicitante',
      senderLabel: 'Funcionário (Perímetro)',
      text: 'Desculpa, comandante — na correria eu fechei só a chave da luz do salão, não tenho certeza se o registro do gás fechou!',
      severity: 'warning',
    },
    {
      id: 'pad_police_clarify',
      triggerTurn: 2,
      sender: 'apoio',
      senderLabel: 'Polícia Militar · Perímetro',
      text: 'Trânsito bloqueado na avenida. Gerente não foi encontrado do lado de fora — provável presença no escritório/estoque.',
      severity: 'info',
      requiresPolice: true,
    },
  ],
  deposito_vertice: [
    {
      id: 'dep_t2_witness',
      triggerTurn: 2,
      sender: 'testemunha',
      senderLabel: 'Eng. de Segurança (Rádio)',
      text: 'Atenção guarnição! A informação da portaria está desatualizada: recebemos tambores de solvente hoje de manhã no galpão central!',
      severity: 'critical',
    },
    {
      id: 'dep_t3_caller',
      triggerTurn: 3,
      sender: 'co_193',
      senderLabel: 'CO-193 · Planta Técnica',
      text: 'Ficha técnica da empresa indica linha de gás pressurizada na caldeira ao norte e subestação 13,8 kV energizada ao sul.',
      severity: 'warning',
    },
    {
      id: 'dep_police_clarify',
      triggerTurn: 2,
      sender: 'apoio',
      senderLabel: 'Polícia Militar · Perímetro',
      text: 'Acesso rodoviário controlado. Conferência de turno aponta 3 funcionários ausentes na área de evacuação.',
      severity: 'info',
      requiresPolice: true,
    },
  ],
  condominio_acacias: [
    {
      id: 'cond_t2_witness',
      triggerTurn: 2,
      sender: 'testemunha',
      senderLabel: 'Porteiro · Interfone',
      text: 'A fumaça tomou todo o corredor do 1º andar! A moradora do 103 ligou dizendo que não consegue enxergar a saída.',
      severity: 'warning',
    },
    {
      id: 'cond_t3_caller',
      triggerTurn: 3,
      sender: 'co_193',
      senderLabel: 'CO-193 · Zeladoria',
      text: 'Zelador relatou forte cheiro de gás vindo da casa de medidores ao fundo do corredor.',
      severity: 'critical',
    },
    {
      id: 'cond_police_clarify',
      triggerTurn: 2,
      sender: 'apoio',
      senderLabel: 'Polícia Militar · Perímetro',
      text: 'Moradores evacuados organizados na alameda. Confirmados 3 moradores ainda não localizados nos apartamentos do bloco.',
      severity: 'info',
      requiresPolice: true,
    },
  ],
  posto_horizonte: [
    {
      id: 'posto_t2_witness',
      triggerTurn: 2,
      sender: 'testemunha',
      senderLabel: 'Motorista (Via Marginal)',
      text: 'Tem líquido escorrendo perto das bombas centrais com cheiro muito forte de gasolina! Se o fogo chegar ali vai explodir!',
      severity: 'critical',
    },
    {
      id: 'posto_t3_caller',
      triggerTurn: 3,
      sender: 'co_193',
      senderLabel: 'CO-193 · Central',
      text: 'Proprietário informou que o botão de corte elétrico fica próximo à conveniência e a válvula dos tanques no pátio leste.',
      severity: 'warning',
    },
    {
      id: 'posto_police_clarify',
      triggerTurn: 2,
      sender: 'apoio',
      senderLabel: 'Polícia Militar · Perímetro',
      text: 'Avenida interditada nos dois sentidos. Testemunhas confirmaram cliente dentro da loja e mecânico preso no box.',
      severity: 'info',
      requiresPolice: true,
    },
  ],
  sitio_boa_vista: [
    {
      id: 'rural_t2_witness',
      triggerTurn: 2,
      sender: 'testemunha',
      senderLabel: 'Vizinho da Estrada Vicinal',
      text: 'O vento virou para leste! As chamas no pasto estão correndo rápido na direção da casa e do galpão de máquinas!',
      severity: 'warning',
    },
    {
      id: 'rural_t3_caller',
      triggerTurn: 3,
      sender: 'solicitante',
      senderLabel: 'Proprietário (Telefone)',
      text: 'No galpão agrícola guardamos tambores de diesel do trator! Se precisarem de mais água, há reservatório ao sul e caixa d’água atrás da casa.',
      severity: 'critical',
    },
    {
      id: 'rural_police_clarify',
      triggerTurn: 2,
      sender: 'apoio',
      senderLabel: 'Polícia Rural · Acesso',
      text: 'Estrada vicinal desobstruída para passagem de caminhão-pipa. Confirmadas 2 pessoas na sede do sítio.',
      severity: 'info',
      requiresPolice: true,
    },
  ],
  sobrado_aurora: [
    {
      id: 'sob_t2_witness',
      triggerTurn: 2,
      sender: 'testemunha',
      senderLabel: 'Vizinho (Rua Aurora)',
      text: 'A escada da ABT já está apoiada na sacada do 2º andar! Vi movimento na janela da suíte superior!',
      severity: 'warning',
    },
    {
      id: 'sob_t3_caller',
      triggerTurn: 3,
      sender: 'co_193',
      senderLabel: 'CO-193 · Atualização',
      text: 'Morador do térreo saiu ileso e confirmou que há gás encanado ativo na cozinha e duas pessoas no pavimento superior.',
      severity: 'critical',
    },
    {
      id: 'sob_police_clarify',
      triggerTurn: 2,
      sender: 'apoio',
      senderLabel: 'Polícia Militar · Perímetro',
      text: 'Rua Aurora interditada para operação da escada ABT. Confirmados 2 moradores no 2º andar do sobrado.',
      severity: 'info',
      requiresPolice: true,
    },
  ],
};

export function getDispatchReportForMission(mission: MissionConfig): DispatchReport {
  const preset = SCENARIO_DISPATCH_REPORTS[mission.id];
  if (preset) {
    return {
      ...preset,
      knownRisks: [...preset.knownRisks],
      dispatchedResources: [
        `Viatura ABT-04 (${mission.truckWaterCapacityLiters ?? WATER_CONFIG.truckInitialWaterLiters} L · Bomba ${WATER_CONFIG.truckFlowRateLpm} L/min)`,
        'Guarnição de 1ª Resposta (Estação 01)',
      ],
      unconfirmedInfo: [...preset.unconfirmedInfo],
      preliminaryBeliefs: preset.preliminaryBeliefs.map((b) => ({ ...b })),
    };
  }

  return {
    missionId: mission.id,
    occurrenceCode: mission.occurrenceCode ?? 'OC',
    occurrenceType: mission.subtitle,
    address: mission.title,
    callTime: '19:30',
    callerOrigin: 'Chamado 193 · Central de Operações',
    callerStatement: mission.briefing,
    preliminaryVictims: 'Presença de pessoas em risco ainda em confirmação no local.',
    knownRisks: mission.knownRisks ? [...mission.knownRisks] : ['Fumaça e propagação ativa'],
    dispatchedResources: [
      `Viatura ABT-04 (${mission.truckWaterCapacityLiters ?? WATER_CONFIG.truckInitialWaterLiters} L)`,
      'Guarnição de 1ª Resposta',
    ],
    unconfirmedInfo: [
      mission.uncertaintyHint ?? 'Condições internas ainda não verificadas pela guarnição.',
    ],
    preliminaryBeliefs: [],
  };
}

/* =========================================================================
   3. SCENARIO-COMPATIBLE SUPPORT REQUESTS
   ========================================================================= */

export function buildInitialSupportsForMission(
  mission: MissionConfig,
  preRequested: SupportResourceKind[] = [],
): Record<SupportResourceKind, SupportRequestState> {
  const hasElectricalContext =
    mission.scenarioType === 'residencia' ||
    mission.scenarioType === 'comercial' ||
    mission.scenarioType === 'industrial' ||
    mission.scenarioType === 'apartamento' ||
    mission.scenarioType === 'posto';

  const result = {} as Record<SupportResourceKind, SupportRequestState>;

  for (const kind of SUPPORT_RESOURCE_ORDER) {
    const def = SUPPORT_RESOURCE_CATALOG[kind];
    let availableInScenario = true;
    let unavailableReason: string | undefined;

    if (kind === 'energia' && !hasElectricalContext) {
      availableInScenario = false;
      unavailableReason = 'Sem rede elétrica predial mapeada nesta ocorrência rural.';
    }

    const isPreRequested = availableInScenario && preRequested.includes(kind);

    result[kind] = {
      kind,
      name: def.name,
      shortName: def.shortName,
      status: !availableInScenario
        ? 'unavailable'
        : isPreRequested
          ? 'en_route'
          : 'available',
      etaTurnsRemaining: isPreRequested ? def.etaTurns : 0,
      requestedTurn: isPreRequested ? 0 : null,
      arrivedTurn: null,
      availableInScenario,
      unavailableReason,
      effectSummary: def.operationalEffect,
      effectApplied: false,
    };
  }

  return result;
}

/* =========================================================================
   4. TEAM PREPARATION PLAN — VALIDATION & REAL EQUIPMENT APPLICATION
   ========================================================================= */

export function createDefaultPreparationPlan(
  mission: MissionConfig,
  campaign: CampaignState,
): MissionPreparationPlan {
  const available = campaign.roster.filter((r) => !r.kia).slice(0, 4);
  const classOverrides: Record<string, FirefighterClassId> = {};
  const squadOverrides: Record<string, SquadGroup> = {};
  const extraEquipmentByFf: Record<string, EquipmentKind | null> = {};

  for (const member of available) {
    classOverrides[member.id] = member.classId;
    squadOverrides[member.id] = member.preferredSquad;
    extraEquipmentByFf[member.id] = null;
  }

  return {
    missionId: mission.id,
    selectedRosterIds: available.map((m) => m.id),
    classOverrides,
    squadOverrides,
    extraEquipmentByFf,
    preRequestedSupports: [],
  };
}

export function getRemainingAbtLocker(
  plan: MissionPreparationPlan,
  hasLockerPlus = false,
): Record<EquipmentKind, number> {
  const counts: Record<EquipmentKind, number> = {
    hose: 0,
    extinguisher: 0,
    axe: 0,
    halligan: 0,
    medkit: 0,
    thermal_camera: 0,
    gas_detector: 0,
    scba: 0,
  };
  const inventory = getAbtLockerInventory(
    hasLockerPlus || Boolean(plan.purchaseAbtLockerPlus),
  );
  for (const spec of inventory) {
    counts[spec.kind] = spec.quantity;
  }
  for (const ffId of plan.selectedRosterIds) {
    const chosen = plan.extraEquipmentByFf[ffId];
    if (chosen && counts[chosen] !== undefined) {
      counts[chosen] -= 1;
    }
  }
  return counts;
}

export function canAssignExtraEquipmentToMember(
  classId: FirefighterClassId,
  extraKind: EquipmentKind,
  memberNumber: number,
  perks: Firefighter['perks'],
): { ok: boolean; reason?: string } {
  const baseKit = createEquipmentForClass(classId, memberNumber, perks);
  const nonScbaCount = baseKit.filter((e) => e.kind !== 'scba').length;
  if (nonScbaCount >= 4) {
    return { ok: false, reason: 'Limite de carga individual atingido (máx. 4 equipamentos).' };
  }
  const alreadyHas = baseKit.some((e) => e.kind === extraKind);
  if (alreadyHas && extraKind !== 'extinguisher') {
    return {
      ok: false,
      reason: 'Integrante já porta este equipamento pela especialização atual.',
    };
  }
  return { ok: true };
}

export function validatePreparationPlan(
  plan: MissionPreparationPlan,
  mission: MissionConfig,
  campaign: CampaignState,
): { ok: boolean; errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const candidateRoster = getDispatchCandidateRoster(campaign);
  const hasLockerPlus =
    hasStationUpgrade(campaign, 'abt_locker_plus') || Boolean(plan.purchaseAbtLockerPlus);

  if (plan.selectedRosterIds.length < 2) {
    errors.push('Selecione pelo menos 2 bombeiros aptos para compor a guarnição.');
  }
  if (plan.selectedRosterIds.length > MAX_DISPATCH_CREW) {
    errors.push(`A operação suporta no máximo ${MAX_DISPATCH_CREW} bombeiros no despacho inicial.`);
  }

  const remainingLocker = getRemainingAbtLocker(plan, hasLockerPlus);
  for (const spec of getAbtLockerInventory(hasLockerPlus)) {
    if (remainingLocker[spec.kind] < 0) {
      errors.push(`Estoque insuficiente na ABT-04 para ${spec.shortName}.`);
    }
  }

  const cost = computeDispatchPrestigeCost(plan, mission, campaign);
  if (!cost.affordable) {
    errors.push(
      `Prestígio insuficiente para este despacho (${cost.totalCost} necessários, ${cost.currentReputation} disponíveis).`,
    );
  }

  let hasHoseCarrier = false;
  let hasThermal = false;
  let hasMedkit = false;

  for (const ffId of plan.selectedRosterIds) {
    const member = candidateRoster.find((r) => r.id === ffId);
    if (!member) {
      errors.push(`Bombeiro ${ffId} não encontrado no efetivo da estação.`);
      continue;
    }
    if (member.kia) {
      errors.push(`${member.name} está indisponível (baixa em serviço).`);
      continue;
    }
    const chosenClass = plan.classOverrides[ffId] ?? member.classId;
    if (!FIREFIGHTER_CLASSES[chosenClass]) {
      errors.push(`Especialização inválida para ${member.name}.`);
      continue;
    }
    const extra = plan.extraEquipmentByFf[ffId];
    if (extra) {
      const check = canAssignExtraEquipmentToMember(chosenClass, extra, member.number, member.perks);
      if (!check.ok) {
        errors.push(`${member.name}: ${check.reason}`);
      }
    }

    const baseKit = createEquipmentForClass(chosenClass, member.number, member.perks);
    if (baseKit.some((e) => e.kind === 'hose') || extra === 'hose') hasHoseCarrier = true;
    if (baseKit.some((e) => e.kind === 'thermal_camera') || extra === 'thermal_camera') hasThermal = true;
    if (baseKit.some((e) => e.kind === 'medkit') || extra === 'medkit') hasMedkit = true;
  }

  const initialSupports = buildInitialSupportsForMission(mission);
  for (const sup of plan.preRequestedSupports) {
    if (!initialSupports[sup]?.availableInScenario) {
      errors.push(`Apoio "${SUPPORT_RESOURCE_CATALOG[sup].shortName}" não é compatível com este cenário.`);
    }
  }

  // Constructive operational warnings (non-blocking — player keeps command autonomy!)
  if (!hasHoseCarrier) {
    warnings.push('Nenhum bombeiro leva mangueira — combate dependerá apenas de extintores.');
  }
  if (!hasThermal) {
    warnings.push('Guarnição sem Câmera Térmica — localização de vítimas em fumaça será mais lenta.');
  }
  if (!hasMedkit) {
    warnings.push('Guarnição sem Kit APH — atendimento a vítimas críticas terá eficácia reduzida.');
  }
  if (plan.selectedRosterIds.length < 4) {
    warnings.push(`Despacho reduzido (${plan.selectedRosterIds.length}/4 militares) — menos PA por turno.`);
  }
  if (plan.selectedRosterIds.length > 4) {
    warnings.push(
      `Guarnição ampliada (${plan.selectedRosterIds.length} militares) — mobiliza reserva da Estação 01 (-${cost.extraCrewCount * EXTRA_FIREFIGHTER_PRESTIGE_COST} prestígio).`,
    );
  }

  return { ok: errors.length === 0, errors, warnings };
}

function buildExtraEquipmentItem(kind: EquipmentKind, memberNumber: number): EquipmentItem | null {
  const spec = ABT_LOCKER_INVENTORY.find((i) => i.kind === kind);
  if (!spec) return null;
  return {
    id: `eq_abt_${kind}_${memberNumber}`,
    kind: spec.kind,
    name: spec.name,
    shortName: spec.shortName,
    charges: spec.charges,
    maxCharges: spec.charges,
  };
}

export function applyPreparationPlanToFirefighters(
  baseFirefighters: Firefighter[],
  campaign: CampaignState,
  plan: MissionPreparationPlan,
  tiles?: TacticalGameState['tiles'],
): Firefighter[] {
  const candidateRoster = getDispatchCandidateRoster(campaign);
  const tempCampaign: CampaignState = {
    ...campaign,
    roster: candidateRoster.map((r) => {
      const classId = plan.classOverrides[r.id] ?? r.classId;
      const squad = plan.squadOverrides[r.id] ?? r.preferredSquad;
      const classDef = FIREFIGHTER_CLASSES[classId] ?? FIREFIGHTER_CLASSES.combatente;
      return {
        ...r,
        classId: classDef.id,
        specialtyLabel: classDef.name,
        preferredSquad: squad,
      };
    }),
  };

  const hydratedBase = applyRosterToMissionFirefighters(baseFirefighters, tempCampaign);
  const byId = new Map<string, Firefighter>(hydratedBase.map((ff) => [ff.id, ff]));

  // Find safe-zone / exterior spawn slots for extra reserve firefighters (5..8)
  const occupiedKeys = new Set(
    plan.selectedRosterIds
      .map((id) => byId.get(id))
      .filter((ff): ff is Firefighter => Boolean(ff))
      .map((ff) => `${ff.pos.x},${ff.pos.y}`),
  );
  const candidateSpawnSpots: GridPos[] = [];
  if (tiles && tiles.length > 0) {
    for (let y = tiles.length - 1; y >= 0; y--) {
      for (let x = 0; x < tiles[y].length; x++) {
        const t = tiles[y][x];
        if (t.roomType === 'safe_zone' || t.roomType === 'exterior') {
          if (t.fire === 0 && !t.rubble && (t.floor ?? 1) === 1) {
            candidateSpawnSpots.push({ x, y });
          }
        }
      }
    }
  }
  const anchorPos = baseFirefighters[0]?.pos ?? { x: 1, y: 1 };
  const fallbackOffsets: GridPos[] = [
    { x: anchorPos.x + 2, y: anchorPos.y },
    { x: anchorPos.x + 3, y: anchorPos.y },
    { x: anchorPos.x + 4, y: anchorPos.y },
    { x: anchorPos.x + 1, y: Math.max(0, anchorPos.y - 1) },
    { x: anchorPos.x + 2, y: Math.max(0, anchorPos.y - 1) },
    { x: anchorPos.x, y: Math.max(0, anchorPos.y - 1) },
  ];
  for (const fp of fallbackOffsets) {
    candidateSpawnSpots.push(fp);
  }

  const pickSpawnPos = (): GridPos => {
    for (const spot of candidateSpawnSpots) {
      const key = `${spot.x},${spot.y}`;
      if (!occupiedKeys.has(key)) {
        occupiedKeys.add(key);
        return spot;
      }
    }
    return { ...anchorPos };
  };

  const selectedUnits: Firefighter[] = [];
  for (const ffId of plan.selectedRosterIds) {
    const existing = byId.get(ffId);
    if (existing) {
      selectedUnits.push(existing);
      continue;
    }
    const member = tempCampaign.roster.find((r) => r.id === ffId);
    if (!member) continue;
    const classDef = FIREFIGHTER_CLASSES[member.classId] ?? FIREFIGHTER_CLASSES.combatente;
    const hasExtraAp = member.perks.includes('tactical_ap');
    const isInjured = member.injuryMissionsRemaining > 0;
    const baseMaxAp = hasExtraAp ? 5 : 4;
    const finalMaxAp = isInjured ? Math.max(3, baseMaxAp - 1) : baseMaxAp;
    selectedUnits.push({
      id: member.id,
      number: member.number,
      name: member.name,
      rank: member.rank,
      callsign: member.callsign,
      classId: classDef.id,
      archetype: member.archetype,
      bio: member.bio,
      specialty: classDef.specialty,
      specialtyLabel: classDef.name,
      specialtyDesc: classDef.description,
      accentColor: member.accentColor,
      squad: member.preferredSquad,
      xp: member.xp,
      level: member.level,
      perks: [...member.perks],
      pos: pickSpawnPos(),
      ap: finalMaxAp,
      maxAp: finalMaxAp,
      health: isInjured ? 70 : 100,
      air: 100,
      heat: 0,
      exhaustion: 0,
      smokeExposure: 0,
      carryTurns: 0,
      escortingVictimId: null,
      status: isInjured ? 'injured' : 'operational',
      carryingId: null,
      carryingKind: null,
      usedSupportThisTurn: false,
      equipment: createEquipmentForClass(classDef.id, member.number, member.perks),
      actionMetrics: createEmptyActionMetrics(),
    });
  }

  const finalList = selectedUnits.length >= 2 ? selectedUnits : hydratedBase;

  return finalList.map((ff) => {
    const extraKind = plan.extraEquipmentByFf[ff.id];
    if (!extraKind) return ff;

    const equipment = ff.equipment.map((e) => ({ ...e }));
    if (extraKind === 'extinguisher') {
      const existingExt = equipment.find((e) => e.kind === 'extinguisher');
      if (existingExt) {
        existingExt.charges = (existingExt.charges ?? 0) + 2;
        existingExt.maxCharges = (existingExt.maxCharges ?? 0) + 2;
        return { ...ff, equipment };
      }
    }

    const extraItem = buildExtraEquipmentItem(extraKind, ff.number);
    if (extraItem && !equipment.some((e) => e.kind === extraItem.kind)) {
      const scbaIdx = equipment.findIndex((e) => e.kind === 'scba');
      if (scbaIdx >= 0) {
        equipment.splice(scbaIdx, 0, extraItem);
      } else {
        equipment.push(extraItem);
      }
    }
    return { ...ff, equipment };
  });
}

/* =========================================================================
   5. INITIAL OPERATIONS STATE & RADIO HELPERS
   ========================================================================= */

function formatMissionClock(baseCallTime: string, turn: number): string {
  const parts = baseCallTime.split(':').map((n) => Number(n));
  if (parts.length !== 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) {
    return `T${String(turn).padStart(2, '0')}`;
  }
  const totalMinutes = parts[0] * 60 + parts[1] + Math.max(0, turn) * 2;
  const hh = Math.floor((totalMinutes / 60) % 24);
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function pushRadioMessage(
  ops: OperationsState,
  turn: number,
  sender: RadioSender,
  senderLabel: string,
  text: string,
  severity: RadioMessage['severity'] = 'info',
  pos?: GridPos,
): OperationsState {
  // Deduplicate identical messages within the same turn & sender channel
  if (
    ops.radioMessages.some(
      (m) => m.turn === turn && m.sender === sender && m.text === text,
    )
  ) {
    return ops;
  }
  const msg: RadioMessage = {
    id: `rad_${turn}_${ops.radioMessages.length + 1}_${sender}`,
    turn,
    timestamp: formatMissionClock(ops.dispatch.callTime, turn),
    sender,
    senderLabel,
    text,
    severity,
    pos,
    unread: true,
  };
  return {
    ...ops,
    radioMessages: [msg, ...ops.radioMessages].slice(0, 40),
  };
}

export function pushTraceDecision(
  ops: OperationsState,
  turn: number,
  category: TraceabilityDecision['category'],
  summary: string,
): OperationsState {
  const entry: TraceabilityDecision = {
    id: `dec_${turn}_${ops.decisionsLog.length + 1}`,
    turn,
    category,
    summary,
  };
  return {
    ...ops,
    decisionsLog: [...ops.decisionsLog, entry].slice(-50),
  };
}

export function createInitialOperationsState(
  mission: MissionConfig,
  firefighters: Firefighter[],
  abtWaterLiters: number,
  abtFlowRateLpm: number,
  plan?: MissionPreparationPlan,
): OperationsState {
  const dispatch = getDispatchReportForMission(mission);
  const preRequested = plan?.preRequestedSupports ?? [];
  const supports = buildInitialSupportsForMission(mission, preRequested);

  const extraEquipmentAssigned: string[] = [];
  if (plan) {
    for (const ff of firefighters) {
      const extraKind = plan.extraEquipmentByFf[ff.id];
      if (extraKind) {
        const spec = ABT_LOCKER_INVENTORY.find((i) => i.kind === extraKind);
        if (spec) {
          extraEquipmentAssigned.push(`${ff.callsign}: +${spec.shortName} (ABT)`);
        }
      }
    }
  }

  const preparation: PreparationSummary = {
    crewSummary: firefighters.map(
      (f) => `${f.callsign} (${f.specialtyLabel} · Eq. ${f.squad === 'bravo' ? 'Bravo' : 'Alfa'})`,
    ),
    extraEquipmentAssigned,
    abtWaterLiters,
    abtFlowRateLpm,
    preRequestedSupports: preRequested.map((k) => SUPPORT_RESOURCE_CATALOG[k].shortName),
  };

  let ops: OperationsState = {
    dispatch,
    preparation,
    recon: {
      discoveries: [],
      beliefs: dispatch.preliminaryBeliefs.map((b) => ({ ...b })),
      roomsReconnoitered: [],
      routesChecked: 0,
      initialReconDone: false,
    },
    radioMessages: [],
    supports,
    triggeredScriptIds: [],
    decisionsLog: [
      {
        id: 'dec_0_dispatch',
        turn: 0,
        category: 'despacho',
        summary: `Despacho recebido (${dispatch.callTime}): ${dispatch.occurrenceType} em ${dispatch.address}.`,
      },
      {
        id: 'dec_0_prep',
        turn: 0,
        category: 'preparo',
        summary: `Guarnição despachada (${firefighters.length} militares, ABT ${abtWaterLiters} L)${
          extraEquipmentAssigned.length > 0
            ? ` · Extras ABT: ${extraEquipmentAssigned.join(', ')}`
            : ''
        }.`,
      },
    ],
    scenarioChanges: [],
    command: createInitialCommandState(mission, firefighters, dispatch.callTime),
  };

  ops = pushRadioMessage(
    ops,
    0,
    'co_193',
    'CO-193 · Despacho',
    `${dispatch.occurrenceCode} — ${dispatch.occurrenceType} em ${dispatch.address}. ${dispatch.preliminaryVictims}`,
    'info',
  );
  ops = pushRadioMessage(
    ops,
    1,
    'guarnicao',
    'Chegada ao Local',
    'ABT-04 posicionada na Zona Segura. Inicie o reconhecimento de acessos, riscos e possíveis vítimas antes de avançar em profundidade.',
    'info',
  );

  for (const supKind of preRequested) {
    const sup = supports[supKind];
    if (sup && sup.status === 'en_route') {
      ops = pushRadioMessage(
        ops,
        1,
        'apoio',
        'CO-193 · Apoio Acionado',
        `${sup.name} acionado no despacho — previsão de chegada em ${sup.etaTurnsRemaining} turno(s).`,
        'info',
      );
      ops = pushTraceDecision(
        ops,
        0,
        'apoio',
        `Solicitação antecipada no despacho: ${sup.name} (ETA ${sup.etaTurnsRemaining} turnos).`,
      );
    }
  }

  return ops;
}

export function markAllRadioRead(state: TacticalGameState): TacticalGameState {
  if (!state.operations) return state;
  const hasUnread = state.operations.radioMessages.some((m) => m.unread);
  if (!hasUnread) return state;
  return {
    ...state,
    operations: {
      ...state.operations,
      radioMessages: state.operations.radioMessages.map((m) => ({ ...m, unread: false })),
    },
  };
}

/* =========================================================================
   6. PROGRESSIVE RECONNAISSANCE ENGINE (PERCEPTION-BOUNDED!)
   ========================================================================= */

function findRoomName(mission: MissionConfig, roomId: string): string {
  return mission.rooms.find((r) => r.id === roomId)?.name ?? roomId;
}

function findClosestObserver(state: TacticalGameState, pos: GridPos): Firefighter | undefined {
  let best: Firefighter | undefined;
  let bestDist = Infinity;
  for (const ff of state.firefighters) {
    if (ff.status === 'incapacitated') continue;
    const d = manhattan(ff.pos, pos);
    if (d < bestDist) {
      bestDist = d;
      best = ff;
    }
  }
  return best;
}

function updateBeliefStatus(
  beliefs: DispatchBelief[],
  beliefId: string,
  status: DispatchBelief['status'],
  fieldNote: string,
): { beliefs: DispatchBelief[]; changed: boolean } {
  let changed = false;
  const next = beliefs.map((b) => {
    if (b.id !== beliefId) return b;
    if (b.status === status && b.fieldNote === fieldNote) return b;
    changed = true;
    return { ...b, status, fieldNote };
  });
  return { beliefs: next, changed };
}

/**
 * Evaluates progressive field discoveries strictly from tiles currently visible
 * (or detected via gas detector / thermal camera / revealed POIs).
 * Never reveals information that firefighters could not perceive.
 */
export function evaluateReconnaissance(
  state: TacticalGameState,
  actorId?: string,
): TacticalGameState {
  if (!state.operations) return state;

  const ops = state.operations;
  const existingIds = new Set(ops.recon.discoveries.map((d) => d.id));
  const knownRooms = new Set(ops.recon.roomsReconnoitered);
  let beliefs = ops.recon.beliefs.map((b) => ({ ...b }));
  const newDiscoveries: ReconDiscovery[] = [];
  let nextOps: OperationsState = {
    ...ops,
    recon: {
      ...ops.recon,
      discoveries: [...ops.recon.discoveries],
      beliefs,
      roomsReconnoitered: [...ops.recon.roomsReconnoitered],
    },
    radioMessages: [...ops.radioMessages],
    decisionsLog: [...ops.decisionsLog],
  };

  const actor = actorId
    ? state.firefighters.find((f) => f.id === actorId)
    : undefined;

  const addDiscovery = (
    id: string,
    category: ReconDiscoveryCategory,
    title: string,
    detail: string,
    pos?: GridPos,
    severity: RadioMessage['severity'] = 'info',
    contradictsBeliefId?: string,
    beliefNote?: string,
  ) => {
    if (existingIds.has(id)) return;
    existingIds.add(id);

    const observer = actor ?? (pos ? findClosestObserver(state, pos) : undefined);
    const discovery: ReconDiscovery = {
      id,
      turn: state.turn,
      category,
      title,
      detail,
      pos,
      discoveredBy: observer?.callsign,
      contradictsBeliefId,
    };
    newDiscoveries.push(discovery);

    if (contradictsBeliefId) {
      const upd = updateBeliefStatus(
        beliefs,
        contradictsBeliefId,
        'contradicted',
        beliefNote ?? detail,
      );
      beliefs = upd.beliefs;
    }

    const sender: RadioSender =
      category === 'gas_hazard' ||
      category === 'electrical_hazard' ||
      category === 'structural_damage' ||
      category === 'neighbor_risk'
        ? 'alerta_risco'
        : 'guarnicao';
    const senderLabel =
      sender === 'alerta_risco'
        ? `Alerta de Risco · ${observer?.callsign ?? 'Reconhecimento'}`
        : `${observer?.callsign ?? 'Guarnição'} · Reconhecimento`;

    nextOps = pushRadioMessage(nextOps, state.turn, sender, senderLabel, `${title}: ${detail}`, severity, pos);
    nextOps = pushTraceDecision(nextOps, state.turn, 'reconhecimento', `${title} — ${detail}`);
  };

  // 1. Inspect ONLY visible interior/incident tiles for rooms, fire, gas, electrical, rubble, neighbor risk
  const exteriorRooms = new Set(['exterior', 'safe_zone', 'porch', 'loading_bay', 'forecourt', 'vegetation']);
  let routesCheckedDelta = 0;

  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      const tile = state.tiles[y][x];
      if (!tile.visible) continue;
      const pos = { x, y };
      const roomName = findRoomName(state.mission, tile.roomId);

      // Room reconnoitered (first time seeing an interior room)
      if (!exteriorRooms.has(tile.roomType) && !knownRooms.has(tile.roomId)) {
        knownRooms.add(tile.roomId);
        const fireDesc =
          tile.fire >= 2
            ? 'chamas intensas observadas'
            : tile.fire === 1
              ? 'foco de fogo ativo'
              : tile.smoke >= 2
                ? 'fumaça densa acumulada'
                : 'ambiente parcialmente visível';
        const hasSpreadInCorridor = tile.fire > 0 || tile.smoke >= 2;
        addDiscovery(
          `room_${tile.roomId}`,
          tile.fire > 0 ? 'fire_spread' : 'blocked_route',
          `Setor reconhecido: ${roomName}`,
          `Reconhecimento visual em ${roomName} (${fireDesc}).`,
          pos,
          tile.fire >= 2 ? 'warning' : 'info',
          hasSpreadInCorridor && (tile.roomId === 'hallway' || tile.roomId === 'central_corridor')
            ? state.mission.id === 'residencia_almeida'
              ? 'res_small_fire'
              : state.mission.id === 'condominio_acacias'
                ? 'cond_corridor_clear'
                : undefined
            : undefined,
          hasSpreadInCorridor
            ? `Fumaça/fogo já avançou para ${roomName}, contrariando o relato inicial.`
            : undefined,
        );
      }

      // Active fire seen in a sector beyond initial expectation
      if (tile.fire >= 1 && !exteriorRooms.has(tile.roomType)) {
        if (tile.roomId === 'hallway' || tile.roomId === 'central_corridor' || tile.roomId === 'service_corridor') {
          addDiscovery(
            `fire_corridor_${tile.roomId}`,
            'fire_spread',
            `Fogo avançando em ${roomName}`,
            `Chamas confirmadas no corredor (${roomName}) ameaçando rotas de acesso e fuga.`,
            pos,
            'warning',
            state.mission.id === 'residencia_almeida'
              ? 'res_small_fire'
              : state.mission.id === 'condominio_acacias'
                ? 'cond_corridor_clear'
                : undefined,
          );
        }
      }

      // Rural fire near house/barn
      if (
        state.mission.id === 'sitio_boa_vista' &&
        tile.fire >= 1 &&
        (tile.roomId === 'farmhouse' || tile.roomId === 'farm_barn' || x >= 6)
      ) {
        addDiscovery(
          'rural_fire_threat',
          'fire_spread',
          'Frente de fogo próxima às edificações',
          'Chamas já avançaram além do pasto e ameaçam diretamente a Casa Rural e o Galpão.',
          pos,
          'critical',
          'rural_far_fire',
          'Ao contrário do relato inicial, o fogo já ameaça a Casa Rural e o Galpão.',
        );
      }

      // Electrical hazard
      if ((tile.electricalPanel && !tile.electricalShutoff) || tile.electrified) {
        addDiscovery(
          `elec_${x}_${y}`,
          'electrical_hazard',
          `Instalação elétrica energizada (${roomName})`,
          tile.electrified
            ? 'Piso energizado identificado — desligue o quadro (Isolar) ou aguarde a Concessionária antes de usar água.'
            : 'Quadro elétrico ativo sob risco de curto-circuito. Recomenda-se isolar energia.',
          pos,
          'warning',
        );
      }

      // Gas valve / leak / fuel tank / solvent
      if ((tile.gasValve && !tile.gasValveClosed) || (tile.gas ?? 0) >= 1) {
        const contradictId =
          state.mission.id === 'padaria_central'
            ? 'pad_gas_closed'
            : state.mission.id === 'deposito_vertice'
              ? 'dep_boiler_ok'
              : state.mission.id === 'condominio_acacias'
                ? 'cond_gas_safe'
                : undefined;
        addDiscovery(
          `gas_${tile.roomId}`,
          'gas_hazard',
          `Vazamento / linha de gás ativa (${roomName})`,
          'Presença de gás inflamável confirmada em campo. Feche o registro (Isolar) ou ventile o setor antes que o fogo alcance.',
          pos,
          'critical',
          contradictId,
          contradictId
            ? `Vazamento ativo confirmado em ${roomName}, desmentindo a informação inicial do despacho.`
            : undefined,
        );
      }

      if (tile.hazardFuel) {
        const contradictId =
          state.mission.id === 'residencia_almeida'
            ? 'res_no_gas'
            : state.mission.id === 'deposito_vertice'
              ? 'dep_no_chem'
              : state.mission.id === 'posto_horizonte'
                ? 'posto_no_spill'
                : state.mission.id === 'sitio_boa_vista'
                  ? 'rural_no_fuel'
                  : undefined;
        addDiscovery(
          `fuel_${x}_${y}`,
          'gas_hazard',
          `Inflamável / combustível detectado (${roomName})`,
          state.mission.scenarioType === 'posto'
            ? 'Derramamento ativo de combustível na pista — isole/contenha antes de ignição explosiva!'
            : 'Botijão/tanque inflamável identificado no setor. Isole ou contenha a propagação imediatamente.',
          pos,
          'critical',
          contradictId,
          contradictId
            ? `Inflamável/combustível confirmado em ${roomName}, contrariando o despacho inicial.`
            : undefined,
        );
      }

      // Rubble / blocked route
      if (tile.rubble) {
        routesCheckedDelta += 1;
        addDiscovery(
          `rubble_${x}_${y}`,
          'blocked_route',
          `Rota bloqueada por escombros (${roomName})`,
          'Passagem obstruída. Exige intervenção de Salvamento Técnico ou ferramenta de arrombamento.',
          pos,
          'warning',
        );
      }

      // Neighbor propagation risk
      if (state.mission.hasNeighborExposure && x >= state.width - 4 && tile.fire >= 1) {
        addDiscovery(
          'neighbor_threat',
          'neighbor_risk',
          'Risco de propagação para imóvel vizinho',
          'Chamas próximas à parede divisória leste — arme linha de contenção (Proteger) ou combata já.',
          pos,
          'critical',
          state.mission.id === 'padaria_central' ? 'pad_no_neighbor' : undefined,
          'Foco secundário ameaçando a Galeria Vizinha confirmado em campo.',
        );
      }
    }
  }

  // 2. Check locked doors directly adjacent to any firefighter (physical/visual access check)
  for (const ff of state.firefighters) {
    if (ff.status === 'incapacitated') continue;
    const dirs = [
      { x: ff.pos.x + 1, y: ff.pos.y },
      { x: ff.pos.x - 1, y: ff.pos.y },
      { x: ff.pos.x, y: ff.pos.y + 1 },
      { x: ff.pos.x, y: ff.pos.y - 1 },
    ];
    for (const adj of dirs) {
      if (adj.x < 0 || adj.x >= state.width || adj.y < 0 || adj.y >= state.height) continue;
      const edge = getEdge(state.edges, ff.pos, adj);
      if (edge && edge.kind === 'door' && edge.doorState === 'locked') {
        routesCheckedDelta += 1;
        addDiscovery(
          `locked_door_${edge.key}`,
          'blocked_route',
          'Acesso trancado identificado',
          `${ff.callsign} verificou porta trancada no trajeto — requer arrombamento [B] ou rota alternativa.`,
          adj,
          'info',
        );
      }
    }
  }

  // 3. Victims discovered (ONLY revealed or thermally scanned!)
  const revealedVictims = state.pois.filter(
    (p) => p.kind === 'victim' && (p.revealed || p.thermalIdentified) && !p.rescued && !p.lost,
  );
  for (const v of revealedVictims) {
    const tile = state.tiles[v.pos.y][v.pos.x];
    const roomName = findRoomName(state.mission, tile.roomId);
    const id = v.revealed ? `victim_rev_${v.id}` : `victim_therm_${v.id}`;
    const contradictId =
      state.mission.id === 'residencia_almeida'
        ? 'res_all_out'
        : state.mission.id === 'padaria_central' && revealedVictims.length >= 2
          ? 'pad_one_victim'
          : state.mission.id === 'deposito_vertice' && revealedVictims.length >= 3
            ? 'dep_two_workers'
            : undefined;
    addDiscovery(
      id,
      'victim',
      v.revealed
        ? `Vítima localizada: ${v.name}`
        : `Assinatura térmica detectada (${roomName})`,
      v.revealed
        ? `${v.name} localizada em ${roomName}. Avalie a condição clínica e organize a evacuação segura.`
        : `Câmera térmica indicou presença humana em ${roomName} através da fumaça.`,
      v.pos,
      v.revealed ? 'warning' : 'info',
      contradictId,
      contradictId
        ? `Presença real de vítimas no interior contraria a estimativa inicial do solicitante.`
        : undefined,
    );
  }

  // 4. Structural damage progression (observable by whole crew)
  const integrityPct = Math.round((state.structuralIntegrity / state.maxStructuralIntegrity) * 100);
  if (integrityPct <= 75) {
    addDiscovery(
      'struct_warn_75',
      'structural_damage',
      'Danos estruturais observados',
      `Integridade da edificação caiu para ${integrityPct}%. Monitore teto, vigas e tempo de permanência da guarnição.`,
      undefined,
      'warning',
    );
  }
  if (integrityPct <= 45) {
    addDiscovery(
      'struct_crit_45',
      'structural_damage',
      'Risco severo de colapso estrutural',
      `Integridade crítica (${integrityPct}%)! Priorize retirada imediata de vítimas e contenção defensiva.`,
      undefined,
      'critical',
    );
  }

  // 5. Connected hydrants logged as confirmed water sources
  for (const h of state.waterSystem.hydrants) {
    if (h.connected) {
      addDiscovery(
        `water_hyd_${h.id}`,
        'water_source',
        `Fonte hídrica confirmada: ${h.name}`,
        `Hidrante conectado e pressurizado (${h.flowRateLpm} L/min).`,
        h.pos,
        'info',
      );
    }
  }

  if (newDiscoveries.length === 0 && routesCheckedDelta === 0 && knownRooms.size === ops.recon.roomsReconnoitered.length) {
    return state;
  }

  nextOps.recon = {
    discoveries: [...newDiscoveries, ...ops.recon.discoveries],
    beliefs,
    roomsReconnoitered: Array.from(knownRooms),
    routesChecked: ops.recon.routesChecked + routesCheckedDelta,
    initialReconDone:
      ops.recon.initialReconDone ||
      knownRooms.size > 0 ||
      newDiscoveries.length > 0,
  };

  return {
    ...state,
    operations: nextOps,
  };
}

/* =========================================================================
   7. TIMED EXTERNAL SUPPORT REQUESTS & TURN EVOLUTION
   ========================================================================= */

export function performRequestSupport(
  state: TacticalGameState,
  kind: SupportResourceKind,
): ActionResult {
  if (!state.operations) {
    return { state, ok: false, message: 'Central de operações indisponível.' };
  }
  const sup = state.operations.supports[kind];
  if (!sup) {
    return { state, ok: false, message: 'Recurso de apoio desconhecido.' };
  }
  if (!sup.availableInScenario || sup.status === 'unavailable') {
    return {
      state,
      ok: false,
      message: sup.unavailableReason ?? `${sup.name} indisponível para este cenário.`,
    };
  }
  if (sup.status === 'en_route') {
    return {
      state,
      ok: false,
      message: `${sup.name} já está a caminho (chegada em ${sup.etaTurnsRemaining} turno(s)).`,
    };
  }
  if (sup.status === 'on_scene') {
    return {
      state,
      ok: false,
      message: `${sup.name} já está operando no local.`,
    };
  }

  const def = SUPPORT_RESOURCE_CATALOG[kind];
  // If requesting firefighters reinforcement from Turn 2+, slightly faster ETA (1 turn) since dispatch is already warm
  const eta = kind === 'bombeiros' && state.turn >= 2 ? 1 : def.etaTurns;

  let nextOps: OperationsState = {
    ...state.operations,
    supports: {
      ...state.operations.supports,
      [kind]: {
        ...sup,
        status: 'en_route',
        etaTurnsRemaining: eta,
        requestedTurn: state.turn,
      },
    },
  };

  const msg = `${def.name} solicitado via rádio — previsão de chegada em ${eta} turno(s).`;
  nextOps = pushRadioMessage(nextOps, state.turn, 'apoio', 'CO-193 · Despacho de Apoio', msg, 'info');
  nextOps = pushTraceDecision(nextOps, state.turn, 'apoio', `Solicitado ${def.name} (ETA ${eta} turno(s)).`);
  nextOps = appendTimelineEntry(nextOps, {
    turn: state.turn,
    category: 'reforco',
    title: `Apoio solicitado: ${def.shortName}`,
    detail: msg,
    severity: 'info',
    actor: 'Comando',
    dedupeKey: `sup_req_${kind}`,
  });

  return {
    state: {
      ...state,
      operations: nextOps,
      actionLog: [msg, ...state.actionLog].slice(0, 18),
    },
    ok: true,
    message: msg,
    sound: 'support',
  };
}

/**
 * Advances timed external supports, triggers scripted witness/caller radio updates,
 * and logs critical environmental changes for traceability at the start of each new turn.
 */
export function advanceOperationsTurn(
  state: TacticalGameState,
  turnEvents: TurnEvent[],
): TacticalGameState {
  if (!state.operations) return state;

  let nextState: TacticalGameState = {
    ...state,
    tiles: state.tiles.map((row) => row.map((t) => ({ ...t }))),
    firefighters: state.firefighters.map((f) => ({ ...f })),
    pois: state.pois.map((p) => ({ ...p })),
    waterSystem: cloneWaterSystem(state.waterSystem),
  };
  let nextOps: OperationsState = {
    ...state.operations,
    supports: { ...state.operations.supports },
    radioMessages: [...state.operations.radioMessages],
    triggeredScriptIds: [...state.operations.triggeredScriptIds],
    decisionsLog: [...state.operations.decisionsLog],
    scenarioChanges: [...state.operations.scenarioChanges],
  };

  const extraActionLogs: string[] = [];
  const arrivedThisTurn = new Set<SupportResourceKind>();

  // 1. Tick down en-route supports & apply concrete arrival effects
  for (const kind of SUPPORT_RESOURCE_ORDER) {
    const sup = nextOps.supports[kind];
    if (!sup || sup.status !== 'en_route') continue;

    const remaining = Math.max(0, sup.etaTurnsRemaining - 1);
    if (remaining > 0) {
      nextOps.supports[kind] = { ...sup, etaTurnsRemaining: remaining };
      continue;
    }

    // ARRIVED! Apply concrete operational effects in the live simulation
    arrivedThisTurn.add(kind);
    nextOps.supports[kind] = {
      ...sup,
      status: 'on_scene',
      etaTurnsRemaining: 0,
      arrivedTurn: nextState.turn,
      effectApplied: true,
    };

    if (kind === 'bombeiros' && !nextState.reinforcementCalled) {
      const spawnPos =
        nextState.mission.safeZoneTiles.find(
          (p) =>
            !nextState.firefighters.some((f) => f.pos.x === p.x && f.pos.y === p.y) &&
            nextState.tiles[p.y][p.x].prop !== 'truck',
        ) ?? { x: 1, y: 2 };
      const reinforcement = createReinforcementFirefighter(spawnPos);
      nextState.firefighters.push(reinforcement);
      nextState.reinforcementCalled = true;
      const arrivalText = `Reforço chegou! ${reinforcement.name} posicionado na Zona Segura (4 PA · Extintor e Halligan).`;
      nextOps = pushRadioMessage(nextOps, nextState.turn, 'apoio', 'Reforço · Chegada', arrivalText, 'info', spawnPos);
      nextOps = pushTraceDecision(nextOps, nextState.turn, 'apoio', arrivalText);
      extraActionLogs.push(arrivalText);
    } else if (kind === 'ambulancia') {
      nextOps.ambulanceActive = true;
      // Immediately receive any rescued victims for specialized care
      nextState.pois = nextState.pois.map((p) =>
        p.kind === 'victim' && p.rescued
          ? { ...p, referredForCare: true, stabilized: true, bleeding: false, hemorrhageControlled: true }
          : p,
      );
      const arrivalText =
        'Ambulância USA/SAMU posicionada na Zona Segura! Vítimas evacuadas têm recepção clínica imediata e militares descansando recuperam vigor.';
      nextOps = pushRadioMessage(nextOps, nextState.turn, 'apoio', 'SAMU / USA · No Local', arrivalText, 'info');
      nextOps = pushTraceDecision(nextOps, nextState.turn, 'apoio', 'Ambulância USA/SAMU assumiu triagem e recepção na Zona Segura.');
      extraActionLogs.push(arrivalText);
    } else if (kind === 'caminhao_pipa') {
      const before = nextState.waterSystem.truckWaterLiters;
      const max = nextState.waterSystem.truckMaxWaterLiters;
      const added = Math.min(1200, max - before);
      nextState.waterSystem.truckWaterLiters = Math.min(max, before + 1200);
      nextState.waterSystem.hoseLines = nextState.waterSystem.hoseLines.map((l) =>
        l.sourceKind === 'truck' && l.status === 'no_water' && nextState.waterSystem.truckWaterLiters > 0
          ? { ...l, status: 'connected', statusReason: undefined }
          : l,
      );
      nextState.waterSystem.telemetry = {
        ...nextState.waterSystem.telemetry,
        refillsCount: nextState.waterSystem.telemetry.refillsCount + 1,
        sourcesUsed: nextState.waterSystem.telemetry.sourcesUsed.includes('Caminhão-Pipa')
          ? nextState.waterSystem.telemetry.sourcesUsed
          : [...nextState.waterSystem.telemetry.sourcesUsed, 'Caminhão-Pipa'],
      };
      nextOps.tankerReserveTurns = 2;
      const arrivalText = `Caminhão-Pipa chegou! +${added} L transferidos para a ABT-04 (${nextState.waterSystem.truckWaterLiters}/${max} L) e reserva auxiliar ativa por 2 turnos.`;
      nextOps = pushRadioMessage(nextOps, nextState.turn, 'apoio', 'Caminhão-Pipa · No Local', arrivalText, 'info');
      nextOps = pushTraceDecision(nextOps, nextState.turn, 'apoio', `Caminhão-Pipa reabasteceu ABT-04 (+${added} L).`);
      extraActionLogs.push(arrivalText);
    } else if (kind === 'energia') {
      nextOps.utilityPowerCutActive = true;
      let panelsCut = 0;
      for (let y = 0; y < nextState.height; y++) {
        for (let x = 0; x < nextState.width; x++) {
          const tile = nextState.tiles[y][x];
          if (tile.electricalPanel && !tile.electricalShutoff) {
            tile.electricalShutoff = true;
            panelsCut += 1;
          }
          if (tile.electrified) {
            tile.electrified = false;
          }
        }
      }
      if (panelsCut > 0) {
        nextState.hazardsIsolated = (nextState.hazardsIsolated ?? 0) + panelsCut;
      }
      const arrivalText =
        'Concessionária de Energia concluiu o corte do ramal externo! Quadros e pisos energizados desenergizados com segurança.';
      nextOps = pushRadioMessage(nextOps, nextState.turn, 'apoio', 'Energia · Corte Confirmado', arrivalText, 'info');
      nextOps = pushTraceDecision(nextOps, nextState.turn, 'apoio', `Concessionária desenergizou ${panelsCut} quadro(s) e eliminou choques.`);
      extraActionLogs.push(arrivalText);
    } else if (kind === 'policia') {
      nextOps.policePerimeterActive = true;
      // Calm panicked victims near exits/safe areas
      nextState.pois = nextState.pois.map((p) => {
        if (p.kind === 'victim' && !p.rescued && !p.lost && p.behaviorState === 'panicked') {
          return { ...p, behaviorState: 'cooperative' };
        }
        return p;
      });
      const arrivalText =
        'Apoio Policial isolou o perímetro externo, orientou testemunhas e reduziu o pânico próximo às saídas.';
      nextOps = pushRadioMessage(nextOps, nextState.turn, 'apoio', 'Polícia · Perímetro Isolado', arrivalText, 'info');
      nextOps = pushTraceDecision(nextOps, nextState.turn, 'apoio', 'Perímetro isolado pela Polícia com novas informações de testemunhas.');
      extraActionLogs.push(arrivalText);
    }

    nextOps = appendTimelineEntry(nextOps, {
      turn: nextState.turn,
      category: 'reforco',
      title: `Apoio no local: ${sup.shortName}`,
      detail: sup.effectSummary,
      severity: 'info',
      actor: sup.shortName,
      dedupeKey: `sup_arr_${kind}`,
    });
  }

  // 2. Ongoing effects of on-scene supports (strictly once per turn!)
  if (nextOps.ambulanceActive) {
    // Firefighters resting in safe zone recover minor fatigue/health when USA ambulance is on scene
    nextState.firefighters = nextState.firefighters.map((ff) => {
      if (ff.status === 'incapacitated') return ff;
      const inSafe = nextState.mission.safeZoneTiles.some(
        (p) => p.x === ff.pos.x && p.y === ff.pos.y,
      );
      if (!inSafe) return ff;
      const healed: Firefighter = {
        ...ff,
        health: Math.min(100, ff.health + 10),
        exhaustion: Math.max(0, ff.exhaustion - 15),
        heat: Math.max(0, ff.heat - 20),
      };
      healed.status = healed.health <= 45 || healed.exhaustion >= 80 ? 'injured' : 'operational';
      healed.operationalCondition = computeFirefighterOperationalCondition(healed);
      healed.maxAp = computeFirefighterMaxAp(healed);
      healed.ap = Math.max(healed.ap, healed.maxAp);
      return healed;
    });
  }

  // Auxiliary tanker reserve (+300 L/turn) runs on the 2 turns FOLLOWING arrival (not double-applied on arrival turn)
  if ((nextOps.tankerReserveTurns ?? 0) > 0 && !arrivedThisTurn.has('caminhao_pipa')) {
    const prev = nextState.waterSystem.truckWaterLiters;
    const max = nextState.waterSystem.truckMaxWaterLiters;
    if (prev < max) {
      nextState.waterSystem.truckWaterLiters = Math.min(max, prev + 300);
      nextState.waterSystem.hoseLines = nextState.waterSystem.hoseLines.map((l) =>
        l.sourceKind === 'truck' && l.status === 'no_water' && nextState.waterSystem.truckWaterLiters > 0
          ? { ...l, status: 'connected', statusReason: undefined }
          : l,
      );
    }
    nextOps.tankerReserveTurns = (nextOps.tankerReserveTurns ?? 1) - 1;
  }

  // 3. Timed realistic witness / caller radio updates
  const cues = SCENARIO_RADIO_SCRIPTS[nextState.mission.id] ?? [];
  for (const cue of cues) {
    if (nextOps.triggeredScriptIds.includes(cue.id)) continue;
    if (nextState.turn < cue.triggerTurn) continue;
    if (cue.requiresPolice && !nextOps.policePerimeterActive) continue;
    nextOps.triggeredScriptIds.push(cue.id);
    nextOps = pushRadioMessage(
      nextOps,
      nextState.turn,
      cue.sender,
      cue.senderLabel,
      cue.text,
      cue.severity,
    );
  }

  // 4. Record major emergent environmental & operational changes for traceability & radio (deduplicated)
  for (const ev of turnEvents) {
    const isCriticalStructure = ev.kind === 'structure_damage' && ev.severity === 'critical';
    if (
      ev.kind === 'flashover' ||
      ev.kind === 'gas_explosion' ||
      ev.kind === 'neighbor_spread' ||
      ev.kind === 'rubble_fall' ||
      ev.kind === 'water_empty' ||
      ev.kind === 'hose_damaged' ||
      ev.kind === 'ventilation_surge' ||
      ev.kind === 'door_burned' ||
      ev.kind === 'firefighter_down' ||
      ev.kind === 'victim_lost' ||
      isCriticalStructure
    ) {
      const line = `Turno ${String(nextState.turn).padStart(2, '0')}: ${ev.label} — ${ev.detail}`;
      if (!nextOps.scenarioChanges.includes(line)) {
        nextOps.scenarioChanges.push(line);
      }
      nextOps = pushRadioMessage(
        nextOps,
        nextState.turn,
        'cenario',
        `Cenário · ${ev.label}`,
        ev.detail,
        ev.severity,
        ev.pos,
      );
    }
  }

  const updated: TacticalGameState = {
    ...nextState,
    operations: nextOps,
    actionLog: [...extraActionLogs, ...nextState.actionLog].slice(0, 18),
  };

  return syncCommandAfterTurn(updated, turnEvents);
}

/* =========================================================================
   8. TRACEABILITY REPORT BUILDER FOR POST-OPERATION OUTCOME
   ========================================================================= */

export function buildTraceabilityReport(
  state: TacticalGameState,
): OperationTraceabilityReport | undefined {
  const ops = state.operations;
  if (!ops) return undefined;

  const supportsRequested = SUPPORT_RESOURCE_ORDER.map((k) => ops.supports[k])
    .filter((s) => s.requestedTurn !== null)
    .map((s) => ({
      name: s.name,
      requestedTurn: s.requestedTurn,
      arrivedTurn: s.arrivedTurn,
      status: s.status,
      effectSummary: s.effectSummary,
    }));

  const alertsReceived = ops.radioMessages
    .filter((m) => m.severity === 'warning' || m.severity === 'critical')
    .slice(0, 10)
    .map((m) => `[${m.timestamp} · ${m.senderLabel}] ${m.text}`);

  return {
    dispatchSummary: {
      occurrenceType: ops.dispatch.occurrenceType,
      address: ops.dispatch.address,
      callTime: ops.dispatch.callTime,
      callerOrigin: ops.dispatch.callerOrigin,
      preliminaryVictims: ops.dispatch.preliminaryVictims,
    },
    preparation: { ...ops.preparation },
    discoveries: [...ops.recon.discoveries],
    beliefsOutcome: ops.recon.beliefs.map((b) => ({ ...b })),
    supportsRequested,
    radioCount: ops.radioMessages.length,
    alertsReceived,
    decisionsLog: [...ops.decisionsLog],
    scenarioChanges: [...ops.scenarioChanges],
  };
}
