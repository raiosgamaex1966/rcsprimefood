const SHARED_DEMO_IMAGE = 'https://rcsprimefood.vercel.app/og-share.jpg';

const DEMO_META = {
  'brasa-demo': {
    title: 'Demonstração · Churrascaria & Espetinhos — RCS Prime Food',
    description:
      'Função Demonstração do RCS Prime Food para Churrascaria: cardápio digital, pedidos por mesa (QR Code) e atendimento WhatsApp IA.',
    image: SHARED_DEMO_IMAGE,
  },
  'assadeira-demo': {
    title: 'Demonstração · Assadeira & Frango Assado — RCS Prime Food',
    description:
      'Função Demonstração do RCS Prime Food para Assadeira: cardápio digital, pedidos por mesa (QR Code) e atendimento WhatsApp IA.',
    image: SHARED_DEMO_IMAGE,
  },
  'salgados-demo': {
    title: 'Demonstração · Salgaderia & Centos — RCS Prime Food',
    description:
      'Função Demonstração do RCS Prime Food para Salgaderia: cardápio digital, pedidos por mesa (QR Code) e atendimento WhatsApp IA.',
    image: SHARED_DEMO_IMAGE,
  },
  'pastel-demo': {
    title: 'Demonstração · Pastelaria Artesanal — RCS Prime Food',
    description:
      'Função Demonstração do RCS Prime Food para Pastelaria: cardápio digital, pedidos por mesa (QR Code) e atendimento WhatsApp IA.',
    image: SHARED_DEMO_IMAGE,
  },
  'sushi-demo': {
    title: 'Demonstração · Sushi & Culinária Japonesa — RCS Prime Food',
    description:
      'Função Demonstração do RCS Prime Food para Sushi: cardápio digital, pedidos por mesa (QR Code) e atendimento WhatsApp IA.',
    image: SHARED_DEMO_IMAGE,
  },
  'burger-demo': {
    title: 'Demonstração · Hamburgueria & Smash — RCS Prime Food',
    description:
      'Função Demonstração do RCS Prime Food para Hamburgueria: cardápio digital, pedidos por mesa (QR Code) e atendimento WhatsApp IA.',
    image: SHARED_DEMO_IMAGE,
  },
  'pizza-demo': {
    title: 'Demonstração · Pizzaria Artesanal — RCS Prime Food',
    description:
      'Função Demonstração do RCS Prime Food para Pizzaria: cardápio digital, pedidos por mesa (QR Code) e atendimento WhatsApp IA.',
    image: SHARED_DEMO_IMAGE,
  },
  'acai-demo': {
    title: 'Demonstração · Açaiteria & Sobremesas — RCS Prime Food',
    description:
      'Função Demonstração do RCS Prime Food para Açaiteria: cardápio digital, pedidos por mesa (QR Code) e atendimento WhatsApp IA.',
    image: SHARED_DEMO_IMAGE,
  },
};

export default async function handler(req, res) {
  const slug = String(req.query.slug || 'brasa-demo').trim();
  const isDemoSlug = Boolean(DEMO_META[slug]) || slug.endsWith('-demo');

  const fallback = DEMO_META[slug] || (isDemoSlug
    ? {
        title: 'Função Demonstração — RCS Prime Food',
        description:
          'Função Demonstração do sistema RCS Prime Food: cardápio digital, pedidos por mesa e WhatsApp IA.',
        image: SHARED_DEMO_IMAGE,
      }
    : {
        title: 'RCS Prime Food — Cardápio Digital & Pedidos WhatsApp',
        description: 'Faça seu pedido direto pelo cardápio digital com confirmação rápida no WhatsApp.',
        image: SHARED_DEMO_IMAGE,
      });

  let meta = { ...fallback };

  if (!isDemoSlug) {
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
  }

  const pageUrl = `https://rcsprimefood.vercel.app/loja/${encodeURIComponent(slug)}`;
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300');
  res.status(200).send(`<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>${esc(meta.title)}</title>
  <meta name="description" content="${esc(meta.description)}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="RCS Prime Food" />
  <meta property="og:url" content="${esc(pageUrl)}" />
  <meta property="og:title" content="${esc(meta.title)}" />
  <meta property="og:description" content="${esc(meta.description)}" />
  <meta property="og:image" content="${esc(meta.image)}" />
  <meta property="og:image:secure_url" content="${esc(meta.image)}" />
  <meta property="og:image:type" content="image/jpeg" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${esc(meta.title)}" />
  <meta name="twitter:description" content="${esc(meta.description)}" />
  <meta name="twitter:image" content="${esc(meta.image)}" />
</head>
<body>
  <script>location.replace(${JSON.stringify(pageUrl)});</script>
</body>
</html>`);
}
