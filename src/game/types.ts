export type GamePhase =
  | 'title'
  | 'station'
  | 'dispatch'
  | 'playing'
  | 'paused'
  | 'victory'
  | 'defeat';

export type RoomType =
  | 'exterior'
  | 'safe_zone'
  | 'porch'
  | 'living_room'
  | 'kitchen'
  | 'hallway'
  | 'bedroom'
  | 'bathroom'
  | 'utility'
  | 'shop'
  | 'warehouse'
  | 'office'
  | 'loading_bay'
  | 'lobby'
  | 'forecourt'
  | 'oil_bay'
  | 'vegetation'
  | 'barn'
  | 'rural_house';

export type CombustibleType =
  | 'none'
  | 'low'
  | 'medium'
  | 'high'
  | 'hazardous';

export type EdgeKind = 'open' | 'wall' | 'door' | 'window';

export type DoorState = 'closed' | 'open' | 'locked' | 'breached';
export type WindowState = 'closed' | 'open' | 'broken';

export interface GridPos {
  x: number;
  y: number;
}

export interface Edge {
  key: string;
  a: GridPos;
  b: GridPos;
  kind: EdgeKind;
  /** Walls: 0 = intact, 1 = cracked, 2 = breached/open passage */
  wallDamage: number;
  isExterior: boolean;
  doorState?: DoorState;
  windowState?: WindowState;
}

export interface RoomDefinition {
  id: string;
  name: string;
  shortName: string;
  type: RoomType;
  labelPos: GridPos;
  /** Pavimento do cômodo (1 = térreo padrão, 2 = 2º andar elevado) */
  floor?: 1 | 2;
}

export type PropKind =
  | 'sofa'
  | 'table'
  | 'stove'
  | 'bed_double'
  | 'bed_single'
  | 'sink'
  | 'barrel'
  | 'truck'
  | 'tv'
  | 'counter'
  | 'shelf'
  | 'chemical_tank'
  | 'car_wreck'
  | 'electrical_box'
  | 'gas_pipe'
  | 'desk'
  // Expanded low-poly architectural & room props
  | 'fridge'
  | 'dining_chair'
  | 'nightstand'
  | 'wardrobe'
  | 'bookshelf'
  | 'potted_plant'
  | 'kitchen_counter'
  | 'oven_industrial'
  | 'bakery_fridge'
  | 'cafe_table'
  | 'flour_sacks'
  | 'crate_stack'
  | 'cash_register'
  | 'forklift'
  | 'pallet_crates'
  | 'industrial_rack'
  | 'drum_cluster'
  | 'gas_cylinder_rack'
  | 'transformer'
  | 'pipe_manifold'
  | 'workbench'
  | 'kitchen_cabinet'
  | 'chair'
  | 'mailbox'
  | 'trash_bin'
  | 'parked_car'
  | 'bakery_oven'
  | 'display_case'
  | 'hazard_barrier'
  // New scenario props (Condomínio, Posto de Combustíveis, Sítio Rural)
  | 'intercom_desk'
  | 'washer_dryer'
  | 'fuel_pump'
  | 'fuel_tank'
  | 'oil_drum_rack'
  | 'car_lift'
  | 'tractor'
  | 'hay_bales'
  | 'cow'
  | 'bush_cluster'
  | 'water_cistern'
  | 'rural_fence';

/**
 * Independent visual composition element placed inside a tactical tile.
 * Decorative props NEVER block movement; gameplay blocking remains controlled strictly by logic.
 */
export interface PropPlacement {
  kind: PropKind;
  offsetX?: number;
  offsetY?: number;
  offsetZ?: number;
  rotY?: number;
  scale?: number;
  variant?: number;
  tintColor?: number;
}

export interface Tile {
  x: number;
  y: number;
  roomId: string;
  roomType: RoomType;
  combustible: CombustibleType;
  /** 0 = sem fogo, 1 = foco inicial, 2 = chamas ativas, 3 = incêndio intenso */
  fire: number;
  /** Foco de brasa/calor residual capaz de causar reignição no turno seguinte */
  ember: boolean;
  /** 0 = limpo, 1 = leve, 2 = densa, 3 = crítica (visibilidade zero) */
  smoke: number;
  /** 0 = limpo, 1 = vazamento leve, 2 = concentração explosiva de gás ou combustível */
  gas?: number;
  /** Origem do vazamento: gás encanado (padrão) ou combustível líquido/vapor */
  gasSourceKind?: 'gas' | 'fuel';
  /** Registro/válvula de gás ou bloqueio de combustível controlável via ação Isolar */
  gasValve?: boolean;
  gasValveClosed?: boolean;
  /** Quadro elétrico controlável via ação Isolar */
  electricalPanel?: boolean;
  electricalShutoff?: boolean;
  /** Piso/equipamento energizado — risco de choque com água ou contato */
  electrified?: boolean;
  /** Linha de contenção / proteção de passagem ativa (bloqueia avanço do fogo por N turnos) */
  protectedTurns?: number;
  /** Área resfriada e estabilizada por água/rescaldo (inibe reignição e retarda reavanço do fogo por N turnos) */
  cooledTurns?: number;
  /** Manta de espuma LGE ativa (abafa líquidos inflamáveis Classe B e bloqueia propagação por N turnos) */
  foamBlanketTurns?: number;
  /** Célula encostada em imóvel vizinho sob risco de propagação */
  neighborRisk?: boolean;
  /** Descoberta de campo (informação incompleta) revelada ao explorar pela 1ª vez */
  hiddenSurprise?: string;
  surpriseTriggered?: boolean;
  /** 0 = íntegro, 1 = chamuscado, 2 = comprometido, 3 = colapso local */
  structuralDamage: number;
  /** Escombros bloqueando passagem até remoção com ferramenta */
  rubble: boolean;
  /** Produto inflamável perigoso (botijão/solvente) que gera flashover se incendiado */
  hazardFuel: boolean;
  /** Descoberto visualmente pela equipe */
  explored: boolean;
  /** Atualmente dentro do campo de visão direto de algum bombeiro */
  visible: boolean;
  /** Detectado recentemente por câmera térmica */
  thermalRevealed: boolean;
  /** Pavimento físico da célula na renderização 3D (1 = térreo padrão, 2 = 2º andar elevado) */
  floor?: 1 | 2;
  /** Célula com escada interna ligando o 1º ao 2º pavimento */
  isStaircase?: boolean;
  /** Célula de varanda/janela no 2º pavimento alcançada pela escada estendida da viatura ABT */
  isLadderAccess?: boolean;
  /** Elemento principal / interativo vinculado à lógica na cena 3D */
  prop?: PropKind;
  /** Composição de múltiplos objetos decorativos independentes nesta célula (não bloqueiam movimento) */
  decorProps?: PropPlacement[];
}

export type EquipmentKind =
  | 'hose'
  | 'extinguisher'
  | 'axe'
  | 'halligan'
  | 'scba'
  | 'thermal_camera'
  | 'medkit'
  | 'gas_detector';

export interface EquipmentItem {
  id: string;
  kind: EquipmentKind;
  name: string;
  shortName: string;
  /** Cargas restantes (ex: extintor, bateria térmica); undefined = ilimitado */
  charges?: number;
  maxCharges?: number;
  /** Para EPR (scba): se está acoplado/ativo */
  active?: boolean;
}

export type SpecialtyKind =
  | 'firefighting'
  | 'search_rescue'
  | 'breaching'
  | 'paramedic'
  | 'hazmat';

export type FirefighterClassId =
  | 'combatente'
  | 'busca_salvamento'
  | 'salvamento_tecnico'
  | 'aph'
  | 'produtos_perigosos';

export type FirefighterStatus = 'operational' | 'injured' | 'incapacitated';
export type FirefighterOperationalCondition =
  | 'normal'
  | 'cansado'
  | 'exposto'
  | 'ferido'
  | 'incapacitado';
export type ScbaStatusLevel = 'cheio' | 'adequado' | 'atencao' | 'critico' | 'esgotado';
export type SquadTeam = 'alfa' | 'bravo';

export type FirefighterPerkId =
  // 6 Original General Skills (preserved)
  | 'veteran_hose'
  | 'iron_lungs'
  | 'risk_sense'
  | 'fast_extract'
  | 'rapid_breach'
  | 'tactical_ap'
  // Combatente Class Tree
  | 'comb_jet_control'
  | 'comb_overhaul'
  | 'comb_master_line'
  // Busca e Salvamento Class Tree
  | 'sr_smoke_vision'
  | 'sr_thermal_sweep'
  | 'sr_quick_locate'
  // Salvamento Técnico Class Tree
  | 'tech_forced_entry'
  | 'tech_rubble_clear'
  | 'tech_structural_read'
  // APH Class Tree
  | 'aph_triage'
  | 'aph_field_stabilize'
  | 'aph_rapid_evac'
  // Produtos Perigosos Class Tree
  | 'haz_detect'
  | 'haz_containment'
  | 'haz_suit_shield';

export interface FirefighterActionMetrics {
  firesReduced: number;
  embersCleared: number;
  containmentPlaced: number;
  victimsLocated: number;
  victimsRescued: number;
  victimsStabilized: number;
  hazardsIsolated: number;
  accessesBreached: number;
  rubbleCleared: number;
  thermalScans: number;
}

export interface Firefighter {
  id: string;
  number: number;
  name: string;
  rank: string;
  callsign: string;
  classId?: FirefighterClassId;
  archetype?: string;
  bio?: string;
  accentColor: string;
  specialty: SpecialtyKind;
  specialtyLabel: string;
  specialtyDesc: string;
  squad?: SquadTeam;
  xp?: number;
  level?: number;
  perks?: FirefighterPerkId[];
  isReinforcement?: boolean;
  pos: GridPos;
  ap: number;
  maxAp: number;
  /** Saúde 0–100 */
  health: number;
  /** Reserva de ar do EPR 0–100% */
  air: number;
  /** Exposição acumulada ao calor 0–100% */
  heat: number;
  /** Exaustão física 0–100% */
  exhaustion: number;
  status: FirefighterStatus;
  /** Condição operacional detalhada do bombeiro (Normal, Cansado, Exposto, Ferido, Incapacitado) */
  operationalCondition?: FirefighterOperationalCondition;
  /** Acúmulo de exposição recente à fumaça/gás (0–100) */
  smokeExposure?: number;
  /** Turnos consecutivos carregando peso/vítima */
  carryTurns?: number;
  equipment: EquipmentItem[];
  /** ID da vítima ou bombeiro incapacitado sendo carregado */
  carryingId: string | null;
  carryingKind: 'victim' | 'firefighter' | null;
  /** ID da vítima consciente/assistida sendo acompanhada a pé */
  escortingVictimId?: string | null;
  /** Já usou apoio tático neste turno */
  usedSupportThisTurn: boolean;
  /** Já recebeu bônus de PA por isolamento técnico neste turno */
  usedHazBonusThisTurn?: boolean;
  /** Contadores individuais de atuação nesta ocorrência para cálculo de XP individual */
  actionMetrics?: FirefighterActionMetrics;
}

export type PoiKind = 'victim' | 'false_alarm';

export type VictimBodyType = 'adult_male' | 'adult_female' | 'child';

export type VictimPose =
  | 'lying_back'
  | 'lying_side'
  | 'prone'
  | 'seated_wall'
  | 'collapsed_emergency'
  | 'trapped_rubble';

export interface VictimVisualProfile {
  bodyType: VictimBodyType;
  pose: VictimPose;
  shirtColor: string | number;
  pantsColor: string | number;
  skinColor: string | number;
  hairColor: string | number;
  hairStyle: 'short' | 'long' | 'bun' | 'cap';
  conscious?: boolean;
  facingYaw?: number;
}

export type VictimBehaviorState =
  | 'panicked'
  | 'disoriented'
  | 'cooperative'
  | 'incapacitated'
  | 'trapped'
  | 'injured_limited'
  | 'seeking_exit';

export type VictimClinicalCondition = 'estavel' | 'atencao' | 'grave' | 'critico';

export type TriagePriority = 'imediata' | 'urgente' | 'estavel';

export interface PointOfInterest {
  id: string;
  kind: PoiKind;
  name: string;
  description: string;
  pos: GridPos;
  /** Ainda não inspecionado (aparece como ponto suspeito "?") */
  revealed: boolean;
  /** Identificado por câmera térmica antes de inspeção direta */
  thermalIdentified: boolean;
  /** Se for vítima: condição vital interna 0–100 (NUNCA expor como número artificial ao jogador) */
  health: number;
  /** Estabilizada com atendimento inicial (reduz perda de vida por fumaça/calor) */
  stabilized: boolean;
  /** Carregada por um bombeiro */
  carriedBy: string | null;
  /** Acompanhada a pé por um bombeiro (evacuação assistida) */
  escortedBy?: string | null;
  /** Resgatada na zona segura */
  rescued: boolean;
  /** Vítima perdida por fogo/fumaça */
  lost: boolean;
  /** Perfil visual 3D individual (tipo corporal, pose, roupas) */
  victimProfile?: VictimVisualProfile;
  /** Estado comportamental dinâmico da vítima */
  behaviorState?: VictimBehaviorState;
  /** Condição clínica compreensível (Estável, Atenção, Grave, Crítico) */
  clinicalCondition?: VictimClinicalCondition;
  /** Prioridade atribuída na triagem APH (Vermelha/Imediata, Amarela/Urgente, Verde/Estável) */
  triagePriority?: TriagePriority | null;
  /** Se a vítima já passou por avaliação clínica/triagem */
  triageEvaluated?: boolean;
  /** Hemorragia ativa que agrava a condição até ser controlada */
  bleeding?: boolean;
  /** Hemorragia controlada por APH/primeiros socorros */
  hemorrhageControlled?: boolean;
  /** Ferimento físico que reduz a mobilidade */
  wounded?: boolean;
  /** Curativo/imobilização aplicada */
  woundTreated?: boolean;
  /** Preparada para transporte seguro (proteção ampliada e extração eficiente) */
  transportPrepared?: boolean;
  /** Presa sob escombros/ferragens — exige salvamento técnico antes de mover */
  trappedInRubble?: boolean;
  /** Acúmulo interno de exposição à fumaça (0–100) */
  smokeExposure?: number;
  /** Acúmulo interno de exposição ao calor (0–100) */
  heatExposure?: number;
  /** Turnos acumulados em ambiente perigoso */
  hazardExposureTurns?: number;
  /** Encaminhada para atendimento médico ao chegar na zona segura / ponto de triagem */
  referredForCare?: boolean;
  /** Sinaliza se a vítima foi deixada para trás em área com risco ativo */
  abandonedInHazard?: boolean;
  /** Acalmada pela presença ou orientação direta de um bombeiro */
  calmedByTeam?: boolean;
}

export type FireClass = 'A' | 'B' | 'C';

export type WindDirection = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';
export type WindIntensity = 'calmo' | 'moderado' | 'forte';

export interface WindState {
  direction: WindDirection;
  speedKmh: number;
  intensity: WindIntensity;
  angleDeg: number;
  label: string;
}

export type ActionMode =
  | 'move'
  | 'hose'
  | 'foam'
  | 'hose_line'
  | 'ladder'
  | 'truck_pos'
  | 'extinguisher'
  | 'protect'
  | 'isolate'
  | 'door'
  | 'breach'
  | 'inspect'
  | 'thermal'
  | 'first_aid'
  | 'carry'
  | 'trade'
  | 'support';

export type WaterSourceKind = 'truck' | 'hydrant';

export interface HydrantConfig {
  id: string;
  name: string;
  pos: GridPos;
  flowRateLpm: number;
}

export interface HydrantState extends HydrantConfig {
  connected: boolean;
  supplyingTruck: boolean;
  operational: boolean;
}

export type HoseLineStatus = 'connected' | 'disconnected' | 'damaged' | 'no_water';

export interface HoseLineState {
  id: string;
  firefighterId: string;
  sourceKind: WaterSourceKind;
  sourceId: string;
  sourcePos: GridPos;
  path: GridPos[];
  maxLength: number;
  status: HoseLineStatus;
  statusReason?: string;
}

export interface WaterSupplyTelemetry {
  totalWaterUsedLiters: number;
  truckWaterUsedLiters: number;
  hydrantWaterUsedLiters: number;
  refillsCount: number;
  hoseLinesEstablished: number;
  supplyInterruptions: number;
  sourcesUsed: string[];
}

export interface WaterSystemState {
  truckPos: GridPos;
  truckWaterLiters: number;
  truckMaxWaterLiters: number;
  truckFlowRateLpm: number;
  /** Reserva de Líquido Gerador de Espuma (LGE) embarcado na ABT */
  foamLiters?: number;
  maxFoamLiters?: number;
  flowUsedThisTurn: Record<string, number>;
  hydrants: HydrantState[];
  hoseLines: HoseLineState[];
  telemetry: WaterSupplyTelemetry;
}

export type TurnEventKind =
  | 'fire_spread'
  | 'fire_intensify'
  | 'reignition'
  | 'flashover'
  | 'smoke_spread'
  | 'smoke_vent'
  | 'gas_spread'
  | 'gas_explosion'
  | 'electrical_spark'
  | 'electrical_shock'
  | 'containment_hold'
  | 'neighbor_spread'
  | 'field_surprise'
  | 'reinforcement'
  | 'door_burned'
  | 'structure_damage'
  | 'rubble_fall'
  | 'firefighter_hazard'
  | 'firefighter_down'
  | 'scba_low'
  | 'victim_hazard'
  | 'victim_moved'
  | 'victim_triage'
  | 'victim_freed'
  | 'victim_self_rescued'
  | 'victim_worsened'
  | 'victim_lost'
  | 'hose_damaged'
  | 'hose_disconnected'
  | 'water_refill'
  | 'water_empty'
  | 'ventilation_surge'
  | 'action_feedback';

export interface TurnEvent {
  id: string;
  kind: TurnEventKind;
  pos: GridPos;
  label: string;
  detail: string;
  severity: 'info' | 'warning' | 'critical';
}

export type ScenarioType =
  | 'residencia'
  | 'apartamento'
  | 'comercial'
  | 'galpao'
  | 'industrial'
  | 'gas'
  | 'posto'
  | 'rural'
  | 'sobrado';

export interface MissionConfig {
  id: string;
  occurrenceCode?: string;
  title: string;
  subtitle: string;
  scenarioType: ScenarioType;
  difficulty?: 'Moderada' | 'Alta' | 'Crítica';
  briefing: string;
  uncertaintyHint?: string;
  knownRisks?: string[];
  hasNeighborExposure?: boolean;
  width: number;
  height: number;
  maxStructuralIntegrity: number;
  seed: number;
  rooms: RoomDefinition[];
  safeZoneTiles: GridPos[];
  resupplyTiles: GridPos[];
  /** Posição inicial configurável da viatura ABT na grade (padrão { x: 0, y: 4 }) */
  truckInitialPos?: GridPos;
  /** Capacidade inicial configurável do reservatório de água da ABT em litros (padrão 1500) */
  truckWaterCapacityLiters?: number;
  /** Hidrantes presentes no cenário */
  hydrants?: HydrantConfig[];
  /** Indica que a ocorrência possui 2º pavimento elevado (ex.: OC-07) */
  hasSecondFloor?: boolean;
  /** Limites de grade da laje elevada do 2º pavimento */
  secondFloorBounds?: { minX: number; maxX: number; minY: number; maxY: number };
  /** Células conectadas pela escada interna [base 1º andar, topo 2º andar] */
  staircaseTiles?: [GridPos, GridPos];
  /** Célula de acesso no 2º pavimento onde a escada estendida da ABT se apoia */
  ladderAccessPos?: GridPos;
}

export type CommandGrade = 'S' | 'A' | 'B' | 'C' | 'F';
export type OutcomeClassification =
  | 'Sucesso Exemplar'
  | 'Operação Concluída'
  | 'Sucesso Parcial'
  | 'Falha Operacional';

export interface IndividualXpEntry {
  firefighterId: string;
  name: string;
  callsign?: string;
  totalXp: number;
  highlights: string[];
  victimsRescued?: number;
}

export interface HumanConsequencesReport {
  victimsRescued: number;
  victimsStabilized: number;
  victimsReferredForCare: number;
  victimsLost: number;
  victimsAbandonedInHazard: number;
  firefightersInjured: number;
  firefightersSidelined: number;
  firefightersNeedTreatment: number;
}

export interface DispatchBelief {
  id: string;
  claim: string;
  status: 'unconfirmed' | 'confirmed' | 'contradicted';
  fieldNote?: string;
}

export interface DispatchReport {
  missionId: string;
  occurrenceCode: string;
  occurrenceType: string;
  address: string;
  callTime: string;
  callerOrigin: string;
  callerStatement: string;
  preliminaryVictims: string;
  knownRisks: string[];
  dispatchedResources: string[];
  unconfirmedInfo: string[];
  preliminaryBeliefs: DispatchBelief[];
}

export interface AbtLockerItemSpec {
  kind: EquipmentKind;
  name: string;
  shortName: string;
  quantity: number;
  charges?: number;
  description: string;
}

export type SquadGroup = 'alfa' | 'bravo';

export interface MissionPreparationPlan {
  missionId: string;
  selectedRosterIds: string[];
  classOverrides: Record<string, FirefighterClassId>;
  squadOverrides: Record<string, SquadGroup>;
  extraEquipmentByFf: Record<string, EquipmentKind | null>;
  preRequestedSupports: SupportResourceKind[];
  purchaseAbtLockerPlus?: boolean;
  proceduralSeed?: number;
}

export type SupportResourceKind =
  | 'bombeiros'
  | 'ambulancia'
  | 'caminhao_pipa'
  | 'energia'
  | 'policia';

export type SupportRequestStatus = 'available' | 'en_route' | 'on_scene' | 'unavailable';

export interface SupportResourceDefinition {
  kind: SupportResourceKind;
  name: string;
  shortName: string;
  etaTurns: number;
  description: string;
  operationalEffect: string;
}

export interface SupportRequestState {
  kind: SupportResourceKind;
  name: string;
  shortName: string;
  status: SupportRequestStatus;
  etaTurnsRemaining: number;
  requestedTurn: number | null;
  arrivedTurn: number | null;
  availableInScenario: boolean;
  unavailableReason?: string;
  effectSummary: string;
  effectApplied?: boolean;
}

export type ReconDiscoveryCategory =
  | 'victim'
  | 'fire_spread'
  | 'gas_hazard'
  | 'electrical_hazard'
  | 'structural_damage'
  | 'blocked_route'
  | 'neighbor_risk'
  | 'water_source'
  | 'contradiction';

export interface ReconDiscovery {
  id: string;
  turn: number;
  category: ReconDiscoveryCategory;
  title: string;
  detail: string;
  pos?: GridPos;
  discoveredBy?: string;
  contradictsBeliefId?: string;
}

export interface ReconState {
  discoveries: ReconDiscovery[];
  beliefs: DispatchBelief[];
  roomsReconnoitered: string[];
  routesChecked: number;
  initialReconDone: boolean;
}

export type RadioSender =
  | 'co_193'
  | 'solicitante'
  | 'testemunha'
  | 'guarnicao'
  | 'alerta_risco'
  | 'apoio'
  | 'cenario';

export interface RadioMessage {
  id: string;
  turn: number;
  timestamp: string;
  sender: RadioSender;
  senderLabel: string;
  text: string;
  severity: 'info' | 'warning' | 'critical';
  pos?: GridPos;
  unread?: boolean;
}

export interface TraceabilityDecision {
  id: string;
  turn: number;
  category: 'despacho' | 'preparo' | 'reconhecimento' | 'apoio' | 'tatica' | 'cenario';
  summary: string;
}

export interface PreparationSummary {
  crewSummary: string[];
  extraEquipmentAssigned: string[];
  abtWaterLiters: number;
  abtFlowRateLpm: number;
  preRequestedSupports: string[];
}

/* =========================================================================
   FASE 2: COMANDO OPERACIONAL, ORDENS, PRIORIDADES E CONSCIÊNCIA SITUACIONAL
   ========================================================================= */

export type OperationalOrderKind =
  | 'avancar'
  | 'investigar'
  | 'combater_incendio'
  | 'ventilar'
  | 'resgatar_vitima'
  | 'isolar_risco'
  | 'montar_linha'
  | 'proteger_exposicao'
  | 'recuar_evacuar'
  | 'aguardar';

export type OrderScope = 'individual' | 'alfa' | 'bravo' | 'all';

export type OperationalOrderStatus =
  | 'pending'
  | 'in_progress'
  | 'completed'
  | 'blocked'
  | 'cancelled';

export type OperationalPriorityId =
  | 'salvamento_vitimas'
  | 'protecao_equipe'
  | 'contencao_propagacao'
  | 'protecao_vizinhos'
  | 'controle_riscos';

export type InformationCertainty =
  | 'confirmada'
  | 'relatada'
  | 'observada'
  | 'suspeita'
  | 'nao_investigada';

export type TimelineEventCategory =
  | 'chegada'
  | 'foco_identificado'
  | 'vitima_localizada'
  | 'ordem_iniciada'
  | 'ordem_concluida'
  | 'propagacao'
  | 'acidente_ferimento'
  | 'colapso'
  | 'reforco'
  | 'incendio_controlado'
  | 'encerramento';

export interface OperationalOrder {
  id: string;
  kind: OperationalOrderKind;
  label: string;
  scope: OrderScope;
  groupId?: string;
  assigneeId: string;
  assigneeCallsign: string;
  squad: SquadGroup;
  targetPos?: GridPos;
  targetRoomId?: string;
  targetLabel?: string;
  note?: string;
  status: OperationalOrderStatus;
  statusReason?: string;
  issuedTurn: number;
  updatedTurn: number;
  completedTurn?: number;
  alignedPriority?: OperationalPriorityId;
  stepsExecuted: number;
}

export interface OperationalTimelineEntry {
  id: string;
  turn: number;
  timestamp: string;
  category: TimelineEventCategory;
  title: string;
  detail: string;
  severity: 'info' | 'warning' | 'critical';
  actor?: string;
  pos?: GridPos;
  dedupeKey: string;
}

export interface SituationalIntelItem {
  id: string;
  certainty: InformationCertainty;
  category: 'setor' | 'vitima' | 'risco' | 'fogo' | 'relato';
  title: string;
  detail: string;
  pos?: GridPos;
  source?: string;
}

export interface SituationalAwarenessSnapshot {
  observada: SituationalIntelItem[];
  relatada: SituationalIntelItem[];
  confirmada: SituationalIntelItem[];
  suspeita: SituationalIntelItem[];
  nao_investigada: SituationalIntelItem[];
  exploredRoomCount: number;
  totalInteriorRoomCount: number;
}

export interface CommandCenterState {
  orders: OperationalOrder[];
  priorities: OperationalPriorityId[];
  timeline: OperationalTimelineEntry[];
  orderSeq: number;
  firstFireIdentified: boolean;
  fireControlRecorded: boolean;
  /** Real count of actions/orders aligned vs. misaligned with declared priorities */
  priorityAlignedActions: number;
  priorityDecisionsCount: number;
}

export interface PriorityEvaluationItem {
  priorityId: OperationalPriorityId;
  label: string;
  outcome: 'atendida' | 'parcial' | 'comprometida';
  evidence: string;
}

export interface PostOperationCommandEvaluation {
  victimsLocated: number;
  victimsRescued: number;
  victimsTotal: number;
  victimsLost: number;
  firefightersInjured: number;
  firefightersIncapacitated: number;
  structuralDamagePct: number;
  structuralIntegrityPct: number;
  neighborApplicable: boolean;
  neighborStatus: 'preservado' | 'atingido' | 'nao_aplicavel';
  resourcesConsumed: {
    waterLiters: number;
    hoseLinesEstablished: number;
    refillsCount: number;
    waterSourcesUsed: string[];
    supportsRequested: string[];
    supportsArrived: string[];
    extinguisherUses: number;
    thermalScans: number;
    hazardsIsolated: number;
  };
  operationDurationTurns: number;
  operationDurationMinutes: number;
  prioritiesDeclared: OperationalPriorityId[];
  priorityEvaluations: PriorityEvaluationItem[];
  ordersSummary: {
    totalIssued: number;
    completed: number;
    inProgress: number;
    blocked: number;
    cancelled: number;
    collectiveOrders: number;
  };
  keyDecisions: string[];
  criticalOccurrences: string[];
  objectivesMet: string[];
  objectivesUnmet: string[];
  decisionQualityVerdict: string;
  strengths: string[];
  improvements: string[];
  timeline: OperationalTimelineEntry[];
}

export interface OperationsState {
  dispatch: DispatchReport;
  preparation: PreparationSummary;
  recon: ReconState;
  radioMessages: RadioMessage[];
  supports: Record<SupportResourceKind, SupportRequestState>;
  triggeredScriptIds: string[];
  decisionsLog: TraceabilityDecision[];
  scenarioChanges: string[];
  ambulanceActive?: boolean;
  policePerimeterActive?: boolean;
  utilityPowerCutActive?: boolean;
  tankerReserveTurns?: number;
  /** Fase 2: Central de Comando, Ordens, Prioridades e Histórico Operacional */
  command?: CommandCenterState;
}

export interface OperationTraceabilityReport {
  dispatchSummary: {
    occurrenceType: string;
    address: string;
    callTime: string;
    callerOrigin: string;
    preliminaryVictims: string;
  };
  preparation: PreparationSummary;
  discoveries: ReconDiscovery[];
  beliefsOutcome: DispatchBelief[];
  supportsRequested: Array<{
    name: string;
    requestedTurn: number | null;
    arrivedTurn: number | null;
    status: SupportRequestStatus;
    effectSummary: string;
  }>;
  radioCount: number;
  alertsReceived: string[];
  decisionsLog: TraceabilityDecision[];
  scenarioChanges: string[];
}

export type TurnSpeedSetting = 'normal' | 'rapido' | 'instantaneo';

export interface ReplayTileCell {
  x: number;
  y: number;
  roomId: string;
  roomType: RoomType;
  fire: number;
  ember: boolean;
  smoke: number;
  gas: number;
  rubble: boolean;
  electrified: boolean;
  protectedTurns: number;
  foamBlanketTurns: number;
  floor?: 1 | 2;
}

export interface ReplayEdgeSnapshot {
  key: string;
  a: GridPos;
  b: GridPos;
  kind: EdgeKind;
  wallDamage: number;
  isExterior: boolean;
  doorState?: DoorState;
  windowState?: WindowState;
}

export interface ReplayFirefighterSnapshot {
  id: string;
  number: number;
  callsign: string;
  name: string;
  x: number;
  y: number;
  accentColor: string;
  status: FirefighterStatus;
  carrying: boolean;
  escorting: boolean;
  health: number;
  air: number;
}

export interface ReplayVictimSnapshot {
  id: string;
  name: string;
  x: number;
  y: number;
  revealed: boolean;
  thermalIdentified: boolean;
  rescued: boolean;
  lost: boolean;
  carriedBy: string | null;
  escortedBy: string | null;
}

export interface TacticalReplayFrame {
  turn: number;
  label: string;
  structuralIntegrityPct: number;
  activeFires: number;
  activeSmoke: number;
  victimsRescued: number;
  victimsTotal: number;
  victimsLost: number;
  truckWaterLiters: number;
  truckPos: GridPos;
  windLabel?: string;
  tiles: ReplayTileCell[];
  edges: ReplayEdgeSnapshot[];
  firefighters: ReplayFirefighterSnapshot[];
  victims: ReplayVictimSnapshot[];
  eventsSummary: string[];
}

export interface ReplayMapMeta {
  missionId: string;
  missionTitle: string;
  occurrenceCode?: string;
  width: number;
  height: number;
  rooms: RoomDefinition[];
  safeZoneTiles: GridPos[];
  hasSecondFloor?: boolean;
}

export interface MissionOutcome {
  result: 'victory' | 'defeat';
  reason: string;
  grade: CommandGrade;
  classification: OutcomeClassification;
  score: number;
  turnsTaken: number;
  victimsRescued: number;
  victimsTotal: number;
  victimsLost: number;
  structuralIntegrityPct: number;
  activeFiresRemaining: number;
  firefightersOperational: number;
  firefightersInjured: number;
  firefightersDown: number;
  firefightersTotal: number;
  neighborDamaged: boolean;
  hazardsIsolated: number;
  xpEarnedPerFirefighter: number;
  individualXp?: Record<string, IndividualXpEntry>;
  waterReport?: WaterSupplyTelemetry;
  humanReport?: HumanConsequencesReport;
  traceabilityReport?: OperationTraceabilityReport;
  /** Fase 2: Avaliação Pós-Operação Detalhada de Comando */
  commandEvaluation?: PostOperationCommandEvaluation;
  decisionsSummary: string[];
  /** Quadros gravados a cada turno para o Visualizador de Replay Tático */
  replayFrames?: TacticalReplayFrame[];
  replayMapMeta?: ReplayMapMeta;
}

export interface TacticalGameState {
  phase: GamePhase;
  mission: MissionConfig;
  turn: number;
  rngState: number;
  width: number;
  height: number;
  tiles: Tile[][];
  edges: Record<string, Edge>;
  firefighters: Firefighter[];
  pois: PointOfInterest[];
  selectedFirefighterId: string;
  activeMode: ActionMode;
  inspectedTile: GridPos | null;
  structuralIntegrity: number;
  maxStructuralIntegrity: number;
  reinforcementCalled?: boolean;
  neighborDamaged?: boolean;
  hazardsIsolated?: number;
  surprisesDiscovered?: string[];
  fieldAlert?: string | null;
  hardcoreMode?: boolean;
  /** Sistema de abastecimento de água, hidrantes e linhas de mangueira */
  waterSystem: WaterSystemState;
  /** Condição meteorológica de vento atuando na propagação de fogo e fumaça */
  wind?: WindState;
  /** Sistema integrado de Despacho, Preparação, Reconhecimento, Rádio e Apoio Externo */
  operations?: OperationsState;
  /** Eventos do último avanço de turno (para animação e relatório tático) */
  lastTurnEvents: TurnEvent[];
  /** Log resumido de acontecimentos recentes */
  actionLog: string[];
  /** Quadros táticos gravados a cada turno para replay pós-operação */
  replayFrames?: TacticalReplayFrame[];
  outcome: MissionOutcome | null;
}

export interface ActionResult {
  state: TacticalGameState;
  ok: boolean;
  message: string;
  sound?:
    | 'step'
    | 'hose'
    | 'hose_connect'
    | 'extinguisher'
    | 'door'
    | 'breach'
    | 'inspect'
    | 'thermal'
    | 'medkit'
    | 'pickup'
    | 'rescue'
    | 'resupply'
    | 'trade'
    | 'support'
    | 'radio_chirp'
    | 'undo'
    | 'explosion'
    | 'flashover'
    | 'collapse'
    | 'ladder'
    | 'floor_switch'
    | 'alarm'
    | 'error';
  fxPos?: GridPos;
}
