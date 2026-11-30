const DEMO_META = {
  'brasa-demo': {
    title: 'RCS Prime · Brasa Demo — Churrascaria & Espetinhos',
    description: 'Espetinhos artesanais assados na brasa, acompanhados de farofa crocante e vinagrete. Peça online!',
    image: 'https://rcsprimefood.vercel.app/og-share.jpg',
  },
  'assadeira-demo': {
    title: 'RCS Prime · Assadeira Dourada — Frango Assado',
    description: 'Frango assado na brasa com tempero caseiro, costela suína e combos de domingo. Peça online!',
    image: 'https://rcsprimefood.vercel.app/assets/demo/assadeira/Brasa01.jpg',
  },
  'salgados-demo': {
    title: 'RCS Prime · Salgados Express — Salgaderia & Centos',
    description: 'Salgados sequinhos e crocantes feitos na hora: coxinhas, bolinhas de queijo, kibes e centos para festa.',
    image: 'https://rcsprimefood.vercel.app/assets/demo/salgaderia/salgados_hero_platter_1795578290407.jpg',
  },
  'pastel-demo': {
    title: 'RCS Prime · MassaFina Demo — Pastelaria Artesanal',
    description: 'Massa crocante frita na hora, recheios generosos e caldo de cana gelado. Peça online!',
    image: 'https://rcsprimefood.vercel.app/assets/demo/pastelaria/pastel_salgado_1795574724609.jpg',
  },
  'sushi-demo': {
    title: 'RCS Prime · KuroSushi Demo — Culinária Japonesa',
    description: 'Salmão fresco selecionado diariamente, combinados especiais do sushiman, temakis e hot rolls.',
    image: 'https://rcsprimefood.vercel.app/assets/demo/sushi/sushi_hero_omakase_1795577951489.jpg',
  },
  'burger-demo': {
    title: 'RCS Prime · Burger Demo — Hamburgueria & Smash',
    description: 'Blends artesanais prensados na chapa quente, pão brioche e maionese defumada da casa.',
    image: 'https://rcsprimefood.vercel.app/assets/demo/hamburgueria/hero_artisan_burger_1795565385387.jpg',
  },
  'pizza-demo': {
    title: 'RCS Prime · Forneria Demo — Pizzaria Artesanal',
    description: 'Massa de fermentação natural 48h, molho pelati italiano e assamento em forno a lenha.',
    image: 'https://rcsprimefood.vercel.app/assets/demo/pizzaria/hero_artisan_pizza_1795565118956.jpg',
  },
  'acai-demo': {
    title: 'RCS Prime · Açaí da Mata — Açaiteria & Sobremesas',
    description: 'Polpa pura batida cremosa na hora, frutas frescas selecionadas, granola crocante e cremes especiais.',
    image: 'https://rcsprimefood.vercel.app/assets/demo/acaiteria/acai_hero_banner_1795565376304.jpg',
  },
};

export default async function handler(req, res) {
  const slug = String(req.query.slug || 'brasa-demo').trim();
  const fallback = DEMO_META[slug] || {
    title: 'RCS Prime Food — Cardápio Digital & Pedidos WhatsApp',
    description: 'Faça seu pedido direto pelo cardápio digital com confirmação rápida no WhatsApp.',
    image: 'https://rcsprimefood.vercel.app/og-share.jpg',
  };

  let meta = { ...fallback };
  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  if (supabaseUrl) {
    try {
      const resp = await fetch(
        `${supabaseUrl}/functions/v1/bv-public-store?slug=${encodeURIComponent(slug)}`,
      );
      if (resp.ok) {
        const json = await resp.json();
        const store = json?.data?.store;
        if (store?.name) {
          meta.title = store.name;
          if (store.description) meta.description = store.description;
          if (store.banner_url && store.banner_url.startsWith('http')) {
            meta.image = store.banner_url;
          } else if (store.banner_url && store.banner_url.startsWith('/')) {
            meta.image = `https://rcsprimefood.vercel.app${store.banner_url}`;
          }
        }
      }
    } catch {
      // keep fallback meta
    }
  }

  const pageUrl = `https://rcsprimefood.vercel.app/loja/${encodeURIComponent(slug)}`;
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.status(200).send(`<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>${esc(meta.title)}</title>
  <meta name="description" content="${esc(meta.description)}" />
  <meta property="og:type" content="website" />
  <meta property="og:url" content="${esc(pageUrl)}" />
  <meta property="og:title" content="${esc(meta.title)}" />
  <meta property="og:description" content="${esc(meta.description)}" />
  <meta property="og:image" content="${esc(meta.image)}" />
  <meta property="og:image:type" content="image/jpeg" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:image" content="${esc(meta.image)}" />
</head>
<body>
  <script>location.replace(${JSON.stringify(pageUrl)});</script>
</body>
</html>`);
}
