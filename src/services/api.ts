import type {
  AdminTenant,
  AiAgentConfig,
  Attendant,
  Client,
  DashboardKpis,
  DemoOverride,
  EvolutionConfig,
  EvolutionInstance,
  KnowledgeItem,
  MessageLog,
  Order,
  OrderStatus,
  Product,
  SubscriptionStatus,
  WorkflowConfig,
  Workspace,
} from '../types';
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabaseAuth } from './supabaseClient';
import {
  DEMO_AI_CONFIG,
  DEMO_CLIENTS,
  DEMO_EVOLUTION_CONFIG,
  DEMO_INSTANCES,
  DEMO_KNOWLEDGE,
  DEMO_MESSAGES,
  DEMO_ORDERS,
  DEMO_PRODUCTS,
  DEMO_WORKFLOW,
  DEMO_WORKSPACE,
  buildDemoProductsForNiche,
  buildDemoWorkspaceForNiche,
} from './demoData';
import { NICHE_LIST, resolveInitialNicheId, type NicheId } from '../config/niches';
import { sanitizePhoneNumber } from '../utils/phone';
import {
  clampAntiBanSettings,
  evaluateAntiBanGuard,
  getBrasiliaHour,
  resolveSpintax,
} from '../utils/antiban';
import {
  calculateDeliveryFee,
  calculateItemUnitPrice,
  formatCurrencyBRL,
  renderTemplate,
} from '../utils/orderMath';

// ============================================================================
// Estado mutável em memória APENAS para o Modo Demonstração
// ============================================================================
interface DemoState {
  workspace: Workspace;
  products: Product[];
  clients: Client[];
  orders: Order[];
  attendants: Attendant[];
  evolution: EvolutionConfig;
  messages: MessageLog[];
  aiConfig: AiAgentConfig;
  knowledge: KnowledgeItem[];
  workflow: WorkflowConfig;
}

function cloneDemoState(): DemoState {
  const activeNiche = resolveInitialNicheId();
  const ws = buildDemoWorkspaceForNiche(activeNiche);
  return structuredClone({
    workspace: ws,
    products: buildDemoProductsForNiche(activeNiche),
    clients: DEMO_CLIENTS,
    orders: DEMO_ORDERS,
    attendants: [
      {
        id: 'att-demo-1',
        tenant_id: ws.id,
        name: 'João (Garçom)',
        pin: '1234',
        is_active: true,
        created_at: new Date().toISOString(),
      },
      {
        id: 'att-demo-2',
        tenant_id: ws.id,
        name: 'Maria (Atendente)',
        pin: '5678',
        is_active: true,
        created_at: new Date().toISOString(),
      },
    ],
    evolution: DEMO_EVOLUTION_CONFIG,
    messages: DEMO_MESSAGES,
    aiConfig: DEMO_AI_CONFIG,
    knowledge: DEMO_KNOWLEDGE,
    workflow: DEMO_WORKFLOW,
  });
}

let demoState: DemoState = cloneDemoState();

export function resetDemoState(): void {
  demoState = cloneDemoState();
}

export function syncDemoStateWithNiche(nicheId: NicheId): void {
  demoState = structuredClone({
    ...demoState,
    workspace: buildDemoWorkspaceForNiche(nicheId),
    products: buildDemoProductsForNiche(nicheId),
  });
}

export function getDemoStateSnapshot(): DemoState {
  return demoState;
}

// ============================================================================
// Chamadas HTTP exclusivamente às Supabase Edge Functions (bv-*)
// ============================================================================
async function getAccessToken(): Promise<string | null> {
  const { data } = await supabaseAuth.auth.getSession();
  return data.session?.access_token ?? null;
}

async function callEdgeFunction<T>(
  fnName: string,
  options: {
    method?: string;
    query?: Record<string, string>;
    body?: unknown;
    authRequired?: boolean;
  } = {},
): Promise<T> {
  const { method = 'GET', query, body, authRequired = true } = options;
  const qs = query ? `?${new URLSearchParams(query).toString()}` : '';
  const url = `${SUPABASE_URL}/functions/v1/${fnName}${qs}`;

  const headers: Record<string, string> = {
    apikey: SUPABASE_ANON_KEY,
  };

  if (authRequired) {
    const token = await getAccessToken();
    if (!token) {
      throw new Error('Sessão expirada. Faça login novamente.');
    }
    headers.Authorization = `Bearer ${token}`;
  }

  let fetchBody: BodyInit | undefined;
  if (body instanceof FormData) {
    fetchBody = body;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    fetchBody = JSON.stringify(body);
  }

  const resp = await fetch(url, {
    method,
    headers,
    body: fetchBody,
  });

  const payload = await resp.json().catch(() => ({ data: null, error: 'Resposta inválida do servidor.' }));

  if (!resp.ok || payload.error) {
    const err = new Error(payload.error || `Erro HTTP ${resp.status}`) as Error & {
      status?: number;
      data?: unknown;
    };
    err.status = resp.status;
    err.data = payload.data;
    throw err;
  }

  return payload.data as T;
}

// ============================================================================
// API Unificada (Real Supabase Edge Functions vs. Modo Demonstração explícito)
// ============================================================================
export function createApiClient(isDemo: boolean) {
  return {
    // ── Workspace ────────────────────────────────────────────────────────────
    async getWorkspace(): Promise<{
      workspace: Workspace | null;
      needs_onboarding: boolean;
      is_super_admin?: boolean;
    }> {
      if (isDemo) {
        return { workspace: demoState.workspace, needs_onboarding: false, is_super_admin: true };
      }
      return callEdgeFunction('bv-workspace', { method: 'GET' });
    },

    async createWorkspace(payload: {
      name: string;
      slug?: string;
      whatsapp_number?: string;
      address?: string;
      opening_hours?: string;
      active_niche?: string;
    }): Promise<{ workspace: Workspace }> {
      if (isDemo) {
        demoState.workspace = { ...demoState.workspace, ...payload };
        return { workspace: demoState.workspace };
      }
      return callEdgeFunction('bv-workspace', { method: 'POST', body: payload });
    },

    async updateWorkspace(payload: Partial<Workspace>): Promise<{ workspace: Workspace }> {
      if (isDemo) {
        demoState.workspace = { ...demoState.workspace, ...payload };
        return { workspace: demoState.workspace };
      }
      return callEdgeFunction('bv-workspace', { method: 'PUT', body: payload });
    },

    // ── Super Admin (SaaS) ───────────────────────────────────────────────────
    async getAdminTenants(): Promise<{
      tenants: AdminTenant[];
      demo_overrides?: DemoOverride[];
      is_super_admin: boolean;
    }> {
      if (isDemo) {
        return {
          is_super_admin: true,
          demo_overrides: [],
          tenants: [
            {
              id: demoState.workspace.id,
              name: demoState.workspace.name,
              slug: demoState.workspace.slug,
              owner_user_id: 'demo-user',
              owner_email: 'admin@rcsprimefood.com.br',
              whatsapp_number: demoState.workspace.whatsapp_number,
              allowed_niches: demoState.workspace.allowed_niches ?? ['churrascaria', 'pizzaria', 'pastelaria'],
              active_niche: demoState.workspace.active_niche ?? 'churrascaria',
              niche_profiles: demoState.workspace.niche_profiles ?? {},
              subscription_status: demoState.workspace.subscription_status ?? 'active',
              created_at: new Date().toISOString(),
              orders_count: demoState.orders.length,
              clients_count: demoState.clients.length,
            },
          ],
        };
      }
      return callEdgeFunction('bv-admin', { method: 'GET' });
    },

    async updateAdminTenant(payload: {
      tenant_id: string;
      allowed_niches?: string[];
      active_niche?: string;
      subscription_status?: SubscriptionStatus;
    }): Promise<{ tenant: AdminTenant }> {
      if (isDemo) {
        demoState.workspace = {
          ...demoState.workspace,
          allowed_niches: payload.allowed_niches ?? demoState.workspace.allowed_niches,
          active_niche: payload.active_niche ?? demoState.workspace.active_niche,
          subscription_status: payload.subscription_status ?? demoState.workspace.subscription_status,
        };
        return {
          tenant: {
            id: demoState.workspace.id,
            name: demoState.workspace.name,
            slug: demoState.workspace.slug,
            owner_user_id: 'demo-user',
            owner_email: 'admin@rcsprimefood.com.br',
            whatsapp_number: demoState.workspace.whatsapp_number,
            allowed_niches: demoState.workspace.allowed_niches ?? ['churrascaria'],
            active_niche: demoState.workspace.active_niche ?? 'churrascaria',
            niche_profiles: demoState.workspace.niche_profiles ?? {},
            subscription_status: demoState.workspace.subscription_status ?? 'active',
            created_at: new Date().toISOString(),
            orders_count: demoState.orders.length,
            clients_count: demoState.clients.length,
          },
        };
      }
      return callEdgeFunction('bv-admin', { method: 'PATCH', body: payload });
    },

    async saveDemoOverride(payload: DemoOverride): Promise<{ override: DemoOverride }> {
      if (isDemo) {
        return { override: payload };
      }
      return callEdgeFunction('bv-admin', { method: 'PUT', body: payload });
    },

    async uploadDemoImage(file: File, nicheId: string): Promise<{ url: string }> {
      if (isDemo) {
        return { url: URL.createObjectURL(file) };
      }
      const token = await getAccessToken();
      if (!token) throw new Error('Sessão expirada. Faça login novamente.');
      const form = new FormData();
      form.append('file', file);
      form.append('niche_id', nicheId);
      const res = await fetch(`${SUPABASE_URL}/functions/v1/bv-admin`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${token}`,
        },
        body: form,
      });
      const json = await res.json();
      if (!res.ok || json.error) {
        throw new Error(json.error || 'Erro ao enviar imagem.');
      }
      return json.data;
    },

    // ── Dashboard ────────────────────────────────────────────────────────────
    async getDashboard(): Promise<{ kpis: DashboardKpis; recent_orders: Order[] }> {
      if (isDemo) {
        const active = demoState.orders.filter((o) => o.status !== 'cancelado');
        const totalRev = active.reduce((acc, o) => acc + o.total, 0);
        return {
          kpis: {
            total_revenue: totalRev,
            total_orders: active.length,
            open_orders: demoState.orders.filter(
              (o) => o.status === 'novo' || o.status === 'preparo' || o.status === 'entrega',
            ).length,
            avg_ticket: active.length > 0 ? totalRev / active.length : 0,
            total_clients: demoState.clients.length,
            active_products: demoState.products.filter((p) => p.is_available).length,
            sent_messages: demoState.messages.filter(
              (m) => m.direction === 'outbound' && m.status === 'sent',
            ).length,
            whatsapp_ai_orders: active.filter((o) => o.source === 'whatsapp_ai').length,
            public_page_orders: active.filter((o) => o.source === 'public_page').length,
          },
          recent_orders: demoState.orders.slice(0, 8),
        };
      }
      return callEdgeFunction('bv-crm', { method: 'GET', query: { resource: 'dashboard' } });
    },

    // ── Products ─────────────────────────────────────────────────────────────
    async getProducts(): Promise<Product[]> {
      if (isDemo) return [...demoState.products];
      return callEdgeFunction('bv-crm', { method: 'GET', query: { resource: 'products' } });
    },

    async createProduct(payload: Partial<Product>): Promise<Product> {
      if (isDemo) {
        const prod: Product = {
          id: `prod-${Date.now()}`,
          tenant_id: demoState.workspace.id,
          name: String(payload.name || '').trim(),
          category: payload.category || 'espetinho',
          description: payload.description || '',
          price: Number(payload.price || 0),
          unit_label: payload.unit_label || 'Unidade',
          image_url: payload.image_url || '',
          is_available: payload.is_available !== false,
          is_featured: Boolean(payload.is_featured),
          max_free_extras: Number(payload.max_free_extras ?? 2),
          sort_order: demoState.products.length + 1,
        };
        demoState.products = [...demoState.products, prod];
        return prod;
      }
      return callEdgeFunction('bv-crm', {
        method: 'POST',
        query: { resource: 'products' },
        body: payload,
      });
    },

    async updateProduct(id: string, payload: Partial<Product>): Promise<Product> {
      if (isDemo) {
        demoState.products = demoState.products.map((p) =>
          p.id === id ? { ...p, ...payload } : p,
        );
        return demoState.products.find((p) => p.id === id)!;
      }
      return callEdgeFunction('bv-crm', {
        method: 'PATCH',
        query: { resource: 'products', id },
        body: payload,
      });
    },

    async deleteProduct(id: string): Promise<void> {
      if (isDemo) {
        demoState.products = demoState.products.filter((p) => p.id !== id);
        return;
      }
      await callEdgeFunction('bv-crm', {
        method: 'DELETE',
        query: { resource: 'products', id },
      });
    },

    // ── Clients ──────────────────────────────────────────────────────────────
    async getClients(): Promise<Client[]> {
      if (isDemo) return [...demoState.clients];
      return callEdgeFunction('bv-crm', { method: 'GET', query: { resource: 'clients' } });
    },

    async saveClient(payload: {
      name: string;
      phone: string;
      address?: string;
      neighborhood?: string;
      notes?: string;
      tags?: string[];
      notify_whatsapp?: boolean;
    }): Promise<{ client: Client; welcome_dispatched: boolean }> {
      if (isDemo) {
        const check = sanitizePhoneNumber(payload.phone);
        if (!check.valid || !check.sanitized) {
          throw new Error(check.error || 'Número brasileiro inválido.');
        }
        const existing = demoState.clients.find((c) => c.phone_sanitized === check.sanitized);
        const client: Client = existing
          ? {
              ...existing,
              name: payload.name.trim(),
              phone_raw: payload.phone,
              address: payload.address ?? existing.address,
              neighborhood: payload.neighborhood ?? existing.neighborhood,
              notes: payload.notes ?? existing.notes,
              tags: payload.tags ?? existing.tags,
            }
          : {
              id: `cli-${Date.now()}`,
              tenant_id: demoState.workspace.id,
              name: payload.name.trim(),
              phone_raw: payload.phone,
              phone_sanitized: check.sanitized,
              address: payload.address ?? '',
              neighborhood: payload.neighborhood ?? '',
              notes: payload.notes ?? '',
              tags: payload.tags ?? [],
              total_orders: 0,
              total_spent: 0,
              last_order_at: null,
              created_at: new Date().toISOString(),
            };

        demoState.clients = existing
          ? demoState.clients.map((c) => (c.id === client.id ? client : c))
          : [client, ...demoState.clients];

        let welcomeDispatched = false;
        if (!existing && payload.notify_whatsapp !== false && demoState.evolution.auto_on_new_client) {
          const msgText = renderTemplate(demoState.evolution.tpl_new_client, {
            nome: client.name,
            loja: demoState.workspace.name,
          });
          demoState.messages = [
            {
              id: `msg-${Date.now()}`,
              tenant_id: demoState.workspace.id,
              client_id: client.id,
              order_id: null,
              direction: 'outbound',
              event_type: 'new_client',
              message: msgText,
              phone_sanitized: client.phone_sanitized,
              instance_name: demoState.evolution.selected_instance,
              status: 'sent',
              error_detail: null,
              delay_applied_ms: 1400,
              antiban_reason: null,
              attempts: 1,
              created_at: new Date().toISOString(),
            },
            ...demoState.messages,
          ];
          demoState.evolution.usage.sent_last_hour += 1;
          demoState.evolution.usage.sent_today += 1;
          welcomeDispatched = true;
        }
        return { client, welcome_dispatched: welcomeDispatched };
      }
      return callEdgeFunction('bv-crm', {
        method: 'POST',
        query: { resource: 'clients' },
        body: payload,
      });
    },

    async deleteClient(id: string): Promise<void> {
      if (isDemo) {
        demoState.clients = demoState.clients.filter((c) => c.id !== id);
        return;
      }
      await callEdgeFunction('bv-crm', {
        method: 'DELETE',
        query: { resource: 'clients', id },
      });
    },

    // ── Orders Kanban ────────────────────────────────────────────────────────
    async getOrders(): Promise<Order[]> {
      if (isDemo) return [...demoState.orders];
      return callEdgeFunction('bv-crm', { method: 'GET', query: { resource: 'orders' } });
    },

    async createCrmOrder(payload: {
      customer_name: string;
      customer_phone: string;
      delivery_type: 'delivery' | 'pickup';
      delivery_address: string;
      neighborhood: string;
      payment_method: 'pix' | 'cartao' | 'dinheiro';
      delivery_fee: number;
      notes: string;
      items: Array<{ name: string; quantity: number; unit_price: number; extras: string[] }>;
    }): Promise<Order> {
      if (isDemo) {
        const check = sanitizePhoneNumber(payload.customer_phone);
        if (!check.valid || !check.sanitized) {
          throw new Error(check.error || 'Telefone inválido.');
        }
        const subtotal = payload.items.reduce((s, i) => s + i.quantity * i.unit_price, 0);
        const deliveryFee = payload.delivery_type === 'pickup' ? 0 : payload.delivery_fee;
        const order: Order = {
          id: `ord-${Date.now()}`,
          tenant_id: demoState.workspace.id,
          order_code: `BV-${Math.floor(1000 + Math.random() * 9000)}`,
          client_id: null,
          customer_name: payload.customer_name,
          customer_phone_sanitized: check.sanitized,
          delivery_type: payload.delivery_type,
          delivery_address: payload.delivery_address,
          neighborhood: payload.neighborhood,
          payment_method: payload.payment_method,
          change_for: null,
          items: payload.items,
          subtotal,
          delivery_fee: deliveryFee,
          total: subtotal + deliveryFee,
          status: 'novo',
          source: 'crm',
          notes: payload.notes,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        demoState.orders = [order, ...demoState.orders];
        return order;
      }
      return callEdgeFunction('bv-crm', {
        method: 'POST',
        query: { resource: 'orders' },
        body: payload,
      });
    },

    async updateOrderStatus(
      id: string,
      status: OrderStatus,
      notifyWhatsapp = true,
    ): Promise<{ order: Order; whatsapp_sent: boolean; whatsapp_error: string | null }> {
      if (isDemo) {
        let updatedOrder: Order | null = null;
        demoState.orders = demoState.orders.map((o) => {
          if (o.id === id) {
            updatedOrder = { ...o, status, updated_at: new Date().toISOString() };
            return updatedOrder;
          }
          return o;
        });
        if (!updatedOrder) throw new Error('Pedido não encontrado.');
        const ord = updatedOrder as Order;

        let whatsappSent = false;
        if (
          notifyWhatsapp &&
          demoState.evolution.auto_on_order_status &&
          status !== 'novo' &&
          status !== 'cancelado'
        ) {
          const tplMap: Record<string, string> = {
            preparo: demoState.evolution.tpl_order_preparing,
            entrega: demoState.evolution.tpl_order_delivery,
            entregue: demoState.evolution.tpl_order_done,
          };
          const tpl = tplMap[status];
          if (tpl) {
            const text = renderTemplate(tpl, {
              nome: ord.customer_name,
              codigo: ord.order_code,
              total: formatCurrencyBRL(ord.total),
              loja: demoState.workspace.name,
            });
            demoState.messages = [
              {
                id: `msg-${Date.now()}`,
                tenant_id: demoState.workspace.id,
                client_id: ord.client_id,
                order_id: ord.id,
                direction: 'outbound',
                event_type: 'order_status',
                message: text,
                phone_sanitized: ord.customer_phone_sanitized,
                instance_name: demoState.evolution.selected_instance,
                status: 'sent',
                error_detail: null,
                delay_applied_ms: 1550,
                antiban_reason: null,
                attempts: 1,
                created_at: new Date().toISOString(),
              },
              ...demoState.messages,
            ];
            demoState.evolution.usage.sent_last_hour += 1;
            demoState.evolution.usage.sent_today += 1;
            whatsappSent = true;
          }
        }
        return { order: ord, whatsapp_sent: whatsappSent, whatsapp_error: null };
      }
      return callEdgeFunction('bv-crm', {
        method: 'PATCH',
        query: { resource: 'orders', id },
        body: { status, notify_whatsapp: notifyWhatsapp },
      });
    },

    // ── Attendants (Garçons / Atendentes) ────────────────────────────────────
    async getAttendants(): Promise<Attendant[]> {
      if (isDemo) return [...demoState.attendants];
      return callEdgeFunction('bv-crm', { method: 'GET', query: { resource: 'attendants' } });
    },

    async createAttendant(payload: { name: string; pin: string }): Promise<Attendant> {
      if (isDemo) {
        const att: Attendant = {
          id: `att-${Date.now()}`,
          tenant_id: demoState.workspace.id,
          name: payload.name.trim(),
          pin: payload.pin.replace(/\D/g, '').slice(0, 6),
          is_active: true,
          created_at: new Date().toISOString(),
        };
        demoState.attendants = [...demoState.attendants, att];
        return att;
      }
      return callEdgeFunction('bv-crm', {
        method: 'POST',
        query: { resource: 'attendants' },
        body: payload,
      });
    },

    async updateAttendant(id: string, payload: Partial<Attendant>): Promise<Attendant> {
      if (isDemo) {
        demoState.attendants = demoState.attendants.map((a) =>
          a.id === id ? { ...a, ...payload } : a,
        );
        return demoState.attendants.find((a) => a.id === id)!;
      }
      return callEdgeFunction('bv-crm', {
        method: 'PATCH',
        query: { resource: 'attendants', id },
        body: payload,
      });
    },

    async deleteAttendant(id: string): Promise<void> {
      if (isDemo) {
        demoState.attendants = demoState.attendants.filter((a) => a.id !== id);
        return;
      }
      await callEdgeFunction('bv-crm', {
        method: 'DELETE',
        query: { resource: 'attendants', id },
      });
    },

    // ── Evolution API Config & Read-Only Instances ───────────────────────────
    async getEvolutionConfig(): Promise<EvolutionConfig> {
      if (isDemo) return structuredClone(demoState.evolution);
      return callEdgeFunction('bv-evolution', { method: 'GET' });
    },

    async saveEvolutionConfig(
      payload: Partial<EvolutionConfig> & { api_key?: string },
    ): Promise<EvolutionConfig> {
      if (isDemo) {
        const clamped = clampAntiBanSettings({ ...demoState.evolution, ...payload });
        demoState.evolution = {
          ...demoState.evolution,
          ...payload,
          ...clamped,
          has_api_key: payload.api_key ? true : demoState.evolution.has_api_key,
          api_key_masked: payload.api_key
            ? `••••••••${payload.api_key.slice(-4)}`
            : demoState.evolution.api_key_masked,
        };
        return structuredClone(demoState.evolution);
      }
      return callEdgeFunction('bv-evolution', { method: 'PUT', body: payload });
    },

    async listEvolutionInstances(params?: {
      base_url?: string;
      api_key?: string;
    }): Promise<{ instances: EvolutionInstance[] }> {
      if (isDemo) {
        return { instances: DEMO_INSTANCES };
      }
      return callEdgeFunction('bv-evolution', {
        method: 'POST',
        body: { action: 'list_instances', ...params },
      });
    },

    // ── Messages & Dispatch ──────────────────────────────────────────────────
    async getMessages(): Promise<MessageLog[]> {
      if (isDemo) return [...demoState.messages];
      return callEdgeFunction('bv-crm', { method: 'GET', query: { resource: 'messages' } });
    },

    async sendMessage(payload: {
      phone: string;
      message: string;
      client_id?: string | null;
      recipient_name?: string;
      event_type?: 'manual' | 'bulk';
      delay_applied_ms?: number;
      retries?: number;
    }): Promise<{
      message_id: string | null;
      phone_sanitized: string;
      status: 'sent' | 'failed' | 'skipped_antiban';
      attempts: number;
      delay_applied_ms: number;
      antiban_reason?: string | null;
    }> {
      if (isDemo) {
        const check = sanitizePhoneNumber(payload.phone);
        if (!check.valid || !check.sanitized) {
          throw new Error(check.error || 'Número brasileiro inválido.');
        }

        const antiBan = clampAntiBanSettings(demoState.evolution);
        const isBulk = payload.event_type === 'bulk';
        const dedupSince = Date.now() - antiBan.dedup_window_hours * 3600_000;
        const wasRecentlySentToPhone =
          isBulk &&
          antiBan.dedup_window_hours > 0 &&
          demoState.messages.some(
            (m) =>
              m.direction === 'outbound' &&
              m.status === 'sent' &&
              m.phone_sanitized === check.sanitized &&
              new Date(m.created_at).getTime() >= dedupSince,
          );

        const guard = evaluateAntiBanGuard({
          settings: antiBan,
          sentLastHour: demoState.evolution.usage.sent_last_hour,
          sentToday: demoState.evolution.usage.sent_today,
          currentHourBrt: getBrasiliaHour(),
          isBulk,
          wasRecentlySentToPhone,
        });

        let finalMsg = renderTemplate(payload.message, {
          nome: (payload.recipient_name ?? '').trim(),
        })
          .replace(/[ \t]{2,}/g, ' ')
          .replace(/ ([!?,.;:])/g, '$1')
          .trim();
        if (antiBan.spintax_enabled) {
          finalMsg = resolveSpintax(finalMsg);
        }

        if (!guard.allowed) {
          const log: MessageLog = {
            id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            tenant_id: demoState.workspace.id,
            client_id: payload.client_id ?? null,
            order_id: null,
            direction: 'outbound',
            event_type: payload.event_type ?? 'manual',
            message: finalMsg,
            phone_sanitized: check.sanitized,
            instance_name: demoState.evolution.selected_instance,
            status: 'skipped_antiban',
            error_detail: null,
            delay_applied_ms: payload.delay_applied_ms ?? 0,
            antiban_reason: guard.reason ?? 'Bloqueado pelo Anti-Ban',
            attempts: 0,
            created_at: new Date().toISOString(),
          };
          demoState.messages = [log, ...demoState.messages];
          const err = new Error(guard.reason || 'Bloqueado pelo Anti-Ban') as Error & {
            status?: number;
            data?: unknown;
          };
          err.status = 429;
          err.data = {
            message_id: log.id,
            phone_sanitized: log.phone_sanitized,
            status: 'skipped_antiban',
            antiban_reason: log.antiban_reason,
            attempts: 0,
          };
          throw err;
        }

        const log: MessageLog = {
          id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          tenant_id: demoState.workspace.id,
          client_id: payload.client_id ?? null,
          order_id: null,
          direction: 'outbound',
          event_type: payload.event_type ?? 'manual',
          message: finalMsg,
          phone_sanitized: check.sanitized,
          instance_name: demoState.evolution.selected_instance,
          status: 'sent',
          error_detail: null,
          delay_applied_ms: payload.delay_applied_ms ?? 0,
          antiban_reason: null,
          attempts: 1,
          created_at: new Date().toISOString(),
        };
        demoState.messages = [log, ...demoState.messages];
        demoState.evolution.usage.sent_last_hour += 1;
        demoState.evolution.usage.sent_today += 1;

        return {
          message_id: log.id,
          phone_sanitized: log.phone_sanitized,
          status: 'sent',
          attempts: 1,
          delay_applied_ms: log.delay_applied_ms,
        };
      }

      return callEdgeFunction('bv-send-message', { method: 'POST', body: payload });
    },

    // ── AI Agent Config & Knowledge Base ─────────────────────────────────────
    async getAiConfig(): Promise<AiAgentConfig> {
      if (isDemo) return structuredClone(demoState.aiConfig);
      return callEdgeFunction('bv-crm', { method: 'GET', query: { resource: 'ai-config' } });
    },

    async saveAiConfig(
      payload: Partial<AiAgentConfig> & { openai_api_key?: string },
    ): Promise<AiAgentConfig> {
      if (isDemo) {
        demoState.aiConfig = {
          ...demoState.aiConfig,
          ...payload,
          has_openai_key: payload.openai_api_key ? true : demoState.aiConfig.has_openai_key,
          openai_key_masked: payload.openai_api_key
            ? `••••••••${payload.openai_api_key.slice(-4)}`
            : demoState.aiConfig.openai_key_masked,
        };
        return structuredClone(demoState.aiConfig);
      }
      return callEdgeFunction('bv-crm', {
        method: 'PUT',
        query: { resource: 'ai-config' },
        body: payload,
      });
    },

    async getKnowledge(): Promise<KnowledgeItem[]> {
      if (isDemo) return [...demoState.knowledge];
      return callEdgeFunction('bv-crm', { method: 'GET', query: { resource: 'knowledge' } });
    },

    async createKnowledge(payload: {
      title: string;
      category: KnowledgeItem['category'];
      content: string;
    }): Promise<KnowledgeItem> {
      if (isDemo) {
        const item: KnowledgeItem = {
          id: `kb-${Date.now()}`,
          tenant_id: demoState.workspace.id,
          title: payload.title.trim(),
          category: payload.category,
          content: payload.content.trim(),
          is_active: true,
          created_at: new Date().toISOString(),
        };
        demoState.knowledge = [item, ...demoState.knowledge];
        return item;
      }
      return callEdgeFunction('bv-crm', {
        method: 'POST',
        query: { resource: 'knowledge' },
        body: payload,
      });
    },

    async updateKnowledge(id: string, payload: Partial<KnowledgeItem>): Promise<KnowledgeItem> {
      if (isDemo) {
        demoState.knowledge = demoState.knowledge.map((k) =>
          k.id === id ? { ...k, ...payload } : k,
        );
        return demoState.knowledge.find((k) => k.id === id)!;
      }
      return callEdgeFunction('bv-crm', {
        method: 'PATCH',
        query: { resource: 'knowledge', id },
        body: payload,
      });
    },

    async deleteKnowledge(id: string): Promise<void> {
      if (isDemo) {
        demoState.knowledge = demoState.knowledge.filter((k) => k.id !== id);
        return;
      }
      await callEdgeFunction('bv-crm', {
        method: 'DELETE',
        query: { resource: 'knowledge', id },
      });
    },

    // ── Workflow & Live AI Simulator ─────────────────────────────────────────
    async getWorkflow(): Promise<WorkflowConfig> {
      if (isDemo) return structuredClone(demoState.workflow);
      return callEdgeFunction('bv-crm', { method: 'GET', query: { resource: 'workflow' } });
    },

    async saveWorkflow(payload: WorkflowConfig): Promise<WorkflowConfig> {
      if (isDemo) {
        demoState.workflow = structuredClone(payload);
        return structuredClone(demoState.workflow);
      }
      return callEdgeFunction('bv-crm', {
        method: 'PUT',
        query: { resource: 'workflow' },
        body: payload,
      });
    },

    async simulateAi(payload: {
      message: string;
      history: Array<{ role: 'user' | 'assistant'; content: string }>;
    }): Promise<{
      reply: string;
      extracted_order: Record<string, unknown> | null;
      catalog_items_loaded: number;
      knowledge_items_loaded: number;
    }> {
      if (isDemo) {
        const available = demoState.products.filter((p) => p.is_available);
        const activeKb = demoState.knowledge.filter((k) => k.is_active);
        const txt = payload.message.toLowerCase();

        if (txt.includes('confirm') || txt.includes('fechar') || txt.includes('pode mandar') || txt.includes('pix')) {
          const picanha = available.find((p) => p.name.toLowerCase().includes('picanha')) ?? available[0];
          const fee = demoState.workspace.delivery_zones[0]?.fee ?? demoState.workspace.delivery_fee_default;
          const subtotal = (picanha?.price ?? 17.9) * 2;
          const total = subtotal + fee;
          return {
            reply: `Fechado! Anotei 2x ${picanha?.name ?? 'Espetinho de Picanha'} (${formatCurrencyBRL(subtotal)}) + entrega Centro (${formatCurrencyBRL(fee)}) = ${formatCurrencyBRL(total)} no PIX. Já enviei para a churrasqueira!`,
            extracted_order: {
              customer_name: 'Cliente Simulação',
              delivery_type: 'delivery',
              delivery_address: 'Rua Augusta, 500',
              neighborhood: 'Centro',
              payment_method: 'pix',
              items: [
                {
                  name: picanha?.name ?? 'Espetinho de Picanha Premium',
                  quantity: 2,
                  unit_price: picanha?.price ?? 17.9,
                  extras: ['Farofa Crocante de Bacon', 'Vinagrete Fresco da Casa'],
                },
              ],
              subtotal,
              delivery_fee: fee,
              total,
              notes: 'Simulação do fluxo WhatsApp IA',
            },
            catalog_items_loaded: available.length,
            knowledge_items_loaded: activeKb.length,
          };
        }

        if (txt.includes('taxa') || txt.includes('entrega') || txt.includes('bairro') || txt.includes('frete')) {
          const zoneList = demoState.workspace.delivery_zones
            .map((z) => `• ${z.name}: ${formatCurrencyBRL(z.fee)} (${z.eta})`)
            .join('\n');
          return {
            reply: `Entregamos quentinho! Confira nossas taxas por bairro:\n${zoneList}\n\nAcima de ${formatCurrencyBRL(demoState.workspace.free_delivery_above ?? 90)} o frete é grátis, ou você pode retirar sem taxa no balcão (${demoState.workspace.address}). Quer montar seu pedido?`,
            extracted_order: null,
            catalog_items_loaded: available.length,
            knowledge_items_loaded: activeKb.length,
          };
        }

        const topItems = available
          .filter((p) => p.category === 'espetinho' || p.category === 'combo')
          .slice(0, 4)
          .map((p) => `• ${p.name} — ${formatCurrencyBRL(p.price)}`)
          .join('\n');

        return {
          reply: `Olá! Aqui é o ${demoState.aiConfig.agent_name}. Hoje na brasa temos:\n${topItems}\n\nTodos os espetinhos incluem até 2 acompanhamentos grátis (farofa e vinagrete). Quais você gostaria de pedir, e seria entrega ou retirada?`,
          extracted_order: null,
          catalog_items_loaded: available.length,
          knowledge_items_loaded: activeKb.length,
        };
      }

      return callEdgeFunction('bv-webhook-evolution', {
        method: 'POST',
        query: { action: 'simulate' },
        body: payload,
      });
    },

    // ── Media Upload (Supabase Storage Bucket bv-media) ──────────────────────
    async uploadMedia(file: File, folder: 'products' | 'store' = 'products'): Promise<{ url: string }> {
      if (isDemo) {
        return new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve({ url: String(reader.result) });
          reader.onerror = () => reject(new Error('Falha ao ler imagem local.'));
          reader.readAsDataURL(file);
        });
      }

      const formData = new FormData();
      formData.append('file', file);
      formData.append('folder', folder);
      return callEdgeFunction('bv-media-upload', {
        method: 'POST',
        body: formData,
      });
    },
  };
}

// ============================================================================
// Loja Pública (Sem Autenticação JWT)
// ============================================================================
export async function fetchPublicStore(slug: string): Promise<{
  store: Omit<Workspace, 'webhook_secret'>;
  products: Product[];
}> {
  const matchedNiche = NICHE_LIST.find((n) => n.demoStore.slug === slug);
  if (matchedNiche) {
    const isCurrentDemo = demoState.workspace.slug === slug;
    const ws = isCurrentDemo ? demoState.workspace : buildDemoWorkspaceForNiche(matchedNiche.id);
    const prods = isCurrentDemo ? demoState.products : buildDemoProductsForNiche(matchedNiche.id);
    const { webhook_secret: _secret, ...publicStore } = ws;

    try {
      const res = await callEdgeFunction<{ override: DemoOverride | null }>('bv-public-store', {
        method: 'GET',
        query: { demo_niche: matchedNiche.id },
        authRequired: false,
      });
      if (res.override) {
        const ov = res.override;
        if (ov.store_name) publicStore.name = ov.store_name;
        if (ov.description) publicStore.description = ov.description;
        if (ov.banner_url) publicStore.banner_url = ov.banner_url;
        if (Array.isArray(ov.products) && ov.products.length > 0) {
          return {
            store: publicStore,
            products: ov.products.map((p, idx) => ({
              id: p.id || `ov-${idx + 1}`,
              tenant_id: publicStore.id,
              name: p.name,
              category: p.category || 'espetinho',
              description: p.description || '',
              price: Number(p.price) || 0,
              unit_label: p.unit_label || 'Unidade',
              image_url: p.image_url || '',
              is_available: true,
              is_featured: Boolean(p.is_featured),
              max_free_extras: Number(p.max_free_extras ?? 2),
              sort_order: idx + 1,
            })),
          };
        }
      }
    } catch {
      // keep default demo data if offline or not yet overridden
    }

    return {
      store: publicStore,
      products: prods.filter((p) => p.is_available),
    };
  }
  return callEdgeFunction('bv-public-store', {
    method: 'GET',
    query: { slug },
    authRequired: false,
  });
}

export async function verifyPublicAttendant(
  slug: string,
  pin: string,
): Promise<{ attendant: { id: string; name: string } }> {
  const matchedDemoNiche = NICHE_LIST.find((n) => n.demoStore.slug === slug);
  if (matchedDemoNiche) {
    const cleanPin = pin.replace(/\D/g, '').slice(0, 6);
    const found = demoState.attendants.find((a) => a.is_active && a.pin === cleanPin);
    if (!found) {
      throw new Error('PIN inválido. Na demonstração use 1234 (João) ou 5678 (Maria).');
    }
    return { attendant: { id: found.id, name: found.name } };
  }
  return callEdgeFunction('bv-public-store', {
    method: 'POST',
    body: { action: 'verify_attendant', slug, pin },
    authRequired: false,
  });
}

export async function submitPublicOrder(payload: {
  slug: string;
  customer_name: string;
  customer_phone: string;
  delivery_type: 'delivery' | 'pickup';
  delivery_address: string;
  neighborhood: string;
  payment_method: 'pix' | 'cartao' | 'dinheiro';
  change_for?: number | null;
  notes?: string;
  table_number?: string;
  attendant_pin?: string;
  send_to_production?: boolean;
  items: Array<{ product_id: string; quantity: number; extra_ids: string[] }>;
}): Promise<{
  order_code: string;
  order_id: string;
  subtotal: number;
  delivery_fee: number;
  total: number;
  whatsapp_notified: boolean;
}> {
  const matchedDemoNiche = NICHE_LIST.find((n) => n.demoStore.slug === payload.slug);
  if (matchedDemoNiche) {
    const verifiedAttendant = payload.attendant_pin
      ? demoState.attendants.find((a) => a.is_active && a.pin === payload.attendant_pin)
      : undefined;
    if (payload.attendant_pin && !verifiedAttendant) {
      throw new Error('PIN de atendente inválido.');
    }

    let sanitizedPhone = '';
    if (payload.customer_phone.trim() || !verifiedAttendant) {
      const phoneCheck = sanitizePhoneNumber(payload.customer_phone);
      if (!phoneCheck.valid || !phoneCheck.sanitized) {
        throw new Error(phoneCheck.error || 'Número de WhatsApp inválido.');
      }
      sanitizedPhone = phoneCheck.sanitized;
    }

    const activeProducts =
      demoState.workspace.slug === payload.slug
        ? demoState.products
        : buildDemoProductsForNiche(matchedDemoNiche.id);
    const activeWorkspace =
      demoState.workspace.slug === payload.slug
        ? demoState.workspace
        : buildDemoWorkspaceForNiche(matchedDemoNiche.id);

    const prodMap = new Map(activeProducts.map((p) => [p.id, p]));
    const items = payload.items
      .map((it) => {
        const prod = prodMap.get(it.product_id);
        if (!prod) return null;
        const extras = it.extra_ids
          .map((eid) => prodMap.get(eid))
          .filter((x): x is Product => Boolean(x));
        const unitPrice = calculateItemUnitPrice(prod, extras);
        return {
          product_id: prod.id,
          name: prod.name,
          quantity: Math.max(1, it.quantity),
          unit_price: unitPrice,
          extras: extras.map((e) => e.name),
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    const subtotal = items.reduce((acc, i) => acc + i.quantity * i.unit_price, 0);
    if (subtotal < activeWorkspace.min_order_value) {
      throw new Error(
        `Pedido mínimo de ${formatCurrencyBRL(demoState.workspace.min_order_value)}.`,
      );
    }

    const deliveryFee = calculateDeliveryFee({
      deliveryType: payload.delivery_type,
      neighborhood: payload.neighborhood,
      subtotal,
      defaultFee: demoState.workspace.delivery_fee_default,
      freeDeliveryAbove: demoState.workspace.free_delivery_above,
      zones: demoState.workspace.delivery_zones,
    });

    const total = subtotal + deliveryFee;
    const orderCode = `BV-${Math.floor(1000 + Math.random() * 9000)}`;

    const sendToProd = verifiedAttendant ? payload.send_to_production !== false : false;
    const order: Order = {
      id: `ord-${Date.now()}`,
      tenant_id: demoState.workspace.id,
      order_code: orderCode,
      client_id: null,
      customer_name:
        payload.customer_name.trim() ||
        (payload.table_number ? `Mesa ${payload.table_number}` : `Atendimento (${verifiedAttendant?.name})`),
      customer_phone_sanitized: sanitizedPhone,
      delivery_type: verifiedAttendant ? 'pickup' : payload.delivery_type,
      delivery_address: payload.delivery_address.trim(),
      neighborhood: payload.neighborhood.trim(),
      payment_method: payload.payment_method,
      change_for: payload.change_for ?? null,
      items,
      subtotal,
      delivery_fee: deliveryFee,
      total,
      status: sendToProd ? 'preparo' : 'novo',
      source: 'public_page',
      notes: payload.notes ?? '',
      table_number: payload.table_number ?? '',
      attendant_name: verifiedAttendant?.name ?? '',
      sent_to_production_at: sendToProd ? new Date().toISOString() : null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    demoState.orders = [order, ...demoState.orders];

    let whatsappNotified = false;
    if (sanitizedPhone && demoState.evolution.auto_on_order_created) {
      const msgText = renderTemplate(demoState.evolution.tpl_order_created, {
        nome: order.customer_name,
        codigo: orderCode,
        total: formatCurrencyBRL(total),
        loja: demoState.workspace.name,
      });
      demoState.messages = [
        {
          id: `msg-${Date.now()}`,
          tenant_id: demoState.workspace.id,
          client_id: null,
          order_id: order.id,
          direction: 'outbound',
          event_type: 'order_created',
          message: msgText,
          phone_sanitized: sanitizedPhone,
          instance_name: demoState.evolution.selected_instance,
          status: 'sent',
          error_detail: null,
          delay_applied_ms: 1450,
          antiban_reason: null,
          attempts: 1,
          created_at: new Date().toISOString(),
        },
        ...demoState.messages,
      ];
      whatsappNotified = true;
    }

    return {
      order_code: orderCode,
      order_id: order.id,
      subtotal,
      delivery_fee: deliveryFee,
      total,
      whatsapp_notified: whatsappNotified,
    };
  }

  return callEdgeFunction('bv-public-store', {
    method: 'POST',
    body: payload,
    authRequired: false,
  });
}
