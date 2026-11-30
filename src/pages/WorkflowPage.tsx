import React, { useEffect, useState } from 'react';
import {
  Webhook,
  Database,
  Bot,
  ClipboardCheck,
  Send,
  Copy,
  Check,
  Save,
  RotateCcw,
  ArrowDown,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../components/Toast';
import { ToggleSwitch } from '../components/ToggleSwitch';
import { SUPABASE_URL } from '../services/supabaseClient';
import type { WorkflowConfig, WorkflowNode } from '../types';

const NODE_ICONS: Record<WorkflowNode['type'], React.ComponentType<{ className?: string }>> = {
  trigger: Webhook,
  context: Database,
  ai: Bot,
  action: ClipboardCheck,
  reply: Send,
};

const NODE_BADGES: Record<WorkflowNode['type'], string> = {
  trigger: '01. TRIGGER',
  context: '02. CONTEXT',
  ai: '03. AI',
  action: '04. ACTION',
  reply: '05. REPLY',
};

interface SimMessage {
  role: 'user' | 'assistant';
  content: string;
  orderDetected?: Record<string, unknown> | null;
  meta?: string;
}

export function WorkflowPage() {
  const { api, workspace } = useAuth();
  const { notify } = useToast();

  const [workflow, setWorkflow] = useState<WorkflowConfig | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string>('trigger-webhook');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Simulator state
  const [simHistory, setSimHistory] = useState<SimMessage[]>([]);
  const [simInput, setSimInput] = useState('');
  const [simLoading, setSimLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    api
      .getWorkflow()
      .then((wf) => {
        setWorkflow(wf);
        if (wf.nodes.length > 0) setSelectedNodeId(wf.nodes[0].id);
      })
      .catch((err) => notify(err instanceof Error ? err.message : 'Erro ao carregar workflow.', 'error'))
      .finally(() => setLoading(false));
  }, [api]);

  const webhookUrl = workspace
    ? `${SUPABASE_URL}/functions/v1/bv-webhook-evolution?tenant=${encodeURIComponent(workspace.slug)}&secret=${encodeURIComponent(workspace.webhook_secret)}`
    : '';

  const copyWebhook = async () => {
    if (!webhookUrl) return;
    await navigator.clipboard.writeText(webhookUrl).catch(() => {});
    setCopiedUrl(true);
    notify('URL do webhook copiada! Cole em Events → Webhook na Evolution API.', 'success');
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  const toggleNode = (nodeId: string, enabled: boolean) => {
    if (!workflow) return;
    setWorkflow({
      ...workflow,
      nodes: workflow.nodes.map((n) => (n.id === nodeId ? { ...n, enabled } : n)),
    });
  };

  const handleSave = async () => {
    if (!workflow) return;
    setSaving(true);
    try {
      const saved = await api.saveWorkflow(workflow);
      setWorkflow(saved);
      notify('Fluxo de 5 nós salvo e aplicado imediatamente no webhook.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao salvar fluxo.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const sendSimMessage = async (textOverride?: string) => {
    const text = (textOverride ?? simInput).trim();
    if (!text || simLoading) return;

    const historyPayload = simHistory.map((m) => ({ role: m.role, content: m.content }));
    setSimHistory((prev) => [...prev, { role: 'user', content: text }]);
    setSimInput('');
    setSimLoading(true);

    try {
      const res = await api.simulateAi({
        message: text,
        history: historyPayload,
      });
      setSimHistory((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: res.reply,
          orderDetected: res.extracted_order,
          meta: `${res.catalog_items_loaded} itens do cardápio · ${res.knowledge_items_loaded} artigos da base`,
        },
      ]);
    } catch (err) {
      setSimHistory((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: err instanceof Error ? err.message : 'Não foi possível simular agora.',
        },
      ]);
    } finally {
      setSimLoading(false);
    }
  };

  if (loading || !workflow) {
    return <div className="h-96 rounded-[20px] bg-[var(--card)] animate-pulse" />;
  }

  const selectedNode = workflow.nodes.find((n) => n.id === selectedNodeId) ?? workflow.nodes[0];

  return (
    <div className="space-y-6">
      {/* Header Control Bar + Webhook URL */}
      <section className="bv-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-0.5">
            <h2 className="text-lg font-bold text-[var(--ink)]">{workflow.name}</h2>
            <p className="text-xs text-[var(--ink-3)]">
              Pipeline real executado no servidor a cada mensagem recebida via webhook{' '}
              <code className="font-mono-tabular">messages.upsert</code>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <ToggleSwitch
                checked={workflow.is_active}
                onChange={(v) => setWorkflow({ ...workflow, is_active: v })}
                label="Ativar fluxo principal"
              />
              <span className="text-xs font-bold">
                {workflow.is_active ? 'Fluxo Ativo' : 'Fluxo Pausado'}
              </span>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="bv-btn-primary text-xs sm:text-sm py-2"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Salvando...' : 'Salvar Workflow'}</span>
            </button>
          </div>
        </div>

        <div className="bv-card-sub p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
              URL do Webhook para Evolution API (Evento: MESSAGES_UPSERT)
            </p>
            <p className="text-xs font-mono-tabular text-[var(--ink)] truncate mt-0.5">
              {webhookUrl}
            </p>
          </div>
          <button
            type="button"
            onClick={copyWebhook}
            className="bv-btn-secondary text-xs py-1.5 px-3 shrink-0"
          >
            {copiedUrl ? <Check className="w-3.5 h-3.5 text-[var(--good)]" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedUrl ? 'Copiado' : 'Copiar Webhook'}</span>
          </button>
        </div>
      </section>

      {/* Main Grid: 5-Node Pipeline Left + Live AI Simulator Right */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* 5-Node Visual Pipeline */}
        <section className="xl:col-span-7 space-y-2.5">
          {workflow.nodes.map((node, idx) => {
            const Icon = NODE_ICONS[node.type] ?? Webhook;
            const isSelected = selectedNode?.id === node.id;
            return (
              <div key={node.id} className="space-y-2.5">
                <div
                  onClick={() => setSelectedNodeId(node.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') setSelectedNodeId(node.id);
                  }}
                  className={`bv-card p-4 sm:p-5 transition-all cursor-pointer ${
                    isSelected ? 'ring-2 ring-[var(--accent)]' : ''
                  } ${node.enabled ? '' : 'opacity-60'}`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3.5 min-w-0">
                      <span
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          node.enabled
                            ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'bg-[var(--well)] text-[var(--ink-4)]'
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[11px] font-mono-tabular font-bold tracking-wider text-[var(--accent-text)]">
                          {NODE_BADGES[node.type]}
                        </p>
                        <h3 className="text-sm sm:text-base font-bold text-[var(--ink)]">
                          {node.title}
                        </h3>
                        <p className="text-xs text-[var(--ink-3)] mt-0.5 leading-relaxed">
                          {node.subtitle}
                        </p>
                      </div>
                    </div>

                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="flex items-center gap-2 shrink-0"
                    >
                      <ToggleSwitch
                        checked={node.enabled}
                        onChange={(v) => toggleNode(node.id, v)}
                        label={`Ativar nó ${node.title}`}
                      />
                    </div>
                  </div>
                </div>

                {idx < workflow.nodes.length - 1 && (
                  <div className="flex justify-center">
                    <ArrowDown className="w-4 h-4 text-[var(--ink-4)]" />
                  </div>
                )}
              </div>
            );
          })}

          {selectedNode && (
            <div className="bv-card-sub p-4 space-y-2 mt-4">
              <p className="text-xs font-bold text-[var(--ink)]">
                Parâmetros do Nó: {selectedNode.title}
              </p>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-mono-tabular text-[var(--ink-3)]">
                {Object.entries(selectedNode.config || {}).map(([k, v]) => (
                  <span key={k}>
                    {k}: <strong className="text-[var(--ink)]">{String(v)}</strong>
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Live AI Simulator */}
        <section className="xl:col-span-5 bv-card p-5 flex flex-col h-[620px]">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--line)]">
            <div>
              <h3 className="text-base font-bold text-[var(--ink)]">Simulador ao Vivo (WhatsApp IA)</h3>
              <p className="text-xs text-[var(--ink-3)]">
                Testa cardápio, taxas e base reais sem disparar no WhatsApp
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSimHistory([])}
              aria-label="Limpar simulação"
              className="w-8 h-8 rounded-lg bg-[var(--card-2)] flex items-center justify-center text-[var(--ink-3)] hover:text-[var(--ink)] cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>

          {/* Quick Test Prompts */}
          <div className="py-2.5 flex flex-wrap gap-1.5 border-b border-[var(--line)]">
            {[
              'Quais espetinhos e valores vocês têm hoje?',
              'Quanto custa a entrega nos bairros?',
              'Quero 2 picanhas no Centro, pode confirmar no PIX!',
            ].map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={simLoading}
                onClick={() => sendSimMessage(prompt)}
                className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-[var(--card-2)] hover:bg-[var(--well)] text-[var(--ink-2)] transition-colors cursor-pointer"
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Messages Stream */}
          <div className="flex-1 overflow-y-auto py-4 space-y-3 pr-1">
            {simHistory.length === 0 && (
              <div className="h-full flex flex-col items-center justify-center text-center px-4 space-y-2">
                <Bot className="w-8 h-8 text-[var(--accent)]" />
                <p className="text-sm font-bold text-[var(--ink)]">
                  Converse como um cliente de WhatsApp
                </p>
                <p className="text-xs text-[var(--ink-3)]">
                  Pergunte preços de espetinhos, taxas de entrega ou confirme um pedido para testar a geração de{' '}
                  <code className="font-mono-tabular">&lt;ORDER_JSON&gt;</code>.
                </p>
              </div>
            )}

            {simHistory.map((m, idx) => (
              <div
                key={idx}
                className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm whitespace-pre-line ${
                    m.role === 'user'
                      ? 'bg-[var(--accent)] text-white'
                      : 'bg-[var(--card-2)] text-[var(--ink)]'
                  }`}
                >
                  {m.content}
                </div>
                {m.meta && (
                  <span className="text-[10px] font-mono-tabular text-[var(--ink-4)] mt-1">
                    {m.meta}
                  </span>
                )}
                {m.orderDetected && (
                  <div className="mt-2 w-full rounded-xl bg-[var(--good-soft)] p-3 text-xs text-[var(--good)] space-y-1">
                    <p className="font-bold">
                      Pedido &lt;ORDER_JSON&gt; detectado — pronto para lançar no Kanban!
                    </p>
                    <pre className="text-[11px] font-mono-tabular overflow-x-auto text-[var(--ink)]">
                      {JSON.stringify(m.orderDetected, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            ))}

            {simLoading && (
              <p className="text-xs text-[var(--ink-3)] animate-pulse">
                Consultando cardápio, taxas e gerando resposta...
              </p>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendSimMessage();
            }}
            className="pt-3 border-t border-[var(--line)] flex gap-2"
          >
            <input
              value={simInput}
              onChange={(e) => setSimInput(e.target.value)}
              placeholder="Digite uma mensagem de teste..."
              className="bv-input text-xs sm:text-sm"
            />
            <button type="submit" disabled={simLoading || !simInput.trim()} className="bv-btn-primary px-3.5">
              <Send className="w-4 h-4" />
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
