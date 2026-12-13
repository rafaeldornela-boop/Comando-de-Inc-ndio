import { edgeKey } from './map';
import { createDefaultSquad, MissionBlueprint } from './missions';
import {
  CombustibleType,
  Edge,
  GridPos,
  RoomDefinition,
  RoomType,
  Tile,
} from './types';

function addEdge(
  edges: Record<string, Edge>,
  a: GridPos,
  b: GridPos,
  spec: Omit<Edge, 'key' | 'a' | 'b'>,
) {
  const key = edgeKey(a, b);
  edges[key] = { key, a, b, ...spec };
}

function isEnclosedRoom(roomType: RoomType): boolean {
  return (
    roomType !== 'exterior' &&
    roomType !== 'safe_zone' &&
    roomType !== 'porch' &&
    roomType !== 'loading_bay' &&
    roomType !== 'forecourt' &&
    roomType !== 'vegetation'
  );
}

function buildScenarioWalls(tiles: Tile[][]): Record<string, Edge> {
  const edges: Record<string, Edge> = {};
  const height = tiles.length;
  const width = tiles[0].length;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const a = tiles[y][x];
      const neighbors: GridPos[] = [];
      if (x + 1 < width) neighbors.push({ x: x + 1, y });
      if (y + 1 < height) neighbors.push({ x, y: y + 1 });

      for (const nb of neighbors) {
        const b = tiles[nb.y][nb.x];
        if (a.roomId === b.roomId) continue;
        const aIn = isEnclosedRoom(a.roomType);
        const bIn = isEnclosedRoom(b.roomType);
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

const STANDARD_SAFE_ZONE: GridPos[] = [
  { x: 0, y: 2 }, { x: 1, y: 2 },
  { x: 0, y: 3 }, { x: 1, y: 3 },
  { x: 0, y: 4 }, { x: 1, y: 4 },
  { x: 0, y: 5 }, { x: 1, y: 5 },
  { x: 0, y: 6 }, { x: 1, y: 6 },
  { x: 0, y: 7 }, { x: 1, y: 7 },
];

const STANDARD_RESUPPLY: GridPos[] = [
  { x: 0, y: 3 }, { x: 1, y: 3 },
  { x: 0, y: 4 }, { x: 1, y: 4 },
  { x: 0, y: 5 }, { x: 1, y: 5 },
  { x: 0, y: 6 }, { x: 1, y: 6 },
];

/**
 * OCORRÊNCIA 04: CONDOMÍNIO PARQUE DAS ACÁCIAS (Edifício Residencial — Planta de Nível Único)
 */
export const MISSION_CONDOMINIO_ACACIAS: MissionBlueprint = {
  config: {
    id: 'condominio_acacias',
    occurrenceCode: 'OC-04',
    title: 'Condomínio Parque das Acácias',
    subtitle: 'Edifício Residencial · Apartamentos e Corredor Comum',
    scenarioType: 'apartamento',
    difficulty: 'Alta',
    briefing:
      'Incêndio com múltiplos focos no pavimento térreo de um edifício residencial. A fumaça densa tomou o corredor comum isolando moradores nos apartamentos 101, 102 e 103. Coordene ventilação pelas janelas, arrombamento de portas trancadas, isolamento da casa de medidores e proteção ao bloco vizinho.',
    uncertaintyHint:
      'Despacho preliminar: número exato de moradores em cada apartamento e estado da tubulação de gás nos medidores não confirmados.',
    knownRisks: [
      'Focos simultâneos nos Aptos 101 e 103',
      'Corredor comum sob fumaça crítica',
      'Portas trancadas e medidores de gás/energia',
      'Bloco contíguo exposto (Leste)',
    ],
    hasNeighborExposure: true,
    width: 12,
    height: 9,
    maxStructuralIntegrity: 26,
    seed: 20261401,
    rooms: [
      { id: 'safe_zone', name: 'Entrada / Zona Segura ABT', shortName: 'ZONA SEGURA', type: 'safe_zone', labelPos: { x: 0, y: 2 } },
      { id: 'exterior', name: 'Alameda do Condomínio', shortName: 'ALAMEDA', type: 'exterior', labelPos: { x: 7, y: 0 } },
      { id: 'lobby', name: 'Portaria / Hall Social', shortName: 'PORTARIA', type: 'lobby', labelPos: { x: 2, y: 5 } },
      { id: 'apt_101', name: 'Apartamento 101', shortName: 'APTO 101', type: 'living_room', labelPos: { x: 3, y: 1 } },
      { id: 'apt_102', name: 'Apartamento 102', shortName: 'APTO 102', type: 'bedroom', labelPos: { x: 6, y: 1 } },
      { id: 'tech_gas', name: 'Casa de Medidores / Gás', shortName: 'MEDIDORES', type: 'utility', labelPos: { x: 9, y: 1 } },
      { id: 'central_corridor', name: 'Corredor Comum', shortName: 'CORREDOR', type: 'hallway', labelPos: { x: 6, y: 4 } },
      { id: 'service_wing', name: 'Área de Serviço Comum', shortName: 'SERVIÇO', type: 'utility', labelPos: { x: 3, y: 7 } },
      { id: 'apt_103', name: 'Apartamento 103', shortName: 'APTO 103', type: 'bedroom', labelPos: { x: 8, y: 6 } },
    ] as RoomDefinition[],
    safeZoneTiles: STANDARD_SAFE_ZONE,
    resupplyTiles: STANDARD_RESUPPLY,
    truckInitialPos: { x: 0, y: 4 },
    truckWaterCapacityLiters: 1500,
    hydrants: [
      { id: 'hyd_cond_1', name: 'Hidrante de Recalque (Portaria Sul)', pos: { x: 2, y: 8 }, flowRateLpm: 650 },
      { id: 'hyd_cond_2', name: 'Hidrante da Alameda (Norte)', pos: { x: 6, y: 0 }, flowRateLpm: 600 },
    ],
  },

  createTiles: () => {
    const width = 12;
    const height = 9;
    const grid: Tile[][] = [];

    const classify = (x: number, y: number): { roomId: string; roomType: RoomType; combustible: CombustibleType } => {
      if (x <= 1 && y >= 2 && y <= 7) return { roomId: 'safe_zone', roomType: 'safe_zone', combustible: 'none' };
      if (x < 2 || x > 10 || y < 1 || y > 7) return { roomId: 'exterior', roomType: 'exterior', combustible: 'none' };
      if (x >= 2 && x <= 4 && y >= 1 && y <= 3) return { roomId: 'apt_101', roomType: 'living_room', combustible: 'high' };
      if (x >= 5 && x <= 7 && y >= 1 && y <= 3) return { roomId: 'apt_102', roomType: 'bedroom', combustible: 'high' };
      if (x >= 8 && x <= 10 && y >= 1 && y <= 3) return { roomId: 'tech_gas', roomType: 'utility', combustible: 'hazardous' };
      if (x >= 2 && x <= 3 && y >= 4 && y <= 5) return { roomId: 'lobby', roomType: 'lobby', combustible: 'low' };
      if ((x >= 4 && x <= 10 && y === 4) || (x >= 4 && x <= 5 && y === 5)) {
        return { roomId: 'central_corridor', roomType: 'hallway', combustible: 'low' };
      }
      if (x >= 2 && x <= 5 && y >= 6 && y <= 7) return { roomId: 'service_wing', roomType: 'utility', combustible: 'medium' };
      return { roomId: 'apt_103', roomType: 'bedroom', combustible: 'high' };
    };

    for (let y = 0; y < height; y++) {
      const row: Tile[] = [];
      for (let x = 0; x < width; x++) {
        const meta = classify(x, y);
        const isOutside = !isEnclosedRoom(meta.roomType);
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
          neighborRisk: x === 10 && y >= 5 && y <= 7,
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

    // Foco 1: Apartamento 101 (sala/cozinha integrada)
    grid[1][3].fire = 2;
    grid[1][3].smoke = 3;
    grid[1][3].prop = 'stove';
    grid[2][2].fire = 1;
    grid[2][2].smoke = 2;
    grid[2][3].smoke = 2;
    grid[3][3].smoke = 2;

    // Foco 2: Apartamento 103 (quarto de fundos ameaçando bloco contíguo leste)
    grid[6][8].fire = 2;
    grid[6][8].smoke = 3;
    grid[6][7].fire = 1;
    grid[6][7].smoke = 2;
    grid[6][8].hiddenSurprise =
      'Segundo foco ativo no Apto 103 avançando para a divisa do Bloco B! Estabeleça contenção ou combata já.';

    // Fumaça acumulada no corredor comum e nos apartamentos
    grid[4][4].smoke = 2;
    grid[4][5].smoke = 3;
    grid[4][6].smoke = 3;
    grid[4][7].smoke = 2;
    grid[4][8].smoke = 2;
    grid[5][4].smoke = 2;
    grid[5][5].smoke = 2;
    grid[2][6].smoke = 2;
    grid[2][7].smoke = 1;
    grid[5][9].smoke = 2;
    grid[7][9].smoke = 2;

    // Casa de Medidores: Quadro elétrico geral + Registro central de gás
    grid[2][8].electricalPanel = true;
    grid[2][8].prop = 'electrical_box';
    grid[2][8].hiddenSurprise =
      'Quadro geral do bloco em curto na Casa de Medidores — desligue com Isolar para liberar o corredor energizado.';
    grid[3][8].electrified = true;
    grid[4][8].electrified = true;

    grid[2][10].gasValve = true;
    grid[2][10].gas = 1;
    grid[2][10].gasSourceKind = 'gas';
    grid[2][10].prop = 'gas_pipe';
    grid[2][10].hiddenSurprise =
      'Vazamento no ramal coletivo de gás na Casa de Medidores! Feche o registro ou ventile antes que o calor chegue.';
    grid[3][10].gas = 1;

    // Área de serviço: inflamável doméstico + mobília caída bloqueando atalho
    grid[7][4].hazardFuel = true;
    grid[7][4].prop = 'barrel';
    grid[6][4].rubble = true;

    // Composições decorativas do edifício (não bloqueiam movimentação)
    grid[4][0].prop = 'truck';
    // Portaria / Hall
    grid[5][2].decorProps = [
      { kind: 'intercom_desk', offsetX: -0.18, offsetZ: 0.16, rotY: Math.PI / 2 },
      { kind: 'potted_plant', offsetX: 0.32, offsetZ: 0.28, scale: 0.88 },
    ];
    grid[4][2].decorProps = [
      { kind: 'potted_plant', offsetX: -0.32, offsetZ: -0.3, scale: 0.85 },
    ];
    // Apto 101
    grid[1][2].decorProps = [
      { kind: 'fridge', offsetX: -0.24, offsetZ: -0.24, rotY: 0, scale: 0.92 },
    ];
    grid[3][2].prop = 'sofa';
    grid[1][4].decorProps = [
      { kind: 'table', offsetX: 0.08, offsetZ: -0.12, scale: 0.86 },
      { kind: 'chair', offsetX: -0.24, offsetZ: -0.12, rotY: Math.PI / 2, scale: 0.8 },
    ];
    // Apto 102
    grid[1][5].prop = 'bed_double';
    grid[1][7].decorProps = [
      { kind: 'wardrobe', offsetX: 0.24, offsetZ: -0.22, rotY: -Math.PI / 2 },
    ];
    grid[3][7].decorProps = [
      { kind: 'tv', offsetX: 0.1, offsetZ: 0.2, rotY: Math.PI, scale: 0.88 },
    ];
    // Casa de medidores
    grid[1][9].decorProps = [
      { kind: 'pipe_manifold', offsetX: 0, offsetZ: -0.26, rotY: 0 },
    ];
    // Área de serviço
    grid[6][2].decorProps = [
      { kind: 'washer_dryer', offsetX: -0.22, offsetZ: -0.18, rotY: Math.PI / 2 },
    ];
    grid[7][2].decorProps = [
      { kind: 'washer_dryer', offsetX: -0.22, offsetZ: 0.14, rotY: Math.PI / 2 },
      { kind: 'crate_stack', offsetX: 0.24, offsetZ: 0.2, scale: 0.82 },
    ];
    // Apto 103
    grid[5][10].prop = 'bed_single';
    grid[7][6].decorProps = [
      { kind: 'sofa', offsetX: -0.16, offsetZ: 0.12, rotY: Math.PI / 2, scale: 0.86 },
    ];
    grid[5][7].decorProps = [
      { kind: 'bookshelf', offsetX: 0, offsetZ: -0.28, rotY: 0, scale: 0.88 },
    ];
    // Externo: caixa de correspondência e lixeiras do condomínio
    grid[8][4].decorProps = [
      { kind: 'mailbox', offsetX: -0.2, offsetZ: 0.22 },
      { kind: 'trash_bin', offsetX: 0.22, offsetZ: 0.22 },
    ];

    return grid;
  },

  createEdges: () => {
    const tiles = MISSION_CONDOMINIO_ACACIAS.createTiles();
    const edges = buildScenarioWalls(tiles);

    // Entradas externas do edifício (portaria principal + acesso lateral serviço)
    addEdge(edges, { x: 1, y: 4 }, { x: 2, y: 4 }, { kind: 'door', wallDamage: 0, isExterior: true, doorState: 'open' });
    addEdge(edges, { x: 1, y: 5 }, { x: 2, y: 5 }, { kind: 'door', wallDamage: 0, isExterior: true, doorState: 'open' });
    addEdge(edges, { x: 3, y: 7 }, { x: 3, y: 8 }, { kind: 'door', wallDamage: 0, isExterior: true, doorState: 'closed' });
    addEdge(edges, { x: 10, y: 4 }, { x: 11, y: 4 }, { kind: 'door', wallDamage: 0, isExterior: true, doorState: 'closed' });

    // Portaria <-> Corredor Comum (passagem aberta)
    addEdge(edges, { x: 3, y: 4 }, { x: 4, y: 4 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'open' });
    addEdge(edges, { x: 3, y: 5 }, { x: 4, y: 5 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'open' });

    // Portas dos Apartamentos & Setores Internos (várias trancadas exigindo arrombamento ou rotas alternativas!)
    addEdge(edges, { x: 4, y: 3 }, { x: 4, y: 4 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'open' }); // Apto 101
    addEdge(edges, { x: 6, y: 3 }, { x: 6, y: 4 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'locked' }); // Apto 102 trancada
    addEdge(edges, { x: 8, y: 3 }, { x: 8, y: 4 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'closed' }); // Casa Medidores
    addEdge(edges, { x: 5, y: 5 }, { x: 5, y: 6 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'closed' }); // Área de Serviço
    addEdge(edges, { x: 6, y: 4 }, { x: 6, y: 5 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'locked' }); // Apto 103 trancada
    addEdge(edges, { x: 5, y: 6 }, { x: 6, y: 6 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'closed' }); // Serviço -> Apto 103
    addEdge(edges, { x: 9, y: 4 }, { x: 9, y: 5 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'closed' }); // Fundo corredor -> Apto 103

    // Janelas estratégicas para ventilação tática ou entrada alternativa
    addEdge(edges, { x: 3, y: 0 }, { x: 3, y: 1 }, { kind: 'window', wallDamage: 0, isExterior: true, windowState: 'closed' }); // Apto 101 Norte
    addEdge(edges, { x: 6, y: 0 }, { x: 6, y: 1 }, { kind: 'window', wallDamage: 0, isExterior: true, windowState: 'closed' }); // Apto 102 Norte
    addEdge(edges, { x: 9, y: 0 }, { x: 9, y: 1 }, { kind: 'window', wallDamage: 0, isExterior: true, windowState: 'closed' }); // Medidores Norte
    addEdge(edges, { x: 7, y: 7 }, { x: 7, y: 8 }, { kind: 'window', wallDamage: 0, isExterior: true, windowState: 'closed' }); // Apto 103 Sul
    addEdge(edges, { x: 9, y: 7 }, { x: 9, y: 8 }, { kind: 'window', wallDamage: 0, isExterior: true, windowState: 'closed' }); // Apto 103 Sul Leste

    return edges;
  },

  createFirefighters: createDefaultSquad,

  createPois: () => [
    {
      id: 'poi_cond_1',
      kind: 'victim',
      name: 'Sr. Eduardo (Apto 101)',
      description: 'Morador idoso desorientado pela fumaça próxima à cozinha do Apto 101.',
      pos: { x: 4, y: 2 },
      revealed: false,
      thermalIdentified: false,
      health: 84,
      stabilized: false,
      carriedBy: null,
      rescued: false,
      lost: false,
      victimProfile: {
        bodyType: 'adult_male',
        pose: 'lying_side',
        shirtColor: '#475569',
        pantsColor: '#1E293B',
        hairColor: '#CBD5E1',
        skinColor: '#E0B48E',
        hairStyle: 'short',
        conscious: false,
      },
    },
    {
      id: 'poi_cond_2',
      kind: 'victim',
      name: 'Camila (Apto 102)',
      description: 'Refugiada no Apto 102 atrás da porta emperrada aguardando ventilação e resgate.',
      pos: { x: 6, y: 2 },
      revealed: false,
      thermalIdentified: false,
      health: 90,
      stabilized: false,
      carriedBy: null,
      rescued: false,
      lost: false,
      victimProfile: {
        bodyType: 'adult_female',
        pose: 'seated_wall',
        shirtColor: '#0284C7',
        pantsColor: '#334155',
        hairColor: '#3B2314',
        skinColor: '#E9BE99',
        hairStyle: 'long',
        conscious: true,
      },
    },
    {
      id: 'poi_cond_3',
      kind: 'victim',
      name: 'Pedro (Apto 103)',
      description: 'Caído no fundo do Apto 103 com inalação severa próximo ao segundo foco.',
      pos: { x: 9, y: 7 },
      revealed: false,
      thermalIdentified: false,
      health: 80,
      stabilized: false,
      carriedBy: null,
      rescued: false,
      lost: false,
      victimProfile: {
        bodyType: 'adult_male',
        pose: 'prone',
        shirtColor: '#15803D',
        pantsColor: '#1E293B',
        hairColor: '#1C1917',
        skinColor: '#C9966E',
        hairStyle: 'short',
        conscious: false,
      },
    },
    {
      id: 'poi_cond_false',
      kind: 'false_alarm',
      name: 'Interfone acionado',
      description: 'Sinal sonoro da lavanderia — nenhum morador neste compartimento.',
      pos: { x: 3, y: 7 },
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
 * OCORRÊNCIA 05: POSTO HORIZONTE (Posto de Combustíveis + Vazamento de Combustível + Box Troca de Óleo)
 */
export const MISSION_POSTO_HORIZONTE: MissionBlueprint = {
  config: {
    id: 'posto_horizonte',
    occurrenceCode: 'OC-05',
    title: 'Posto Horizonte',
    subtitle: 'Posto de Combustíveis · Vazamento, Bombas e Tanques',
    scenarioType: 'posto',
    difficulty: 'Crítica',
    briefing:
      'Veículo em chamas junto às ilhas de abastecimento com vazamento ativo de combustível na pista e foco secundário no box de troca de óleo. Isole a válvula de combustível e o quadro elétrico antes que as chamas atinjam a poça inflamável ou os tanques de armazenamento, e evacue funcionários e clientes.',
    uncertaintyHint:
      'Alerta operacional: extensão exata do derramamento de combustível na pista e presença de pessoas no box de óleo não confirmadas.',
    knownRisks: [
      'Vazamento ativo de combustível na pista',
      'Veículo incendiado próximo às bombas',
      'Tanques de armazenamento e tambores de óleo',
      'Quadro elétrico geral energizado na loja',
    ],
    hasNeighborExposure: true,
    width: 12,
    height: 9,
    maxStructuralIntegrity: 26,
    seed: 20261502,
    rooms: [
      { id: 'safe_zone', name: 'Acesso da Via / ABT', shortName: 'ZONA SEGURA', type: 'safe_zone', labelPos: { x: 0, y: 2 } },
      { id: 'exterior', name: 'Avenida / Acesso Externo', shortName: 'AVENIDA', type: 'exterior', labelPos: { x: 6, y: 0 } },
      { id: 'convenience_shop', name: 'Loja de Conveniência', shortName: 'CONVENIÊNCIA', type: 'shop', labelPos: { x: 4, y: 1 } },
      { id: 'oil_change', name: 'Box Troca de Óleo', shortName: 'TROCA ÓLEO', type: 'oil_bay', labelPos: { x: 8, y: 1 } },
      { id: 'pump_forecourt', name: 'Pista de Bombas', shortName: 'BOMBAS', type: 'forecourt', labelPos: { x: 4, y: 5 } },
      { id: 'tank_yard', name: 'Pátio dos Tanques', shortName: 'TANQUES', type: 'forecourt', labelPos: { x: 9, y: 5 } },
    ] as RoomDefinition[],
    safeZoneTiles: STANDARD_SAFE_ZONE,
    resupplyTiles: STANDARD_RESUPPLY,
    truckInitialPos: { x: 0, y: 4 },
    truckWaterCapacityLiters: 1500,
    hydrants: [
      { id: 'hyd_posto_1', name: 'Hidrante da Avenida (Sul)', pos: { x: 1, y: 8 }, flowRateLpm: 700 },
      { id: 'hyd_posto_2', name: 'Hidrante Marginal (Norte)', pos: { x: 8, y: 0 }, flowRateLpm: 650 },
    ],
  },

  createTiles: () => {
    const width = 12;
    const height = 9;
    const grid: Tile[][] = [];

    const classify = (x: number, y: number): { roomId: string; roomType: RoomType; combustible: CombustibleType } => {
      if (x <= 1 && y >= 2 && y <= 7) return { roomId: 'safe_zone', roomType: 'safe_zone', combustible: 'none' };
      if (x < 2 || x > 10 || y < 1 || y > 7) return { roomId: 'exterior', roomType: 'exterior', combustible: 'none' };
      if (x >= 2 && x <= 6 && y >= 1 && y <= 3) return { roomId: 'convenience_shop', roomType: 'shop', combustible: 'medium' };
      if (x >= 7 && x <= 10 && y >= 1 && y <= 3) return { roomId: 'oil_change', roomType: 'oil_bay', combustible: 'high' };
      if (x >= 8 && x <= 10 && y >= 4 && y <= 7) return { roomId: 'tank_yard', roomType: 'forecourt', combustible: 'hazardous' };
      // Pista de bombas (forecourt aberto sob cobertura)
      const isPumpIsland = (x === 3 || x === 6) && y === 5;
      return {
        roomId: 'pump_forecourt',
        roomType: 'forecourt',
        combustible: isPumpIsland ? 'hazardous' : 'medium',
      };
    };

    for (let y = 0; y < height; y++) {
      const row: Tile[] = [];
      for (let x = 0; x < width; x++) {
        const meta = classify(x, y);
        const isOutside = !isEnclosedRoom(meta.roomType);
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
          neighborRisk: x === 10 && y >= 4 && y <= 7,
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

    // Foco 1: Veículo incendiado junto à ilha de bombas oeste
    grid[6][3].fire = 2;
    grid[6][3].smoke = 2;
    grid[6][3].prop = 'car_wreck';
    grid[6][4].fire = 1;
    grid[6][4].smoke = 2;

    // Vazamento ativo de combustível na pista (NÃO encosta no fogo no Turno 1; ignição ocorre se avançar sem isolamento!)
    grid[5][5].gasValve = true;
    grid[5][5].gas = 2;
    grid[5][5].gasSourceKind = 'fuel';
    grid[5][5].prop = 'gas_pipe';
    grid[5][5].hiddenSurprise =
      'Vazamento de combustível na linha entre as bombas! Feche a válvula (Isolar) ou contenha o carro em chamas antes da ignição!';
    grid[6][5].gas = 1;
    grid[6][5].gasSourceKind = 'fuel';
    grid[5][6].gas = 1;
    grid[5][6].gasSourceKind = 'fuel';

    // Bombas de abastecimento nas 2 ilhas
    grid[5][3].prop = 'fuel_pump';
    grid[5][6].prop = 'fuel_pump';

    // Veículo cliente exposto na bomba leste (decorativo)
    grid[6][6].decorProps = [
      { kind: 'parked_car', offsetX: 0.05, offsetZ: 0.08, rotY: Math.PI / 2, scale: 0.56, tintColor: 0x0ea5e9 },
    ];

    // Pátio dos Tanques: tanques de combustível sob risco se fogo atravessar a pista
    grid[5][9].hazardFuel = true;
    grid[5][9].prop = 'fuel_tank';
    grid[5][9].hiddenSurprise =
      'Tanques principais de combustível expostos no pátio leste! Resfrie/isole ou proteja a passagem da pista.';
    grid[6][9].prop = 'fuel_tank';
    grid[4][8].decorProps = [
      { kind: 'hazard_barrier', offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2 },
    ];

    // Quadro elétrico geral na Loja de Conveniência + piso energizado na porta
    grid[2][2].electricalPanel = true;
    grid[2][2].prop = 'electrical_box';
    grid[2][2].hiddenSurprise =
      'Quadro geral das bombas energizado na conveniência — desligue com Isolar para evitar faísca próxima ao combustível.';
    grid[3][2].electrified = true;

    // Foco 2: Box de Troca de Óleo com lubrificantes inflamáveis
    grid[2][8].fire = 2;
    grid[2][8].smoke = 3;
    grid[3][8].fire = 1;
    grid[3][8].smoke = 2;
    grid[2][9].hazardFuel = true;
    grid[2][9].prop = 'oil_drum_rack';
    grid[2][9].smoke = 2;
    grid[1][9].rubble = true; // Tambor/ferramentas tombadas

    // Fumaça na loja de conveniência e box
    grid[3][3].smoke = 1;
    grid[2][4].smoke = 2;
    grid[2][5].smoke = 2;
    grid[2][10].smoke = 2;

    // Composições decorativas do Posto Horizonte
    grid[4][0].prop = 'truck';
    // Conveniência: balcão/caixa, geladeiras de bebida, prateleiras
    grid[1][3].decorProps = [
      { kind: 'bakery_fridge', offsetX: -0.15, offsetZ: -0.24, rotY: 0 },
      { kind: 'bakery_fridge', offsetX: 0.34, offsetZ: -0.24, rotY: 0, scale: 0.92 },
    ];
    grid[1][5].decorProps = [
      { kind: 'counter', offsetX: 0, offsetZ: -0.14, scale: 0.85 },
      { kind: 'cash_register', offsetX: 0.14, offsetY: 0.44, offsetZ: -0.12 },
    ];
    grid[3][5].prop = 'shelf';
    grid[1][6].decorProps = [
      { kind: 'display_case', offsetX: 0.14, offsetZ: -0.2, scale: 0.82 },
    ];
    // Box de troca de óleo: elevador automotivo, prateleiras e tambores
    grid[1][7].decorProps = [
      { kind: 'car_lift', offsetX: 0.06, offsetZ: -0.05, scale: 0.85 },
    ];
    grid[3][10].decorProps = [
      { kind: 'drum_cluster', offsetX: 0.18, offsetZ: 0.14, scale: 0.9 },
    ];
    // Lixeiras/barreiras na pista
    grid[7][2].decorProps = [
      { kind: 'trash_bin', offsetX: -0.24, offsetZ: 0.24 },
      { kind: 'hazard_barrier', offsetX: 0.2, offsetZ: 0.28, scale: 0.78 },
    ];

    return grid;
  },

  createEdges: () => {
    const tiles = MISSION_POSTO_HORIZONTE.createTiles();
    const edges = buildScenarioWalls(tiles);

    // Loja de Conveniência <-> Pista de Bombas
    addEdge(edges, { x: 3, y: 3 }, { x: 3, y: 4 }, { kind: 'door', wallDamage: 0, isExterior: true, doorState: 'open' });
    addEdge(edges, { x: 5, y: 3 }, { x: 5, y: 4 }, { kind: 'door', wallDamage: 0, isExterior: true, doorState: 'closed' });
    // Acesso lateral da loja à zona segura
    addEdge(edges, { x: 1, y: 2 }, { x: 2, y: 2 }, { kind: 'door', wallDamage: 0, isExterior: true, doorState: 'closed' });
    // Loja <-> Box de Troca de Óleo (porta de serviço emperrada)
    addEdge(edges, { x: 6, y: 2 }, { x: 7, y: 2 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'locked' });
    // Box de Troca de Óleo <-> Pista de Bombas (portão do box)
    addEdge(edges, { x: 8, y: 3 }, { x: 8, y: 4 }, { kind: 'door', wallDamage: 0, isExterior: true, doorState: 'closed' });
    addEdge(edges, { x: 10, y: 3 }, { x: 10, y: 4 }, { kind: 'door', wallDamage: 0, isExterior: true, doorState: 'open' });

    // Vitrines e janelas de ventilação
    addEdge(edges, { x: 4, y: 3 }, { x: 4, y: 4 }, { kind: 'window', wallDamage: 0, isExterior: true, windowState: 'closed' });
    addEdge(edges, { x: 4, y: 0 }, { x: 4, y: 1 }, { kind: 'window', wallDamage: 0, isExterior: true, windowState: 'closed' });
    addEdge(edges, { x: 9, y: 0 }, { x: 9, y: 1 }, { kind: 'window', wallDamage: 0, isExterior: true, windowState: 'closed' });

    return edges;
  },

  createFirefighters: createDefaultSquad,

  createPois: () => [
    {
      id: 'poi_posto_1',
      kind: 'victim',
      name: 'Tiago (Frentista)',
      description: 'Caído na pista de abastecimento próximo ao veículo incendiado e vapores de combustível.',
      pos: { x: 5, y: 7 },
      revealed: false,
      thermalIdentified: false,
      health: 86,
      stabilized: false,
      carriedBy: null,
      rescued: false,
      lost: false,
      victimProfile: {
        bodyType: 'adult_male',
        pose: 'collapsed_emergency',
        shirtColor: '#2563EB',
        pantsColor: '#1E293B',
        hairColor: '#1C1917',
        skinColor: '#D6A278',
        hairStyle: 'cap',
        conscious: true,
      },
    },
    {
      id: 'poi_posto_2',
      kind: 'victim',
      name: 'Fernanda (Atendente)',
      description: 'Abrigo improvisado atrás do balcão da conveniência sob fumaça espessa.',
      pos: { x: 4, y: 2 },
      revealed: false,
      thermalIdentified: false,
      health: 88,
      stabilized: false,
      carriedBy: null,
      rescued: false,
      lost: false,
      victimProfile: {
        bodyType: 'adult_female',
        pose: 'seated_wall',
        shirtColor: '#DC2626',
        pantsColor: '#0F172A',
        hairColor: '#4A2B1D',
        skinColor: '#E8BC96',
        hairStyle: 'bun',
        conscious: true,
      },
    },
    {
      id: 'poi_posto_3',
      kind: 'victim',
      name: 'Jorge (Mecânico)',
      description: 'Ferido no fundo do box de troca de óleo cercado por fumaça e tambores lubrificantes.',
      pos: { x: 10, y: 2 },
      revealed: false,
      thermalIdentified: false,
      health: 80,
      stabilized: false,
      carriedBy: null,
      rescued: false,
      lost: false,
      victimProfile: {
        bodyType: 'adult_male',
        pose: 'trapped_rubble',
        shirtColor: '#0F766E',
        pantsColor: '#1E293B',
        hairColor: '#64748B',
        skinColor: '#DFB18B',
        hairStyle: 'short',
        conscious: true,
      },
    },
    {
      id: 'poi_posto_false',
      kind: 'false_alarm',
      name: 'Compressor disparado',
      description: 'Válvula pneumática do box fazendo ruído — nenhuma vítima neste ponto.',
      pos: { x: 7, y: 1 },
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
 * OCORRÊNCIA 06: SÍTIO BOA VISTA (Incêndio Rural em Vegetação Ameaçando Casa e Galpão)
 */
export const MISSION_SITIO_BOA_VISTA: MissionBlueprint = {
  config: {
    id: 'sitio_boa_vista',
    occurrenceCode: 'OC-06',
    title: 'Sítio Boa Vista',
    subtitle: 'Incêndio Rural · Vegetação, Casa e Galpão Agrícola',
    scenarioType: 'rural',
    difficulty: 'Alta',
    briefing:
      'Incêndio em vegetação seca impulsionado pelo vento avança em duas frentes sobre o Sítio Boa Vista, ameaçando a casa rural com moradores e o galpão agrícola com trator, feno e galões de diesel. Utilize linhas de contenção (aceiros úmidos), abasteça a guarnição no reservatório rural e proteja as edificações.',
    uncertaintyHint:
      'Despacho rural: propagação em capim seco é rápida; verifique se há moradores na casa e no galpão e isole combustíveis agrícolas.',
    knownRisks: [
      'Frente ativa de fogo em vegetação seca',
      'Casa rural e galpão sob ameaça direta',
      'Galões de diesel e feno no galpão',
      'Abastecimento limitado a reservatórios rurais',
    ],
    hasNeighborExposure: true,
    width: 12,
    height: 9,
    maxStructuralIntegrity: 24,
    seed: 20261603,
    rooms: [
      { id: 'safe_zone', name: 'Estrada Rural / ABT', shortName: 'ESTRADA ABT', type: 'safe_zone', labelPos: { x: 0, y: 2 } },
      { id: 'exterior', name: 'Perímetro / Mata', shortName: 'PERÍMETRO', type: 'exterior', labelPos: { x: 9, y: 0 } },
      { id: 'pasture_brush', name: 'Pasto e Vegetação Seca', shortName: 'VEGETAÇÃO', type: 'vegetation', labelPos: { x: 4, y: 2 } },
      { id: 'farmhouse', name: 'Casa Rural', shortName: 'CASA RURAL', type: 'rural_house', labelPos: { x: 8, y: 4 } },
      { id: 'farm_barn', name: 'Galpão Agrícola', shortName: 'GALPÃO', type: 'barn', labelPos: { x: 8, y: 6 } },
    ] as RoomDefinition[],
    safeZoneTiles: STANDARD_SAFE_ZONE,
    resupplyTiles: STANDARD_RESUPPLY,
    truckInitialPos: { x: 0, y: 4 },
    truckWaterCapacityLiters: 1500,
    hydrants: [
      { id: 'hyd_rural_1', name: 'Reservatório Rural (Bomba Sul)', pos: { x: 2, y: 8 }, flowRateLpm: 550 },
      { id: 'hyd_rural_2', name: 'Caixa d’Água do Sítio (Leste)', pos: { x: 11, y: 5 }, flowRateLpm: 500 },
    ],
  },

  createTiles: () => {
    const width = 12;
    const height = 9;
    const grid: Tile[][] = [];

    const classify = (x: number, y: number): { roomId: string; roomType: RoomType; combustible: CombustibleType } => {
      if (x <= 1 && y >= 2 && y <= 7) return { roomId: 'safe_zone', roomType: 'safe_zone', combustible: 'none' };
      if (x < 2 || x > 10 || y < 1 || y > 7) return { roomId: 'exterior', roomType: 'exterior', combustible: 'none' };
      if (x >= 7 && x <= 10 && y >= 3 && y <= 5) return { roomId: 'farmhouse', roomType: 'rural_house', combustible: 'medium' };
      if (x >= 6 && x <= 10 && y >= 6 && y <= 7) return { roomId: 'farm_barn', roomType: 'barn', combustible: 'high' };
      // Área de vegetação rasteira e pasto seco (queimável e propagável!)
      return { roomId: 'pasture_brush', roomType: 'vegetation', combustible: 'high' };
    };

    for (let y = 0; y < height; y++) {
      const row: Tile[] = [];
      for (let x = 0; x < width; x++) {
        const meta = classify(x, y);
        const isOutside = !isEnclosedRoom(meta.roomType);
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
          neighborRisk: x === 10 && (y <= 2 || y >= 6),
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

    // Frente Norte de Incêndio em Vegetação avançando para a Casa Rural
    grid[1][4].fire = 2;
    grid[1][4].smoke = 2;
    grid[1][5].fire = 3;
    grid[1][5].smoke = 2;
    grid[1][6].fire = 2;
    grid[1][6].smoke = 2;
    grid[2][7].fire = 1;
    grid[2][7].smoke = 1;

    // Frente Sul de Fogo Rasteiro ameaçando o Galpão Agrícola
    grid[7][3].fire = 2;
    grid[7][3].smoke = 2;
    grid[7][4].fire = 1;
    grid[7][4].smoke = 1;

    // Fumaça leve entrando na Casa Rural e no Galpão
    grid[3][8].smoke = 2;
    grid[4][8].smoke = 1;
    grid[4][9].smoke = 1;
    grid[6][7].smoke = 1;
    grid[7][8].smoke = 1;

    // Quadro elétrico rural na Casa + Galões de diesel no Galpão + Tronco caído
    grid[5][7].electricalPanel = true;
    grid[5][7].prop = 'electrical_box';
    grid[5][7].hiddenSurprise =
      'Quadro rural da bomba d’água e casa em sobrecarga — desligue com Isolar se o calor atingir a parede.';

    grid[7][9].hazardFuel = true;
    grid[7][9].prop = 'barrel';
    grid[7][9].hiddenSurprise =
      'Galões de diesel agrícola armazenados ao lado do feno no galpão! Isole ou proteja a entrada do galpão!';

    grid[2][5].rubble = true; // Tronco/galhada carbonizada bloqueando trilha direta

    // Composições visuais rurais (vegetação decorativa, casa, galpão, trator, feno, animais!)
    grid[4][0].prop = 'truck';
    // Vegetação seca / arbustos rasteiros (decorativos, nunca bloqueiam!)
    const brushCoords: Array<[number, number, number]> = [
      [2, 1, 0.9], [3, 1, 1.0], [8, 1, 0.95], [9, 1, 1.05], [10, 1, 0.9],
      [2, 2, 0.85], [3, 2, 0.95], [8, 2, 0.9], [10, 2, 0.95],
      [2, 3, 0.85], [5, 3, 0.9], [2, 6, 0.95], [5, 7, 0.9],
    ];
    for (const [bx, by, sc] of brushCoords) {
      grid[by][bx].decorProps = [
        { kind: 'bush_cluster', offsetX: 0.14, offsetZ: -0.14, scale: sc, variant: (bx + by) % 2 },
      ];
    }

    // Cercado visual e vaca decorativa na lateral calma do pasto (x=3, y=4)
    grid[4][3].decorProps = [
      { kind: 'cow', offsetX: -0.05, offsetZ: 0.05, rotY: 0.65, scale: 0.88 },
    ];
    grid[5][3].decorProps = [
      { kind: 'rural_fence', offsetX: 0, offsetZ: 0.34, rotY: 0 },
    ];

    // Casa Rural: fogão, mesa, cama, armário
    grid[3][10].prop = 'stove';
    grid[3][8].decorProps = [
      { kind: 'table', offsetX: 0, offsetZ: -0.08, scale: 0.88 },
      { kind: 'chair', offsetX: -0.32, offsetZ: -0.08, rotY: Math.PI / 2, scale: 0.8 },
    ];
    grid[4][10].prop = 'bed_double';
    grid[5][9].decorProps = [
      { kind: 'wardrobe', offsetX: 0.18, offsetZ: 0.2, rotY: Math.PI },
    ];

    // Galpão Agrícola: trator, fardos de feno, sacos e caixas
    grid[6][8].decorProps = [
      { kind: 'tractor', offsetX: 0, offsetZ: -0.04, rotY: -Math.PI / 2, scale: 0.88 },
    ];
    grid[6][10].decorProps = [
      { kind: 'hay_bales', offsetX: 0.08, offsetZ: -0.08, rotY: 0.2 },
    ];
    grid[7][6].decorProps = [
      { kind: 'hay_bales', offsetX: -0.12, offsetZ: 0.16, rotY: -0.35, scale: 0.88 },
    ];
    grid[6][9].decorProps = [
      { kind: 'crate_stack', offsetX: 0.12, offsetZ: -0.22, scale: 0.85 },
    ];

    // Reservatório visual rural ao lado do hidrante sul
    grid[8][3].decorProps = [
      { kind: 'water_cistern', offsetX: 0.1, offsetZ: 0.12, scale: 0.92 },
    ];

    return grid;
  },

  createEdges: () => {
    const tiles = MISSION_SITIO_BOA_VISTA.createTiles();
    const edges = buildScenarioWalls(tiles);

    // Casa Rural: portas e janelas
    addEdge(edges, { x: 6, y: 4 }, { x: 7, y: 4 }, { kind: 'door', wallDamage: 0, isExterior: true, doorState: 'open' });
    addEdge(edges, { x: 9, y: 2 }, { x: 9, y: 3 }, { kind: 'door', wallDamage: 0, isExterior: true, doorState: 'closed' });
    addEdge(edges, { x: 8, y: 5 }, { x: 8, y: 6 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'closed' }); // Passagem casa <-> galpão
    addEdge(edges, { x: 7, y: 2 }, { x: 7, y: 3 }, { kind: 'window', wallDamage: 0, isExterior: true, windowState: 'closed' });
    addEdge(edges, { x: 10, y: 4 }, { x: 11, y: 4 }, { kind: 'window', wallDamage: 0, isExterior: true, windowState: 'closed' });

    // Galpão Agrícola: porteira larga aberta + porta lateral trancada + janela
    addEdge(edges, { x: 5, y: 6 }, { x: 6, y: 6 }, { kind: 'door', wallDamage: 0, isExterior: true, doorState: 'open' });
    addEdge(edges, { x: 7, y: 7 }, { x: 7, y: 8 }, { kind: 'door', wallDamage: 0, isExterior: true, doorState: 'locked' });
    addEdge(edges, { x: 10, y: 6 }, { x: 11, y: 6 }, { kind: 'window', wallDamage: 0, isExterior: true, windowState: 'closed' });

    return edges;
  },

  createFirefighters: createDefaultSquad,

  createPois: () => [
    {
      id: 'poi_rural_1',
      kind: 'victim',
      name: 'Sr. Sebastião (Caseiro)',
      description: 'Morador no interior da casa rural tentando conter a entrada de fumaça pelas janelas.',
      pos: { x: 9, y: 4 },
      revealed: false,
      thermalIdentified: false,
      health: 90,
      stabilized: false,
      carriedBy: null,
      rescued: false,
      lost: false,
      victimProfile: {
        bodyType: 'adult_male',
        pose: 'seated_wall',
        shirtColor: '#B45309',
        pantsColor: '#1E3A5F',
        hairColor: '#94A3B8',
        skinColor: '#D49E72',
        hairStyle: 'cap',
        conscious: true,
      },
    },
    {
      id: 'poi_rural_2',
      kind: 'victim',
      name: 'Dona Lúcia (Moradora)',
      description: 'Torceu o tornozelo no galpão agrícola tentando afastar equipamentos do calor.',
      pos: { x: 8, y: 7 },
      revealed: false,
      thermalIdentified: false,
      health: 86,
      stabilized: false,
      carriedBy: null,
      rescued: false,
      lost: false,
      victimProfile: {
        bodyType: 'adult_female',
        pose: 'lying_side',
        shirtColor: '#047857',
        pantsColor: '#334155',
        hairColor: '#57534E',
        skinColor: '#DFB28C',
        hairStyle: 'bun',
        conscious: true,
      },
    },
    {
      id: 'poi_rural_false',
      kind: 'false_alarm',
      name: 'Cercado do Pasto',
      description: 'Movimentação de animais no cercado — nenhum morador em perigo neste ponto.',
      pos: { x: 4, y: 4 },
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
 * OCORRÊNCIA 07: SOBRADO AURORA (Residência de 2 Pavimentos — Escada Interna + Acesso por Escada ABT)
 */
export const MISSION_SOBRADO_AURORA: MissionBlueprint = {
  config: {
    id: 'sobrado_aurora',
    occurrenceCode: 'OC-07',
    title: 'Sobrado Aurora (2 Pavimentos)',
    subtitle: 'Residência de 2 Andares · Escada Interna e Acesso por Escada ABT',
    scenarioType: 'sobrado',
    difficulty: 'Alta',
    briefing:
      'Incêndio estrutural em sobrado urbano de dois pavimentos. As chamas iniciaram na cozinha do 1º andar e a fumaça subiu rapidamente pelo vão da escada interna até o 2º pavimento, isolando moradores nos quartos superiores. Utilize a escada interna e a escada prolongável da ABT na sacada do 2º andar para ataque coordenado e resgate vertical.',
    uncertaintyHint:
      'Despacho inicial: moradores relataram fumaça intensa no 2º pavimento; condições da escada interna e posição exata das vítimas superiores exigem reconhecimento.',
    knownRisks: [
      'Fogo ativo no 1º e no 2º pavimento simultaneamente',
      'Fumaça densa subindo pelo vão da escada interna',
      'Vítimas isoladas na suíte e escritório do 2º andar',
      'Quadro elétrico no térreo e registro de gás na cozinha',
    ],
    hasNeighborExposure: true,
    hasSecondFloor: true,
    secondFloorBounds: { minX: 6, maxX: 10, minY: 1, maxY: 7 },
    staircaseTiles: [{ x: 5, y: 4 }, { x: 6, y: 4 }],
    ladderAccessPos: { x: 6, y: 1 },
    width: 12,
    height: 9,
    maxStructuralIntegrity: 26,
    seed: 20261707,
    rooms: [
      { id: 'safe_zone', name: 'Rua / Zona Segura ABT', shortName: 'ZONA SEGURA', type: 'safe_zone', labelPos: { x: 0, y: 2 }, floor: 1 },
      { id: 'exterior', name: 'Calçada e Recuo Lateral', shortName: 'EXTERIOR', type: 'exterior', labelPos: { x: 4, y: 0 }, floor: 1 },
      { id: 'hall_1f', name: 'Hall e Sala (1º Andar)', shortName: 'SALA 1º', type: 'living_room', labelPos: { x: 3, y: 3 }, floor: 1 },
      { id: 'kitchen_1f', name: 'Cozinha e Serviço (1º Andar)', shortName: 'COZINHA 1º', type: 'kitchen', labelPos: { x: 3, y: 6 }, floor: 1 },
      { id: 'stair_base', name: 'Escada Interna (Base 1º)', shortName: 'ESCADA 1º', type: 'hallway', labelPos: { x: 5, y: 4 }, floor: 1 },
      { id: 'landing_2f', name: 'Patamar e Sacada (2º Andar)', shortName: 'PATAMAR 2º', type: 'hallway', labelPos: { x: 6, y: 3 }, floor: 2 },
      { id: 'suite_2f', name: 'Suíte Principal (2º Andar)', shortName: 'SUÍTE 2º', type: 'bedroom', labelPos: { x: 8, y: 2 }, floor: 2 },
      { id: 'office_2f', name: 'Quarto / Escritório (2º Andar)', shortName: 'QUARTO 2º', type: 'office', labelPos: { x: 8, y: 6 }, floor: 2 },
    ] as RoomDefinition[],
    safeZoneTiles: STANDARD_SAFE_ZONE,
    resupplyTiles: STANDARD_RESUPPLY,
    truckInitialPos: { x: 0, y: 4 },
    truckWaterCapacityLiters: 1500,
    hydrants: [
      { id: 'hyd_sob_1', name: 'Hidrante da Esquina Norte', pos: { x: 1, y: 1 }, flowRateLpm: 620 },
      { id: 'hyd_sob_2', name: 'Hidrante da Alameda Sul', pos: { x: 1, y: 8 }, flowRateLpm: 580 },
    ],
  },

  createTiles: () => {
    const width = 12;
    const height = 9;
    const grid: Tile[][] = [];

    const classify = (
      x: number,
      y: number,
    ): { roomId: string; roomType: RoomType; combustible: CombustibleType; floor: 1 | 2 } => {
      if (x <= 1 && y >= 2 && y <= 7) {
        return { roomId: 'safe_zone', roomType: 'safe_zone', combustible: 'none', floor: 1 };
      }
      if (x < 2 || x > 10 || y < 1 || y > 7) {
        return { roomId: 'exterior', roomType: 'exterior', combustible: 'none', floor: 1 };
      }
      // 1º Pavimento (x = 2..5, y = 1..7)
      if (x <= 5) {
        if (x === 5 && y >= 3 && y <= 5) {
          return { roomId: 'stair_base', roomType: 'hallway', combustible: 'medium', floor: 1 };
        }
        if (y >= 5) {
          return { roomId: 'kitchen_1f', roomType: 'kitchen', combustible: 'high', floor: 1 };
        }
        return { roomId: 'hall_1f', roomType: 'living_room', combustible: 'medium', floor: 1 };
      }
      // 2º Pavimento elevado (x = 6..10, y = 1..7)
      if (x === 6) {
        return { roomId: 'landing_2f', roomType: 'hallway', combustible: 'medium', floor: 2 };
      }
      if (y <= 3) {
        return { roomId: 'suite_2f', roomType: 'bedroom', combustible: 'high', floor: 2 };
      }
      return { roomId: 'office_2f', roomType: 'office', combustible: 'medium', floor: 2 };
    };

    for (let y = 0; y < height; y++) {
      const row: Tile[] = [];
      for (let x = 0; x < width; x++) {
        const meta = classify(x, y);
        const isOutside = !isEnclosedRoom(meta.roomType);
        const isStaircase = (x === 5 && y === 4) || (x === 6 && y === 4);
        const isLadderAccess = x === 6 && y === 1;
        row.push({
          x,
          y,
          roomId: meta.roomId,
          roomType: meta.roomType,
          floor: meta.floor,
          isStaircase,
          isLadderAccess,
          combustible: meta.combustible,
          fire: 0,
          ember: false,
          smoke: 0,
          gas: 0,
          neighborRisk: x === 10 && y >= 2 && y <= 6,
          structuralDamage: 0,
          rubble: false,
          hazardFuel: false,
          explored: isOutside || isLadderAccess,
          visible: isOutside || isLadderAccess,
          thermalRevealed: false,
        });
      }
      grid.push(row);
    }

    // 1º Pavimento: foco inicial intenso na cozinha e calor subindo para a escada
    grid[6][3].fire = 2;
    grid[6][3].smoke = 2;
    grid[6][4].fire = 1;
    grid[6][4].smoke = 2;
    grid[5][4].smoke = 2;
    grid[4][5].smoke = 2; // Vão da escada interna

    // 2º Pavimento: fumaça pesada no patamar e foco propagado na suíte e escritório
    grid[4][6].smoke = 3;
    grid[3][6].smoke = 2;
    grid[2][8].fire = 2;
    grid[2][8].smoke = 3;
    grid[3][8].fire = 1;
    grid[3][8].smoke = 2;
    grid[5][8].fire = 1;
    grid[5][8].smoke = 2;
    grid[6][9].smoke = 2;

    // Painel elétrico (1º andar) e registro de gás (cozinha 1º andar)
    grid[2][2].electricalPanel = true;
    grid[2][2].electricalShutoff = false;
    grid[6][2].gasValve = true;
    grid[6][2].gasValveClosed = false;
    grid[6][3].gas = 1;

    // Mobiliário contextualizado nos dois pavimentos
    grid[2][3].decorProps = [{ kind: 'sofa', rotY: Math.PI / 2, offsetX: -0.05, offsetZ: 0.05 }];
    grid[3][4].decorProps = [{ kind: 'table', offsetX: 0, offsetZ: 0 }];
    grid[7][3].decorProps = [{ kind: 'stove', rotY: Math.PI, offsetX: 0, offsetZ: 0.12 }];
    grid[7][4].decorProps = [{ kind: 'fridge', rotY: Math.PI, offsetX: 0.14, offsetZ: 0.1 }];
    grid[1][9].decorProps = [{ kind: 'nightstand', rotY: Math.PI / 2, offsetX: 0.04, offsetZ: 0 }];
    grid[2][10].decorProps = [{ kind: 'wardrobe', rotY: -Math.PI / 2, offsetX: 0.16, offsetZ: 0 }];
    grid[5][10].decorProps = [{ kind: 'desk', rotY: -Math.PI / 2, offsetX: 0.1, offsetZ: 0 }];
    grid[7][8].decorProps = [{ kind: 'bookshelf', rotY: Math.PI, offsetX: 0, offsetZ: 0.16 }];

    return grid;
  },

  createEdges: () => {
    const tiles = MISSION_SOBRADO_AURORA.createTiles();
    const edges = buildScenarioWalls(tiles);

    // 1º Pavimento: entrada principal, janela frontal e ligações internas
    addEdge(edges, { x: 1, y: 3 }, { x: 2, y: 3 }, { kind: 'door', wallDamage: 0, isExterior: true, doorState: 'closed' });
    addEdge(edges, { x: 1, y: 6 }, { x: 2, y: 6 }, { kind: 'window', wallDamage: 0, isExterior: true, windowState: 'closed' });
    addEdge(edges, { x: 3, y: 4 }, { x: 3, y: 5 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'open' });
    addEdge(edges, { x: 4, y: 3 }, { x: 5, y: 3 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'open' });
    addEdge(edges, { x: 4, y: 5 }, { x: 5, y: 5 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'open' });

    // Transição entre 1º e 2º pavimentos: vão da escada interna aberto (5,4 <-> 6,4)
    addEdge(edges, { x: 5, y: 4 }, { x: 6, y: 4 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'open' });

    // Acesso pela Escada Prolongável da ABT na sacada do 2º pavimento (6,0 <-> 6,1 e 5,1 <-> 6,1)
    addEdge(edges, { x: 6, y: 0 }, { x: 6, y: 1 }, { kind: 'window', wallDamage: 0, isExterior: true, windowState: 'open' });
    addEdge(edges, { x: 5, y: 1 }, { x: 6, y: 1 }, { kind: 'door', wallDamage: 0, isExterior: true, doorState: 'open' });

    // 2º Pavimento: portas para suíte e quarto/escritório + janelas externas de ventilação
    addEdge(edges, { x: 6, y: 2 }, { x: 7, y: 2 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'closed' });
    addEdge(edges, { x: 6, y: 5 }, { x: 7, y: 5 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'locked' });
    addEdge(edges, { x: 8, y: 3 }, { x: 8, y: 4 }, { kind: 'door', wallDamage: 0, isExterior: false, doorState: 'closed' });
    addEdge(edges, { x: 8, y: 0 }, { x: 8, y: 1 }, { kind: 'window', wallDamage: 0, isExterior: true, windowState: 'closed' });
    addEdge(edges, { x: 9, y: 7 }, { x: 9, y: 8 }, { kind: 'window', wallDamage: 0, isExterior: true, windowState: 'closed' });

    return edges;
  },

  createFirefighters: createDefaultSquad,

  createPois: () => [
    {
      id: 'poi_sob_1',
      kind: 'victim',
      name: 'Sr. Henrique (Morador · 2º Andar)',
      description: 'Isolado na suíte do 2º pavimento pela fumaça vinda do vão da escada interna.',
      pos: { x: 9, y: 2 },
      revealed: false,
      thermalIdentified: false,
      health: 86,
      stabilized: false,
      carriedBy: null,
      rescued: false,
      lost: false,
      victimProfile: {
        bodyType: 'adult_male',
        pose: 'seated_wall',
        shirtColor: '#2563EB',
        pantsColor: '#1E293B',
        hairColor: '#94A3B8',
        skinColor: '#DFB18B',
        hairStyle: 'short',
        conscious: true,
      },
    },
    {
      id: 'poi_sob_2',
      kind: 'victim',
      name: 'Beatriz (Estudante · 2º Andar)',
      description: 'Desorientada atrás da porta trancada do escritório superior com inalação moderada de fumaça.',
      pos: { x: 9, y: 6 },
      revealed: false,
      thermalIdentified: false,
      health: 84,
      stabilized: false,
      carriedBy: null,
      rescued: false,
      lost: false,
      victimProfile: {
        bodyType: 'adult_female',
        pose: 'lying_side',
        shirtColor: '#9333EA',
        pantsColor: '#334155',
        hairColor: '#271711',
        skinColor: '#C98E66',
        hairStyle: 'bun',
        conscious: false,
      },
    },
    {
      id: 'poi_sob_3',
      kind: 'false_alarm',
      name: 'Sinal Acústico (1º Andar)',
      description: 'Alarme doméstico disparado na sala do térreo — nenhum morador preso neste ponto.',
      pos: { x: 3, y: 2 },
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

export const EXPANDED_MISSIONS: MissionBlueprint[] = [
  MISSION_CONDOMINIO_ACACIAS,
  MISSION_POSTO_HORIZONTE,
  MISSION_SITIO_BOA_VISTA,
  MISSION_SOBRADO_AURORA,
];
