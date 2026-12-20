export type TourPlacement = 'top' | 'bottom' | 'left' | 'right' | 'center'

export type TourStep = {
  id: string
  /** Rota em que o passo vive. Ex: '/game/home' */
  page: string
  /** Seletor CSS do elemento a destacar (ex: '[data-tour="home.chat"]' ou 'a[href="/game/mapa"]') */
  target: string
  /** Texto do passo */
  title: string
  description: string
  /** Posição preferida do balão em relação ao alvo */
  placement?: TourPlacement
  /** Padding do spotlight em px (default 6) */
  padding?: number
  /** Se o passo é um "vá para o sidebar e clique em X" */
  sidebarHint?: string
}

export const TOUR_STORAGE_KEY = 'tour:v1:done'

export const TOUR_STEPS: TourStep[] = [
  // ─── 1. HOME ─────────────────────────────────────────
  {
    id: 'home.welcome',
    page: '/game/home',
    target: '[data-tour="home.welcome"]',
    title: 'Bem-vindo ao seu painel',
    description: 'Aqui você vê tudo do seu país: governabilidade, estatísticas mundiais, briefing, chat global e suas guerras.',
    placement: 'bottom',
  },
  {
    id: 'home.stats',
    page: '/game/home',
    target: '[data-tour="home.stats"]',
    title: 'Estatísticas Mundiais',
    description: 'Dinheiro, população, países ativos e edifícios no mundo. Atualiza em tempo real.',
    placement: 'bottom',
  },
  {
    id: 'home.chat',
    page: '/game/home',
    target: '[data-tour="home.chat"]',
    title: 'Chat Global',
    description: 'Converse com todos os líderes do mundo. Envie texto, imagens, GIFs e responda mensagens.',
    placement: 'top',
  },
  {
    id: 'home.wars',
    page: '/game/home',
    target: '[data-tour="home.wars"]',
    title: 'Suas Guerras Ativas',
    description: 'Aqui você acompanha as guerras em andamento. Clique em "Ver Todas" para ir para a página de guerra.',
    placement: 'top',
  },

  // ─── 2. ONU ──────────────────────────────────────────
  {
    id: 'onu.go',
    page: '/game/home',
    target: 'a[href="/game/onu"]',
    title: 'Abra o menu e entre na ONU',
    description: 'Abra o menu (☰), clique em "Principal" e depois em "NAÇÕES UNIDAS".',
    placement: 'right',
    sidebarHint: 'NAÇÕES UNIDAS',
  },
  {
    id: 'onu.intro',
    page: '/game/onu',
    target: '[data-tour="onu.header"]',
    title: 'Assembleia Geral da ONU',
    description: 'Aqui ficam as resoluções em votação e as últimas encerradas. Todos os países podem votar.',
    placement: 'bottom',
  },
  {
    id: 'onu.council',
    page: '/game/onu',
    target: '[data-tour="onu.council"]',
    title: 'Conselho de Segurança',
    description: 'Os membros do conselho têm poder de veto em resoluções. O administrador pode gerenciar os membros.',
    placement: 'bottom',
  },
  {
    id: 'onu.propose',
    page: '/game/onu',
    target: '[data-tour="onu.propose"]',
    title: 'Propor nova resolução',
    description: 'Clique aqui para propor uma nova resolução à Assembleia Geral.',
    placement: 'bottom',
  },

  // ─── 3. MAPA ─────────────────────────────────────────
  {
    id: 'mapa.go',
    page: '/game/onu',
    target: 'a[href="/game/mapa"]',
    title: 'Abra o menu e entre no Mapa',
    description: 'Abra o menu (☰), clique em "World" e depois em "MAPA".',
    placement: 'right',
    sidebarHint: 'MAPA',
  },
  {
    id: 'mapa.filter',
    page: '/game/mapa',
    target: '[data-tour="mapa.filter"]',
    title: 'Filtro de países',
    description: 'Abra o filtro lateral para buscar países por nome, bioma, relevo, status ou relação diplomática.',
    placement: 'right',
  },
  {
    id: 'mapa.select',
    page: '/game/mapa',
    target: '[data-tour="mapa.map"]',
    title: 'Selecione uma região no mapa',
    description: 'Clique em uma região no mapa (ex.: Brasil) ou use o filtro para encontrá-la. O card inferior mostrará o país e a região.',
    placement: 'center',
  },

  // ─── 4. RANKING ──────────────────────────────────────
  {
    id: 'ranking.go',
    page: '/game/mapa',
    target: 'a[href="/game/rankings"]',
    title: 'Abra o menu e entre no Ranking',
    description: 'Abra o menu (☰), clique em "World" e depois em "RANKING".',
    placement: 'right',
    sidebarHint: 'RANKING',
  },
  {
    id: 'ranking.intro',
    page: '/game/rankings',
    target: '[data-tour="ranking.header"]',
    title: 'Ranking Global',
    description: 'Aqui você compara países em economia, população, forças armadas, edifícios, etc. Escolha uma categoria e uma métrica para ver o ranking.',
    placement: 'bottom',
  },

  // ─── 5. MERCADO ──────────────────────────────────────
  {
    id: 'mercado.go',
    page: '/game/rankings',
    target: 'a[href="/game/mercado"]',
    title: 'Abra o menu e entre no Comércio',
    description: 'Abra o menu (☰), clique em "World" e depois em "COMERCIO".',
    placement: 'right',
    sidebarHint: 'COMERCIO',
  },
  {
    id: 'mercado.orders',
    page: '/game/mercado',
    target: '[data-tour="mercado.orders"]',
    title: 'Ofertas do Mercado',
    description: 'Aqui você vê as ofertas de compra e venda de recursos e equipamentos militares.',
    placement: 'bottom',
  },
  {
    id: 'mercado.publish',
    page: '/game/mercado',
    target: '[data-tour="mercado.publish"]',
    title: 'Publicar oferta',
    description: 'Clique para publicar uma nova oferta. Você pode comprar ou vender recursos e equipamentos.',
    placement: 'bottom',
  },

  // ─── 6. PERFIL (STATE) ───────────────────────────────
  {
    id: 'state.go',
    page: '/game/mercado',
    target: 'a[href="/game/state"]',
    title: 'Abra o menu e entre no Perfil do Estado',
    description: 'Abra o menu (☰), clique em "State" e depois em "PERFIL".',
    placement: 'right',
    sidebarHint: 'PERFIL',
  },
  {
    id: 'state.intro',
    page: '/game/state',
    target: '[data-tour="state.header"]',
    title: 'Perfil do Estado',
    description: 'Aqui você vê as informações do seu país: região, dados principais, biografia, líder, e pode acessar o Parlamento.',
    placement: 'bottom',
  },
  {
    id: 'state.parliament',
    page: '/game/state',
    target: '[data-tour="state.parliament"]',
    title: 'Parlamento Nacional',
    description: 'Clique aqui para abrir o parlamento: leis, construções e eleições.',
    placement: 'bottom',
  },

  // ─── 7. POLÍTICAS ────────────────────────────────────
  {
    id: 'politicas.go',
    page: '/game/state',
    target: 'a[href="/game/politicas"]',
    title: 'Abra o menu e entre nas Políticas',
    description: 'Abra o menu (☰), clique em "State" e depois em "POLÍTICAS".',
    placement: 'right',
    sidebarHint: 'POLÍTICAS',
  },
  {
    id: 'politicas.intro',
    page: '/game/politicas',
    target: '[data-tour="politicas.header"]',
    title: 'Políticas Nacionais',
    description: 'Aqui ficam as políticas ativas da sua nação, separadas por categoria: Governo, Sociedade, Lei e Ordem, Economia e Internacional.',
    placement: 'bottom',
  },
  {
    id: 'politicas.create',
    page: '/game/politicas',
    target: '[data-tour="politicas.create"]',
    title: 'Criar a primeira política',
    description: 'Clique em "Criar Nova Política". Escolha a categoria "Governo", um título, descrição e imagem. Depois, marque "Representação" e coloque 90 (Democracia) ou -90 (Autocracia).',
    placement: 'bottom',
  },

  // ─── 8. IDEOLOGIA ────────────────────────────────────
  {
    id: 'ideologia.go',
    page: '/game/politicas',
    target: 'a[href="/game/ideologia"]',
    title: 'Abra o menu e entre na Ideologia',
    description: 'Abra o menu (☰), clique em "State" e depois em "IDEOLOGIA".',
    placement: 'right',
    sidebarHint: 'IDEOLOGIA',
  },
  {
    id: 'ideologia.intro',
    page: '/game/ideologia',
    target: '[data-tour="ideologia.header"]',
    title: 'Perfil Ideológico',
    description: 'Os 12 eixos que definem a ideologia do seu país. As políticas aprovadas deslocam esses eixos.',
    placement: 'bottom',
  },

  // ─── 9. WAR ──────────────────────────────────────────
  {
    id: 'war.go',
    page: '/game/ideologia',
    target: 'a[href="/game/war"]',
    title: 'Abra o menu e entre nas Guerras',
    description: 'Abra o menu (☰), clique em "War" e depois em "WARS".',
    placement: 'right',
    sidebarHint: 'WARS',
  },
  {
    id: 'war.intro',
    page: '/game/war',
    target: '[data-tour="war.header"]',
    title: 'Guerras',
    description: 'Aqui ficam as suas guerras e as guerras do mundo. Você pode atacar, propor paz e gerenciar aliados.',
    placement: 'bottom',
  },
  {
    id: 'war.attack',
    page: '/game/war',
    target: '[data-tour="war.card"]',
    title: 'Guerra ativa',
    description: 'Neste card você vê o dano dos dois lados, os participantes, e pode clicar em "Atacar" para enviar tropas.',
    placement: 'bottom',
  },
  {
    id: 'war.aliados',
    page: '/game/war',
    target: '[data-tour="war.aliados"]',
    title: 'Aliados',
    description: 'Clique em "Ver aliados" para ver e convidar aliados para a guerra.',
    placement: 'bottom',
  },

  // ─── 10. EXÉRCITO ────────────────────────────────────
  {
    id: 'exercito.go',
    page: '/game/war',
    target: 'a[href="/game/exercito"]',
    title: 'Abra o menu e entre no Exército',
    description: 'Abra o menu (☰), clique em "War" e depois em "EXÉRCITO".',
    placement: 'right',
    sidebarHint: 'EXÉRCITO',
  },
  {
    id: 'exercito.card',
    page: '/game/exercito',
    target: '[data-tour="exercito.card"]',
    title: 'Card de unidade',
    description: 'Aqui você produz tropas. Cada unidade precisa do edifício correspondente construído na região e pode receber upgrade de tecnologia.',
    placement: 'bottom',
  },
  {
    id: 'exercito.upgrade',
    page: '/game/exercito',
    target: '[data-tour="exercito.upgrade"]',
    title: 'Upgrade de Tecnologia',
    description: 'Aqui você melhora o nível tecnológico da unidade, aumentando o dano.',
    placement: 'bottom',
  },

  // ─── 11. FEED ────────────────────────────────────────
  {
    id: 'feed.go',
    page: '/game/exercito',
    target: 'a[href="/game/feed"]',
    title: 'Abra o menu e entre no Global Feed',
    description: 'Abra o menu (☰), clique em "Global Feed" e depois em "NEWS".',
    placement: 'right',
    sidebarHint: 'NEWS',
  },
  {
    id: 'feed.intro',
    page: '/game/feed',
    target: '[data-tour="feed.header"]',
    title: 'Global Feed',
    description: 'Aqui ficam os artigos e notícias do mundo. Todos podem ler, votar e comentar.',
    placement: 'bottom',
  },
  {
    id: 'feed.write',
    page: '/game/feed',
    target: '[data-tour="feed.write"]',
    title: 'Escrever novo artigo',
    description: 'Clique aqui para escrever um novo artigo para o mundo todo ver.',
    placement: 'bottom',
  },

  // ─── 12. ORÇAMENTO ───────────────────────────────────
  {
    id: 'orcamento.go',
    page: '/game/feed',
    target: 'a[href="/game/orcamento"]',
    title: 'Abra o menu e entre no Orçamento',
    description: 'Abra o menu (☰), clique em "Economy" e depois em "ORÇAMENTO".',
    placement: 'right',
    sidebarHint: 'ORÇAMENTO',
  },
  {
    id: 'orcamento.intro',
    page: '/game/orcamento',
    target: '[data-tour="orcamento.header"]',
    title: 'Orçamento',
    description: 'Aqui você valida receitas, despesas, consumo e produção de todos os recursos do seu país.',
    placement: 'bottom',
  },

  // ─── 13. CONTROLE ────────────────────────────────────
  {
    id: 'controle.go',
    page: '/game/orcamento',
    target: 'a[href="/game/eco"]',
    title: 'Abra o menu e entre no Controle',
    description: 'Abra o menu (☰), clique em "Economy" e depois em "CONTROLE".',
    placement: 'right',
    sidebarHint: 'CONTROLE',
  },
  {
    id: 'controle.build',
    page: '/game/eco',
    target: '[data-tour="controle.build"]',
    title: 'Construir Edifício',
    description: 'Clique aqui para construir edifícios nas suas regiões.',
    placement: 'bottom',
  },
  {
    id: 'controle.demolish',
    page: '/game/eco',
    target: '[data-tour="controle.demolish"]',
    title: 'Demolir Edifícios',
    description: 'Clique aqui para demolir edifícios sem reembolso.',
    placement: 'bottom',
  },

  // ─── 14. CONFIGURAÇÕES ───────────────────────────────
  {
    id: 'config.go',
    page: '/game/eco',
    target: 'a[href="/game/configuracoes"]',
    title: 'Abra as Configurações',
    description: 'Abra o menu (☰) e clique em Configurações no painel ou no atalho da Home.',
    placement: 'right',
    sidebarHint: 'CONFIGURAÇÕES',
  },
  {
    id: 'config.save',
    page: '/game/configuracoes',
    target: '[data-tour="config.save"]',
    title: 'Salvar alterações',
    description: 'Aqui você altera fotos, nome do líder, biografia, hino e senha. Sempre que alterar algo, clique em "Salvar Todas as Alterações".',
    placement: 'top',
  },

  // ─── FIM ─────────────────────────────────────────────
  {
    id: 'end',
    page: '/game/configuracoes',
    target: 'body',
    title: 'Tutorial concluído',
    description: 'Você já conhece o seu painel, o mapa, o mercado, a ONU, as políticas, o parlamento e a guerra. Bom jogo, líder!',
    placement: 'center',
  },
]