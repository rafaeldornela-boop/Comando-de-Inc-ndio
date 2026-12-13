import { createEmptyActionMetrics } from './classes';
import { edgeKey } from './map';
import {
  CombustibleType,
  Edge,
  Firefighter,
  GridPos,
  MissionConfig,
  PointOfInterest,
  RoomDefinition,
  RoomType,
  Tile,
} from './types';
import {
  EXPANDED_MISSIONS,
  MISSION_CONDOMINIO_ACACIAS,
  MISSION_POSTO_HORIZONTE,
  MISSION_SITIO_BOA_VISTA,
  MISSION_SOBRADO_AURORA,
} from './missionsExpanded';

export interface MissionBlueprint {
  config: MissionConfig;
  createTiles: () => Tile[][];
  createEdges: () => Record<string, Edge>;
  createFirefighters: () => Firefighter[];
  createPois: () => PointOfInterest[];
}

function addEdge(
  edges: Record<string, Edge>,
  a: GridPos,
  b: GridPos,
  spec: Omit<Edge, 'key' | 'a' | 'b'>,
) {
  const key = edgeKey(a, b);
  edges[key] = { key, a, b, ...spec };
}

function buildAutoWalls(tiles: Tile[][]): Record<string, Edge> {
  const edges: Record<string, Edge> = {};
  const height = tiles.length;
  const width = tiles[0].length;
  const isInterior = (roomType: RoomType) =>
    roomType !== 'exterior' && roomType !== 'safe_zone' && roomType !== 'porch' && roomType !== 'loading_bay';

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const a = tiles[y][x];
      const neighbors: GridPos[] = [];
      if (x + 1 < width) neighbors.push({ x: x + 1, y });
      if (y + 1 < height) neighbors.push({ x, y: y + 1 });

      for (const nb of neighbors) {
        const b = tiles[nb.y][nb.x];
        if (a.roomId === b.roomId) continue;
        const aIn = isInterior(a.roomType);
        const bIn = isInterior(b.roomType);
        if (!aIn && !bIn) continue;

        addEdge(edges, { x, y }, nb, {
          kind: 'wall',
          wallDamage: 0,
          isExterior: aIn !== bIn,
        });
      }
    }
  }
  return edges;
}

export function createDefaultSquad(): Firefighter[] {
  return [
    {
      id: 'ff_1',
      number: 1,
      name: 'Sgt. Marcos Silva',
      rank: 'Sargento',
      callsign: '1 · Marcos',
      archetype: 'Veterano de Combate',
      bio: '18 anos na linha de frente. Controle superior de mangueira e rescaldo, mas acumula cansaço mais rápido sob calor intenso.',
      accentColor: '#38BDF8',
      classId: 'combatente',
      specialty: 'firefighting',
      specialtyLabel: 'Combate a Incêndio',
      specialtyDesc: 'Maior poder de supressão com mangueira, estabelece linha de contenção e evita reignição.',
      squad: 'alfa',
      xp: 40,
      level: 1,
      perks: ['veteran_hose'],
      pos: { x: 1, y: 4 },
      ap: 4,
      maxAp: 4,
      health: 100,
      air: 100,
      heat: 0,
      exhaustion: 0,
      status: 'operational',
      carryingId: null,
      carryingKind: null,
      usedSupportThisTurn: false,
      actionMetrics: createEmptyActionMetrics(),
      equipment: [
        { id: 'eq_hose_1', kind: 'hose', name: 'Mangueira de Combate', shortName: 'Mangueira' },
        { id: 'eq_ext_1', kind: 'extinguisher', name: 'Extintor Portátil', shortName: 'Extintor', charges: 2, maxCharges: 2 },
        { id: 'eq_scba_1', kind: 'scba', name: 'EPR (Proteção Respiratória)', shortName: 'EPR', active: true },
      ],
    },
    {
      id: 'ff_2',
      number: 2,
      name: 'Cb. Helena Costa',
      rank: 'Cabo',
      callsign: '2 · Helena',
      archetype: 'Especialista em Salvamento',
      bio: 'Referência em busca sob fumaça densa e leitura térmica através de paredes.',
      accentColor: '#F59E0B',
      classId: 'busca_salvamento',
      specialty: 'search_rescue',
      specialtyLabel: 'Busca e Salvamento',
      specialtyDesc: 'Alcance ampliado em fumaça e varredura térmica estendida (raio 4).',
      squad: 'bravo',
      xp: 30,
      level: 1,
      perks: [],
      pos: { x: 1, y: 5 },
      ap: 4,
      maxAp: 4,
      health: 100,
      air: 100,
      heat: 0,
      exhaustion: 0,
      status: 'operational',
      carryingId: null,
      carryingKind: null,
      usedSupportThisTurn: false,
      actionMetrics: createEmptyActionMetrics(),
      equipment: [
        { id: 'eq_therm_2', kind: 'thermal_camera', name: 'Câmera Térmica', shortName: 'Térmica', charges: 4, maxCharges: 4 },
        { id: 'eq_ext_2', kind: 'extinguisher', name: 'Extintor Portátil', shortName: 'Extintor', charges: 3, maxCharges: 3 },
        { id: 'eq_scba_2', kind: 'scba', name: 'EPR (Proteção Respiratória)', shortName: 'EPR', active: true },
      ],
    },
    {
      id: 'ff_3',
      number: 3,
      name: 'Sd. Rafael Moura',
      rank: 'Soldado',
      callsign: '3 · Rafael',
      archetype: 'Novato Vigoroso',
      bio: 'Ótimo preparo físico e velocidade para abrir acessos e remover escombros sob pressão.',
      accentColor: '#F97316',
      classId: 'salvamento_tecnico',
      specialty: 'breaching',
      specialtyLabel: 'Salvamento Técnico',
      specialtyDesc: 'Arromba portas, rompe divisórias e remove escombros gastando apenas 1 PA.',
      squad: 'alfa',
      xp: 0,
      level: 1,
      perks: ['rapid_breach'],
      pos: { x: 1, y: 6 },
      ap: 4,
      maxAp: 4,
      health: 100,
      air: 100,
      heat: 0,
      exhaustion: 0,
      status: 'operational',
      carryingId: null,
      carryingKind: null,
      usedSupportThisTurn: false,
      actionMetrics: createEmptyActionMetrics(),
      equipment: [
        { id: 'eq_axe_3', kind: 'axe', name: 'Machado de Bombeiro', shortName: 'Machado' },
        { id: 'eq_hal_3', kind: 'halligan', name: 'Ferramenta Halligan', shortName: 'Halligan' },
        { id: 'eq_scba_3', kind: 'scba', name: 'EPR (Proteção Respiratória)', shortName: 'EPR', active: true },
      ],
    },
    {
      id: 'ff_4',
      number: 4,
      name: 'Sd. Beatriz Lima',
      rank: 'Soldado',
      callsign: '4 · Beatriz',
      archetype: 'Avaliadora de Riscos & APH',
      bio: 'Avalia riscos elétricos/gás em campo e estabiliza vítimas para extração rápida sem perda de ritmo.',
      accentColor: '#22C55E',
      classId: 'aph',
      specialty: 'paramedic',
      specialtyLabel: 'APH',
      specialtyDesc: 'Cura superior, isola energia/gás com segurança e transporta vítimas sem penalidade extra de PA.',
      squad: 'bravo',
      xp: 20,
      level: 1,
      perks: ['risk_sense'],
      pos: { x: 1, y: 7 },
      ap: 4,
      maxAp: 4,
      health: 100,
      air: 100,
      heat: 0,
      exhaustion: 0,
      status: 'operational',
      carryingId: null,
      carryingKind: null,
      usedSupportThisTurn: false,
      actionMetrics: createEmptyActionMetrics(),
      equipment: [
        { id: 'eq_med_4', kind: 'medkit', name: 'Kit APH de Emergência', shortName: 'Kit APH' },
        { id: 'eq_ext_4', kind: 'extinguisher', name: 'Extintor Portátil', shortName: 'Extintor', charges: 3, maxCharges: 3 },
        { id: 'eq_scba_4', kind: 'scba', name: 'EPR (Proteção Respiratória)', shortName: 'EPR', active: true },
      ],
    },
  ];
}

export function createReinforcementFirefighter(spawnPos: GridPos): Firefighter {
  return {
    id: 'ff_5',
    number: 5,
    name: 'Sd. Lucas Nogueira',
    rank: 'Soldado',
    callsign: '5 · Lucas',
    archetype: 'Guarnição de Reforço',
    bio: 'Despachado pela Central em viatura de apoio leve para reforçar contenção e evacuação.',
    accentColor: '#A855F7',
    classId: 'combatente',
    specialty: 'firefighting',
    specialtyLabel: 'Apoio e Contenção',
    specialtyDesc: 'Reforço tático equipado com extintor, ferramenta Halligan e EPR carregado.',
    squad: 'bravo',
    xp: 0,
    level: 1,
    perks: [],
    isReinforcement: true,
    pos: { ...spawnPos },
    ap: 4,
    maxAp: 4,
    health: 100,
    air: 100,
    heat: 0,
    exhaustion: 0,
    status: 'operational',
    carryingId: null,
    carryingKind: null,
    usedSupportThisTurn: false,
    actionMetrics: createEmptyActionMetrics(),
    equipment: [
      { id: 'eq_ext_5', kind: 'extinguisher', name: 'Extintor Portátil', shortName: 'Extintor', charges: 3, maxCharges: 3 },
      { id: 'eq_hal_5', kind: 'halligan', name: 'Ferramenta Halligan', shortName: 'Halligan' },
      { id: 'eq_scba_5', kind: 'scba', name: 'EPR (Proteção Respiratória)', shortName: 'EPR', active: true },
    ],
  };
}

/**
 * OCORRÊNCIA 01: RESIDÊNCIA ALMEIDA (Incêndio Residencial)
 */
export const MISSION_RESIDENCIA_ALMEIDA: MissionBlueprint = {
  config: {
    id: 'residencia_almeida',
    occurrenceCode: 'OC-01',
    title: 'Residência Almeida',
    subtitle: 'Incêndio Residencial · Moradores Presos',
    scenarioType: 'residencia',
    difficulty: 'Moderada',
    briefing:
      'Incêndio iniciado na cozinha de uma residência térrea com fumaça densa avançando pelo corredor. Vizinhos relataram duas pessoas no interior. Controle as chamas, explore os cômodos e conduza as vítimas até a Zona Segura junto à viatura ABT.',
    uncertaintyHint:
      'Despacho preliminar: localização exata dos moradores e presença de inflamáveis no fundo não confirmadas.',
    knownRisks: ['Foco ativo na Cozinha', 'Fumaça no Corredor', 'Quadro elétrico ativo'],
    hasNeighborExposure: false,
    width: 12,
    height: 9,
    maxStructuralIntegrity: 24,
    seed: 20260417,
    rooms: [
      { id: 'safe_zone', name: 'Zona Segura / ABT', shortName: 'ZONA SEGURA', type: 'safe_zone', labelPos: { x: 0, y: 2 } },
      { id: 'exterior', name: 'Área Externa', shortName: 'EXTERIOR', type: 'exterior', labelPos: { x: 8, y: 0 } },
      { id: 'kitchen', name: 'Cozinha', shortName: 'COZINHA', type: 'kitchen', labelPos: { x: 3, y: 1 } },
      { id: 'utility', name: 'Área de Serviço', shortName: 'SERVIÇO', type: 'utility', labelPos: { x: 5, y: 1 } },
      { id: 'bathroom', name: 'Banheiro', shortName: 'BANHO', type: 'bathroom', labelPos: { x: 7, y: 1 } },
      { id: 'kids_room', name: 'Quarto Infantil', shortName: 'Q. INFANTIL', type: 'bedroom', labelPos: { x: 9, y: 1 } },
      { id: 'living_room', name: 'Sala de Estar', shortName: 'SALA', type: 'living_room', labelPos: { x: 3, y: 5 } },
      { id: 'hallway', name: 'Corredor Central', shortName: 'CORREDOR', type: 'hallway', labelPos: { x: 5, y: 4 } },
      { id: 'porch', name: 'Varanda Frontal', shortName: 'VARANDA', type: 'porch', labelPos: { x: 5, y: 7 } },
      { id: 'master_bedroom', name: 'Quarto do Casal', shortName: 'Q. CASAL', type: 'bedroom', labelPos: { x: 8, y: 5 } },
    ] as RoomDefinition[],
    safeZoneTiles: [
      { x: 0, y: 2 }, { x: 1, y: 2 },
      { x: 0, y: 3 }, { x: 1, y: 3 },
      { x: 0, y: 4 }, { x: 1, y: 4 },
      { x: 0, y: 5 }, { x: 1, y: 5 },
      { x: 0, y: 6 }, { x: 1, y: 6 },
      { x: 0, y: 7 }, { x: 1, y: 7 },
    ],
    resupplyTiles: [
      { x: 0, y: 3 }, { x: 1, y: 3 },
      { x: 0, y: 4 }, { x: 1, y: 4 },
      { x: 0, y: 5 }, { x: 1, y: 5 },
      { x: 0, y: 6 }, { x: 1, y: 6 },
    ],
    truckInitialPos: { x: 0, y: 4 },
    truckWaterCapacityLiters: 1500,
    hydrants: [
      { id: 'hyd_res_1', name: 'Hidrante da Calçada (Sul)', pos: { x: 2, y: 8 }, flowRateLpm: 600 },
      { id: 'hyd_res_2', name: 'Hidrante Lateral (Leste)', pos: { x: 11, y: 5 }, flowRateLpm: 550 },
    ],
  },

  createTiles: () => {
    const width = 12;
    const height = 9;
    const grid: Tile[][] = [];

    const classify = (x: number, y: number): { roomId: string; roomType: RoomType; combustible: CombustibleType } => {
      if (x <= 1 && y >= 2 && y <= 7) return { roomId: 'safe_zone', roomType: 'safe_zone', combustible: 'none' };
      if (x < 2 || x > 10 || y < 1 || y > 7) return { roomId: 'exterior', roomType: 'exterior', combustible: 'none' };
      if (x >= 2 && x <= 4 && y >= 1 && y <= 3) return { roomId: 'kitchen', roomType: 'kitchen', combustible: 'high' };
      if (x >= 5 && x <= 6 && y >= 1 && y <= 2) return { roomId: 'utility', roomType: 'utility', combustible: 'hazardous' };
      if (x === 7 && y >= 1 && y <= 3) return { roomId: 'bathroom', roomType: 'bathroom', combustible: 'none' };
      if (x >= 8 && x <= 10 && y >= 1 && y <= 3) return { roomId: 'kids_room', roomType: 'bedroom', combustible: 'high' };
      if (x >= 2 && x <= 4 && y >= 4 && y <= 7) return { roomId: 'living_room', roomType: 'living_room', combustible: 'medium' };
      if (x >= 5 && x <= 6 && y >= 3 && y <= 6) return { roomId: 'hallway', roomType: 'hallway', combustible: 'low' };
      if (x >= 5 && x <= 6 && y === 7) return { roomId: 'porch', roomType: 'porch', combustible: 'low' };
      return { roomId: 'master_bedroom', roomType: 'bedroom', combustible: 'high' };
    };

    for (let y = 0; y < height; y++) {
      const row: Tile[] = [];
      for (let x = 0; x < width; x++) {
        const meta = classify(x, y);
        const isOutside = meta.roomType === 'exterior' || meta.roomType === 'safe_zone' || meta.roomType === 'porch';
        row.push({
          x,
          y,
          roomId: meta.roomId,
          roomType: meta.roomType,
          combustible: meta.combustible,
          fire: 0,
          ember: false,
          smoke: 0,
          gas: 0,
          structuralDamage: 0,
          rubble: false,
          hazardFuel: false,
          explored: isOutside,
          visible: isOutside,
          thermalRevealed: false,
        });
      }
      grid.push(row);
    }

    // Initial Fire Origin in Kitchen
    grid[1][2].fire = 3;
    grid[1][2].smoke = 3;
    grid[1][2].prop = 'stove';

    grid[1][3].fire = 2;
    grid[1][3].smoke = 2;

    grid[2][2].fire = 1;
    grid[2][2].smoke = 2;
    grid[2][3].smoke = 2;
    grid[2][4].smoke = 2;
    grid[3][3].smoke = 1;
    grid[3][4].smoke = 1;

    // Smoke drifting into Sala & Corredor
    grid[4][3].smoke = 1;
    grid[4][4].smoke = 1;
    grid[3][5].smoke = 2;
    grid[4][5].smoke = 1;

    // Smoke trapped in bedrooms
    grid[2][8].smoke = 2;
    grid[2][9].smoke = 2;
    grid[1][9].smoke = 1;
    grid[5][8].smoke = 1;
    grid[5][9].smoke = 2;

    // Hazardous fuel (unreported GLP/solvent drum — incomplete info!)
    grid[1][5].hazardFuel = true;
    grid[1][5].prop = 'barrel';
    grid[1][5].smoke = 1;
    grid[1][5].hiddenSurprise = 'Risco não informado: botijão e solvente na Área de Serviço! Isole ou contenha a porta da cozinha.';
    grid[2][5].rubble = true;

    // Interactive Electrical Panel in Hallway (near entrance)
    grid[6][5].electricalPanel = true;
    grid[6][5].prop = 'electrical_box';
    grid[6][5].hiddenSurprise = 'Quadro elétrico residencial ainda energizado no corredor — desligue com Isolar para evitar curtos.';

    // Architectural Props & Multi-object Room Compositions (purely decorative, never block movement)
    grid[4][0].prop = 'truck';
    // Cozinha: geladeira, bancada, armário e cadeiras
    grid[1][4].decorProps = [
      { kind: 'fridge', offsetX: 0.25, offsetZ: -0.25, rotY: 0, scale: 0.96 },
      { kind: 'potted_plant', offsetX: -0.28, offsetZ: -0.28, scale: 0.72 },
    ];
    grid[3][2].decorProps = [
      { kind: 'kitchen_cabinet', offsetX: -0.22, offsetZ: 0.12, rotY: Math.PI / 2 },
    ];
    // Sala de Estar: sofá, rack/TV, mesa com cadeiras, estante e vaso de planta
    grid[5][2].prop = 'sofa';
    grid[5][2].decorProps = [
      { kind: 'potted_plant', offsetX: -0.34, offsetZ: 0.34, scale: 0.85 },
    ];
    grid[6][3].prop = 'table';
    grid[6][3].decorProps = [
      { kind: 'chair', offsetX: -0.35, offsetZ: 0, rotY: Math.PI / 2, scale: 0.85 },
      { kind: 'chair', offsetX: 0.35, offsetZ: 0, rotY: -Math.PI / 2, scale: 0.85 },
    ];
    grid[4][2].prop = 'tv';
    grid[7][2].decorProps = [
      { kind: 'bookshelf', offsetX: -0.25, offsetZ: 0.22, rotY: Math.PI / 2 },
      { kind: 'potted_plant', offsetX: 0.3, offsetZ: 0.28, scale: 0.8 },
    ];
    // Banheiro & Quartos: pia, guarda-roupa, criado-mudo
    grid[1][7].prop = 'sink';
    grid[6][9].prop = 'bed_double';
    grid[6][9].decorProps = [
      { kind: 'nightstand', offsetX: 0.38, offsetZ: -0.22, scale: 0.82 },
    ];
    grid[4][10].decorProps = [
      { kind: 'wardrobe', offsetX: 0.26, offsetZ: -0.2, rotY: -Math.PI / 2 },
    ];
    grid[1][10].prop = 'bed_single';
    grid[1][10].decorProps = [
      { kind: 'nightstand', offsetX: -0.34, offsetZ: -0.22, scale: 0.8 },
    ];
    grid[1][8].decorProps = [
      { kind: 'bookshelf', offsetX: -0.24, offsetZ: -0.26, rotY: 0, scale: 0.88 },
    ];
    // Varanda frontal: vasos decorativos
    grid[7][6].decorProps = [
      { kind: 'potted_plant', offsetX: 0.3, offsetZ: 0.25, scale: 0.9 },
    ];
    // Área externa: caixa de correio e lixeiras perto da calçada (fora da área de jogo bloqueável)
    grid[8][4].decorProps = [
      { kind: 'mailbox', offsetX: -0.15, offsetZ: 0.22, rotY: 0 },
      { kind: 'trash_bin', offsetX: 0.25, offsetZ: 0.22, rotY: 0.2 },
    ];

    return grid;
  },

  createEdges: () => {
    const tiles = MISSION_RESIDENCIA_ALMEIDA.createTiles();
    const edges = buildAutoWalls(tiles);

    // Doors
    addEdge(edges, { x: 5, y: 7 }, { x: 5, y: 6 }, { kind: 'door', wallDamage: 0, isExterior: true, doorState: 'closed' });
    addEdge(edges, { x: 1, y: 5 }, { x: 2, y: 5 }, { kind: 'door', wallDamage: 0, isExterior: true, doorState: 'open' });
    addEdge(edges, { x: 6, y: 0 }, { x: 6, y: 1 }, { kind: 'door', wallDamage: 0, isExterior: true, doorState: 'closed' });
    addEdge(edges, { x: 4, y: 3 }, { x: 4, y: 4 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'open' });
    addEdge(edges, { x: 4, y: 3 }, { x: 5, y: 3 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'open' });
    addEdge(edges, { x: 4, y: 2 }, { x: 5, y: 2 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'closed' });
    addEdge(edges, { x: 6, y: 2 }, { x: 6, y: 3 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'closed' });
    addEdge(edges, { x: 4, y: 5 }, { x: 5, y: 5 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'open' });
    addEdge(edges, { x: 6, y: 3 }, { x: 7, y: 3 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'closed' });
    addEdge(edges, { x: 6, y: 5 }, { x: 7, y: 5 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'closed' });
    addEdge(edges, { x: 8, y: 3 }, { x: 8, y: 4 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'locked' });
    addEdge(edges, { x: 7, y: 2 }, { x: 8, y: 2 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'locked' });

    // Windows
    addEdge(edges, { x: 3, y: 0 }, { x: 3, y: 1 }, { kind: 'window', wallDamage: 0, isExterior: true, windowState: 'closed' });
    addEdge(edges, { x: 3, y: 7 }, { x: 3, y: 8 }, { kind: 'window', wallDamage: 0, isExterior: true, windowState: 'closed' });
    addEdge(edges, { x: 9, y: 7 }, { x: 9, y: 8 }, { kind: 'window', wallDamage: 0, isExterior: true, windowState: 'closed' });
    addEdge(edges, { x: 10, y: 2 }, { x: 11, y: 2 }, { kind: 'window', wallDamage: 0, isExterior: true, windowState: 'closed' });

    return edges;
  },

  createFirefighters: createDefaultSquad,

  createPois: () => [
    {
      id: 'poi_victim_1',
      kind: 'victim',
      name: 'Dona Clara (Moradora)',
      description: 'Desacordada perto da cama por inalação de fumaça. Precisa de evacuação.',
      pos: { x: 9, y: 5 },
      revealed: false,
      thermalIdentified: false,
      health: 85,
      stabilized: false,
      carriedBy: null,
      rescued: false,
      lost: false,
      victimProfile: {
        bodyType: 'adult_female',
        pose: 'lying_side',
        shirtColor: '#2E8B7D',
        pantsColor: '#334155',
        hairColor: '#94A3B8',
        skinColor: '#E8BC96',
        hairStyle: 'bun',
        conscious: false,
      },
    },
    {
      id: 'poi_victim_2',
      kind: 'victim',
      name: 'Lucas (Criança, 7 anos)',
      description: 'Escondido no quarto infantil atrás da porta emperrada. Assustado e sob fumaça.',
      pos: { x: 9, y: 2 },
      revealed: false,
      thermalIdentified: false,
      health: 90,
      stabilized: false,
      carriedBy: null,
      rescued: false,
      lost: false,
      victimProfile: {
        bodyType: 'child',
        pose: 'seated_wall',
        shirtColor: '#E11D48',
        pantsColor: '#1D4ED8',
        hairColor: '#2B1B12',
        skinColor: '#F1C6A1',
        hairStyle: 'short',
        conscious: true,
      },
    },
    {
      id: 'poi_false_1',
      kind: 'false_alarm',
      name: 'Estante tombada',
      description: 'Ruído confundido com pedido de socorro — nenhuma vítima neste cômodo.',
      pos: { x: 7, y: 2 },
      revealed: false,
      thermalIdentified: false,
      health: 100,
      stabilized: false,
      carriedBy: null,
      rescued: false,
      lost: false,
    },
  ],
};

/**
 * OCORRÊNCIA 02: PADARIA & MERCEARIA CENTRAL (Incêndio Comercial + Vazamento de Gás + Risco Elétrico + Imóvel Vizinho)
 */
export const MISSION_PADARIA_CENTRAL: MissionBlueprint = {
  config: {
    id: 'padaria_central',
    occurrenceCode: 'OC-02',
    title: 'Padaria & Mercearia Central',
    subtitle: 'Comércio em Funcionamento · Gás e Imóvel Vizinho',
    scenarioType: 'comercial',
    difficulty: 'Alta',
    briefing:
      'Incêndio no forno industrial durante o expediente com vazamento de gás na cozinha e quadro elétrico em curto. Relato inicial de 2 funcionários presos, mas clientes podem estar no estoque. Impeça que as chamas atinjam a divisa do imóvel vizinho.',
    uncertaintyHint:
      'Informação incompleta: número real de clientes no interior e estado da tubulação de gás não confirmados no despacho.',
    knownRisks: ['Vazamento de gás no Forno', 'Piso energizado no Corredor', 'Divisa de imóvel vizinho (Leste)'],
    hasNeighborExposure: true,
    width: 12,
    height: 9,
    maxStructuralIntegrity: 26,
    seed: 20260911,
    rooms: [
      { id: 'safe_zone', name: 'Zona Segura / ABT', shortName: 'ZONA SEGURA', type: 'safe_zone', labelPos: { x: 0, y: 2 } },
      { id: 'exterior', name: 'Calçada / Via', shortName: 'EXTERIOR', type: 'exterior', labelPos: { x: 8, y: 0 } },
      { id: 'bakery_oven', name: 'Forno e Cozinha', shortName: 'FORNO / GÁS', type: 'kitchen', labelPos: { x: 3, y: 1 } },
      { id: 'shop_floor', name: 'Salão Comercial', shortName: 'SALÃO', type: 'shop', labelPos: { x: 3, y: 5 } },
      { id: 'service_corridor', name: 'Corredor de Carga', shortName: 'CARGA', type: 'hallway', labelPos: { x: 6, y: 4 } },
      { id: 'storage_office', name: 'Estoque / Escritório', shortName: 'ESTOQUE', type: 'office', labelPos: { x: 9, y: 2 } },
      { id: 'neighbor_wall', name: 'Galeria Vizinha (Divisa)', shortName: 'DIVISA VIZ.', type: 'shop', labelPos: { x: 9, y: 6 } },
    ] as RoomDefinition[],
    safeZoneTiles: [
      { x: 0, y: 2 }, { x: 1, y: 2 },
      { x: 0, y: 3 }, { x: 1, y: 3 },
      { x: 0, y: 4 }, { x: 1, y: 4 },
      { x: 0, y: 5 }, { x: 1, y: 5 },
      { x: 0, y: 6 }, { x: 1, y: 6 },
      { x: 0, y: 7 }, { x: 1, y: 7 },
    ],
    resupplyTiles: [
      { x: 0, y: 3 }, { x: 1, y: 3 },
      { x: 0, y: 4 }, { x: 1, y: 4 },
      { x: 0, y: 5 }, { x: 1, y: 5 },
      { x: 0, y: 6 }, { x: 1, y: 6 },
    ],
    truckInitialPos: { x: 0, y: 4 },
    truckWaterCapacityLiters: 1500,
    hydrants: [
      { id: 'hyd_pad_1', name: 'Hidrante da Avenida (Sul)', pos: { x: 1, y: 8 }, flowRateLpm: 650 },
      { id: 'hyd_pad_2', name: 'Hidrante Comercial (Leste)', pos: { x: 11, y: 4 }, flowRateLpm: 600 },
    ],
  },

  createTiles: () => {
    const width = 12;
    const height = 9;
    const grid: Tile[][] = [];

    const classify = (x: number, y: number): { roomId: string; roomType: RoomType; combustible: CombustibleType } => {
      if (x <= 1 && y >= 2 && y <= 7) return { roomId: 'safe_zone', roomType: 'safe_zone', combustible: 'none' };
      if (x < 2 || x > 10 || y < 1 || y > 7) return { roomId: 'exterior', roomType: 'exterior', combustible: 'none' };
      if (x >= 2 && x <= 5 && y >= 1 && y <= 3) return { roomId: 'bakery_oven', roomType: 'kitchen', combustible: 'high' };
      if (x >= 2 && x <= 5 && y >= 4 && y <= 7) return { roomId: 'shop_floor', roomType: 'shop', combustible: 'medium' };
      if (x >= 6 && x <= 7 && y >= 1 && y <= 7) return { roomId: 'service_corridor', roomType: 'hallway', combustible: 'low' };
      if (x >= 8 && x <= 10 && y >= 1 && y <= 4) return { roomId: 'storage_office', roomType: 'office', combustible: 'high' };
      return { roomId: 'neighbor_wall', roomType: 'shop', combustible: 'high' };
    };

    for (let y = 0; y < height; y++) {
      const row: Tile[] = [];
      for (let x = 0; x < width; x++) {
        const meta = classify(x, y);
        const isOutside = meta.roomType === 'exterior' || meta.roomType === 'safe_zone';
        row.push({
          x,
          y,
          roomId: meta.roomId,
          roomType: meta.roomType,
          combustible: meta.combustible,
          fire: 0,
          ember: false,
          smoke: 0,
          gas: 0,
          neighborRisk: meta.roomId === 'neighbor_wall' && x === 10,
          structuralDamage: 0,
          rubble: false,
          hazardFuel: false,
          explored: isOutside,
          visible: isOutside,
          thermalRevealed: false,
        });
      }
      grid.push(row);
    }

    // Fire in Bakery Oven + active Gas Leak!
    grid[1][2].fire = 2;
    grid[1][2].smoke = 3;
    grid[1][2].prop = 'stove';
    grid[2][2].fire = 1;
    grid[2][2].smoke = 2;

    // Gas valve & accumulating gas cloud in Bakery!
    grid[1][4].gasValve = true;
    grid[1][4].gas = 1;
    grid[1][4].prop = 'gas_pipe';
    grid[1][4].hiddenSurprise = 'Vazamento ativo de gás encanado no forno! Feche o registro (Isolar) ou ventile antes que o fogo o alcance!';
    grid[2][5].gas = 1;
    grid[2][5].smoke = 2;

    // Energized Electrical Panel in Service Corridor + live electrified floor tiles!
    grid[6][6].electricalPanel = true;
    grid[6][6].prop = 'electrical_box';
    grid[6][6].hiddenSurprise = 'Curto-circuito no quadro trifásico! Piso energizado — desligue o disjuntor (Isolar) antes de usar água.';
    grid[5][6].electrified = true;
    grid[5][5].electrified = true;

    // Secondary fire near storage boundary threatening Neighbor Wall!
    grid[5][8].fire = 1;
    grid[5][8].smoke = 2;
    grid[5][8].hiddenSurprise = 'Foco secundário próximo à parede do imóvel vizinho! Estabeleça Linha de Contenção (Proteger) ou combata já.';

    // Smoke distribution
    grid[4][3].smoke = 1;
    grid[4][4].smoke = 2;
    grid[3][6].smoke = 2;
    grid[2][8].smoke = 2;
    grid[2][9].smoke = 2;
    grid[6][9].smoke = 1;

    // Vehicle parked/blocking rear exterior lane + rich bakery/commercial compositions
    grid[0][4].prop = 'car_wreck';
    grid[0][4].rubble = true;
    grid[4][0].prop = 'truck';
    // Forno & Cozinha da Padaria: forno industrial, geladeira expositora, sacos de farinha
    grid[1][2].prop = 'bakery_oven';
    grid[1][3].decorProps = [
      { kind: 'bakery_fridge', offsetX: 0.15, offsetZ: -0.25, rotY: 0 },
    ];
    grid[3][2].decorProps = [
      { kind: 'flour_sacks', offsetX: -0.22, offsetZ: 0.18, rotY: 0.4 },
      { kind: 'crate_stack', offsetX: 0.25, offsetZ: 0.22, scale: 0.85 },
    ];
    grid[3][5].decorProps = [
      { kind: 'flour_sacks', offsetX: 0.22, offsetZ: -0.2, rotY: -0.3 },
    ];
    // Salão Comercial: vitrine/balcões encostados nas bordas, caixa registradora, mesas de café com cadeiras
    grid[5][2].decorProps = [
      { kind: 'counter', offsetX: -0.24, offsetZ: -0.18, scale: 0.76 },
      { kind: 'cash_register', offsetX: -0.22, offsetY: 0.38, offsetZ: -0.2, rotY: Math.PI / 2, scale: 0.85 },
    ];
    grid[6][3].decorProps = [
      { kind: 'display_case', offsetX: -0.1, offsetZ: 0.3, scale: 0.78 },
    ];
    grid[4][4].prop = 'shelf';
    grid[7][4].decorProps = [
      { kind: 'cafe_table', offsetX: 0, offsetZ: 0.06, scale: 0.92 },
      { kind: 'chair', offsetX: -0.32, offsetZ: 0.06, rotY: Math.PI / 2, scale: 0.82 },
      { kind: 'chair', offsetX: 0.32, offsetZ: 0.06, rotY: -Math.PI / 2, scale: 0.82 },
    ];
    grid[6][5].decorProps = [
      { kind: 'cafe_table', offsetX: 0.05, offsetZ: 0.1, scale: 0.9 },
      { kind: 'chair', offsetX: -0.28, offsetZ: 0.1, rotY: Math.PI / 2, scale: 0.8 },
    ];
    // Corredor de Carga: caixas e sacos de farinha
    grid[1][7].decorProps = [
      { kind: 'crate_stack', offsetX: 0.22, offsetZ: -0.22, scale: 0.9 },
      { kind: 'flour_sacks', offsetX: -0.24, offsetZ: -0.18, rotY: 0.7 },
    ];
    // Estoque & Escritório: escrivaninha, cadeira, prateleiras comerciais
    grid[1][9].prop = 'desk';
    grid[1][9].decorProps = [
      { kind: 'chair', offsetX: 0, offsetZ: 0.32, rotY: Math.PI, scale: 0.84 },
    ];
    grid[3][10].prop = 'shelf';
    grid[4][8].decorProps = [
      { kind: 'crate_stack', offsetX: -0.24, offsetZ: 0.22, scale: 0.86 },
    ];
    // Galeria Vizinha: estantes e vasos
    grid[6][9].prop = 'shelf';
    grid[7][10].decorProps = [
      { kind: 'display_case', offsetX: 0.15, offsetZ: 0.18, rotY: -Math.PI / 2 },
    ];
    grid[2][6].rubble = true; // Fallen flour/supply rack

    return grid;
  },

  createEdges: () => {
    const tiles = MISSION_PADARIA_CENTRAL.createTiles();
    const edges = buildAutoWalls(tiles);

    // Entrances & internal doors
    addEdge(edges, { x: 1, y: 5 }, { x: 2, y: 5 }, { kind: 'door', wallDamage: 0, isExterior: true, doorState: 'open' });
    addEdge(edges, { x: 3, y: 7 }, { x: 3, y: 8 }, { kind: 'door', wallDamage: 0, isExterior: true, doorState: 'open' });
    addEdge(edges, { x: 6, y: 7 }, { x: 6, y: 8 }, { kind: 'door', wallDamage: 0, isExterior: true, doorState: 'closed' });
    addEdge(edges, { x: 4, y: 3 }, { x: 4, y: 4 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'open' });
    addEdge(edges, { x: 5, y: 2 }, { x: 6, y: 2 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'closed' });
    addEdge(edges, { x: 5, y: 6 }, { x: 6, y: 6 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'open' });
    addEdge(edges, { x: 7, y: 3 }, { x: 8, y: 3 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'locked' });
    addEdge(edges, { x: 7, y: 6 }, { x: 8, y: 6 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'closed' });
    addEdge(edges, { x: 9, y: 4 }, { x: 9, y: 5 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'closed' });

    // Windows (ventilation!)
    addEdge(edges, { x: 4, y: 0 }, { x: 4, y: 1 }, { kind: 'window', wallDamage: 0, isExterior: true, windowState: 'closed' });
    addEdge(edges, { x: 2, y: 7 }, { x: 2, y: 8 }, { kind: 'window', wallDamage: 0, isExterior: true, windowState: 'closed' });
    addEdge(edges, { x: 10, y: 2 }, { x: 11, y: 2 }, { kind: 'window', wallDamage: 0, isExterior: true, windowState: 'closed' });

    return edges;
  },

  createFirefighters: createDefaultSquad,

  createPois: () => [
    {
      id: 'poi_padaria_1',
      kind: 'victim',
      name: 'Sr. Antônio (Padeiro)',
      description: 'Desorientado perto do balcão por fumaça e princípio de intoxicação.',
      pos: { x: 4, y: 6 },
      revealed: false,
      thermalIdentified: false,
      health: 88,
      stabilized: false,
      carriedBy: null,
      rescued: false,
      lost: false,
      victimProfile: {
        bodyType: 'adult_male',
        pose: 'collapsed_emergency',
        shirtColor: '#F1F5F9',
        pantsColor: '#1E293B',
        hairColor: '#CBD5E1',
        skinColor: '#DFB18B',
        hairStyle: 'cap',
        conscious: true,
      },
    },
    {
      id: 'poi_padaria_2',
      kind: 'victim',
      name: 'Marina (Gerente)',
      description: 'Presa no escritório atrás da porta emperrada tentando desligar o alarme.',
      pos: { x: 9, y: 2 },
      revealed: false,
      thermalIdentified: false,
      health: 84,
      stabilized: false,
      carriedBy: null,
      rescued: false,
      lost: false,
      victimProfile: {
        bodyType: 'adult_female',
        pose: 'seated_wall',
        shirtColor: '#9F1239',
        pantsColor: '#1E293B',
        hairColor: '#4A2B1D',
        skinColor: '#E5BA93',
        hairStyle: 'long',
        conscious: true,
      },
    },
    {
      id: 'poi_padaria_3',
      kind: 'victim',
      name: 'Carlos (Cliente — não informado)',
      description: 'Cliente inesperado refugiado na galeria vizinha com dificuldade respiratória.',
      pos: { x: 9, y: 6 },
      revealed: false,
      thermalIdentified: false,
      health: 80,
      stabilized: false,
      carriedBy: null,
      rescued: false,
      lost: false,
      victimProfile: {
        bodyType: 'adult_male',
        pose: 'lying_back',
        shirtColor: '#3F6212',
        pantsColor: '#334155',
        hairColor: '#1C1917',
        skinColor: '#C9966E',
        hairStyle: 'short',
        conscious: false,
      },
    },
    {
      id: 'poi_padaria_false',
      kind: 'false_alarm',
      name: 'Caixa térmica caída',
      description: 'Barulho de garrafas tombadas — sem vítimas neste ponto.',
      pos: { x: 6, y: 2 },
      revealed: false,
      thermalIdentified: false,
      health: 100,
      stabilized: false,
      carriedBy: null,
      rescued: false,
      lost: false,
    },
  ],
};

/**
 * OCORRÊNCIA 03: DEPÓSITO QUÍMICO VÉRTICE (Incêndio Industrial + Produtos Perigosos + Explosão de Gás)
 */
export const MISSION_DEPOSITO_VERTICE: MissionBlueprint = {
  config: {
    id: 'deposito_vertice',
    occurrenceCode: 'OC-03',
    title: 'Depósito Químico Vértice',
    subtitle: 'Incêndio Industrial · Produtos Perigosos e Gás',
    scenarioType: 'industrial',
    difficulty: 'Crítica',
    briefing:
      'Incêndio de rápida propagação em galpão industrial com tambores inflamáveis, tubulação de gás pressurizado e subestação elétrica ativa. Divida a guarnição em equipes Alfa e Bravo para isolar o gás, conter a linha química e resgatar os técnicos presos.',
    uncertaintyHint:
      'Alerta crítico: há risco de explosão em cadeia se o vazamento de gás ou os tanques químicos entrarem em contato com chamas.',
    knownRisks: ['Tanques químicos inflamáveis', 'Vazamento crítico de gás', 'Subestação energizada', 'Escombros bloqueando acesso'],
    hasNeighborExposure: true,
    width: 12,
    height: 9,
    maxStructuralIntegrity: 28,
    seed: 20261201,
    rooms: [
      { id: 'safe_zone', name: 'Zona Segura / ABT', shortName: 'ZONA SEGURA', type: 'safe_zone', labelPos: { x: 0, y: 2 } },
      { id: 'exterior', name: 'Pátio Industrial', shortName: 'PÁTIO', type: 'exterior', labelPos: { x: 7, y: 0 } },
      { id: 'boiler_gas', name: 'Caldeira e Gás', shortName: 'CALDEIRA / GÁS', type: 'utility', labelPos: { x: 4, y: 1 } },
      { id: 'main_warehouse', name: 'Galpão Químico', shortName: 'GALPÃO QUÍM.', type: 'warehouse', labelPos: { x: 4, y: 5 } },
      { id: 'substation', name: 'Subestação Elétrica', shortName: 'SUBESTAÇÃO', type: 'utility', labelPos: { x: 7, y: 6 } },
      { id: 'lab_office', name: 'Laboratório de Turno', shortName: 'LABORATÓRIO', type: 'office', labelPos: { x: 9, y: 2 } },
    ] as RoomDefinition[],
    safeZoneTiles: [
      { x: 0, y: 2 }, { x: 1, y: 2 },
      { x: 0, y: 3 }, { x: 1, y: 3 },
      { x: 0, y: 4 }, { x: 1, y: 4 },
      { x: 0, y: 5 }, { x: 1, y: 5 },
      { x: 0, y: 6 }, { x: 1, y: 6 },
      { x: 0, y: 7 }, { x: 1, y: 7 },
    ],
    resupplyTiles: [
      { x: 0, y: 3 }, { x: 1, y: 3 },
      { x: 0, y: 4 }, { x: 1, y: 4 },
      { x: 0, y: 5 }, { x: 1, y: 5 },
      { x: 0, y: 6 }, { x: 1, y: 6 },
    ],
    truckInitialPos: { x: 0, y: 4 },
    truckWaterCapacityLiters: 1500,
    hydrants: [
      { id: 'hyd_dep_1', name: 'Hidrante Industrial (Oeste)', pos: { x: 1, y: 1 }, flowRateLpm: 750 },
      { id: 'hyd_dep_2', name: 'Hidrante da Doca (Sul)', pos: { x: 8, y: 8 }, flowRateLpm: 700 },
    ],
  },

  createTiles: () => {
    const width = 12;
    const height = 9;
    const grid: Tile[][] = [];

    const classify = (x: number, y: number): { roomId: string; roomType: RoomType; combustible: CombustibleType } => {
      if (x <= 1 && y >= 2 && y <= 7) return { roomId: 'safe_zone', roomType: 'safe_zone', combustible: 'none' };
      if (x < 2 || x > 10 || y < 1 || y > 7) return { roomId: 'exterior', roomType: 'exterior', combustible: 'none' };
      if (x >= 2 && x <= 6 && y >= 1 && y <= 2) return { roomId: 'boiler_gas', roomType: 'utility', combustible: 'hazardous' };
      if (x >= 2 && x <= 6 && y >= 3 && y <= 7) return { roomId: 'main_warehouse', roomType: 'warehouse', combustible: 'high' };
      if (x >= 7 && x <= 10 && y >= 5 && y <= 7) return { roomId: 'substation', roomType: 'utility', combustible: 'medium' };
      return { roomId: 'lab_office', roomType: 'office', combustible: 'medium' };
    };

    for (let y = 0; y < height; y++) {
      const row: Tile[] = [];
      for (let x = 0; x < width; x++) {
        const meta = classify(x, y);
        const isOutside = meta.roomType === 'exterior' || meta.roomType === 'safe_zone';
        row.push({
          x,
          y,
          roomId: meta.roomId,
          roomType: meta.roomType,
          combustible: meta.combustible,
          fire: 0,
          ember: false,
          smoke: 0,
          gas: 0,
          neighborRisk: x === 10 && y >= 1 && y <= 7,
          structuralDamage: 0,
          rubble: false,
          hazardFuel: false,
          explored: isOutside,
          visible: isOutside,
          thermalRevealed: false,
        });
      }
      grid.push(row);
    }

    // Active chemical warehouse fires
    grid[3][3].fire = 3;
    grid[3][3].smoke = 3;
    grid[4][3].fire = 2;
    grid[4][3].smoke = 2;
    grid[3][4].fire = 1;
    grid[3][4].smoke = 2;

    // Chemical tanks (hazardFuel — isolate or contain before flames reach!)
    grid[4][5].hazardFuel = true;
    grid[4][5].prop = 'chemical_tank';
    grid[4][5].hiddenSurprise = 'Tanque de solvente industrial no galpão! Isole com a ação Isolar ou contenha o fogo antes de explosão!';
    grid[6][4].hazardFuel = true;
    grid[6][4].prop = 'chemical_tank';

    // Pressurized Gas Leak in Boiler Room
    grid[1][5].gasValve = true;
    grid[1][5].gas = 2;
    grid[1][5].prop = 'gas_pipe';
    grid[1][5].hiddenSurprise = 'Válvula principal de gás rompida na caldeira! Feche o registro ou ventile o setor imediatamente.';
    grid[2][5].gas = 2;
    grid[2][4].gas = 1;
    grid[1][4].gas = 1;

    // Live Electrical Substation
    grid[6][7].electricalPanel = true;
    grid[6][7].prop = 'electrical_box';
    grid[5][7].electrified = true;
    grid[5][8].electrified = true;

    // Rubble blocking quick lab route & vehicle blocking side yard
    grid[3][6].rubble = true;
    grid[7][3].rubble = true;
    grid[8][6].prop = 'car_wreck';
    grid[8][6].rubble = true;

    // Smoke cloud
    grid[5][4].smoke = 2;
    grid[5][5].smoke = 2;
    grid[2][8].smoke = 2;
    grid[3][9].smoke = 2;
    grid[6][9].smoke = 1;

    // Industrial Props & Multi-object Warehouse Compositions (non-blocking decorative props)
    grid[4][0].prop = 'truck';
    // Caldeira e Gás: cilindros pressurizados e tubulações industriais
    grid[1][2].decorProps = [
      { kind: 'gas_cylinder_rack', offsetX: -0.18, offsetZ: -0.22, rotY: 0 },
      { kind: 'pipe_manifold', offsetX: 0.25, offsetZ: -0.25, rotY: Math.PI / 2 },
    ];
    grid[1][6].decorProps = [
      { kind: 'pipe_manifold', offsetX: 0.22, offsetZ: -0.2, rotY: 0 },
      { kind: 'drum_cluster', offsetX: -0.2, offsetZ: -0.18, scale: 0.85 },
    ];
    // Galpão Químico: empilhadeira, pallets, estantes industriais, tambores
    grid[6][2].prop = 'industrial_rack';
    grid[7][2].decorProps = [
      { kind: 'pallet_crates', offsetX: -0.16, offsetZ: 0.16, rotY: 0.15 },
    ];
    grid[5][2].decorProps = [
      { kind: 'forklift', offsetX: -0.06, offsetZ: 0.04, rotY: Math.PI / 2, scale: 0.82 },
    ];
    grid[3][2].decorProps = [
      { kind: 'drum_cluster', offsetX: -0.2, offsetZ: -0.18, scale: 0.9 },
    ];
    grid[7][5].decorProps = [
      { kind: 'industrial_rack', offsetX: 0.15, offsetZ: 0.18, rotY: Math.PI },
    ];
    grid[5][6].decorProps = [
      { kind: 'pallet_crates', offsetX: 0.22, offsetZ: -0.12, scale: 0.84 },
    ];
    // Subestação Elétrica: transformador de alta tensão e barreiras técnicas
    grid[7][10].decorProps = [
      { kind: 'transformer', offsetX: 0.12, offsetZ: 0.12, rotY: -Math.PI / 2 },
    ];
    grid[5][10].decorProps = [
      { kind: 'transformer', offsetX: 0.14, offsetZ: -0.14, rotY: -Math.PI / 2, scale: 0.88 },
    ];
    // Laboratório de Turno: bancadas, escrivaninhas e armários
    grid[1][9].prop = 'desk';
    grid[1][9].decorProps = [
      { kind: 'chair', offsetX: 0, offsetZ: 0.3, rotY: Math.PI, scale: 0.84 },
    ];
    grid[2][10].prop = 'desk';
    grid[1][7].decorProps = [
      { kind: 'industrial_rack', offsetX: -0.22, offsetZ: -0.2, rotY: Math.PI / 2, scale: 0.85 },
    ];
    grid[4][10].decorProps = [
      { kind: 'gas_cylinder_rack', offsetX: 0.24, offsetZ: 0.18, rotY: -Math.PI / 2, scale: 0.85 },
    ];

    return grid;
  },

  createEdges: () => {
    const tiles = MISSION_DEPOSITO_VERTICE.createTiles();
    const edges = buildAutoWalls(tiles);

    // Doors
    addEdge(edges, { x: 1, y: 5 }, { x: 2, y: 5 }, { kind: 'door', wallDamage: 0, isExterior: true, doorState: 'open' });
    addEdge(edges, { x: 1, y: 2 }, { x: 2, y: 2 }, { kind: 'door', wallDamage: 0, isExterior: true, doorState: 'closed' });
    addEdge(edges, { x: 4, y: 7 }, { x: 4, y: 8 }, { kind: 'door', wallDamage: 0, isExterior: true, doorState: 'closed' });
    addEdge(edges, { x: 5, y: 2 }, { x: 5, y: 3 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'closed' });
    addEdge(edges, { x: 6, y: 3 }, { x: 7, y: 3 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'locked' });
    addEdge(edges, { x: 6, y: 6 }, { x: 7, y: 6 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'open' });
    addEdge(edges, { x: 8, y: 4 }, { x: 8, y: 5 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'closed' });

    // Industrial ventilation windows
    addEdge(edges, { x: 5, y: 0 }, { x: 5, y: 1 }, { kind: 'window', wallDamage: 0, isExterior: true, windowState: 'closed' });
    addEdge(edges, { x: 10, y: 2 }, { x: 11, y: 2 }, { kind: 'window', wallDamage: 0, isExterior: true, windowState: 'closed' });
    addEdge(edges, { x: 9, y: 7 }, { x: 9, y: 8 }, { kind: 'window', wallDamage: 0, isExterior: true, windowState: 'closed' });

    return edges;
  },

  createFirefighters: createDefaultSquad,

  createPois: () => [
    {
      id: 'poi_dep_1',
      kind: 'victim',
      name: 'Eng. Roberto (Técnico Químico)',
      description: 'Ferido e preso sob prateleira tombada no laboratório durante a evacuação.',
      pos: { x: 9, y: 2 },
      revealed: false,
      thermalIdentified: false,
      health: 82,
      stabilized: false,
      carriedBy: null,
      rescued: false,
      lost: false,
      victimProfile: {
        bodyType: 'adult_male',
        pose: 'trapped_rubble',
        shirtColor: '#E2E8F0',
        pantsColor: '#1E293B',
        hairColor: '#64748B',
        skinColor: '#E0B28A',
        hairStyle: 'short',
        conscious: true,
      },
    },
    {
      id: 'poi_dep_2',
      kind: 'victim',
      name: 'Juliana (Operadora de Turno)',
      description: 'Caída de bruços na subestação elétrica cercada por fumaça e cabos energizados.',
      pos: { x: 9, y: 6 },
      revealed: false,
      thermalIdentified: false,
      health: 78,
      stabilized: false,
      carriedBy: null,
      rescued: false,
      lost: false,
      victimProfile: {
        bodyType: 'adult_female',
        pose: 'prone',
        shirtColor: '#EA580C',
        pantsColor: '#1E3A5F',
        hairColor: '#291711',
        skinColor: '#C58C63',
        hairStyle: 'bun',
        conscious: false,
      },
    },
    {
      id: 'poi_dep_3',
      kind: 'victim',
      name: 'Paulo (Motorista de Carga)',
      description: 'Desacordado junto ao corredor de carga próximo aos tambores químicos.',
      pos: { x: 5, y: 6 },
      revealed: false,
      thermalIdentified: false,
      health: 86,
      stabilized: false,
      carriedBy: null,
      rescued: false,
      lost: false,
      victimProfile: {
        bodyType: 'adult_male',
        pose: 'lying_side',
        shirtColor: '#2563EB',
        pantsColor: '#334155',
        hairColor: '#1C1917',
        skinColor: '#D6A278',
        hairStyle: 'cap',
        conscious: false,
      },
    },
  ],
};

export {
  MISSION_CONDOMINIO_ACACIAS,
  MISSION_POSTO_HORIZONTE,
  MISSION_SITIO_BOA_VISTA,
  MISSION_SOBRADO_AURORA,
};

export const MISSIONS: MissionBlueprint[] = [
  MISSION_RESIDENCIA_ALMEIDA,
  MISSION_PADARIA_CENTRAL,
  MISSION_DEPOSITO_VERTICE,
  ...EXPANDED_MISSIONS,
];

export function getMissionById(id: string): MissionBlueprint {
  return MISSIONS.find((m) => m.config.id === id) ?? MISSION_RESIDENCIA_ALMEIDA;
}
