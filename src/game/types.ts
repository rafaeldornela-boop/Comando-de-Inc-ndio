export type GamePhase = 'title' | 'station' | 'playing' | 'paused' | 'victory' | 'defeat';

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
  | 'loading_bay';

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
  | 'hazard_barrier';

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
  /** 0 = limpo, 1 = vazamento leve, 2 = concentração explosiva de gás */
  gas?: number;
  /** Registro/válvula de gás controlável via ação Isolar */
  gasValve?: boolean;
  gasValveClosed?: boolean;
  /** Quadro elétrico controlável via ação Isolar */
  electricalPanel?: boolean;
  electricalShutoff?: boolean;
  /** Piso/equipamento energizado — risco de choque com água ou contato */
  electrified?: boolean;
  /** Linha de contenção / proteção de passagem ativa (bloqueia avanço do fogo por N turnos) */
  protectedTurns?: number;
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
  equipment: EquipmentItem[];
  /** ID da vítima ou bombeiro incapacitado sendo carregado */
  carryingId: string | null;
  carryingKind: 'victim' | 'firefighter' | null;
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
  /** Se for vítima: condição vital 0–100 */
  health: number;
  /** Estabilizada com atendimento inicial (reduz perda de vida por fumaça/calor) */
  stabilized: boolean;
  /** Carregada por um bombeiro */
  carriedBy: string | null;
  /** Resgatada na zona segura */
  rescued: boolean;
  /** Vítima perdida por fogo/fumaça */
  lost: boolean;
  /** Perfil visual 3D individual (tipo corporal, pose, roupas) */
  victimProfile?: VictimVisualProfile;
}

export type ActionMode =
  | 'move'
  | 'hose'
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
  | 'victim_hazard'
  | 'victim_lost'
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
  | 'gas';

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
  decisionsSummary: string[];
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
  /** Eventos do último avanço de turno (para animação e relatório tático) */
  lastTurnEvents: TurnEvent[];
  /** Log resumido de acontecimentos recentes */
  actionLog: string[];
  outcome: MissionOutcome | null;
}

export interface ActionResult {
  state: TacticalGameState;
  ok: boolean;
  message: string;
  sound?:
    | 'step'
    | 'hose'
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
    | 'alarm'
    | 'error';
  fxPos?: GridPos;
}
