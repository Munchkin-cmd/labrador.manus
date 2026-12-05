// src/lib/tourSteps.ts
//
// Cada passo destaca um elemento REAL da tela. O elemento é achado, nesta ordem, por:
//   1) target   -> atributo data-tour="..." no elemento
//   2) selector -> seletor CSS
//   3) text     -> texto visível (aceita lista: tenta um por um)
// "closest" sobe até um ancestral para destacar o bloco inteiro.
//
// "route" é opcional. Sem ele o passo acontece na página em que o jogador estiver
// (é assim que os passos depois de "clique no menu" funcionam, sem precisar saber a URL).
// "goTo" é o plano B de um passo de clique: se o item do menu não for achado,
// aparece o botão "Ir agora" que leva direto à página.
//
// Passos marcados com (CONFIRMAR) usam nomes que eu ainda não vi no código do jogo.

export interface TourStep {
  id: string
  route?: string
  target?: string
  selector?: string
  text?: string | string[]
  closest?: string
  title: string
  body: string
  placement?: 'top' | 'bottom' | 'left' | 'right'
  /** 'next' (padrão) | 'click' (clicar no destaque) | 'submit' (preencher e enviar) */
  advanceOn?: 'next' | 'click' | 'submit'
  /** Em "submit": só conta o clique no botão cujo texto contém isto. */
  submitButton?: string
  hint?: string
  goTo?: string
}

// Botão que abre o menu lateral (CONFIRMAR: mande o código do Header)
const MENU_BUTTON = {
  target: 'menu-button',
  selector: 'header button, button[aria-label*="enu" i]',
}

function openMenuStep(id: string, body = 'Toque no botão destacado para abrir o menu do jogo.'): TourStep {
  return {
    id,
    ...MENU_BUTTON,
    placement: 'bottom',
    advanceOn: 'click',
    title: 'Abra o menu',
    body,
  }
}

export const TOUR_STEPS: TourStep[] = [
  // ───────────────────────── HOME ─────────────────────────
  {
    id: 'welcome',
    route: '/game/home',
    title: 'Bem-vindo ao Labrador 🌍',
    body: 'Você comanda uma nação. Vamos passear pelo jogo de verdade, com o seu país. O tour leva alguns minutos e você pode pular quando quiser.',
  },
  {
    id: 'home-banner', // (CONFIRMAR)
    route: '/game/home',
    target: 'home-banner',
    selector: '[class*="banner" i], main img',
    placement: 'bottom',
    title: 'O banner do seu país',
    body: 'Esta é a vitrine da sua nação. As imagens do banner e a bandeira você escolhe em Configurações.',
  },
  {
    id: 'home-carousel', // (CONFIRMAR)
    route: '/game/home',
    target: 'home-carousel',
    selector: '[class*="carousel" i], [class*="snap-x"], [class*="overflow-x-auto"]',
    placement: 'bottom',
    title: 'Carrossel de destaques',
    body: 'Deslize para ver as novidades do mundo e atalhos importantes.',
  },
  {
    id: 'chat-explain',
    route: '/game/home',
    target: 'chat',
    text: ['Chat Global', 'Chat'],
    placement: 'top',
    title: 'Chat global',
    body: 'Aqui todos os jogadores conversam. Negocie alianças, provoque rivais ou peça ajuda. A diplomacia começa neste chat.',
  },
  {
    id: 'chat-send',
    route: '/game/home',
    target: 'chat-input',
    selector: 'input[placeholder*="ensagem" i]',
    closest: 'div',
    placement: 'top',
    advanceOn: 'submit',
    title: 'Envie sua primeira mensagem',
    body: 'Escreva um oi para o mundo e envie. Pode ser qualquer coisa.',
    hint: '✍️ Digite uma mensagem e envie para continuar',
  },
  {
    id: 'home-wars', // (CONFIRMAR)
    route: '/game/home',
    target: 'home-wars',
    text: ['Guerras', 'Guerra'],
    placement: 'top',
    title: 'Guerras em andamento',
    body: 'Aqui aparecem os conflitos ativos no mundo. Fique de olho: uma guerra pode mudar o equilíbrio de poder.',
  },
  openMenuStep('open-menu', 'Toque no botão destacado para ver todas as áreas do jogo.'),
  {
    id: 'menu-home', // (CONFIRMAR)
    target: 'nav-home',
    text: ['Início', 'Home'],
    closest: 'a, button',
    placement: 'right',
    title: 'Voltar para a home',
    body: 'Por este item do menu você sempre volta para a tela inicial, de qualquer lugar do jogo.',
  },

  // ───────────────────────── MAPA ─────────────────────────
  {
    id: 'go-map', // (CONFIRMAR o nome no menu)
    target: 'nav-mapa',
    text: ['Mapa Mundial', 'Mapa'],
    closest: 'a, button',
    placement: 'right',
    advanceOn: 'click',
    goTo: '/game/mapa',
    title: 'Vamos ao Mapa',
    body: 'Toque em Mapa para ver o mundo inteiro.',
  },
  {
    id: 'map-overview',
    selector: '.flex-1.h-full.relative',
    placement: 'bottom',
    title: 'O mapa regional',
    body: 'Cada cor é um país. Toque numa região para ver a quem ela pertence. Arraste e dê zoom para explorar.',
  },
  {
    id: 'map-header',
    selector: 'header[class*="pointer-events-none"]',
    placement: 'bottom',
    title: 'Estado e região selecionados',
    body: 'Ao tocar no mapa, aqui aparecem o país e a região escolhidos. Toque no nome para abrir a página dele.',
  },
  {
    id: 'map-filter-button',
    text: 'Filtro',
    closest: 'button',
    placement: 'right',
    advanceOn: 'click',
    title: 'Abra o painel de filtros',
    body: 'Toque em Filtro para pesquisar e filtrar os países.',
  },
  {
    id: 'map-search',
    selector: 'input[placeholder*="Buscar" i]',
    placement: 'bottom',
    title: 'Busca por país ou capital',
    body: 'Digite o nome de um país ou de uma capital para achá-lo rápido.',
  },
  {
    id: 'map-filters',
    text: 'Terreno',
    closest: '.rounded-lg',
    placement: 'right',
    title: 'Filtros avançados',
    body: 'Filtre por terreno, status (jogador ou NPC, online ou offline), relações diplomáticas e acordos internacionais. O mapa destaca só o que combina.',
  },
  {
    id: 'map-results',
    text: 'Resultados',
    closest: 'p',
    placement: 'right',
    title: 'Lista de países',
    body: 'Abaixo ficam os países que combinam com o filtro, com bandeira, capital e se o jogador está online. Toque em um para selecioná-lo no mapa.',
  },
  {
    id: 'map-back',
    text: 'Voltar',
    closest: 'a',
    placement: 'left',
    advanceOn: 'click',
    goTo: '/game/home',
    title: 'Volte ao jogo',
    body: 'Toque em Voltar para sair do mapa.',
  },

  // ───────────────────────── MERCADO ─────────────────────────
  openMenuStep('open-menu-market'),
  {
    id: 'go-market', // (CONFIRMAR o nome no menu)
    target: 'nav-mercado',
    text: 'Mercado',
    closest: 'a, button',
    placement: 'right',
    advanceOn: 'click',
    goTo: '/game/mercado',
    title: 'Vamos ao Mercado',
    body: 'Aqui você compra e vende recursos e equipamentos com outros países. Toque em Mercado.',
  },
  {
    id: 'market-intro',
    text: 'Mercado Global',
    closest: '.justify-between',
    placement: 'bottom',
    title: 'Mercado global',
    body: 'Todas as ofertas dos jogadores aparecem aqui. No botão ao lado você vê o histórico das suas transações.',
  },
  {
    id: 'market-tabs',
    text: 'Minhas Ofertas',
    closest: '.border-b',
    placement: 'bottom',
    title: 'Comprar ou acompanhar suas ofertas',
    body: 'Em Comprar você vê as ofertas dos outros países. Em Minhas Ofertas você acompanha e cancela o que colocou à venda.',
  },
  {
    id: 'market-filters',
    selector: '.flex-wrap.z-20',
    placement: 'bottom',
    title: 'Filtros do mercado',
    body: 'Filtre por categoria (recursos ou equipamentos) e por item, para achar exatamente o que precisa.',
  },
  {
    id: 'market-buy',
    text: 'DISP:',
    closest: '.bg-surface-card',
    placement: 'top',
    advanceOn: 'submit',
    submitButton: 'Comprar',
    title: 'Compre um recurso',
    body: 'Cada oferta mostra o país vendedor, o preço por unidade e a quantidade disponível. Digite uma quantidade pequena e toque em Comprar. Se não houver ofertas agora, pule este passo.',
    hint: '🛒 Digite uma quantidade e toque em Comprar',
  },
  {
    id: 'market-sell',
    text: 'Criar Oferta de Venda',
    closest: '.mt-4',
    placement: 'top',
    advanceOn: 'submit',
    submitButton: 'Publicar',
    title: 'Venda um recurso',
    body: 'Escolha o item, a quantidade (o botão MAX usa tudo o que você tem) e o preço por unidade. Preencha e toque em Publicar. Se não tiver estoque, pule este passo.',
    hint: '💰 Preencha quantidade e preço e toque em Publicar',
  },

  // ───────────────────────── ESTADO: PARLAMENTO ─────────────────────────
  openMenuStep('open-menu-parliament'),
  {
    id: 'go-parliament',
    target: 'nav-parlamento',
    selector: 'a[href$="/parlamento"]',
    text: 'Parlamento',
    closest: 'a, button',
    placement: 'right',
    advanceOn: 'click',
    goTo: '/game/parlamento',
    title: 'Vá ao Parlamento',
    body: 'É aqui que você propõe leis, declara guerra e muda o rumo do país. Toque em Parlamento.',
  },
  {
    id: 'parliament-system',
    text: 'Sistema:',
    closest: '.rounded-xl',
    placement: 'bottom',
    title: 'O regime do seu país',
    body: 'O sistema de governo define como as leis passam: em democracias há votação, em regimes autoritários as leis valem na hora.',
  },
  {
    id: 'seats',
    text: 'Composição da Casa',
    closest: '.bg-surface-card',
    placement: 'top',
    title: 'Quem manda no parlamento',
    body: 'Cada ponto é um assento. Verde é a sua coalizão, vermelho é a oposição. Com maioria, suas leis passam livremente.',
  },
  {
    id: 'timer',
    text: 'Próxima Eleição',
    closest: '.rounded-lg',
    placement: 'bottom',
    title: 'Eleições a cada 6 horas',
    body: 'Em democracias o parlamento é renovado periodicamente, e o resultado muda quem tem maioria.',
  },
  {
    id: 'election-history',
    text: 'Ver Histórico de Eleições',
    closest: 'button',
    placement: 'top',
    title: 'Histórico de eleições',
    body: 'Consulte os resultados anteriores: assentos da coalizão e da oposição em cada eleição.',
  },
  {
    id: 'propose-law',
    text: '+ Propor Lei',
    closest: 'button',
    placement: 'left',
    title: 'Proponha leis',
    body: 'Imprimir dinheiro, mudar impostos, criar regiões, declarar guerra... tudo começa por este botão.',
  },

  // ───────────────────────── ESTADO: ARMAZÉM ─────────────────────────
  openMenuStep('open-menu-storage'),
  {
    id: 'go-storage', // (CONFIRMAR o nome no menu)
    target: 'nav-armazem',
    text: ['Armazém', 'Armazem'],
    closest: 'a, button',
    placement: 'right',
    advanceOn: 'click',
    goTo: '/game/armazem',
    title: 'Vá ao Armazém',
    body: 'Aqui fica tudo o que você tem guardado. Toque em Armazém.',
  },
  {
    id: 'storage-resources',
    selector: '.grid.grid-cols-2',
    placement: 'bottom',
    title: 'Seus recursos',
    body: 'Dinheiro, ouro, ferro, aço, petróleo, carvão, madeira, urânio, comida e energia. É o seu estoque nacional.',
  },
  {
    id: 'storage-military',
    text: 'EQUIPAMENTOS MILITARES',
    closest: 'div',
    placement: 'top',
    title: 'Equipamentos militares',
    body: 'Munição, tanques, aeronaves, artilharia, helicópteros, drones, mísseis e ogivas. Tudo o que você pode mandar para a guerra.',
  },

  // ───────────────────────── ESTADO: EXÉRCITO ─────────────────────────
  openMenuStep('open-menu-army'),
  {
    id: 'go-army', // (CONFIRMAR o nome no menu)
    target: 'nav-exercito',
    text: ['Exército', 'Exercito'],
    closest: 'a, button',
    placement: 'right',
    advanceOn: 'click',
    goTo: '/game/exercito',
    title: 'Vá ao Exército',
    body: 'Aqui você recruta e gerencia as forças armadas. Toque em Exército.',
  },
  {
    id: 'army-banner',
    text: 'Comando Militar',
    closest: '.relative',
    placement: 'bottom',
    title: 'Comando militar',
    body: 'O banner do exército é escolhido por você em Configurações.',
  },
  {
    id: 'army-card',
    text: 'Custo unitário:',
    closest: '.bg-surface-card',
    placement: 'top',
    title: 'Recrutando tropas',
    body: 'Cada unidade mostra quantas você tem, o custo e a manutenção. Use o + verde para contratar e o − vermelho para dispensar. Algumas exigem prédios: se aparecer "Requer", construa antes.',
  },

  // ───────────────────────── ESTADO: ECONOMIA ─────────────────────────
  openMenuStep('open-menu-eco'),
  {
    id: 'go-eco', // (CONFIRMAR o nome no menu)
    target: 'nav-economia',
    text: ['Economia', 'Eco'],
    closest: 'a, button',
    placement: 'right',
    advanceOn: 'click',
    goTo: '/game/eco',
    title: 'Vá à Economia',
    body: 'Por último, as finanças da sua nação. Toque em Economia.',
  },
  {
    id: 'eco-resources',
    text: 'Recursos',
    closest: '.rounded-lg',
    placement: 'bottom',
    title: 'Recursos e produção',
    body: 'Seu estoque atual. O relógio ao lado mostra quando acontece a próxima rodada de produção da economia.',
  },
  {
    id: 'eco-indicators',
    text: 'IDH',
    closest: '.grid',
    placement: 'top',
    title: 'Indicadores da nação',
    body: 'IDH, crescimento da população, inflação e poluição. Poluição alta reduz a produção e o lucro.',
  },
  {
    id: 'eco-terrain',
    text: 'TERRENO NACIONAL',
    closest: '.rounded-lg',
    placement: 'top',
    title: 'Terreno e recursos',
    body: 'O terreno do seu país define quais recursos você consegue explorar.',
  },
  {
    id: 'done',
    title: 'Tudo pronto, comandante! 🎖️',
    body: 'Primeira missão sugerida: monte sua economia, ajuste os impostos e só depois pense em guerra. Você pode rever este tour quando quiser.',
  },
]