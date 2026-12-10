import { FIREFIGHTER_CLASS_LIST } from './classes';
import { WATER_CONFIG } from './water';

export type TrainingIconKey =
  | 'users'
  | 'move'
  | 'classes'
  | 'extinguisher'
  | 'water'
  | 'hazard'
  | 'rescue'
  | 'aph'
  | 'scba'
  | 'finish'
  | 'campaign';

export interface TrainingDemoStep {
  label: string;
  keyHint?: string;
  cost?: string;
  outcome: string;
}

export interface TrainingModule {
  id: string;
  order: number;
  title: string;
  shortTitle: string;
  icon: TrainingIconKey;
  summary: string;
  howToUse: TrainingDemoStep[];
  visualLegend: Array<{
    badge: string;
    tone: 'sky' | 'amber' | 'emerald' | 'red' | 'orange' | 'cyan' | 'violet' | 'slate';
    meaning: string;
  }>;
  limitations: string[];
  relatedTutorialStepIds: string[];
}

export const TRAINING_MODULES: TrainingModule[] = [
  {
    id: 'interface_selecao',
    order: 1,
    title: 'Interface e Seleção de Bombeiros',
    shortTitle: 'Interface e Seleção',
    icon: 'users',
    summary:
      'Você comanda cada integrante da guarnição individualmente. O mapa tático 3D ocupa o centro da tela, enquanto a barra superior resume a ocorrência e o painel inferior adapta-se ao bombeiro selecionado.',
    howToUse: [
      {
        label: 'Selecionar integrante',
        keyHint: '1–5',
        cost: '0 PA',
        outcome: 'Clique no cartão do bombeiro ou diretamente no personagem no mapa (em modo Mover) para assumir o comando.',
      },
      {
        label: 'Alternar agrupamento Alfa / Bravo',
        cost: '0 PA',
        outcome: 'Organize a guarnição em duas frentes coordenadas (ex.: Alfa no combate e Bravo na busca/APH).',
      },
      {
        label: 'Inspecionar local ou objeto',
        keyHint: 'Botão Dir.',
        cost: '0 PA',
        outcome: 'Clique com o botão direito em qualquer célula (ou clique direto em vítima revelada) para abrir o painel contextual.',
      },
      {
        label: 'Controlar câmera 3D / Vista Superior',
        keyHint: 'V',
        cost: '0 PA',
        outcome: 'Arraste com o botão direito para girar, use o scroll para zoom ou pressione V para alternar entre 3D e planta superior.',
      },
    ],
    visualLegend: [
      { badge: 'Pronto', tone: 'sky', meaning: 'Bombeiro com todos os PA disponíveis no turno.' },
      { badge: 'Em ação', tone: 'amber', meaning: 'Já executou ações, mas ainda possui PA restantes.' },
      { badge: 'Agiu', tone: 'slate', meaning: 'Todos os PA gastos neste turno (aguardando encerramento).' },
      { badge: 'Incap.', tone: 'red', meaning: 'Bombeiro incapacitado — precisa de APH [F] de um aliado.' },
    ],
    limitations: [
      'A partir do Turno 02 é possível acionar 1 vez o botão Reforço na barra superior para despachar o 5º bombeiro na Zona Segura.',
      'Um bombeiro incapacitado não pode ser movido nem executar ações até ser reanimado por um colega.',
    ],
    relatedTutorialStepIds: ['select_firefighter'],
  },
  {
    id: 'movimentacao_pa',
    order: 2,
    title: 'Movimentação e Pontos de Ação',
    shortTitle: 'Movimentação e PA',
    icon: 'move',
    summary:
      'Cada bombeiro começa com 4 Pontos de Ação (PA) por turno (ou 5 PA com a habilidade Condicionamento Elite). Você pode alternar livremente entre integrantes durante o mesmo turno.',
    howToUse: [
      {
        label: 'Deslocamento padrão',
        keyHint: 'Q',
        cost: '1 PA / cél.',
        outcome: 'Clique em qualquer célula destacada em azul; o motor calcula o menor caminho e desconta o custo exato.',
      },
      {
        label: 'Abrir ou fechar portas/janelas',
        keyHint: 'D',
        cost: '1 PA',
        outcome: 'Portas fechadas retardam o avanço de chamas e fumaça entre cômodos.',
      },
      {
        label: 'Arrombar acessos e remover escombros',
        keyHint: 'B',
        cost: '1–2 PA',
        outcome: '1 PA com Salvamento Técnico, Machado ou Halligan; 2 PA sem ferramenta adequada.',
      },
      {
        label: 'Apoio tático entre colegas',
        keyHint: 'G',
        cost: '1 PA',
        outcome: 'Concede +1 PA a um aliado a até 3 células (limitado a 1 uso por turno por bombeiro).',
      },
    ],
    visualLegend: [
      { badge: 'Azul', tone: 'sky', meaning: 'Células alcançáveis no modo Mover [Q] com os PA atuais.' },
      { badge: '2 PA/cél.', tone: 'amber', meaning: 'Transporte físico de vítima sem preparo APH ou especialidade.' },
      { badge: '1 PA/cél.', tone: 'emerald', meaning: 'Condução a pé de vítima cooperativa ou transporte preparado/APH.' },
    ],
    limitations: [
      'Não é possível atravessar chamas intensas (Nv.3), portas trancadas ou escombros sem intervenção prévia.',
      'Não é permitido escalar janelas carregando ou conduzindo uma vítima.',
      'Exaustão severa, ferimentos ou exposição reduzem a capacidade máxima de PA no turno seguinte.',
    ],
    relatedTutorialStepIds: ['move_and_ap'],
  },
  {
    id: 'classes_especializacoes',
    order: 3,
    title: 'Classes Operacionais e Especializações',
    shortTitle: 'Classes e Funções',
    icon: 'classes',
    summary:
      'O simulador oferece 5 classes operacionais reais, cada uma com kit específico, passiva tática e árvore própria de 3 níveis de evolução no Quartel.',
    howToUse: FIREFIGHTER_CLASS_LIST.map((cls) => ({
      label: cls.name,
      cost: cls.loadoutLabel,
      outcome: cls.bonuses[0],
    })),
    visualLegend: [
      { badge: 'Combatente', tone: 'sky', meaning: 'Supressão pesada com mangueira, rescaldo e contenção.' },
      { badge: 'Busca/Salv.', tone: 'amber', meaning: 'Visão estendida e Câmera Térmica sob fumaça.' },
      { badge: 'Salv. Técnico', tone: 'orange', meaning: 'Arrombamento, desencarceramento e escoramento por 1 PA.' },
      { badge: 'APH', tone: 'emerald', meaning: 'Triagem imediata, estabilização avançada e extração em 1 PA.' },
      { badge: 'Prod. Perig.', tone: 'violet', meaning: 'Imunidade elétrica, detector multigás e isolamento químico.' },
    ],
    limitations: [
      'A troca de classe ocorre na Estação 01 (Quartel) usando o treino do dia, preservando XP e habilidades já desbloqueadas.',
      'Equipamentos principais podem ser transferidos em campo entre bombeiros adjacentes usando Trocar [X] (1 PA).',
    ],
    relatedTutorialStepIds: ['select_firefighter'],
  },
  {
    id: 'equipamentos_combate',
    order: 4,
    title: 'Equipamentos de Combate',
    shortTitle: 'Equipamentos',
    icon: 'extinguisher',
    summary:
      'Cada equipamento responde a uma situação específica. Combinar extintores, mangueira, contenção úmida e ferramentas evita desperdício de água e PA.',
    howToUse: [
      {
        label: 'Extintor Portátil',
        keyHint: 'E',
        cost: '1 PA',
        outcome: 'Ataca foco na célula atual ou adjacente, funcionando mesmo com 0 L na ABT e sem linha de mangueira.',
      },
      {
        label: 'Mangueira de Combate',
        keyHint: 'W',
        cost: '1 PA',
        outcome: 'Alcance de 2 células em linha livre (3 com Controle de Jato) e alta redução de intensidade das chamas.',
      },
      {
        label: 'Linha de Contenção Úmida / Aceiro',
        keyHint: 'Z',
        cost: '1 PA',
        outcome: 'Umedece uma célula ou passagem impedindo o avanço do fogo (essencial contra incêndio rural e vizinhos).',
      },
      {
        label: 'Reabastecimento na ABT',
        keyHint: 'U',
        cost: '1 PA',
        outcome: 'Na Zona Segura/ABT, recarrega cargas de extintor, câmera térmica, ar do EPR e alivia calor corporal.',
      },
    ],
    visualLegend: [
      { badge: 'Extintor', tone: 'cyan', meaning: 'Independente de água; cargas finitas recarregáveis na ABT.' },
      { badge: 'Mangueira', tone: 'sky', meaning: 'Requer linha conectada [H] e vazão disponível.' },
      { badge: 'Térmica', tone: 'amber', meaning: 'Revela sinais de vida e focos ocultos através da fumaça.' },
    ],
    limitations: [
      'Disparar água em piso energizado provoca choque elétrico no operador (exceto Produtos Perigosos ou habilidade Leitura de Risco).',
      'Focos de Nv.3 apagados sem rescaldo podem deixar brasas com risco de reignição nos turnos seguintes.',
    ],
    relatedTutorialStepIds: ['use_extinguisher'],
  },
  {
    id: 'mangueiras_hidrantes',
    order: 5,
    title: 'Mangueiras, Hidrantes e Abastecimento',
    shortTitle: 'Água e Hidrantes',
    icon: 'water',
    summary:
      'A mangueira existe fisicamente no cenário, respeita paredes, portas e obstáculos, e depende de uma fonte de água ativa — a Viatura ABT-04 ou um hidrante/reservatório conectado.',
    howToUse: [
      {
        label: 'Posicionar a Viatura ABT-04',
        keyHint: 'K',
        cost: '0 PA',
        outcome: 'Reposicione a viatura na faixa viária esquerda para encurtar o trajeto da mangueira até a entrada.',
      },
      {
        label: 'Estender linha da ABT ou Hidrante',
        keyHint: 'H',
        cost: '1 PA',
        outcome: `Acopla a mangueira (comprimento máximo de ${WATER_CONFIG.hoseMaxLengthCells} células). Ela acompanha o bombeiro ao se mover.`,
      },
      {
        label: 'Conectar Hidrante / Reservatório',
        keyHint: 'H',
        cost: '1 PA',
        outcome: 'Aproxime-se do hidrante e conecte para obter água contínua (com limite de vazão por turno) sem drenar a ABT.',
      },
      {
        label: 'Abastecer ABT (Linha Adutora)',
        cost: '1 PA',
        outcome: 'Com um hidrante conectado, acione Abast. ABT para recarregar o tanque da viatura (+600 L imediatos + fluxo contínuo).',
      },
    ],
    visualLegend: [
      { badge: `${WATER_CONFIG.truckInitialWaterLiters} L`, tone: 'sky', meaning: 'Capacidade inicial da ABT-04.' },
      { badge: `-${WATER_CONFIG.hoseAttackWaterLiters} L`, tone: 'amber', meaning: 'Consumo por disparo de mangueira.' },
      { badge: `Máx. ${WATER_CONFIG.hoseMaxLengthCells} cél.`, tone: 'cyan', meaning: 'Comprimento máximo de cada linha física.' },
    ],
    limitations: [
      'Fechar uma porta atravessada pela mangueira ou exceder 8 células interrompe ou desconecta a linha.',
      'Quando o reservatório da ABT chega a 0 L, linhas ligadas à viatura ficam bloqueadas até reabastecimento ou conexão em hidrante.',
      'Você pode clicar em Soltar Linha (0 PA) a qualquer momento para avançar livremente sem arrastar a mangueira.',
    ],
    relatedTutorialStepIds: ['use_hose_line', 'connect_hydrant'],
  },
  {
    id: 'riscos_ambientais',
    order: 6,
    title: 'Reconhecimento e Identificação de Riscos',
    shortTitle: 'Riscos Ambientais',
    icon: 'hazard',
    summary:
      'Cada uma das 6 ocorrências apresenta riscos próprios: eletricidade energizada, vazamento de gás, combustível líquido, tambores químicos, fumaça densa e propagação para imóveis vizinhos.',
    howToUse: [
      {
        label: 'Isolar risco ambiental',
        keyHint: 'J',
        cost: '1 PA',
        outcome: 'Desliga quadros elétricos (desenergiza o piso), fecha registros de gás/combustível e neutraliza tanques inflamáveis.',
      },
      {
        label: 'Proteger perímetro crítico',
        keyHint: 'Z',
        cost: '1 PA',
        outcome: 'Cria barreira úmida ou aceiro para impedir que chamas atinjam vizinhos ou tanques.',
      },
      {
        label: 'Controlar ventilação com portas',
        keyHint: 'D',
        cost: '1 PA',
        outcome: 'Abrir portas ventila fumaça acumulada, mas também pode alimentar o avanço das chamas.',
      },
    ],
    visualLegend: [
      { badge: 'Elétrico', tone: 'amber', meaning: 'Quadro ativo energiza o piso — desligue com Isolar [J] antes de usar água.' },
      { badge: 'Gás / Comb.', tone: 'emerald', meaning: 'Risco de explosão ou ignição súbita ao contato com fogo.' },
      { badge: 'Inflamável', tone: 'red', meaning: 'Tambores ou cilindros que podem detonar se cercados por chamas.' },
    ],
    limitations: [
      'A ação Isolar tem alcance de 1 célula (ou 2 células com Produtos Perigosos + Isolamento Técnico).',
      'Ignorar a divisa de imóvel vizinho em cenários comerciais ou residenciais gera penalidade operacional.',
    ],
    relatedTutorialStepIds: ['isolate_hazard'],
  },
  {
    id: 'busca_salvamento',
    order: 7,
    title: 'Busca e Salvamento de Vítimas',
    shortTitle: 'Busca e Salvamento',
    icon: 'rescue',
    summary:
      'Vítimas possuem comportamento próprio e reagem ao ambiente. Localizá-las, compreender seu estado e escolher o método correto de retirada é central para salvar vidas.',
    howToUse: [
      {
        label: 'Investigar ponto suspeito (?)',
        keyHint: 'I',
        cost: '1 PA',
        outcome: 'Confirma se há uma vítima ou alarme falso e revela comportamento e condição aparente.',
      },
      {
        label: 'Desencarcerar vítima presa',
        keyHint: 'B',
        cost: '1–2 PA',
        outcome: 'Liberta vítimas presas em escombros antes de iniciar condução ou transporte.',
      },
      {
        label: 'Conduzir a pé ou Carregar',
        keyHint: 'C',
        cost: '1 PA',
        outcome: 'Vítimas cooperativas/feridas acompanham o bombeiro a pé (1 PA/cél.); vítimas incapacitadas exigem transporte físico.',
      },
      {
        label: 'Entregar na Zona Segura / Triagem APH',
        keyHint: 'Q',
        cost: 'Movimento',
        outcome: 'Ao alcançar a faixa segura próxima à ABT, a vítima é resgatada e encaminhada para atendimento médico.',
      },
    ],
    visualLegend: [
      { badge: 'Em pânico', tone: 'red', meaning: 'Pode se deslocar sozinha em direção insegura — acalme com APH [F].' },
      { badge: 'Desorientada', tone: 'amber', meaning: 'Vagueia sem encontrar a saída até ser orientada.' },
      { badge: 'Cooperativa', tone: 'emerald', meaning: 'Acompanha o bombeiro a pé sem lentidão de carga.' },
      { badge: 'Presa', tone: 'orange', meaning: 'Bloqueada por escombros — exige Arrombar [B] primeiro.' },
    ],
    limitations: [
      'Abandonar uma vítima em área com fogo, fumaça densa ou gás ativa penalidade de abandono e agrava rapidamente seu quadro.',
      'Carregar uma vítima por turnos prolongados gera cansaço físico e pode reduzir os PA do bombeiro.',
    ],
    relatedTutorialStepIds: ['locate_victim', 'rescue_evacuate'],
  },
  {
    id: 'aph_triagem',
    order: 8,
    title: 'APH e Triagem Pré-Hospitalar',
    shortTitle: 'APH e Triagem',
    icon: 'aph',
    summary:
      'O estado das vítimas é apresentado de forma qualitativa e realista (Estável, Atenção, Grave, Crítico), sem números clínicos artificiais. A triagem orienta quem precisa de socorro imediato.',
    howToUse: [
      {
        label: 'Avaliar e Triar vítima',
        keyHint: 'F',
        cost: '1 PA',
        outcome: 'Classifica prioridade (Vermelha/Amarela/Verde), controla hemorragia, trata ferimentos e acalma vítimas em pânico.',
      },
      {
        label: 'Vantagem do Especialista APH',
        keyHint: 'F',
        cost: '1 PA',
        outcome: 'Um bombeiro APH (ou com Kit APH) estabiliza e prepara o transporte em apenas 1 etapa (reduzindo o custo de carregar para 1 PA/cél.).',
      },
      {
        label: 'Socorrer colega ferido ou caído',
        keyHint: 'F',
        cost: '1 PA',
        outcome: 'Restaura saúde de aliados feridos e reanima integrantes incapacitados em campo.',
      },
    ],
    visualLegend: [
      { badge: 'Vermelha · Imediata', tone: 'red', meaning: 'Quadro crítico ou hemorragia ativa — risco iminente.' },
      { badge: 'Amarela · Urgente', tone: 'amber', meaning: 'Quadro grave ou exposição moderada — prioridade secundária.' },
      { badge: 'Verde · Estável', tone: 'emerald', meaning: 'Estável e apta a aguardar ou caminhar sob condução.' },
    ],
    limitations: [
      'Bombeiros sem especialidade APH conseguem prestar primeiros socorros básicos, mas precisam de uma segunda etapa para preparar transporte ágil.',
      'Mesmo estabilizada, uma vítima mantida sob fumaça densa ou calor intenso voltará a piorar com o passar dos turnos.',
    ],
    relatedTutorialStepIds: ['aph_and_scba'],
  },
  {
    id: 'epr_exposicao',
    order: 9,
    title: 'EPR e Condição Operacional dos Bombeiros',
    shortTitle: 'EPR e Exposição',
    icon: 'scba',
    summary:
      'Os bombeiros também sofrem consequências reais de fumaça, calor extremo, transporte prolongado e ferimentos. Gerenciar o EPR e rotacionar a equipe mantém a guarnição operacional.',
    howToUse: [
      {
        label: 'Acompanhar reserva do EPR',
        cost: '0 PA',
        outcome: 'O botão EPR na barra do bombeiro mostra o nível legível da reserva: Cheio, Adequado, Baixo, Crítico ou Esgotado.',
      },
      {
        label: 'Ligar / Desligar EPR',
        cost: '0 PA',
        outcome: 'Mantenha o EPR ligado ao entrar em fumaça ou gás. Um alerta é emitido quando a reserva atinge nível crítico (<= 30%).',
      },
      {
        label: 'Rotacionar e Reabastecer na ABT',
        keyHint: 'U',
        cost: '1 PA',
        outcome: 'Recue o bombeiro até a Zona Segura/ABT e acione ABT Reabast. [U] para encher o cilindro e zerar a exposição.',
      },
    ],
    visualLegend: [
      { badge: 'Normal', tone: 'emerald', meaning: 'Capacidade plena de ação.' },
      { badge: 'Cansado', tone: 'amber', meaning: 'Fadiga acumulada por esforço ou transporte prolongado.' },
      { badge: 'Exposto', tone: 'orange', meaning: 'Calor ou inalação de fumaça — risco de queda de PA.' },
      { badge: 'Ferido', tone: 'red', meaning: 'Reduz capacidade máxima para 3 PA e exige tratamento no Quartel.' },
    ],
    limitations: [
      'Atuar em fumaça densa com o EPR desligado ou esgotado provoca dano direto e rápida perda operacional.',
      'Bombeiros feridos ou incapacitados na ocorrência precisaram de recuperação médica na Estação 01.',
    ],
    relatedTutorialStepIds: ['aph_and_scba'],
  },
  {
    id: 'encerramento_ocorrencias',
    order: 10,
    title: 'Encerramento de Turnos e Ocorrências',
    shortTitle: 'Turnos e Vitória',
    icon: 'finish',
    summary:
      'Ao encerrar o turno, o ambiente evolui: chamas se espalham, fumaça avança, brasas podem reignir, vítimas reagem e bombeiros consomem ar/calor.',
    howToUse: [
      {
        label: 'Encerrar Turno',
        keyHint: 'Espaço',
        cost: 'Fim de ciclo',
        outcome: 'Executa a evolução ambiental e restaura os PA da guarnição para o turno seguinte.',
      },
      {
        label: 'Condição de Vitória',
        outcome: 'Todos os focos de incêndio extintos (0 focos ativos) e todas as vítimas vivas evacuadas até a Zona Segura.',
      },
      {
        label: 'Condições de Derrota',
        outcome: 'Colapso estrutural (0% estrutura), toda a guarnição incapacitada ou perda crítica de vítimas.',
      },
    ],
    visualLegend: [
      { badge: 'Focos 0', tone: 'emerald', meaning: 'Incêndio controlado (atenção a brasas residuais).' },
      { badge: 'Estrutura', tone: 'amber', meaning: 'Chamas intensas degradam a integridade a cada turno.' },
    ],
    limitations: [
      'A interface alerta antes de encerrar o turno se ainda houver muitos PA não utilizados pela equipe.',
      'Em ocorrências com risco de vizinho ou gás, controlar os focos secundários é vital para obter nota S ou A.',
    ],
    relatedTutorialStepIds: ['end_turn', 'complete_operation'],
  },
  {
    id: 'campanha_progressao',
    order: 11,
    title: 'Campanha, Experiência e Progressão',
    shortTitle: 'Campanha e Quartel',
    icon: 'campaign',
    summary:
      'Entre as 6 ocorrências, a Estação 01 (Quartel de Comando) registra seu desempenho, consequências humanas, evolução dos bombeiros e reputação operacional.',
    howToUse: [
      {
        label: 'Evolução por XP Individual',
        outcome: 'Cada bombeiro ganha XP pelas ações que executou em campo (combate, busca, APH, isolamento e resgate).',
      },
      {
        label: 'Árvores de Habilidades (3 Níveis)',
        outcome: 'Gaste pontos de habilidade para desbloquear técnicas exclusivas da classe ou habilidades gerais.',
      },
      {
        label: 'Tratamento e Treino no Quartel',
        outcome: 'Aplique tratamento médico em bombeiros feridos/afastados e utilize o treino do dia para +50 XP ou troca de classe.',
      },
    ],
    visualLegend: [
      { badge: 'Nota S / A', tone: 'amber', meaning: 'Máximo prestígio e bônus de XP para toda a guarnição.' },
      { badge: 'Modo Rigoroso', tone: 'red', meaning: 'Opcional no Quartel: baixas tornam-se permanentes e exigem recrutamento.' },
    ],
    limitations: [
      'O progresso da campanha, recordes das ocorrências e progresso do tutorial são salvos separadamente no navegador.',
      'Rejogar uma ocorrência concluída atualiza melhor nota e pontuação sem apagar o histórico das demais missões.',
    ],
    relatedTutorialStepIds: ['campaign_report'],
  },
];
