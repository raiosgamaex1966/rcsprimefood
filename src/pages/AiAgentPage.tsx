import React, { useEffect, useState } from 'react';
import { Bot, BookOpen, Plus, Trash2, Save, KeyRound } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../components/Toast';
import { ToggleSwitch } from '../components/ToggleSwitch';
import type { AiAgentConfig, KnowledgeCategory, KnowledgeItem } from '../types';

const KB_CATEGORIES: Array<{ key: KnowledgeCategory; label: string }> = [
  { key: 'cardapio', label: 'Cardápio' },
  { key: 'entrega', label: 'Entrega' },
  { key: 'pagamento', label: 'Pagamento' },
  { key: 'promocao', label: 'Promoção' },
  { key: 'faq', label: 'FAQ Geral' },
];

export function AiAgentPage() {
  const { api } = useAuth();
  const { notify } = useToast();

  const [config, setConfig] = useState<AiAgentConfig | null>(null);
  const [newApiKey, setNewApiKey] = useState('');
  const [knowledge, setKnowledge] = useState<KnowledgeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingAgent, setSavingAgent] = useState(false);

  // Knowledge form
  const [kbTitle, setKbTitle] = useState('');
  const [kbCategory, setKbCategory] = useState<KnowledgeCategory>('faq');
  const [kbContent, setKbContent] = useState('');
  const [addingKb, setAddingKb] = useState(false);

  useEffect(() => {
    setLoading(true);
    Promise.all([api.getAiConfig(), api.getKnowledge()])
      .then(([cfg, kb]) => {
        setConfig(cfg);
        setKnowledge(kb);
      })
      .catch((err) => notify(err instanceof Error ? err.message : 'Erro ao carregar agente IA.', 'error'))
      .finally(() => setLoading(false));
  }, [api]);

  const handleSaveAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config) return;
    setSavingAgent(true);
    try {
      const saved = await api.saveAiConfig({
        ...config,
        openai_api_key: newApiKey.trim() || undefined,
      });
      setConfig(saved);
      setNewApiKey('');
      notify('Configurações do Agente OpenAI salvas com segurança no servidor.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao salvar agente.', 'error');
    } finally {
      setSavingAgent(false);
    }
  };

  const handleAddKb = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kbTitle.trim() || !kbContent.trim()) {
      notify('Preencha título e conteúdo da base de conhecimento.', 'error');
      return;
    }
    setAddingKb(true);
    try {
      const created = await api.createKnowledge({
        title: kbTitle.trim(),
        category: kbCategory,
        content: kbContent.trim(),
      });
      setKnowledge((prev) => [created, ...prev]);
      setKbTitle('');
      setKbContent('');
      notify('Artigo adicionado! A IA já usa esta informação no próximo atendimento.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao criar artigo.', 'error');
    } finally {
      setAddingKb(false);
    }
  };

  const handleToggleKb = async (item: KnowledgeItem) => {
    try {
      const updated = await api.updateKnowledge(item.id, { is_active: !item.is_active });
      setKnowledge((prev) => prev.map((k) => (k.id === item.id ? updated : k)));
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao atualizar artigo.', 'error');
    }
  };

  const handleDeleteKb = async (item: KnowledgeItem) => {
    try {
      await api.deleteKnowledge(item.id);
      setKnowledge((prev) => prev.filter((k) => k.id !== item.id));
      notify('Artigo removido da base.', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao excluir artigo.', 'error');
    }
  };

  if (loading || !config) {
    return <div className="h-96 rounded-[20px] bg-[var(--card)] animate-pulse" />;
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left: OpenAI Agent Configuration */}
      <form onSubmit={handleSaveAgent} className="xl:col-span-6 bv-card p-6 space-y-4">
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--line)]">
          <div className="flex items-center gap-2.5">
            <Bot className="w-5 h-5 text-[var(--accent)]" />
            <div>
              <h2 className="text-base font-bold text-[var(--ink)]">Agente IA · OpenAI</h2>
              <p className="text-xs text-[var(--ink-3)]">
                Chave armazenada exclusivamente no banco via Edge Function (nunca exposta ao cliente)
              </p>
            </div>
          </div>
          <ToggleSwitch
            checked={config.enabled}
            onChange={(v) => setConfig({ ...config, enabled: v })}
            label="Ativar Agente IA"
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-[var(--ink-2)] flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>OpenAI API Key</span>
            </label>
            {config.has_openai_key && (
              <span className="text-[11px] font-mono-tabular font-semibold text-[var(--good)]">
                Salva: {config.openai_key_masked}
              </span>
            )}
          </div>
          <input
            type="password"
            value={newApiKey}
            onChange={(e) => setNewApiKey(e.target.value)}
            placeholder={
              config.has_openai_key
                ? 'Deixe em branco para manter a chave atual salva'
                : 'sk-...'
            }
            className="bv-input font-mono-tabular"
          />
        </div>

        <div className="grid sm:grid-cols-2 gap-3.5">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[var(--ink-2)]">Modelo OpenAI</label>
            <select
              value={config.model}
              onChange={(e) =>
                setConfig({ ...config, model: e.target.value as AiAgentConfig['model'] })
              }
              className="bv-input font-mono-tabular"
            >
              <option value="gpt-4o-mini">gpt-4o-mini (Recomendado · Rápido)</option>
              <option value="gpt-4.1-mini">gpt-4.1-mini (Precisão JSON)</option>
              <option value="gpt-4o">gpt-4o (Conversacional avançado)</option>
              <option value="gpt-4.1">gpt-4.1 (Máxima fidelidade)</option>
            </select>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between">
              <label className="text-xs font-semibold text-[var(--ink-2)]">Temperatura</label>
              <span className="text-xs font-mono-tabular font-semibold">{config.temperature.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={config.temperature}
              onChange={(e) => setConfig({ ...config, temperature: Number(e.target.value) })}
              className="w-full accent-[var(--accent)] mt-2"
            />
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3.5">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[var(--ink-2)]">Nome do Atendente</label>
            <input
              value={config.agent_name}
              onChange={(e) => setConfig({ ...config, agent_name: e.target.value })}
              className="bv-input"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[var(--ink-2)]">Tom de voz</label>
            <input
              value={config.tone}
              onChange={(e) => setConfig({ ...config, tone: e.target.value })}
              className="bv-input"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-semibold text-[var(--ink-2)]">Saudação padrão</label>
          <textarea
            rows={2}
            value={config.greeting_message}
            onChange={(e) => setConfig({ ...config, greeting_message: e.target.value })}
            className="bv-input text-xs"
          />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-semibold text-[var(--ink-2)]">
            Instruções do Sistema (System Prompt)
          </label>
          <textarea
            rows={4}
            value={config.system_prompt}
            onChange={(e) => setConfig({ ...config, system_prompt: e.target.value })}
            className="bv-input text-xs"
          />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-semibold text-[var(--ink-2)]">
            Mensagem de transbordo humano
          </label>
          <input
            value={config.fallback_human_message}
            onChange={(e) => setConfig({ ...config, fallback_human_message: e.target.value })}
            className="bv-input text-xs"
          />
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <div className="bv-card-sub p-3.5 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold">Sincronizar cardápio e taxas</span>
            <ToggleSwitch
              checked={config.auto_sync_catalog}
              onChange={(v) => setConfig({ ...config, auto_sync_catalog: v })}
              label="Sincronizar cardápio automaticamente"
            />
          </div>
          <div className="bv-card-sub p-3.5 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold">Lançar pedidos no Kanban</span>
            <ToggleSwitch
              checked={config.auto_create_orders}
              onChange={(v) => setConfig({ ...config, auto_create_orders: v })}
              label="Criar pedidos automaticamente"
            />
          </div>
        </div>

        <button type="submit" disabled={savingAgent} className="bv-btn-primary">
          <Save className="w-4 h-4" />
          <span>{savingAgent ? 'Salvando...' : 'Salvar Agente IA'}</span>
        </button>
      </form>

      {/* Right: Knowledge Base CRUD */}
      <section className="xl:col-span-6 space-y-5">
        <form onSubmit={handleAddKb} className="bv-card p-6 space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-[var(--line)]">
            <BookOpen className="w-5 h-5 text-[var(--accent)]" />
            <div>
              <h2 className="text-base font-bold text-[var(--ink)]">Base de Conhecimento</h2>
              <p className="text-xs text-[var(--ink-3)]">
                Regras, chave PIX, promoções, ponto da carne e políticas injetadas na IA em tempo real
              </p>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 space-y-1">
              <label className="text-xs font-semibold text-[var(--ink-2)]">Título do Artigo</label>
              <input
                required
                value={kbTitle}
                onChange={(e) => setKbTitle(e.target.value)}
                placeholder="Ex.: Chave PIX e formas de pagamento"
                className="bv-input"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[var(--ink-2)]">Categoria</label>
              <select
                value={kbCategory}
                onChange={(e) => setKbCategory(e.target.value as KnowledgeCategory)}
                className="bv-input"
              >
                {KB_CATEGORIES.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-[var(--ink-2)]">Conteúdo</label>
            <textarea
              rows={3}
              required
              value={kbContent}
              onChange={(e) => setKbContent(e.target.value)}
              placeholder="Escreva a informação exata que o agente IA deve passar aos clientes..."
              className="bv-input text-xs"
            />
          </div>

          <button type="submit" disabled={addingKb} className="bv-btn-primary text-xs sm:text-sm">
            <Plus className="w-4 h-4" />
            <span>{addingKb ? 'Adicionando...' : 'Adicionar à Base'}</span>
          </button>
        </form>

        <div className="bv-card p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--ink)]">
              Artigos Cadastrados ({knowledge.length})
            </h3>
            <span className="text-xs text-[var(--ink-3)]">
              {knowledge.filter((k) => k.is_active).length} ativos na IA
            </span>
          </div>

          {knowledge.length === 0 ? (
            <p className="text-xs text-[var(--ink-3)] py-6 text-center">
              Nenhum artigo cadastrado. Adicione regras de PIX, retirada ou promoções acima.
            </p>
          ) : (
            <div className="space-y-3">
              {knowledge.map((item) => (
                <article
                  key={item.id}
                  className={`bv-card-sub p-4 space-y-2 ${item.is_active ? '' : 'opacity-60'}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-text)]">
                        {item.category}
                      </p>
                      <h4 className="text-sm font-bold text-[var(--ink)]">{item.title}</h4>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <ToggleSwitch
                        checked={item.is_active}
                        onChange={() => handleToggleKb(item)}
                        label={`Ativar artigo ${item.title}`}
                      />
                      <button
                        type="button"
                        onClick={() => handleDeleteKb(item)}
                        aria-label={`Excluir ${item.title}`}
                        className="w-8 h-8 rounded-lg bg-[var(--card)] hover:bg-[var(--bad-soft)] hover:text-[var(--bad)] flex items-center justify-center text-[var(--ink-3)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-[var(--ink-2)] leading-relaxed">{item.content}</p>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
