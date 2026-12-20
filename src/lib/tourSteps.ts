// src/lib/tourSteps.ts
//
// Cada passo destaca um elemento REAL da tela. O elemento é achado, nesta ordem, por:
//   1) target   -> atributo data-tour="..." no elemento
//   2) selector -> seletor CSS
//   3) text     -> texto visível (aceita lista: tenta um por um)
// "closest" sobe até um ancestral para destacar o bloco inteiro.
//
// "route" é a página onde o passo vive. Sem ele o passo aparece em qualquer página.
// "goTo" é o plano B de um passo de clique: se o item não for achado, aparece "Ir agora".
//
// Ordem: Principal -> World -> State -> War -> Global Feed -> Economy (segue o SideMenu).

export interface TourStep {
  id: string
  route?: string
  target?: string
  selector?: string
  text?: string | string[]
  closest?: string
  title: string
  body: string
  placement?: 'top' | 'bottom' | 'left' | 'right' | 'center'
  /** 'next' (padrão) | 'click' (clicar no destaque) | 'submit' (preencher e enviar) */
  advanceOn?: 'next' | 'click' | 'submit'
  /** Em "submit": só conta o clique no botão cujo texto contém isto. */
  submitButton?: string
  hint?: string
  goTo?: string
}

const MENU_BUTTON_SELECTOR = 'button:has(svg.lucide-menu), button[aria-label*="menu" i]'

function openMenuStep(route: string, id: string): TourStep {
  return {
    id: `open-menu-${id}`,
    route,
    selector: MENU_BUTTON_SELECTOR,
    placement: 'bottom',
    advanceOn: 'click',
    title: 'Abra o menu',
    body: 'Toque no botão destacado para abrir o menu do jogo.',
  }
}

function goToPageStep(
  route: string,
  href: string,
  label: string,
  pageName: string,
  id: string,
): TourStep {
  return {
    id: `go-${id}`,
    route,
    selector: `a[href="${href}"]`,
    placement: 'right',
    advanceOn: 'click',
    goTo: href,
    title: `Vamos para ${pageName}`,
    body: `Toque em "${label}" no menu para abrir ${pageName}.`,
  }
}

function overview(route: string, id: string, title: string, body: string): TourStep {
  return {
    id,
    route,
    selector: 'main',
    title,
    body,
  }
}

export const TOUR_STEPS: TourStep[] = [
  // ───────────────────────── HOME (Principal) ─────────────────────────
  {
    id: 'home-welcome',
    route: '/game/home',
    title: 'Bem-vindo ao Labrador',
    body: 'Você comanda uma nação. Vamos passear pelo jogo de verdade, usando o seu país. O tour leva alguns minutos e você pode pular quando quiser.',
  },
  {
    id: 'home-banner',
    route: '/game/home',
    selector: 'img[alt="Banner"]',
    closest: 'div.relative',
    placement: 'bottom',
    title: 'Banner do país',
    body: 'Esta é a vitrine da sua nação. As imagens do banner e a bandeira você escolhe em Configurações.',
  },
  {
    id: 'home-greeting',
    route: '/game/home',
    text: 'Boa Tarde,',
    closest: 'div.flex.items-center',
    placement: 'bottom',
    title: 'Saudação ao líder',
    body: 'Aqui aparece o nome do seu país. Use o menu (☰) para explorar as áreas do jogo.',
  },
  {
    id: 'home-governability',
    route: '/game/home',
    text: 'Governabilidade',
    closest: 'div.bg-surface-card',
    placement: 'bottom',
    title: 'Governabilidade',
    body: 'Esta barra mostra a estabilidade do seu governo. Ela sobe ou desce conforme suas políticas e decisões.',
  },
  {
    id: 'home-stats',
    route: '/game/home',
    text: 'ESTATÍSTICAS MUNDIAIS',
    closest: 'div.bg-surface-card',
    placement: 'bottom',
    title: 'Estatísticas mundiais',
    body: 'Dinheiro, população, países ativos e edifícios no mundo inteiro.',
  },
  {
    id: 'home-config',
    route: '/game/home',
    selector: 'a[href="/game/configuracoes"]',
    placement: 'bottom',
    title: 'Atalho para Configurações',
    body: 'Aqui você abre as Configurações para trocar fotos, nome do líder, biografia, hino e senha. Não esqueça de clicar em "Salvar Todas as Alterações".',
  },
  {
    id: 'home-briefing',
    route: '/game/home',
    text: 'Briefing',
    closest: 'div.flex.flex-col',
    placement: 'bottom',
    title: 'Briefing',
    body: 'Aqui chegam as notificações do seu país: guerras, propostas diplomáticas, leis e avisos. Clique em "Ver Todas" para abrir o histórico.',
  },
  {
    id: 'home-chat',
    route: '/game/home',
    text: 'Chat Global',
    closest: 'div.flex.flex-col',
    placement: 'top',
    title: 'Chat global',
    body: 'Converse com todos os líderes do mundo. Negocie alianças, tire dúvidas ou provoque os rivais.',
  },
  {
    id: 'home-wars',
    route: '/game/home',
    text: 'Minhas Guerras Ativas',
    closest: 'div.flex.flex-col',
    placement: 'top',
    title: 'Guerras ativas',
    body: 'Aqui aparecem as guerras em que você está envolvido. Clique em "Ver Todas" para ir à página de guerra.',
  },

  // Home -> ONU (Principal)
  openMenuStep('/game/home', 'onu'),
  goToPageStep('/game/home', '/game/onu', 'NAÇÕES UNIDAS', 'ONU', 'onu'),

  // ───────────────────────── ONU (Principal) ─────────────────────────
  {
    id: 'onu-header',
    route: '/game/onu',
    selector: 'h1',
    placement: 'bottom',
    title: 'Assembleia Geral da ONU',
    body: 'Aqui ficam as resoluções em votação e as últimas encerradas. Todos os países podem votar.',
  },
  {
    id: 'onu-council',
    route: '/game/onu',
    text: 'CONSELHO DE SEGURANÇA',
    closest: 'div[class*="bg-[#0B1220]"]',
    placement: 'bottom',
    title: 'Conselho de Segurança',
    body: 'Os membros do conselho têm poder de veto em resoluções. O administrador pode gerenciar os membros.',
  },
  {
    id: 'onu-propose',
    route: '/game/onu',
    text: 'Propor Nova Resolução',
    closest: 'button',
    placement: 'bottom',
    title: 'Propor nova resolução',
    body: 'Clique aqui para propor uma nova resolução à Assembleia Geral.',
  },
  {
    id: 'onu-list',
    route: '/game/onu',
    text: 'EM VOTAÇÃO',
    closest: 'div.flex.flex-col',
    placement: 'bottom',
    title: 'Resoluções em votação',
    body: 'Veja o tempo restante e a contagem de votos a favor, contra e abstenções.',
  },

  // ONU -> Mapa (World)
  openMenuStep('/game/onu', 'mapa'),
  goToPageStep('/game/onu', '/game/mapa', 'MAPA', 'Mapa', 'mapa'),

  // ───────────────────────── MAPA (World) ─────────────────────────
  {
    id: 'map-overview',
    route: '/game/mapa',
    selector: '.leaflet-container',
    placement: 'bottom',
    title: 'O mapa regional',
    body: 'Cada cor é um país. Toque numa região para ver a quem ela pertence. Arraste e dê zoom para explorar.',
  },
  {
    id: 'map-filter-button',
    route: '/game/mapa',
    selector: 'button:has(span[class*="writing-mode"])',
    placement: 'right',
    advanceOn: 'click',
    title: 'Abra o painel de filtros',
    body: 'Toque em Filtro para pesquisar e filtrar os países.',
  },
  {
    id: 'map-search',
    route: '/game/mapa',
    selector: 'input[placeholder*="Buscar"]',
    placement: 'bottom',
    title: 'Busca por país ou capital',
    body: 'Digite o nome de um país ou de uma capital (ex.: Brasil) para achá-lo rápido.',
  },
  {
    id: 'map-filters',
    route: '/game/mapa',
    text: 'Bioma',
    closest: 'div.border',
    placement: 'right',
    title: 'Filtros avançados',
    body: 'Filtre por terreno, status (jogador ou NPC, online ou offline), relações diplomáticas e acordos internacionais. O mapa destaca só o que combina.',
  },
  {
    id: 'map-select',
    route: '/game/mapa',
    selector: '.leaflet-container',
    advanceOn: 'click',
    title: 'Selecione uma região',
    body: 'Clique em uma região no mapa, por exemplo o Brasil, para selecioná-la.',
  },
  {
    id: 'map-card',
    route: '/game/mapa',
    selector: 'div.fixed.bottom-0',
    placement: 'top',
    title: 'Estado e região selecionados',
    body: 'Aqui aparecem o país e a região escolhidos. Toque nos nomes para abrir a página deles.',
  },

  // Mapa -> Ranking (World)
  openMenuStep('/game/mapa', 'ranking'),
  goToPageStep('/game/mapa', '/game/rankings', 'RANKING', 'Ranking', 'ranking'),

  // ───────────────────────── RANKING (World) ─────────────────────────
  {
    id: 'ranking-header',
    route: '/game/rankings',
    selector: 'h1',
    placement: 'bottom',
    title: 'Ranking global',
    body: 'Aqui você compara países em economia, população, forças armadas, edifícios, etc.',
  },
  {
    id: 'ranking-intro',
    route: '/game/rankings',
    selector: 'main',
    title: 'Como funciona',
    body: 'Escolha uma categoria e uma métrica para ver o ranking dos países. Clique em "Atualizar" para recarregar os dados.',
  },

  // Ranking -> Mercado (World)
  openMenuStep('/game/rankings', 'mercado'),
  goToPageStep('/game/rankings', '/game/mercado', 'COMERCIO', 'Comércio', 'mercado'),

  // ───────────────────────── MERCADO (World) ─────────────────────────
  {
    id: 'market-intro',
    route: '/game/mercado',
    selector: 'main',
    title: 'Mercado global',
    body: 'Aqui ficam as ofertas de compra e venda de recursos e equipamentos entre os países.',
  },
  {
    id: 'market-tabs',
    route: '/game/mercado',
    text: ['Minhas Ofertas', 'Ofertas', 'Mercado Global'],
    closest: 'div.border-b',
    placement: 'bottom',
    title: 'Ofertas e suas ofertas',
    body: 'Acompanhe o que está à venda e veja as suas próprias ofertas para cancelar quando quiser.',
  },
  {
    id: 'market-publish',
    route: '/game/mercado',
    text: ['Criar Oferta de Venda', 'Publicar', 'Nova Oferta'],
    closest: 'button',
    placement: 'top',
    title: 'Publique uma oferta',
    body: 'Escolha o item, a quantidade e o preço por unidade. Clique em Publicar para colocar a oferta no mercado.',
  },

  // Mercado -> Perfil do Estado (State)
  openMenuStep('/game/mercado', 'state'),
  goToPageStep('/game/mercado', '/game/state', 'PERFIL', 'Perfil do Estado', 'state'),

  // ───────────────────────── PERFIL DO ESTADO (State) ─────────────────────────
  {
    id: 'state-intro',
    route: '/game/state',
    text: 'Sobre a Nação',
    closest: 'div[class*="bg-[#0B1220]"]',
    placement: 'bottom',
    title: 'Perfil do Estado',
    body: 'Aqui você vê a biografia e os dados principais do seu país, como líder, regime, população e economia.',
  },
  {
    id: 'state-regions',
    route: '/game/state',
    text: 'REGIÕES',
    closest: 'div.flex.flex-col',
    placement: 'bottom',
    title: 'Regiões do país',
    body: 'As regiões do seu país. Clique em uma para ver os detalhes, terreno e edifícios.',
  },
  {
    id: 'state-parliament',
    route: '/game/state',
    selector: 'a[href="/game/parlamento"]',
    placement: 'bottom',
    advanceOn: 'click',
    goTo: '/game/parlamento',
    title: 'Parlamento Nacional',
    body: 'Toque aqui para abrir o Parlamento: leis, construções e eleições.',
  },

  // ───────────────────────── PARLAMENTO ─────────────────────────
  {
    id: 'parliament-system',
    route: '/game/parlamento',
    text: 'Sistema:',
    closest: 'div.rounded-xl',
    placement: 'bottom',
    title: 'O regime do seu país',
    body: 'O sistema de governo define como as leis passam: em democracias há votação, em regimes autoritários as leis valem na hora.',
  },
  {
    id: 'parliament-seats',
    route: '/game/parlamento',
    text: 'Composição da Casa',
    closest: 'div.bg-surface-card',
    placement: 'top',
    title: 'Quem manda no parlamento',
    body: 'Cada ponto é um assento. Verde é a sua coalizão, vermelho é a oposição. Com maioria, suas leis passam livremente.',
  },
  {
    id: 'parliament-elections',
    route: '/game/parlamento',
    text: 'Próxima Eleição',
    closest: 'div.rounded-lg',
    placement: 'bottom',
    title: 'Eleições',
    body: 'Em democracias o parlamento é renovado periodicamente, e o resultado muda quem tem maioria.',
  },
  {
    id: 'parliament-propose',
    route: '/game/parlamento',
    text: '+ Propor Lei',
    closest: 'button',
    placement: 'left',
    title: 'Proponha leis',
    body: 'Imprimir dinheiro, mudar impostos, criar regiões, declarar guerra... tudo começa por este botão.',
  },

  // Parlamento -> Políticas (State)
  openMenuStep('/game/parlamento', 'politicas'),
  goToPageStep('/game/parlamento', '/game/politicas', 'POLÍTICAS', 'Políticas', 'politicas'),

  // ───────────────────────── POLÍTICAS (State) ─────────────────────────
  {
    id: 'politicas-header',
    route: '/game/politicas',
    selector: 'h1',
    placement: 'bottom',
    title: 'Políticas Nacionais',
    body: 'Aqui ficam as políticas ativas da sua nação, separadas por categoria: Governo, Sociedade, Lei e Ordem, Economia e Internacional.',
  },
  {
    id: 'politicas-create',
    route: '/game/politicas',
    selector: 'a[href="/game/politica/create"]',
    placement: 'bottom',
    title: 'Crie sua primeira política',
    body: 'Clique em "Criar Nova Política". Escolha a categoria Governo, um título, descrição e imagem. Depois marque "Representação" e coloque 90 (Democracia) ou -90 (Autocracia).',
  },
  {
    id: 'politicas-categories',
    route: '/game/politicas',
    text: 'Governo',
    closest: 'section',
    placement: 'bottom',
    title: 'Categorias de políticas',
    body: 'As políticas são agrupadas por área. Use as categorias para organizar o que você já aprovou.',
  },

  // Políticas -> Ideologia (State)
  openMenuStep('/game/politicas', 'ideologia'),
  goToPageStep('/game/politicas', '/game/ideologia', 'IDEOLOGIA', 'Ideologia', 'ideologia'),

  // ───────────────────────── IDEOLOGIA (State) ─────────────────────────
  {
    id: 'ideologia-header',
    route: '/game/ideologia',
    selector: 'h1',
    placement: 'bottom',
    title: 'Perfil Ideológico',
    body: 'Os 12 eixos que definem a ideologia do seu país. As políticas aprovadas deslocam esses eixos.',
  },
  {
    id: 'ideologia-grid',
    route: '/game/ideologia',
    selector: 'main',
    title: 'Os eixos ideológicos',
    body: 'Cada barra vai de -100 (esquerda) a +100 (direita). O centro é o equilíbrio.',
  },

  // Ideologia -> War (War)
  openMenuStep('/game/ideologia', 'war'),
  goToPageStep('/game/ideologia', '/game/war', 'WARS', 'Guerras', 'war'),

  // ───────────────────────── WAR (War) ─────────────────────────
  {
    id: 'war-header',
    route: '/game/war',
    text: 'GUERRA',
    closest: 'div.flex',
    placement: 'bottom',
    title: 'Guerras',
    body: 'Aqui ficam as suas guerras e as guerras do mundo. Você pode atacar, propor paz e gerenciar aliados.',
  },
  {
    id: 'war-card',
    route: '/game/war',
    selector: 'article',
    placement: 'bottom',
    title: 'Guerra ativa',
    body: 'Neste card você vê o dano dos dois lados, os participantes, e pode clicar em "Atacar" para enviar tropas.',
  },
  {
    id: 'war-aliados',
    route: '/game/war',
    text: 'Ver aliados',
    closest: 'button',
    placement: 'bottom',
    title: 'Aliados',
    body: 'Clique em "Ver aliados" para ver e convidar aliados para a guerra.',
  },
  {
    id: 'war-attack',
    route: '/game/war',
    text: 'Atacar',
    closest: 'button',
    placement: 'top',
    title: 'Atacar',
    body: 'Clique em "Atacar" para abrir o modal de ataque e escolher as unidades.',
  },

  // War -> Exército (War)
  openMenuStep('/game/war', 'exercito'),
  goToPageStep('/game/war', '/game/exercito', 'EXÉRCITO', 'Exército', 'exercito'),

  // ───────────────────────── EXÉRCITO (War) ─────────────────────────
  {
    id: 'exercito-header',
    route: '/game/exercito',
    text: 'Comando Militar',
    closest: 'div.relative',
    placement: 'bottom',
    title: 'Comando Militar',
    body: 'O banner do exército é escolhido por você em Configurações.',
  },
  {
    id: 'exercito-card',
    route: '/game/exercito',
    text: 'Custo unitário',
    closest: 'div[class*="bg-[#0B1220]"]',
    placement: 'bottom',
    title: 'Recrutando tropas',
    body: 'Cada unidade mostra quantas você tem, o custo e a manutenção. Use o + verde para contratar e o − vermelho para dispensar. Algumas exigem prédios: se aparecer "Requer", construa antes.',
  },
  {
    id: 'exercito-upgrade',
    route: '/game/exercito',
    text: 'Sup. Tecnológica',
    closest: 'div',
    placement: 'bottom',
    title: 'Upgrade de Tecnologia',
    body: 'Aqui você melhora o nível tecnológico da unidade, aumentando o dano.',
  },

  // Exército -> Feed (Global Feed)
  openMenuStep('/game/exercito', 'feed'),
  goToPageStep('/game/exercito', '/game/feed', 'NEWS', 'Global Feed', 'feed'),

  // ───────────────────────── FEED (Global Feed) ─────────────────────────
  {
    id: 'feed-header',
    route: '/game/feed',
    selector: 'main',
    title: 'Global Feed',
    body: 'Aqui ficam os artigos e notícias do mundo. Todos podem ler, votar e comentar.',
  },
  {
    id: 'feed-write',
    route: '/game/feed',
    text: ['Escrever', 'Novo Artigo', 'Publicar Artigo', 'Criar Artigo'],
    closest: 'button, a',
    placement: 'bottom',
    title: 'Escrever novo artigo',
    body: 'Clique aqui para escrever um novo artigo para o mundo todo ver.',
  },

  // Feed -> Orçamento (Economy)
  openMenuStep('/game/feed', 'orcamento'),
  goToPageStep('/game/feed', '/game/orcamento', 'ORÇAMENTO', 'Orçamento', 'orcamento'),

  // ───────────────────────── ORÇAMENTO (Economy) ─────────────────────────
  overview(
    '/game/orcamento',
    'orcamento-header',
    'Orçamento',
    'Aqui você valida receitas, despesas, consumo e produção de todos os recursos do seu país.',
  ),
  {
    id: 'orcamento-resources',
    route: '/game/orcamento',
    text: 'Utilização de Recursos',
    closest: 'div.rounded-lg',
    placement: 'top',
    title: 'Utilização de recursos',
    body: 'Veja a produção e o consumo de cada recurso por turno.',
  },

  // Orçamento -> Controle (Economy)
  openMenuStep('/game/orcamento', 'controle'),
  goToPageStep('/game/orcamento', '/game/eco', 'CONTROLE', 'Controle', 'controle'),

  // ───────────────────────── CONTROLE (Economy) ─────────────────────────
  {
    id: 'controle-header',
    route: '/game/eco',
    text: 'CONTROLE DE RECURSOS',
    closest: 'div.flex',
    placement: 'bottom',
    title: 'Controle de recursos',
    body: 'Gerencie o armazém, os equipamentos militares e as construções do seu país.',
  },
  {
    id: 'controle-build',
    route: '/game/eco',
    text: 'CONSTRUIR EDIFÍCIO',
    closest: 'button',
    placement: 'bottom',
    title: 'Construir Edifício',
    body: 'Clique aqui para construir edifícios nas suas regiões.',
  },
  {
    id: 'controle-demolish',
    route: '/game/eco',
    text: 'DEMOLIR EDIFÍCIOS',
    closest: 'button',
    placement: 'bottom',
    title: 'Demolir Edifícios',
    body: 'Clique aqui para demolir edifícios sem reembolso.',
  },

  // Controle -> Home -> Configurações (extra)
  openMenuStep('/game/eco', 'home'),
  goToPageStep('/game/eco', '/game/home', 'HOME', 'Home', 'home'),

  {
    id: 'go-config',
    route: '/game/home',
    selector: 'a[href="/game/configuracoes"]',
    placement: 'bottom',
    advanceOn: 'click',
    goTo: '/game/configuracoes',
    title: 'Vamos às Configurações',
    body: 'Toque no cartão Configurações para abrir a página.',
  },

  // ───────────────────────── CONFIGURAÇÕES ─────────────────────────
  {
    id: 'config-header',
    route: '/game/configuracoes',
    text: 'CONFIGURAÇÕES',
    closest: 'div.flex',
    placement: 'bottom',
    title: 'Configurações',
    body: 'Aqui você altera fotos, nome do líder, biografia, hino e senha do país.',
  },
  {
    id: 'config-save',
    route: '/game/configuracoes',
    text: 'Salvar Todas as Alterações',
    closest: 'button',
    placement: 'top',
    title: 'Salvar alterações',
    body: 'Sempre que alterar algo, clique em "Salvar Todas as Alterações" para confirmar.',
  },

  // ───────────────────────── FIM ─────────────────────────
  {
    id: 'done',
    title: 'Tudo pronto, comandante!',
    body: 'Você já conhece o painel, o mapa, o mercado, a ONU, as políticas, o parlamento e a guerra. Bom jogo, líder!',
  },
]