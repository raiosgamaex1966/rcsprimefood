-- ============================================================================
-- BrasaViva (prefixo bv_) — Migration Inicial Completa
-- CRM + Loja Pública de Churrasquinho + Evolution API + Anti-Ban + IA OpenAI
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Workspaces / Lojas (Tenants)
CREATE TABLE IF NOT EXISTS public.bv_tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  owner_user_id uuid NOT NULL,
  description text NOT NULL DEFAULT 'Churrasquinho na brasa feito na hora com espetinhos selecionados, farofa crocante e vinagrete fresco.',
  whatsapp_number text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  opening_hours text NOT NULL DEFAULT 'Ter a Dom · 18h às 23h30',
  logo_url text DEFAULT '',
  banner_url text DEFAULT '',
  delivery_fee_default numeric(10,2) NOT NULL DEFAULT 7.00,
  free_delivery_above numeric(10,2) DEFAULT 80.00,
  min_order_value numeric(10,2) NOT NULL DEFAULT 20.00,
  delivery_zones jsonb NOT NULL DEFAULT '[{"name":"Centro","fee":5.00,"eta":"25-35 min"},{"name":"Jardins","fee":7.00,"eta":"30-45 min"},{"name":"Vila Nova","fee":9.00,"eta":"35-50 min"}]'::jsonb,
  webhook_secret text NOT NULL DEFAULT encode(gen_random_bytes(24), 'hex'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Membros do Workspace (Controle Multi-Tenant + RBAC)
CREATE TABLE IF NOT EXISTS public.bv_tenant_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.bv_tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  role text NOT NULL CHECK (role IN ('owner', 'admin', 'staff')) DEFAULT 'owner',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, user_id)
);

CREATE INDEX IF NOT EXISTS bv_tenant_members_user_idx
  ON public.bv_tenant_members (user_id);

-- 3. Cardápio / Produtos (Churrasquinho)
CREATE TABLE IF NOT EXISTS public.bv_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.bv_tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  category text NOT NULL CHECK (category IN ('espetinho', 'porcao', 'combo', 'acompanhamento', 'bebida')) DEFAULT 'espetinho',
  description text NOT NULL DEFAULT '',
  price numeric(10,2) NOT NULL CHECK (price >= 0),
  unit_label text NOT NULL DEFAULT 'Unidade',
  image_url text DEFAULT '',
  is_available boolean NOT NULL DEFAULT true,
  is_featured boolean NOT NULL DEFAULT false,
  max_free_extras integer NOT NULL DEFAULT 2,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS bv_products_tenant_sort_idx
  ON public.bv_products (tenant_id, sort_order, created_at);

-- 4. Clientes CRM (Chave única por telefone BR sanitizado)
CREATE TABLE IF NOT EXISTS public.bv_clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.bv_tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  phone_raw text NOT NULL,
  phone_sanitized text NOT NULL,
  address text NOT NULL DEFAULT '',
  neighborhood text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  tags text[] NOT NULL DEFAULT ARRAY[]::text[],
  total_orders integer NOT NULL DEFAULT 0,
  total_spent numeric(12,2) NOT NULL DEFAULT 0.00,
  last_order_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, phone_sanitized)
);

CREATE INDEX IF NOT EXISTS bv_clients_tenant_updated_idx
  ON public.bv_clients (tenant_id, updated_at DESC);

-- 5. Pedidos (Kanban: Loja Pública + WhatsApp IA + CRM)
CREATE TABLE IF NOT EXISTS public.bv_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.bv_tenants(id) ON DELETE CASCADE,
  order_code text NOT NULL,
  client_id uuid REFERENCES public.bv_clients(id) ON DELETE SET NULL,
  customer_name text NOT NULL,
  customer_phone_sanitized text NOT NULL,
  delivery_type text NOT NULL CHECK (delivery_type IN ('delivery', 'pickup')) DEFAULT 'delivery',
  delivery_address text NOT NULL DEFAULT '',
  neighborhood text NOT NULL DEFAULT '',
  payment_method text NOT NULL CHECK (payment_method IN ('pix', 'cartao', 'dinheiro')) DEFAULT 'pix',
  change_for numeric(10,2),
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  subtotal numeric(10,2) NOT NULL DEFAULT 0.00,
  delivery_fee numeric(10,2) NOT NULL DEFAULT 0.00,
  total numeric(10,2) NOT NULL DEFAULT 0.00,
  status text NOT NULL CHECK (status IN ('novo', 'preparo', 'entrega', 'entregue', 'cancelado')) DEFAULT 'novo',
  source text NOT NULL CHECK (source IN ('public_page', 'whatsapp_ai', 'crm')) DEFAULT 'public_page',
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS bv_orders_tenant_status_idx
  ON public.bv_orders (tenant_id, status, created_at DESC);

-- 6. Configuração da Evolution API + Eventos Automáticos + 13 Parâmetros Anti-Ban
CREATE TABLE IF NOT EXISTS public.bv_evolution_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL UNIQUE REFERENCES public.bv_tenants(id) ON DELETE CASCADE,
  base_url text NOT NULL DEFAULT '',
  api_key text NOT NULL DEFAULT '',
  selected_instance text NOT NULL DEFAULT '',
  auto_on_new_client boolean NOT NULL DEFAULT false,
  auto_on_order_created boolean NOT NULL DEFAULT true,
  auto_on_order_status boolean NOT NULL DEFAULT true,
  tpl_new_client text NOT NULL DEFAULT 'Olá {{nome}}! Seja bem-vindo(a) à {{loja}}. Quando bater aquela vontade de churrasquinho na brasa, é só chamar por aqui!',
  tpl_order_created text NOT NULL DEFAULT 'Olá {{nome}}! Recebemos seu pedido #{{codigo}} no valor de {{total}}. Já acendemos a brasa para o preparo!',
  tpl_order_preparing text NOT NULL DEFAULT 'Fogo na brasa! Seu pedido #{{codigo}} já está sendo assado na {{loja}}.',
  tpl_order_delivery text NOT NULL DEFAULT 'Oba, {{nome}}! Seu pedido #{{codigo}} acabou de sair quentinho para entrega.',
  tpl_order_done text NOT NULL DEFAULT 'Pedido #{{codigo}} entregue! Bom apetite e obrigado por escolher a {{loja}}.',
  antiban_enabled boolean NOT NULL DEFAULT true,
  delay_min_sec integer NOT NULL DEFAULT 8,
  delay_max_sec integer NOT NULL DEFAULT 18,
  batch_size integer NOT NULL DEFAULT 10,
  batch_pause_sec integer NOT NULL DEFAULT 45,
  hourly_limit integer NOT NULL DEFAULT 35,
  daily_limit integer NOT NULL DEFAULT 120,
  quiet_hours_enabled boolean NOT NULL DEFAULT true,
  quiet_start_hour integer NOT NULL DEFAULT 22,
  quiet_end_hour integer NOT NULL DEFAULT 8,
  simulate_typing boolean NOT NULL DEFAULT true,
  spintax_enabled boolean NOT NULL DEFAULT true,
  dedup_window_hours integer NOT NULL DEFAULT 24,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 7. Histórico e Auditoria de Mensagens (Inbound + Outbound + Anti-Ban)
CREATE TABLE IF NOT EXISTS public.bv_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.bv_tenants(id) ON DELETE CASCADE,
  client_id uuid REFERENCES public.bv_clients(id) ON DELETE SET NULL,
  order_id uuid REFERENCES public.bv_orders(id) ON DELETE SET NULL,
  direction text NOT NULL CHECK (direction IN ('outbound', 'inbound')) DEFAULT 'outbound',
  event_type text NOT NULL CHECK (event_type IN ('manual', 'bulk', 'new_client', 'order_created', 'order_status', 'ai_reply', 'inbound_webhook')) DEFAULT 'manual',
  message text NOT NULL,
  phone_sanitized text NOT NULL,
  instance_name text NOT NULL DEFAULT '',
  status text NOT NULL CHECK (status IN ('sent', 'failed', 'queued', 'received', 'skipped_antiban')) DEFAULT 'sent',
  error_detail text,
  delay_applied_ms integer NOT NULL DEFAULT 0,
  antiban_reason text,
  attempts integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS bv_messages_tenant_created_idx
  ON public.bv_messages (tenant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS bv_messages_antiban_quota_idx
  ON public.bv_messages (tenant_id, direction, status, created_at DESC);

-- 8. Configuração do Agente IA (OpenAI por Tenant)
CREATE TABLE IF NOT EXISTS public.bv_ai_agent_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL UNIQUE REFERENCES public.bv_tenants(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT true,
  openai_api_key text NOT NULL DEFAULT '',
  model text NOT NULL DEFAULT 'gpt-4o-mini',
  agent_name text NOT NULL DEFAULT 'Beto · Atendente da Brasa',
  tone text NOT NULL DEFAULT 'Simpático, ágil, acolhedor e objetivo',
  temperature numeric(3,2) NOT NULL DEFAULT 0.40,
  greeting_message text NOT NULL DEFAULT 'Fala! Bem-vindo ao nosso churrasquinho na brasa. Posso te mandar o cardápio ou já anotar seu pedido?',
  system_prompt text NOT NULL DEFAULT 'Você é especialista em atendimento de pedidos de churrasquinho no WhatsApp. Use exclusivamente o cardápio, valores, acompanhamentos e taxas de entrega cadastrados no painel. Pergunte o ponto da carne quando relevante, confirme acompanhamentos, endereço ou retirada e forma de pagamento antes de fechar.',
  auto_sync_catalog boolean NOT NULL DEFAULT true,
  auto_create_orders boolean NOT NULL DEFAULT true,
  fallback_human_message text NOT NULL DEFAULT 'Vou chamar um atendente humano aqui da churrasqueira para continuar com você em instantes!',
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 9. Base de Conhecimento (FAQ / Regras / Promoções)
CREATE TABLE IF NOT EXISTS public.bv_knowledge_base (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.bv_tenants(id) ON DELETE CASCADE,
  title text NOT NULL,
  category text NOT NULL CHECK (category IN ('cardapio', 'entrega', 'pagamento', 'promocao', 'faq')) DEFAULT 'faq',
  content text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 10. Workflow Visual (5 Nós configuráveis do Fluxo WhatsApp IA)
CREATE TABLE IF NOT EXISTS public.bv_workflows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL UNIQUE REFERENCES public.bv_tenants(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT 'Fluxo Principal · Pedidos WhatsApp IA',
  is_active boolean NOT NULL DEFAULT true,
  nodes jsonb NOT NULL DEFAULT '[]'::jsonb,
  edges jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 11. Memória de Conversa WhatsApp por Telefone
CREATE TABLE IF NOT EXISTS public.bv_conversation_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.bv_tenants(id) ON DELETE CASCADE,
  phone_sanitized text NOT NULL,
  messages jsonb NOT NULL DEFAULT '[]'::jsonb,
  draft_order jsonb,
  handoff_to_human boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, phone_sanitized)
);

-- ============================================================================
-- Row Level Security (RLS) — Acesso Exclusivo via Edge Functions (Service Role)
-- ============================================================================
ALTER TABLE public.bv_tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bv_tenant_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bv_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bv_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bv_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bv_evolution_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bv_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bv_ai_agent_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bv_knowledge_base ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bv_workflows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bv_conversation_sessions ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'bv_tenants',
    'bv_tenant_members',
    'bv_products',
    'bv_clients',
    'bv_orders',
    'bv_evolution_config',
    'bv_messages',
    'bv_ai_agent_config',
    'bv_knowledge_base',
    'bv_workflows',
    'bv_conversation_sessions'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', tbl || '_server_only', tbl);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL USING (false) WITH CHECK (false);',
      tbl || '_server_only',
      tbl
    );
  END LOOP;
END $$;

-- ============================================================================
-- Storage Bucket para Mídias do Cardápio e Identidade da Loja (bv-media)
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'bv-media',
  'bv-media',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO UPDATE
SET public = true,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
