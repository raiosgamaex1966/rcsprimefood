export interface DeliveryZone {
  name: string;
  fee: number;
  eta: string;
}

export type SubscriptionStatus = 'trial' | 'active' | 'suspended';

export interface NicheProfile {
  store_name?: string;
}

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  description: string;
  whatsapp_number: string;
  address: string;
  opening_hours: string;
  logo_url: string;
  banner_url: string;
  delivery_fee_default: number;
  free_delivery_above: number | null;
  min_order_value: number;
  delivery_zones: DeliveryZone[];
  webhook_secret: string;
  allowed_niches?: string[];
  active_niche?: string;
  niche_profiles?: Record<string, NicheProfile>;
  subscription_status?: SubscriptionStatus;
  owner_email?: string;
}

export interface AdminTenant {
  id: string;
  name: string;
  slug: string;
  owner_user_id: string;
  owner_email: string;
  whatsapp_number: string;
  allowed_niches: string[];
  active_niche: string;
  niche_profiles: Record<string, NicheProfile>;
  subscription_status: SubscriptionStatus;
  created_at: string;
  orders_count: number;
  clients_count: number;
}

export interface DemoProductOverride {
  id: string;
  name: string;
  category: ProductCategory;
  description: string;
  price: number;
  unit_label: string;
  image_url: string;
  is_featured?: boolean;
  max_free_extras?: number;
}

export interface DemoOverride {
  niche_id: string;
  store_name: string;
  description: string;
  banner_url: string;
  products: DemoProductOverride[];
  updated_at?: string;
}

export type ProductCategory =
  | 'espetinho'
  | 'porcao'
  | 'combo'
  | 'acompanhamento'
  | 'bebida';

export interface Product {
  id: string;
  tenant_id: string;
  name: string;
  category: ProductCategory;
  description: string;
  price: number;
  unit_label: string;
  image_url: string;
  is_available: boolean;
  is_featured: boolean;
  max_free_extras: number;
  sort_order: number;
}

export interface Client {
  id: string;
  tenant_id: string;
  name: string;
  phone_raw: string;
  phone_sanitized: string;
  address: string;
  neighborhood: string;
  notes: string;
  tags: string[];
  total_orders: number;
  total_spent: number;
  last_order_at: string | null;
  created_at: string;
}

export type OrderStatus = 'novo' | 'preparo' | 'entrega' | 'entregue' | 'cancelado';
export type OrderSource = 'public_page' | 'whatsapp_ai' | 'crm';
export type PaymentMethod = 'pix' | 'cartao' | 'dinheiro';

export interface OrderItem {
  product_id?: string;
  name: string;
  quantity: number;
  unit_price: number;
  extras: string[];
}

export interface Attendant {
  id: string;
  tenant_id: string;
  name: string;
  pin: string;
  is_active: boolean;
  created_at: string;
}

export interface Order {
  id: string;
  tenant_id: string;
  order_code: string;
  client_id: string | null;
  customer_name: string;
  customer_phone_sanitized: string;
  delivery_type: 'delivery' | 'pickup';
  delivery_address: string;
  neighborhood: string;
  payment_method: PaymentMethod;
  change_for: number | null;
  items: OrderItem[];
  subtotal: number;
  delivery_fee: number;
  total: number;
  status: OrderStatus;
  source: OrderSource;
  notes: string;
  table_number?: string;
  attendant_name?: string;
  sent_to_production_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AntiBanSettings {
  antiban_enabled: boolean;
  delay_min_sec: number;
  delay_max_sec: number;
  batch_size: number;
  batch_pause_sec: number;
  hourly_limit: number;
  daily_limit: number;
  quiet_hours_enabled: boolean;
  quiet_start_hour: number;
  quiet_end_hour: number;
  simulate_typing: boolean;
  spintax_enabled: boolean;
  dedup_window_hours: number;
}

export interface EvolutionConfig extends AntiBanSettings {
  base_url: string;
  has_api_key: boolean;
  api_key_masked: string;
  selected_instance: string;
  auto_on_new_client: boolean;
  auto_on_order_created: boolean;
  auto_on_order_status: boolean;
  tpl_new_client: string;
  tpl_order_created: string;
  tpl_order_preparing: string;
  tpl_order_delivery: string;
  tpl_order_done: string;
  usage: {
    sent_last_hour: number;
    sent_today: number;
  };
}

export interface EvolutionInstance {
  instanceName: string;
  status: string;
  ownerJid: string;
  profileName: string;
}

export type MessageEventType =
  | 'manual'
  | 'bulk'
  | 'new_client'
  | 'order_created'
  | 'order_status'
  | 'ai_reply'
  | 'inbound_webhook';

export type MessageStatus = 'sent' | 'failed' | 'queued' | 'received' | 'skipped_antiban';

export interface MessageLog {
  id: string;
  tenant_id: string;
  client_id: string | null;
  order_id: string | null;
  direction: 'outbound' | 'inbound';
  event_type: MessageEventType;
  message: string;
  phone_sanitized: string;
  instance_name: string;
  status: MessageStatus;
  error_detail: string | null;
  delay_applied_ms: number;
  antiban_reason: string | null;
  attempts: number;
  created_at: string;
}

export interface AiAgentConfig {
  enabled: boolean;
  has_openai_key: boolean;
  openai_key_masked: string;
  model: 'gpt-4o-mini' | 'gpt-4.1-mini' | 'gpt-4o' | 'gpt-4.1';
  agent_name: string;
  tone: string;
  temperature: number;
  greeting_message: string;
  system_prompt: string;
  auto_sync_catalog: boolean;
  auto_create_orders: boolean;
  fallback_human_message: string;
}

export type KnowledgeCategory = 'cardapio' | 'entrega' | 'pagamento' | 'promocao' | 'faq';

export interface KnowledgeItem {
  id: string;
  tenant_id: string;
  title: string;
  category: KnowledgeCategory;
  content: string;
  is_active: boolean;
  created_at: string;
}

export interface WorkflowNode {
  id: string;
  type: 'trigger' | 'context' | 'ai' | 'action' | 'reply';
  title: string;
  subtitle: string;
  enabled: boolean;
  config: Record<string, unknown>;
}

export interface WorkflowEdge {
  from: string;
  to: string;
}

export interface WorkflowConfig {
  id?: string;
  name: string;
  is_active: boolean;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

export interface DashboardKpis {
  total_revenue: number;
  total_orders: number;
  open_orders: number;
  avg_ticket: number;
  total_clients: number;
  active_products: number;
  sent_messages: number;
  whatsapp_ai_orders: number;
  public_page_orders: number;
}

export interface CartItem {
  cartId: string;
  product: Product;
  quantity: number;
  extras: Product[];
  unitPrice: number;
}
