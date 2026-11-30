import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Send,
  Users,
  ShieldCheck,
  Zap,
  RefreshCw,
  Pause,
  Play,
  Square,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../components/Toast';
import { ToggleSwitch } from '../components/ToggleSwitch';
import type { Client, EvolutionConfig, MessageLog } from '../types';
import { formatPhoneBR, parseBulkPhones, sanitizePhoneNumber } from '../utils/phone';
import {
  computeRandomDelayMs,
  DEFAULT_ANTIBAN_SETTINGS,
  estimateCampaignDurationSec,
  formatDurationHuman,
  getBrasiliaHour,
  isWithinQuietHours,
  resolveSpintax,
} from '../utils/antiban';

type TabKey = 'individual' | 'bulk' | 'antiban' | 'events';

interface BulkTarget {
  phone: string;
  name: string;
  client_id: string | null;
}

const EVENT_LABELS: Record<MessageLog['event_type'], string> = {
  manual: 'Individual',
  bulk: 'Em Massa',
  new_client: 'Novo Cliente',
  order_created: 'Novo Pedido',
  order_status: 'Status Pedido',
  ai_reply: 'Resposta IA',
  inbound_webhook: 'Recebida (Webhook)',
};

const STATUS_LABELS: Record<MessageLog['status'], string> = {
  sent: 'Enviada',
  failed: 'Falhou',
  queued: 'Na fila',
  received: 'Recebida',
  skipped_antiban: 'Bloq. Anti-Ban',
};

export function DispatchPage() {
  const { api } = useAuth();
  const { notify } = useToast();
  const [searchParams] = useSearchParams();

  const [activeTab, setActiveTab] = useState<TabKey>('individual');
  const [config, setConfig] = useState<EvolutionConfig | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [messages, setMessages] = useState<MessageLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [logFilter, setLogFilter] = useState<'all' | MessageLog['status']>('all');

  // Individual state
  const [indClientId, setIndClientId] = useState(searchParams.get('clientId') || '');
  const [indPhone, setIndPhone] = useState(searchParams.get('phone') || '');
  const [indName, setIndName] = useState(searchParams.get('name') || '');
  const [indMessage, setIndMessage] = useState(
    '{Olá|Oi|Fala} {{nome}}! Hoje tem espetinho de picanha saindo da brasa. Quer garantir o seu?',
  );
  const [indRetries, setIndRetries] = useState(2);
  const [sendingInd, setSendingInd] = useState(false);

  // Bulk state
  const [selectedClientIds, setSelectedClientIds] = useState<string[]>([]);
  const [extraPhonesText, setExtraPhonesText] = useState('');
  const [bulkMessage, setBulkMessage] = useState(
    '{Olá|Oi|Tudo bem} {{nome}}! Acendemos a brasa agora com picanha, queijo coalho e combo família. Peça pelo nosso cardápio!',
  );
  const [spintaxPreview, setSpintaxPreview] = useState('');
  const [bulkRunning, setBulkRunning] = useState(false);
  const [bulkPaused, setBulkPaused] = useState(false);
  const [bulkProgress, setBulkProgress] = useState({
    current: 0,
    total: 0,
    sent: 0,
    failed: 0,
    skipped: 0,
    countdownSec: 0,
    phaseLabel: '',
  });
  const pauseRef = useRef(false);
  const cancelRef = useRef(false);
  const mountedRef = useRef(true);

  // Save config loading
  const [savingConfig, setSavingConfig] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [evoCfg, cliList, msgList] = await Promise.all([
        api.getEvolutionConfig(),
        api.getClients(),
        api.getMessages(),
      ]);
      setConfig(evoCfg);
      setClients(cliList);
      setMessages(msgList);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao carregar central de disparos.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    loadAll();
    return () => {
      mountedRef.current = false;
      cancelRef.current = true;
    };
  }, [api]);

  useEffect(() => {
    setSpintaxPreview(resolveSpintax(bulkMessage).replace(/\{\{nome\}\}/g, 'Mariana'));
  }, [bulkMessage]);

  const indPhoneCheck = useMemo(() => sanitizePhoneNumber(indPhone), [indPhone]);

  const parsedExtras = useMemo(() => parseBulkPhones(extraPhonesText), [extraPhonesText]);

  const bulkTargets = useMemo<BulkTarget[]>(() => {
    const map = new Map<string, BulkTarget>();
    for (const cid of selectedClientIds) {
      const c = clients.find((x) => x.id === cid);
      if (c) {
        map.set(c.phone_sanitized, {
          phone: c.phone_sanitized,
          name: c.name,
          client_id: c.id,
        });
      }
    }
    for (const ex of parsedExtras) {
      if (ex.valid && ex.sanitized && !map.has(ex.sanitized)) {
        map.set(ex.sanitized, {
          phone: ex.sanitized,
          name: 'Cliente',
          client_id: null,
        });
      }
    }
    return Array.from(map.values());
  }, [selectedClientIds, clients, parsedExtras]);

  const invalidExtrasCount = parsedExtras.filter((x) => !x.valid).length;
  const antiBanSettings = config ?? { ...DEFAULT_ANTIBAN_SETTINGS };
  const etaBulkSec = estimateCampaignDurationSec(bulkTargets.length, antiBanSettings);
  const eta20Sec = estimateCampaignDurationSec(20, antiBanSettings);
  const quietNow =
    antiBanSettings.antiban_enabled &&
    antiBanSettings.quiet_hours_enabled &&
    isWithinQuietHours(
      getBrasiliaHour(),
      antiBanSettings.quiet_start_hour,
      antiBanSettings.quiet_end_hour,
    );

  const handleSelectClient = (clientId: string) => {
    setIndClientId(clientId);
    const cli = clients.find((c) => c.id === clientId);
    if (cli) {
      setIndPhone(cli.phone_sanitized);
      setIndName(cli.name);
    }
  };

  const handleSendIndividual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!indPhoneCheck.valid) {
      notify(indPhoneCheck.error || 'Número brasileiro inválido.', 'error');
      return;
    }
    if (!indMessage.trim()) {
      notify('Digite a mensagem antes de enviar.', 'error');
      return;
    }
    setSendingInd(true);
    try {
      const res = await api.sendMessage({
        phone: indPhone,
        message: indMessage.trim(),
        client_id: indClientId || null,
        recipient_name: indName || undefined,
        event_type: 'manual',
        retries: indRetries,
      });
      notify(`Mensagem enviada para ${formatPhoneBR(res.phone_sanitized)}!`, 'success');
      const [newCfg, newMsgs] = await Promise.all([api.getEvolutionConfig(), api.getMessages()]);
      setConfig(newCfg);
      setMessages(newMsgs);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Falha ao enviar mensagem.', 'error');
      const newMsgs = await api.getMessages().catch(() => null);
      if (newMsgs) setMessages(newMsgs);
    } finally {
      setSendingInd(false);
    }
  };

  const waitWithCountdown = async (totalMs: number, phaseLabel: string) => {
    let remaining = totalMs;
    while (remaining > 0 && !cancelRef.current && mountedRef.current) {
      if (!pauseRef.current) {
        setBulkProgress((p) => ({
          ...p,
          countdownSec: Math.ceil(remaining / 1000),
          phaseLabel,
        }));
        const step = Math.min(250, remaining);
        await new Promise((r) => setTimeout(r, step));
        remaining -= step;
      } else {
        setBulkProgress((p) => ({ ...p, phaseLabel: 'Campanha pausada' }));
        await new Promise((r) => setTimeout(r, 250));
      }
    }
    if (mountedRef.current) {
      setBulkProgress((p) => ({ ...p, countdownSec: 0 }));
    }
  };

  const startBulkCampaign = async () => {
    if (bulkTargets.length === 0) {
      notify('Selecione clientes ou cole números válidos para o disparo em massa.', 'error');
      return;
    }
    if (!bulkMessage.trim()) {
      notify('Digite o texto da campanha.', 'error');
      return;
    }

    cancelRef.current = false;
    pauseRef.current = false;
    setBulkPaused(false);
    setBulkRunning(true);
    setBulkProgress({
      current: 0,
      total: bulkTargets.length,
      sent: 0,
      failed: 0,
      skipped: 0,
      countdownSec: 0,
      phaseLabel: 'Iniciando fila cadenciada...',
    });

    let sent = 0;
    let failed = 0;
    let skipped = 0;

    for (let i = 0; i < bulkTargets.length; i += 1) {
      if (cancelRef.current || !mountedRef.current) break;

      let delayAppliedMs = 0;
      if (i > 0 && antiBanSettings.antiban_enabled) {
        const isBatchBoundary =
          antiBanSettings.batch_size > 0 && i % antiBanSettings.batch_size === 0;
        if (isBatchBoundary) {
          delayAppliedMs = antiBanSettings.batch_pause_sec * 1000;
          await waitWithCountdown(
            delayAppliedMs,
            `Pausa de resfriamento do lote (${antiBanSettings.batch_pause_sec}s)...`,
          );
        } else {
          delayAppliedMs = computeRandomDelayMs(
            antiBanSettings.delay_min_sec,
            antiBanSettings.delay_max_sec,
          );
          await waitWithCountdown(
            delayAppliedMs,
            `Delay aleatório humano (${Math.round(delayAppliedMs / 1000)}s)...`,
          );
        }
      }

      if (cancelRef.current || !mountedRef.current) break;

      const target = bulkTargets[i];
      setBulkProgress((p) => ({
        ...p,
        current: i + 1,
        phaseLabel: `Enviando para ${target.name} (${formatPhoneBR(target.phone)})...`,
      }));

      try {
        await api.sendMessage({
          phone: target.phone,
          message: bulkMessage.trim(),
          client_id: target.client_id,
          recipient_name: target.name,
          event_type: 'bulk',
          delay_applied_ms: delayAppliedMs,
          retries: 2,
        });
        sent += 1;
      } catch (err) {
        const errWithStatus = err as Error & { status?: number };
        if (errWithStatus.status === 429) {
          skipped += 1;
        } else {
          failed += 1;
        }
      }

      if (mountedRef.current) {
        setBulkProgress((p) => ({ ...p, sent, failed, skipped }));
      }
    }

    if (mountedRef.current) {
      setBulkRunning(false);
      setBulkPaused(false);
      notify(
        cancelRef.current
          ? `Campanha interrompida. Enviadas: ${sent}, Bloq. Anti-Ban: ${skipped}, Falhas: ${failed}.`
          : `Campanha concluída! Enviadas: ${sent}, Bloq. Anti-Ban: ${skipped}, Falhas: ${failed}.`,
        sent > 0 ? 'success' : 'info',
      );
      const [newCfg, newMsgs] = await Promise.all([api.getEvolutionConfig(), api.getMessages()]);
      setConfig(newCfg);
      setMessages(newMsgs);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config) return;
    setSavingConfig(true);
    try {
      const saved = await api.saveEvolutionConfig(config);
      setConfig(saved);
      notify('Configurações de Anti-Ban e Eventos salvas no banco.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao salvar configurações.', 'error');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleResend = async (log: MessageLog) => {
    try {
      await api.sendMessage({
        phone: log.phone_sanitized,
        message: log.message,
        client_id: log.client_id,
        event_type: 'manual',
        retries: 2,
      });
      notify(`Reenvio concluído para ${formatPhoneBR(log.phone_sanitized)}.`, 'success');
      const [newCfg, newMsgs] = await Promise.all([api.getEvolutionConfig(), api.getMessages()]);
      setConfig(newCfg);
      setMessages(newMsgs);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Falha no reenvio.', 'error');
    }
  };

  const filteredMessages =
    logFilter === 'all' ? messages : messages.filter((m) => m.status === logFilter);

  if (loading || !config) {
    return (
      <div className="space-y-4">
        <div className="h-24 rounded-[20px] bg-[var(--card)] animate-pulse" />
        <div className="h-96 rounded-[20px] bg-[var(--card)] animate-pulse" />
      </div>
    );
  }

  const hourPct = Math.min(100, Math.round((config.usage.sent_last_hour / Math.max(1, config.hourly_limit)) * 100));
  const dayPct = Math.min(100, Math.round((config.usage.sent_today / Math.max(1, config.daily_limit)) * 100));

  return (
    <div className="space-y-6">
      {/* Live Anti-Ban Telemetry Strip */}
      <section className="bv-card p-5 grid grid-cols-1 md:grid-cols-4 gap-5 items-center">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
            Proteção Anti-Ban
          </p>
          <p className="text-base font-bold text-[var(--ink)] mt-0.5 flex items-center gap-1.5">
            <ShieldCheck
              className={`w-4 h-4 ${config.antiban_enabled ? 'text-[var(--good)]' : 'text-[var(--warn)]'}`}
            />
            <span>{config.antiban_enabled ? 'Ativa (7 Camadas)' : 'Desativada'}</span>
          </p>
          <p className="text-xs text-[var(--ink-3)] mt-0.5 font-mono-tabular">
            Instância: {config.selected_instance || 'Não selecionada'}
          </p>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-[var(--ink-3)]">Última hora</span>
            <span className="font-mono-tabular text-[var(--ink)]">
              {config.usage.sent_last_hour}/{config.hourly_limit}
            </span>
          </div>
          <div className="h-2 rounded-full bg-[var(--well)] overflow-hidden">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${hourPct}%`,
                backgroundColor: hourPct > 85 ? 'var(--bad)' : 'var(--accent)',
              }}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-[var(--ink-3)]">Últimas 24 horas</span>
            <span className="font-mono-tabular text-[var(--ink)]">
              {config.usage.sent_today}/{config.daily_limit}
            </span>
          </div>
          <div className="h-2 rounded-full bg-[var(--well)] overflow-hidden">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${dayPct}%`,
                backgroundColor: dayPct > 85 ? 'var(--bad)' : 'var(--good)',
              }}
            />
          </div>
        </div>

        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
            Cadência Configurada
          </p>
          <p className="text-sm font-bold font-mono-tabular text-[var(--ink)] mt-0.5">
            {config.delay_min_sec}–{config.delay_max_sec}s · Pausa {config.batch_pause_sec}s /{' '}
            {config.batch_size} envios
          </p>
          <p className="text-xs text-[var(--ink-3)]">
            Descanso {config.quiet_hours_enabled ? `${config.quiet_start_hour}h–${config.quiet_end_hour}h BRT` : 'desligado'}
          </p>
        </div>
      </section>

      {/* Main Workspace Tabs */}
      <section className="bv-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--well)] w-fit">
          {[
            { key: 'individual' as TabKey, label: 'Individual', icon: Send },
            { key: 'bulk' as TabKey, label: 'Em Massa', icon: Users },
            { key: 'antiban' as TabKey, label: 'Anti-Ban & Delay', icon: ShieldCheck },
            { key: 'events' as TabKey, label: 'Eventos Automáticos', icon: Zap },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === tab.key
                    ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm'
                    : 'text-[var(--ink-3)] hover:text-[var(--ink)]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: INDIVIDUAL */}
        {activeTab === 'individual' && (
          <form onSubmit={handleSendIndividual} className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 space-y-4">
              <div className="grid sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[var(--ink-2)]">
                    Escolher cliente do CRM (opcional)
                  </label>
                  <select
                    value={indClientId}
                    onChange={(e) => handleSelectClient(e.target.value)}
                    className="bv-input"
                  >
                    <option value="">Digitar número manualmente...</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} · {formatPhoneBR(c.phone_sanitized)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[var(--ink-2)]">
                    Tentativas automáticas (Retry)
                  </label>
                  <select
                    value={indRetries}
                    onChange={(e) => setIndRetries(Number(e.target.value))}
                    className="bv-input"
                  >
                    <option value={1}>1 tentativa (sem retry)</option>
                    <option value={2}>Até 2 tentativas</option>
                    <option value={3}>Até 3 tentativas</option>
                  </select>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[var(--ink-2)]">
                    Telefone Destinatário (BR)
                  </label>
                  <input
                    required
                    value={indPhone}
                    onChange={(e) => setIndPhone(e.target.value)}
                    placeholder="(11) 99999-1234"
                    className="bv-input"
                  />
                  {indPhone.trim() && (
                    <p
                      className={`text-xs flex items-center gap-1.5 font-medium ${
                        indPhoneCheck.valid ? 'text-[var(--good)]' : 'text-[var(--bad)]'
                      }`}
                    >
                      {indPhoneCheck.valid ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span className="font-mono-tabular">
                            Pronto para envio: {indPhoneCheck.sanitized}
                          </span>
                        </>
                      ) : (
                        <>
                          <AlertCircle className="w-3.5 h-3.5" />
                          <span>{indPhoneCheck.error}</span>
                        </>
                      )}
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[var(--ink-2)]">
                    Nome para {'{{nome}}'} (opcional)
                  </label>
                  <input
                    value={indName}
                    onChange={(e) => setIndName(e.target.value)}
                    placeholder="Ex.: Carlos"
                    className="bv-input"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[var(--ink-2)]">
                  Mensagem (aceita Spintax {'{Oi|Olá}'} e {'{{nome}}'})
                </label>
                <textarea
                  rows={4}
                  required
                  value={indMessage}
                  onChange={(e) => setIndMessage(e.target.value)}
                  className="bv-input"
                />
              </div>

              <button
                type="submit"
                disabled={sendingInd || !indPhoneCheck.valid}
                className="bv-btn-primary"
              >
                <Send className="w-4 h-4" />
                <span>{sendingInd ? 'Enviando via Evolution API...' : 'Enviar Mensagem'}</span>
              </button>
            </div>

            <div className="lg:col-span-5 bv-card-sub p-5 space-y-3 h-fit">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--ink-3)]">
                Regras Aplicadas Automaticamente
              </p>
              <ul className="space-y-2 text-xs text-[var(--ink-2)]">
                <li>• Remove espaços, parênteses, traços e pontos antes do disparo.</li>
                <li>• Adiciona DDI <span className="font-mono-tabular font-semibold">+55</span> automaticamente para 10 ou 11 dígitos.</li>
                <li>• Rejeita DDDs inválidos, celulares sem 9 inicial ou dígitos repetidos.</li>
                <li>• Compatível com Evolution API v2 (com fallback automático para v1) e simulação de digitação.</li>
              </ul>
            </div>
          </form>
        )}

        {/* TAB 2: BULK CAMPAIGN RUNNER */}
        {activeTab === 'bulk' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-[var(--ink-2)]">
                    Selecionar Clientes do CRM ({selectedClientIds.length} selecionados)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedClientIds(
                        selectedClientIds.length === clients.length ? [] : clients.map((c) => c.id),
                      )
                    }
                    className="text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
                  >
                    {selectedClientIds.length === clients.length ? 'Desmarcar todos' : 'Selecionar todos'}
                  </button>
                </div>

                <div className="max-h-40 overflow-y-auto bv-card-sub p-2.5 grid sm:grid-cols-2 gap-1.5">
                  {clients.map((c) => {
                    const checked = selectedClientIds.includes(c.id);
                    return (
                      <label
                        key={c.id}
                        className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs cursor-pointer transition-colors ${
                          checked ? 'bg-[var(--accent-soft)] text-[var(--ink)]' : 'hover:bg-[var(--well)]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={bulkRunning}
                          onChange={() =>
                            setSelectedClientIds((prev) =>
                              checked ? prev.filter((id) => id !== c.id) : [...prev, c.id],
                            )
                          }
                          className="accent-[var(--accent)]"
                        />
                        <span className="truncate font-semibold">{c.name}</span>
                        <span className="font-mono-tabular text-[11px] text-[var(--ink-3)] ml-auto">
                          {c.phone_sanitized.slice(-9)}
                        </span>
                      </label>
                    );
                  })}
                  {clients.length === 0 && (
                    <p className="text-xs text-[var(--ink-3)] p-2">
                      Nenhum cliente cadastrado ainda. Cole números abaixo.
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[var(--ink-2)]">
                  Números extras (um por linha ou separados por vírgula)
                </label>
                <textarea
                  rows={3}
                  disabled={bulkRunning}
                  value={extraPhonesText}
                  onChange={(e) => setExtraPhonesText(e.target.value)}
                  placeholder={'(11) 99999-1234\n1133334444\n+5521988776655'}
                  className="bv-input font-mono-tabular text-xs"
                />
                <p className="text-xs text-[var(--ink-3)] font-mono-tabular">
                  Pré-validação BR: <strong className="text-[var(--good)]">{bulkTargets.length} válidos</strong>
                  {invalidExtrasCount > 0 && (
                    <>
                      {' · '}
                      <strong className="text-[var(--bad)]">{invalidExtrasCount} rejeitados</strong>
                    </>
                  )}
                  {' · '}Tempo seguro estimado: <strong>{formatDurationHuman(etaBulkSec)}</strong>
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-[var(--ink-2)]">
                    Texto da Campanha (suporta {'{{nome}}'} e Spintax)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setSpintaxPreview(resolveSpintax(bulkMessage).replace(/\{\{nome\}\}/g, 'Mariana'))
                    }
                    className="text-xs font-semibold text-[var(--accent-text)] inline-flex items-center gap-1 hover:underline cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Sortear variação</span>
                  </button>
                </div>
                <textarea
                  rows={3}
                  disabled={bulkRunning}
                  value={bulkMessage}
                  onChange={(e) => setBulkMessage(e.target.value)}
                  className="bv-input"
                />
                <div className="bv-card-sub p-3 text-xs text-[var(--ink-2)]">
                  <span className="font-semibold text-[var(--ink-3)] block mb-1">
                    Prévia Spintax ao vivo:
                  </span>
                  {spintaxPreview}
                </div>
              </div>

              {quietNow && (
                <div className="p-3 rounded-xl bg-[var(--warn-soft)] text-[var(--warn)] text-xs font-semibold">
                  Horário de descanso ativo ({config.quiet_start_hour}h às {config.quiet_end_hour}h BRT).
                  Envios em massa serão marcados como Bloq. Anti-Ban até o horário comercial.
                </div>
              )}

              {!bulkRunning ? (
                <button
                  type="button"
                  disabled={bulkTargets.length === 0}
                  onClick={startBulkCampaign}
                  className="bv-btn-primary"
                >
                  <Send className="w-4 h-4" />
                  <span>Iniciar Disparo Cadenciado ({bulkTargets.length})</span>
                </button>
              ) : (
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      pauseRef.current = !pauseRef.current;
                      setBulkPaused(pauseRef.current);
                    }}
                    className="bv-btn-secondary"
                  >
                    {bulkPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                    <span>{bulkPaused ? 'Retomar' : 'Pausar'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      cancelRef.current = true;
                    }}
                    className="bv-btn-secondary text-[var(--bad)]"
                  >
                    <Square className="w-4 h-4" />
                    <span>Cancelar Campanha</span>
                  </button>
                </div>
              )}
            </div>

            {/* Live Bulk Execution Monitor */}
            <div className="lg:col-span-5 bv-card-sub p-5 space-y-4 h-fit">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[var(--ink)]">Monitor de Execução Cadenciada</h3>
                <span className="font-mono-tabular text-xs font-semibold text-[var(--ink-3)]">
                  {bulkProgress.current}/{bulkProgress.total}
                </span>
              </div>

              <div className="h-2.5 rounded-full bg-[var(--well)] overflow-hidden">
                <div
                  className="h-full bg-[var(--accent)] transition-all duration-300"
                  style={{
                    width: `${
                      bulkProgress.total > 0
                        ? Math.round((bulkProgress.current / bulkProgress.total) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>

              <p className="text-xs text-[var(--ink-2)] min-h-[2rem]">
                {bulkRunning
                  ? bulkProgress.countdownSec > 0
                    ? `${bulkProgress.phaseLabel} (${bulkProgress.countdownSec}s restantes)`
                    : bulkProgress.phaseLabel
                  : 'Pronto para iniciar fila passo a passo sem risco de timeout.'}
              </p>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-xl bg-[var(--card)]">
                  <p className="text-lg font-bold font-mono-tabular text-[var(--good)]">
                    {bulkProgress.sent}
                  </p>
                  <p className="text-[11px] text-[var(--ink-3)]">Enviadas</p>
                </div>
                <div className="p-2.5 rounded-xl bg-[var(--card)]">
                  <p className="text-lg font-bold font-mono-tabular text-[var(--warn)]">
                    {bulkProgress.skipped}
                  </p>
                  <p className="text-[11px] text-[var(--ink-3)]">Anti-Ban</p>
                </div>
                <div className="p-2.5 rounded-xl bg-[var(--card)]">
                  <p className="text-lg font-bold font-mono-tabular text-[var(--bad)]">
                    {bulkProgress.failed}
                  </p>
                  <p className="text-[11px] text-[var(--ink-3)]">Falhas</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: ANTI-BAN & DELAY (13 PARAMETERS) */}
        {activeTab === 'antiban' && (
          <form onSubmit={handleSaveConfig} className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[var(--line)]">
              <div>
                <h3 className="text-base font-bold text-[var(--ink)]">
                  Motor Anti-Ban de 7 Camadas
                </h3>
                <p className="text-xs text-[var(--ink-3)]">
                  Para 20 destinatários, sua configuração atual leva aproximadamente{' '}
                  <strong className="font-mono-tabular text-[var(--ink)]">
                    {formatDurationHuman(eta20Sec)}
                  </strong>
                  .
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <ToggleSwitch
                  checked={config.antiban_enabled}
                  onChange={(v) => setConfig({ ...config, antiban_enabled: v })}
                  label="Ativar proteção Anti-Ban"
                />
                <span className="text-sm font-semibold">
                  {config.antiban_enabled ? 'Proteção Ativa' : 'Desativada'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[var(--ink-2)]">Delay mínimo (2–60s)</label>
                <input
                  type="number"
                  min={2}
                  max={60}
                  value={config.delay_min_sec}
                  onChange={(e) => setConfig({ ...config, delay_min_sec: Number(e.target.value) })}
                  className="bv-input font-mono-tabular"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[var(--ink-2)]">Delay máximo (min–120s)</label>
                <input
                  type="number"
                  min={2}
                  max={120}
                  value={config.delay_max_sec}
                  onChange={(e) => setConfig({ ...config, delay_max_sec: Number(e.target.value) })}
                  className="bv-input font-mono-tabular"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[var(--ink-2)]">Tamanho do lote (3–50)</label>
                <input
                  type="number"
                  min={3}
                  max={50}
                  value={config.batch_size}
                  onChange={(e) => setConfig({ ...config, batch_size: Number(e.target.value) })}
                  className="bv-input font-mono-tabular"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[var(--ink-2)]">Pausa entre lotes (10–300s)</label>
                <input
                  type="number"
                  min={10}
                  max={300}
                  value={config.batch_pause_sec}
                  onChange={(e) => setConfig({ ...config, batch_pause_sec: Number(e.target.value) })}
                  className="bv-input font-mono-tabular"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[var(--ink-2)]">Limite por hora (5–200)</label>
                <input
                  type="number"
                  min={5}
                  max={200}
                  value={config.hourly_limit}
                  onChange={(e) => setConfig({ ...config, hourly_limit: Number(e.target.value) })}
                  className="bv-input font-mono-tabular"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[var(--ink-2)]">Limite diário 24h (até 1000)</label>
                <input
                  type="number"
                  min={5}
                  max={1000}
                  value={config.daily_limit}
                  onChange={(e) => setConfig({ ...config, daily_limit: Number(e.target.value) })}
                  className="bv-input font-mono-tabular"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[var(--ink-2)]">Início descanso (0–23h BRT)</label>
                <input
                  type="number"
                  min={0}
                  max={23}
                  value={config.quiet_start_hour}
                  onChange={(e) => setConfig({ ...config, quiet_start_hour: Number(e.target.value) })}
                  className="bv-input font-mono-tabular"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[var(--ink-2)]">Fim descanso (0–23h BRT)</label>
                <input
                  type="number"
                  min={0}
                  max={23}
                  value={config.quiet_end_hour}
                  onChange={(e) => setConfig({ ...config, quiet_end_hour: Number(e.target.value) })}
                  className="bv-input font-mono-tabular"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[var(--ink-2)]">Janela antiduplicação (0–168h)</label>
                <input
                  type="number"
                  min={0}
                  max={168}
                  value={config.dedup_window_hours}
                  onChange={(e) =>
                    setConfig({ ...config, dedup_window_hours: Number(e.target.value) })
                  }
                  className="bv-input font-mono-tabular"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-3 pt-2">
              <div className="bv-card-sub p-3.5 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold">Horário de descanso</span>
                <ToggleSwitch
                  checked={config.quiet_hours_enabled}
                  onChange={(v) => setConfig({ ...config, quiet_hours_enabled: v })}
                  label="Horário de descanso"
                />
              </div>
              <div className="bv-card-sub p-3.5 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold">Simular &ldquo;digitando...&rdquo;</span>
                <ToggleSwitch
                  checked={config.simulate_typing}
                  onChange={(v) => setConfig({ ...config, simulate_typing: v })}
                  label="Simular digitando"
                />
              </div>
              <div className="bv-card-sub p-3.5 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold">Spintax automático</span>
                <ToggleSwitch
                  checked={config.spintax_enabled}
                  onChange={(v) => setConfig({ ...config, spintax_enabled: v })}
                  label="Spintax automático"
                />
              </div>
            </div>

            <button type="submit" disabled={savingConfig} className="bv-btn-primary">
              {savingConfig ? 'Salvando...' : 'Salvar Regras Anti-Ban'}
            </button>
          </form>
        )}

        {/* TAB 4: AUTOMATIC EVENTS & TEMPLATES */}
        {activeTab === 'events' && (
          <form onSubmit={handleSaveConfig} className="space-y-5">
            <p className="text-xs text-[var(--ink-3)]">
              Variáveis suportadas nos templates:{' '}
              <code className="font-mono-tabular font-semibold text-[var(--ink)]">
                {'{{nome}}'} · {'{{codigo}}'} · {'{{total}}'} · {'{{loja}}'}
              </code>
            </p>

            <div className="grid md:grid-cols-3 gap-3">
              <div className="bv-card-sub p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold">Novo Cliente</p>
                  <p className="text-xs text-[var(--ink-3)]">Boas-vindas ao cadastrar</p>
                </div>
                <ToggleSwitch
                  checked={config.auto_on_new_client}
                  onChange={(v) => setConfig({ ...config, auto_on_new_client: v })}
                  label="Disparo novo cliente"
                />
              </div>
              <div className="bv-card-sub p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold">Novo Pedido</p>
                  <p className="text-xs text-[var(--ink-3)]">Confirmação loja pública</p>
                </div>
                <ToggleSwitch
                  checked={config.auto_on_order_created}
                  onChange={(v) => setConfig({ ...config, auto_on_order_created: v })}
                  label="Disparo novo pedido"
                />
              </div>
              <div className="bv-card-sub p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold">Mudança no Kanban</p>
                  <p className="text-xs text-[var(--ink-3)]">Preparo, entrega e entregue</p>
                </div>
                <ToggleSwitch
                  checked={config.auto_on_order_status}
                  onChange={(v) => setConfig({ ...config, auto_on_order_status: v })}
                  label="Disparo mudança de status"
                />
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              {[
                { key: 'tpl_new_client' as const, label: 'Template · Boas-vindas (Novo Cliente)' },
                { key: 'tpl_order_created' as const, label: 'Template · Pedido Recebido (Loja Pública)' },
                { key: 'tpl_order_preparing' as const, label: 'Template · Na Brasa (Em Preparo)' },
                { key: 'tpl_order_delivery' as const, label: 'Template · Saiu para Entrega' },
                { key: 'tpl_order_done' as const, label: 'Template · Pedido Entregue' },
              ].map((item) => (
                <div key={item.key} className="space-y-1">
                  <label className="text-xs font-semibold text-[var(--ink-2)]">{item.label}</label>
                  <textarea
                    rows={2}
                    value={config[item.key]}
                    onChange={(e) => setConfig({ ...config, [item.key]: e.target.value })}
                    className="bv-input text-xs"
                  />
                </div>
              ))}
            </div>

            <button type="submit" disabled={savingConfig} className="bv-btn-primary">
              {savingConfig ? 'Salvando...' : 'Salvar Templates de Eventos'}
            </button>
          </form>
        )}
      </section>

      {/* Messages Audit History Table */}
      <section className="bv-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[var(--ink)]">
              Histórico de Mensagens (bv_messages)
            </h2>
            <p className="text-xs text-[var(--ink-3)]">
              Auditoria completa de disparos individuais, em massa, eventos automáticos e webhook
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--well)]">
              {(
                [
                  { k: 'all', l: 'Todas' },
                  { k: 'sent', l: 'Enviadas' },
                  { k: 'received', l: 'Recebidas' },
                  { k: 'skipped_antiban', l: 'Anti-Ban' },
                  { k: 'failed', l: 'Falhas' },
                ] as const
              ).map((f) => (
                <button
                  key={f.k}
                  type="button"
                  onClick={() => setLogFilter(f.k)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                    logFilter === f.k
                      ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm'
                      : 'text-[var(--ink-3)]'
                  }`}
                >
                  {f.l}
                </button>
              ))}
            </div>
            <button type="button" onClick={loadAll} className="bv-btn-secondary text-xs py-1.5 px-2.5">
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--line)] text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                <th className="py-2.5 pr-4">Destino (+55)</th>
                <th className="py-2.5 pr-4">Evento</th>
                <th className="py-2.5 pr-4">Mensagem</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5 text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)] text-xs">
              {filteredMessages.map((m) => (
                <tr key={m.id} className="hover:bg-[var(--card-2)]/60">
                  <td className="py-3 pr-4 font-mono-tabular whitespace-nowrap">
                    <p className="font-semibold text-[var(--ink)]">{m.phone_sanitized}</p>
                    <p className="text-[11px] text-[var(--ink-3)]">
                      {new Date(m.created_at).toLocaleString('pt-BR', {
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </td>
                  <td className="py-3 pr-4 whitespace-nowrap text-[var(--ink-2)]">
                    <p className="font-semibold">{EVENT_LABELS[m.event_type]}</p>
                    <p className="text-[11px] text-[var(--ink-3)]">
                      {m.direction === 'inbound' ? 'Entrada' : 'Saída'}
                    </p>
                  </td>
                  <td className="py-3 pr-4 max-w-md">
                    <p className="text-[var(--ink)] line-clamp-2">{m.message}</p>
                    {(m.error_detail || m.antiban_reason) && (
                      <p className="text-[11px] text-[var(--bad)] mt-0.5">
                        {m.antiban_reason || m.error_detail}
                      </p>
                    )}
                  </td>
                  <td className="py-3 pr-4 whitespace-nowrap">
                    <p
                      className={`font-semibold ${
                        m.status === 'sent'
                          ? 'text-[var(--good)]'
                          : m.status === 'received'
                            ? 'text-[var(--info)]'
                            : m.status === 'skipped_antiban'
                              ? 'text-[var(--warn)]'
                              : 'text-[var(--bad)]'
                      }`}
                    >
                      {STATUS_LABELS[m.status]}
                    </p>
                    <p className="text-[11px] text-[var(--ink-3)] font-mono-tabular">
                      {m.attempts}x{m.delay_applied_ms > 0 ? ` · ${(m.delay_applied_ms / 1000).toFixed(1)}s` : ''}
                    </p>
                  </td>
                  <td className="py-3 text-right whitespace-nowrap">
                    {(m.status === 'failed' || m.status === 'skipped_antiban') && (
                      <button
                        type="button"
                        onClick={() => handleResend(m)}
                        className="bv-btn-secondary text-xs py-1 px-2.5"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reenviar</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {filteredMessages.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[var(--ink-3)]">
                    Nenhuma mensagem encontrada para este filtro.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
