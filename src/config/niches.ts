import type { ProductCategory } from '../types';

export const BRAND_NAME = 'RCS Prime Food';
export const BRAND_SHORT = 'RCS Prime';
export const BRAND_TAGLINE = 'CRM, Cardápio & WhatsApp IA Multi-Nicho';

export type NicheId =
  | 'churrascaria'
  | 'assadeira'
  | 'salgaderia'
  | 'pastelaria'
  | 'sushi'
  | 'hamburgueria'
  | 'pizzaria'
  | 'acaiteria';

export interface NichePresetProduct {
  id: string;
  name: string;
  category: ProductCategory;
  description: string;
  price: number;
  unit_label: string;
  is_featured: boolean;
  max_free_extras: number;
  image_url?: string;
}

export interface NicheConfig {
  id: NicheId;
  name: string;
  shortName: string;
  orderPrefix: string;
  accent: string;
  accentHover: string;
  accentText: string;
  accentSoft: string;
  terminology: {
    businessType: string;
    businessPlaceholder: string;
    menuTitle: string;
    kanbanPrepTitle: string;
    extrasLabel: string;
    heroHeadline: string;
    heroSubheadline: string;
    categories: Record<ProductCategory, string>;
  };
  demoStore: {
    name: string;
    slug: string;
    description: string;
    address: string;
    opening_hours: string;
    products: NichePresetProduct[];
  };
}

export const NICHE_STORAGE_KEY = 'rcs_prime_niche';

export const NICHES: Record<NicheId, NicheConfig> = {
  churrascaria: {
    id: 'churrascaria',
    name: 'Churrascaria & Espetinhos',
    shortName: 'Churrascaria',
    orderPrefix: 'BV',
    accent: '#D94626',
    accentHover: '#BF3A1D',
    accentText: '#B8371B',
    accentSoft: 'rgba(217, 70, 38, 0.11)',
    terminology: {
      businessType: 'Churrascaria / Espetinho',
      businessPlaceholder: 'Ex: Espetinho Brasa Nobre',
      menuTitle: 'Cardápio na Brasa',
      kanbanPrepTitle: 'Na Brasa',
      extrasLabel: 'Acompanhamentos',
      heroHeadline: 'Seus pedidos de churrasquinho organizados do WhatsApp até a entrega.',
      heroSubheadline:
        'Receba pedidos no cardápio online e no atendimento automático pelo WhatsApp, acompanhe cada espetinho na fila da churrasqueira e avise seus clientes em cada etapa.',
      categories: {
        espetinho: 'Espetinhos',
        combo: 'Combos',
        porcao: 'Porções',
        acompanhamento: 'Acompanhamentos',
        bebida: 'Bebidas',
      },
    },
    demoStore: {
      name: 'RCS Prime · Brasa Demo',
      slug: 'brasa-demo',
      description:
        'Espetinhos artesanais assados na brasa de carvão vegetal, acompanhados de farofa crocante, vinagrete da casa e molho de alho.',
      address: 'Rua das Brasas, 420 · Centro, São Paulo - SP',
      opening_hours: 'Ter a Dom · 18h às 23h30',
      products: [
        {
          id: 'prod-1',
          name: 'Espetinho de Picanha Premium',
          category: 'espetinho',
          description: 'Cubos altos de picanha selados na brasa com sal de parrilla.',
          price: 17.9,
          unit_label: 'Unidade · 150g',
          is_featured: true,
          max_free_extras: 2,
        },
        {
          id: 'prod-2',
          name: 'Queijo Coalho com Melado',
          category: 'espetinho',
          description: 'Queijo coalho nordestino dourado na brasa com toque de melado e orégano.',
          price: 12.5,
          unit_label: 'Unidade · 130g',
          is_featured: true,
          max_free_extras: 1,
        },
        {
          id: 'prod-3',
          name: 'Combo Brasa Família (6 Espetos)',
          category: 'combo',
          description: '2 Picanhas, 2 Medalhões de Frango c/ Bacon, 1 Linguiça Toscana e 1 Pão de Alho.',
          price: 78.0,
          unit_label: 'Combo 6 un + 3 molhos',
          is_featured: true,
          max_free_extras: 3,
        },
        {
          id: 'prod-4',
          name: 'Pão de Alho Bolinha na Brasa',
          category: 'porcao',
          description: 'Porção com 4 unidades de pão de alho cremoso assado na grelha.',
          price: 16.0,
          unit_label: 'Porção 4 un',
          is_featured: false,
          max_free_extras: 1,
        },
      ],
    },
  },

  assadeira: {
    id: 'assadeira',
    name: 'Assadeira & Frango Assado',
    shortName: 'Assadeira',
    orderPrefix: 'BF',
    accent: '#D94E1F',
    accentHover: '#BC4118',
    accentText: '#B23A12',
    accentSoft: 'rgba(217, 78, 31, 0.11)',
    terminology: {
      businessType: 'Assadeira / Frango Assado',
      businessPlaceholder: 'Ex: Assadeira Brasa Dourada',
      menuTitle: 'Cardápio da Assadeira',
      kanbanPrepTitle: 'No Forno / Brasa',
      extrasLabel: 'Acompanhamentos',
      heroHeadline: 'Sua assadeira no controle total do domingo ao WhatsApp.',
      heroSubheadline:
        'Organize encomendas de frango assado, costela e combos de domingo sem perder pedidos no WhatsApp, com cardápio digital e confirmação automática.',
      categories: {
        espetinho: 'Frangos & Carnes',
        combo: 'Combos Família',
        porcao: 'Guarnições',
        acompanhamento: 'Acompanhamentos',
        bebida: 'Bebidas',
      },
    },
    demoStore: {
      name: 'RCS Prime · Assadeira Dourada',
      slug: 'assadeira-demo',
      description:
        'Frango assado na brasa com tempero caseiro, costela suína desmanchando, maionese artesanal e farofa especial.',
      address: 'Av. dos Assados, 810 · Centro, São Paulo - SP',
      opening_hours: 'Sex a Dom · 09h às 16h',
      products: [
        {
          id: 'prod-1',
          name: 'Frango Assado Inteiro na Brasa',
          category: 'espetinho',
          description: 'Frango marinado por 24h em ervas finas, alho e limão, assado lentamente.',
          price: 49.9,
          unit_label: 'Inteiro · ~1,6kg',
          is_featured: true,
          max_free_extras: 2,
        },
        {
          id: 'prod-2',
          name: 'Costela Bovina Desossada (500g)',
          category: 'espetinho',
          description: 'Assada por 6 horas até desmanchar, acompanha molho barbecue da casa.',
          price: 54.0,
          unit_label: 'Porção · 500g',
          is_featured: true,
          max_free_extras: 2,
        },
        {
          id: 'prod-3',
          name: 'Combo Domingo Completo',
          category: 'combo',
          description: '1 Frango Assado + Maionese 500g + Farofa Especial + Refrigerante 2L.',
          price: 89.9,
          unit_label: 'Serve 4 pessoas',
          is_featured: true,
          max_free_extras: 3,
        },
        {
          id: 'prod-4',
          name: 'Maionese de Batata Caseira',
          category: 'porcao',
          description: 'Receita tradicional com batata, cenoura, ovos e cheiro-verde.',
          price: 18.0,
          unit_label: 'Pote 500g',
          is_featured: false,
          max_free_extras: 1,
        },
      ],
    },
  },

  salgaderia: {
    id: 'salgaderia',
    name: 'Salgaderia & Centos',
    shortName: 'Salgaderia',
    orderPrefix: 'SG',
    accent: '#EE5230',
    accentHover: '#D44222',
    accentText: '#C1381A',
    accentSoft: 'rgba(238, 82, 48, 0.11)',
    terminology: {
      businessType: 'Salgaderia',
      businessPlaceholder: 'Ex: Dona Coxinha Salgaderia',
      menuTitle: 'Cardápio de Salgados',
      kanbanPrepTitle: 'Fritando / Montando',
      extrasLabel: 'Molhos & Extras',
      heroHeadline: 'Pedidos de porções e centos de salgados sem confusão no WhatsApp.',
      heroSubheadline:
        'Automatize orçamentos de festas, porções na hora e combos com cálculo automático de molhos grátis e entrega por bairro.',
      categories: {
        espetinho: 'Salgados & Centos',
        combo: 'Combos Festa',
        porcao: 'Assados & Porções',
        acompanhamento: 'Molhos',
        bebida: 'Bebidas',
      },
    },
    demoStore: {
      name: 'RCS Prime · Salgados Express',
      slug: 'salgados-demo',
      description:
        'Salgados sequinhos e crocantes feitos na hora: coxinhas, bolinhas de queijo, kibes, empadas e centos para festa.',
      address: 'Rua das Delícias, 155 · Centro, São Paulo - SP',
      opening_hours: 'Seg a Sáb · 10h às 22h',
      products: [
        {
          id: 'prod-1',
          name: 'Cento de Salgados Mistos (100 un)',
          category: 'espetinho',
          description: '25 Coxinhas, 25 Bolinhas de Queijo, 25 Kibes e 25 Risoles de Presunto e Queijo.',
          price: 79.9,
          unit_label: 'Caixa · 100 un',
          is_featured: true,
          max_free_extras: 3,
        },
        {
          id: 'prod-2',
          name: 'Porção Coxinha de Frango c/ Catupiry',
          category: 'porcao',
          description: 'Porção com 15 mini coxinhas fritas na hora com massa leve de batata.',
          price: 22.9,
          unit_label: 'Porção · 15 un',
          is_featured: true,
          max_free_extras: 2,
        },
        {
          id: 'prod-3',
          name: 'Combo Lanche da Tarde (30 un + Refri)',
          category: 'combo',
          description: '30 salgados sortidos + 2 molhos especiais + Refrigerante 1,5L.',
          price: 44.9,
          unit_label: 'Combo 30 un',
          is_featured: true,
          max_free_extras: 2,
        },
        {
          id: 'prod-4',
          name: 'Empadão de Palmito Individual',
          category: 'porcao',
          description: 'Massa podre artesanal derretendo na boca com recheio cremoso.',
          price: 15.5,
          unit_label: 'Unidade · 220g',
          is_featured: false,
          max_free_extras: 1,
        },
      ],
    },
  },

  pastelaria: {
    id: 'pastelaria',
    name: 'Pastelaria Artesanal',
    shortName: 'Pastelaria',
    orderPrefix: 'PF',
    accent: '#D96B16',
    accentHover: '#BC5A0F',
    accentText: '#AC500A',
    accentSoft: 'rgba(217, 107, 22, 0.12)',
    terminology: {
      businessType: 'Pastelaria',
      businessPlaceholder: 'Ex: MassaFina Pastelaria',
      menuTitle: 'Cardápio de Pastéis',
      kanbanPrepTitle: 'Fritando Agora',
      extrasLabel: 'Adicionais',
      heroHeadline: 'Pastéis quentinhos, adicionais e entregas no ritmo certo.',
      heroSubheadline:
        'Gerencie pedidos de pastéis salgados, doces e combos direto no Kanban, com cardápio online e atendente de IA no WhatsApp.',
      categories: {
        espetinho: 'Pastéis Salgados',
        combo: 'Combos',
        porcao: 'Especiais & Doces',
        acompanhamento: 'Adicionais',
        bebida: 'Bebidas & Caldos',
      },
    },
    demoStore: {
      name: 'RCS Prime · MassaFina Demo',
      slug: 'pastel-demo',
      description:
        'Massa crocante e sequinha frita na hora, recheios generosos e caldo de cana gelado.',
      address: 'Av. Paulista, 980 · Bela Vista, São Paulo - SP',
      opening_hours: 'Ter a Dom · 17h às 23h30',
      products: [
        {
          id: 'prod-1',
          name: 'Pastel de Carne Seca com Catupiry',
          category: 'espetinho',
          description: 'Pastel de 22cm bem recheado com carne seca desfiada e Catupiry original.',
          price: 18.9,
          unit_label: 'Grande · 22cm',
          is_featured: true,
          max_free_extras: 2,
        },
        {
          id: 'prod-2',
          name: 'Pastel Romeu e Julieta',
          category: 'porcao',
          description: 'Queijo minas derretido com goiabada cascão cremosa.',
          price: 15.5,
          unit_label: 'Grande · 22cm',
          is_featured: true,
          max_free_extras: 1,
        },
        {
          id: 'prod-3',
          name: 'Combo Duplo + Caldo de Cana',
          category: 'combo',
          description: '2 Pastéis tradicionais à escolha + 2 Caldos de Cana 500ml com limão.',
          price: 46.0,
          unit_label: 'Combo 2 pessoas',
          is_featured: true,
          max_free_extras: 2,
        },
        {
          id: 'prod-4',
          name: 'Pastel de Pizza Especial',
          category: 'espetinho',
          description: 'Mussarela, tomate, presunto ralado e orégano fresco.',
          price: 14.9,
          unit_label: 'Grande · 22cm',
          is_featured: false,
          max_free_extras: 2,
        },
      ],
    },
  },

  sushi: {
    id: 'sushi',
    name: 'Sushi & Culinária Japonesa',
    shortName: 'Sushi / Japonês',
    orderPrefix: 'KS',
    accent: '#E13D32',
    accentHover: '#C72F25',
    accentText: '#B8271E',
    accentSoft: 'rgba(225, 61, 50, 0.11)',
    terminology: {
      businessType: 'Restaurante Japonês / Sushi',
      businessPlaceholder: 'Ex: KuroSushi Jardins',
      menuTitle: 'Cardápio Oriental',
      kanbanPrepTitle: 'Na Bancada (Sushiman)',
      extrasLabel: 'Adicionais & Hashi',
      heroHeadline: 'Combinados, temakis e delivery oriental sem erros no pedido.',
      heroSubheadline:
        'Organize pedidos com controle de shoyu, tarê e cream cheese extra, cardápio visual de alta conversão e atendimento IA 24h no WhatsApp.',
      categories: {
        espetinho: 'Sushis & Temakis',
        combo: 'Combinados',
        porcao: 'Hot Rolls & Entradas',
        acompanhamento: 'Molhos & Hashi',
        bebida: 'Bebidas',
      },
    },
    demoStore: {
      name: 'RCS Prime · KuroSushi Demo',
      slug: 'sushi-demo',
      description:
        'Salmão fresco selecionado diariamente, combinados especiais do sushiman, temakis crocantes e hot rolls.',
      address: 'Al. Lorena, 310 · Jardins, São Paulo - SP',
      opening_hours: 'Ter a Dom · 18h às 23h45',
      products: [
        {
          id: 'prod-1',
          name: 'Combinado Salmão Premium (30 peças)',
          category: 'combo',
          description: '10 Sashimis, 8 Uramakis Filadélfia, 6 Niguiris e 6 Hot Rolls.',
          price: 94.9,
          unit_label: 'Barca · 30 peças',
          is_featured: true,
          max_free_extras: 3,
        },
        {
          id: 'prod-2',
          name: 'Temaki Salmão Completo',
          category: 'espetinho',
          description: 'Salmão fresco em cubos, cream cheese, cebolinha e nori crocante.',
          price: 32.9,
          unit_label: 'Unidade · 180g',
          is_featured: true,
          max_free_extras: 2,
        },
        {
          id: 'prod-3',
          name: 'Hot Roll Salmão Crocante (10 un)',
          category: 'porcao',
          description: 'Empanado na farinha panko com cream cheese e molho tarê artesanal.',
          price: 34.0,
          unit_label: 'Porção · 10 un',
          is_featured: true,
          max_free_extras: 2,
        },
        {
          id: 'prod-4',
          name: 'Shimeji na Manteiga (200g)',
          category: 'porcao',
          description: 'Cogumelos salteados no shoyu, manteiga e cebolinha fresca.',
          price: 29.0,
          unit_label: 'Porção · 200g',
          is_featured: false,
          max_free_extras: 1,
        },
      ],
    },
  },

  hamburgueria: {
    id: 'hamburgueria',
    name: 'Hamburgueria & Smash',
    shortName: 'Hamburgueria',
    orderPrefix: 'HB',
    accent: '#C84B1D',
    accentHover: '#AD3E15',
    accentText: '#9E3610',
    accentSoft: 'rgba(200, 75, 29, 0.11)',
    terminology: {
      businessType: 'Hamburgueria / Lanches',
      businessPlaceholder: 'Ex: Prime Smash Burger',
      menuTitle: 'Cardápio da Chapa',
      kanbanPrepTitle: 'Na Chapa',
      extrasLabel: 'Adicionais & Molhos',
      heroHeadline: 'Seus burgers artesanais da chapa até a casa do cliente sem atraso.',
      heroSubheadline:
        'Receba pedidos com adicionais pagos ou gratuitos, organize a chapa no Kanban em tempo real e avise cada cliente automaticamente no WhatsApp.',
      categories: {
        espetinho: 'Burgers Artesanais',
        combo: 'Combos c/ Fritas',
        porcao: 'Batatas & Porções',
        acompanhamento: 'Adicionais & Molhos',
        bebida: 'Bebidas & Shakes',
      },
    },
    demoStore: {
      name: 'RCS Prime · Burger Demo',
      slug: 'burger-demo',
      description:
        'Blends artesanais prensados na chapa quente, pão brioche selado na manteiga e maionese defumada da casa.',
      address: 'Rua Augusta, 1120 · Consolação, São Paulo - SP',
      opening_hours: 'Ter a Dom · 18h às 00h',
      products: [
        {
          id: 'prod-1',
          name: 'Prime Duplo Cheddar & Bacon',
          category: 'espetinho',
          description: '2x smash 100g, cheddar inglês duplo, bacon crocante e maionese da casa.',
          price: 36.9,
          unit_label: 'Burger · 240g',
          is_featured: true,
          max_free_extras: 2,
        },
        {
          id: 'prod-2',
          name: 'Combo Clássico + Fritas + Refri',
          category: 'combo',
          description: 'Burger 160g na brasa + Batata crinkle temperada + Refrigerante lata.',
          price: 45.9,
          unit_label: 'Combo completo',
          is_featured: true,
          max_free_extras: 2,
        },
        {
          id: 'prod-3',
          name: 'Batata Rústica com Alecrim e Alho',
          category: 'porcao',
          description: 'Porção crocante servida com maionese verde artesanal.',
          price: 21.0,
          unit_label: 'Porção · 300g',
          is_featured: false,
          max_free_extras: 1,
        },
      ],
    },
  },

  pizzaria: {
    id: 'pizzaria',
    name: 'Pizzaria & Forno a Lenha',
    shortName: 'Pizzaria',
    orderPrefix: 'PZ',
    accent: '#B93822',
    accentHover: '#9E2D1A',
    accentText: '#912614',
    accentSoft: 'rgba(185, 56, 34, 0.11)',
    terminology: {
      businessType: 'Pizzaria',
      businessPlaceholder: 'Ex: Forneria Bella Massa',
      menuTitle: 'Cardápio do Forno',
      kanbanPrepTitle: 'No Forno',
      extrasLabel: 'Bordas & Extras',
      heroHeadline: 'Do forno a lenha ao delivery com agilidade e atendimento IA no WhatsApp.',
      heroSubheadline:
        'Gerencie pizzas tradicionais, especiais, bordas recheadas e taxas por bairro em um único painel conectado ao WhatsApp.',
      categories: {
        espetinho: 'Pizzas Tradicionais',
        combo: 'Combos & Promoções',
        porcao: 'Especiais & Doces',
        acompanhamento: 'Bordas & Molhos',
        bebida: 'Bebidas',
      },
    },
    demoStore: {
      name: 'RCS Prime · Forneria Demo',
      slug: 'pizza-demo',
      description:
        'Massa de fermentação natural 48h, molho de tomate pelati italiano e assamento em forno a lenha.',
      address: 'Rua dos Pinheiros, 640 · Pinheiros, São Paulo - SP',
      opening_hours: 'Ter a Dom · 18h às 23h30',
      products: [
        {
          id: 'prod-1',
          name: 'Pizza Calabresa Artesanal (8 fatias)',
          category: 'espetinho',
          description: 'Calabresa curada fatiada, cebola roxa, azeitonas pretas e orégano.',
          price: 62.0,
          unit_label: 'Grande · 35cm',
          is_featured: true,
          max_free_extras: 1,
        },
        {
          id: 'prod-2',
          name: 'Pizza Margherita Napoletana',
          category: 'porcao',
          description: 'Mussarela de búfala, manjericão fresco e azeite extravirgem.',
          price: 68.0,
          unit_label: 'Grande · 35cm',
          is_featured: true,
          max_free_extras: 1,
        },
        {
          id: 'prod-3',
          name: 'Combo 2 Pizzas Grandes + Refri 2L',
          category: 'combo',
          description: 'Escolha 2 sabores tradicionais + Refrigerante 2L gelado.',
          price: 119.9,
          unit_label: 'Combo Família',
          is_featured: true,
          max_free_extras: 2,
        },
      ],
    },
  },

  acaiteria: {
    id: 'acaiteria',
    name: 'Açaiteria & Sobremesas',
    shortName: 'Açaiteria',
    orderPrefix: 'AC',
    accent: '#7C3AED',
    accentHover: '#6D28D9',
    accentText: '#5B21B6',
    accentSoft: 'rgba(124, 58, 237, 0.12)',
    terminology: {
      businessType: 'Açaiteria / Sorveteria',
      businessPlaceholder: 'Ex: Açaí da Mata',
      menuTitle: 'Cardápio de Açaí',
      kanbanPrepTitle: 'Montando Copo/Bowl',
      extrasLabel: 'Adicionais & Caldas',
      heroHeadline: 'Seus copos e bowls de açaí montados sem erro direto do WhatsApp.',
      heroSubheadline:
        'Controle até 3 adicionais grátis por tamanho, cobrança automática de extras, taxas por bairro e atendimento IA 24h no WhatsApp.',
      categories: {
        espetinho: 'Açaís & Bowls',
        combo: 'Combos & Barcas',
        porcao: 'Taças & Fit',
        acompanhamento: 'Adicionais & Caldas',
        bebida: 'Bebidas & Sucos',
      },
    },
    demoStore: {
      name: 'RCS Prime · Açaí da Mata',
      slug: 'acai-demo',
      description:
        'Polpa pura batida cremosa na hora, frutas frescas selecionadas, granola crocante e cremes especiais.',
      address: 'Av. das Palmeiras, 220 · Centro, São Paulo - SP',
      opening_hours: 'Todos os dias · 13h às 23h',
      products: [
        {
          id: 'prod-1',
          name: 'Açaí Tradicional 500ml',
          category: 'espetinho',
          description: 'Polpa pura batida cremosa com até 3 acompanhamentos grátis à sua escolha.',
          price: 24.9,
          unit_label: '500ml · Até 3 adicionais grátis',
          is_featured: true,
          max_free_extras: 3,
        },
        {
          id: 'prod-2',
          name: 'Taça Morango & Avelã 500ml',
          category: 'porcao',
          description: 'Camadas de açaí artesanal, morangos frescos, creme de avelã e amendoim torrado.',
          price: 29.9,
          unit_label: '500ml · Até 2 adicionais grátis',
          is_featured: true,
          max_free_extras: 2,
        },
        {
          id: 'prod-3',
          name: 'Bowl Tropical Kiwi & Manga 400ml',
          category: 'combo',
          description: 'Leve e refrescante com kiwi fatiado, manga doce, lascas de coco e sementes de chia.',
          price: 26.5,
          unit_label: '400ml · Até 2 adicionais grátis',
          is_featured: true,
          max_free_extras: 2,
        },
        {
          id: 'prod-4',
          name: 'Copo Fit Zero Açúcar 400ml',
          category: 'porcao',
          description: 'Açaí zero açúcar batido com banana, aveia, chia e pasta de amendoim integral.',
          price: 25.9,
          unit_label: '400ml · Zero Açúcar',
          is_featured: false,
          max_free_extras: 2,
        },
      ],
    },
  },
};

export const NICHE_LIST: NicheConfig[] = Object.values(NICHES);

export function isValidNicheId(value: string | null | undefined): value is NicheId {
  return Boolean(value && value in NICHES);
}

export function getNicheConfig(id?: string | null): NicheConfig {
  if (isValidNicheId(id)) return NICHES[id];
  return NICHES.churrascaria;
}

export function resolveInitialNicheId(): NicheId {
  if (typeof window === 'undefined') return 'churrascaria';
  try {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get('nicho');
    if (isValidNicheId(fromQuery)) {
      window.localStorage.setItem(NICHE_STORAGE_KEY, fromQuery);
      return fromQuery;
    }
    const saved = window.localStorage.getItem(NICHE_STORAGE_KEY);
    if (isValidNicheId(saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return 'churrascaria';
}
