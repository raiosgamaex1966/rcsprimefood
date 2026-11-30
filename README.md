# BrasaViva — CRM, Cardápio Público & Atendimento WhatsApp IA para Churrasquinho

Plataforma multi-tenant completa para gestão de churrascarias e espetinhos, unindo **Página Pública de Pedidos**, **CRM com Kanban de Produção**, **Disparo WhatsApp via Evolution API (v2/v1) com Anti-Ban em 7 Camadas** e **Fluxo de Atendimento Inteligente com OpenAI (5 Nós + Base de Conhecimento)**.

---

## Principais Funcionalidades

- **CRM Operacional & Visão Geral**: Métricas em tempo real (receita, pedidos abertos, ticket médio, clientes ativos e mensagens enviadas) com atalhos diretos para cada módulo.
- **Pedidos em Kanban (`Novo → Em Preparo → Em Entrega → Entregue`)**: Criação rápida de pedidos no balcão, acompanhamento por origem (`Página Pública`, `WhatsApp IA` ou `CRM`) e notificação automática no WhatsApp do cliente a cada mudança de status.
- **Cardápio na Brasa & Upload de Imagens**: Cadastro de espetinhos, combos, porções, bebidas e acompanhamentos com cota de acompanhamentos grátis (`max_free_extras`) e upload real para o bucket `bv-media` no Supabase Storage.
- **Página Pública de Pedidos (`/#/loja/:slug`)**: Vitrine responsiva com modal de acompanhamentos, cálculo automático de taxa de entrega por bairro e frete grátis acima de um valor mínimo, validação ao vivo de WhatsApp brasileiro e comprovante pós-pedido.
- **Clientes CRM**: Base de clientes com sanitização automática de telefones brasileiros (`+55`), histórico de pedidos, tags e disparo opcional de boas-vindas ao cadastrar.
- **Central de Disparos & Proteção Anti-Ban (7 Camadas)**:
  - Envio individual e em massa (com fila pausável/cancelável) usando Evolution API v2 com fallback automático para v1.
  - **Sanitização estrita (`sanitizePhoneNumber`)**: remove símbolos, adiciona `55` para números BR de 10/11 dígitos, valida 12/13 dígitos finais e rejeita inválidos antes de qualquer envio.
  - **7 camadas Anti-Ban**: atraso aleatório entre envios, pausa em lotes, limite por hora, limite diário, janela silenciosa (horário de Brasília), simulação de digitação (`presence: composing`), Spintax `{Oi|Olá}` e deduplicação por janela de horas.
  - **Instâncias Evolution estritamente somente-leitura**: o painel apenas lista e seleciona instâncias existentes na Evolution API (sem criar, editar ou remover instâncias).
  - **Histórico completo (`bv_messages`)**: registro de envios, recebimentos, tentativas, atraso aplicado e motivos de proteção Anti-Ban.
- **Fluxo WhatsApp IA (5 Nós) & Simulador ao Vivo**:
  - Pipeline configurável conectado via webhook da Evolution API: **1. Gatilho Webhook** → **2. Contexto Dinâmico (Cardápio + Taxas + Base de Conhecimento)** → **3. Agente OpenAI** → **4. Criação Automática de Pedido (`<ORDER_JSON>`)** → **5. Resposta WhatsApp**.
  - Simulador de conversa integrado para testar respostas da IA e extração estruturada de pedidos com o catálogo real da loja.
- **Agente IA & Base de Conhecimento**: Configuração do modelo OpenAI (`gpt-4o-mini`, `gpt-4.1-mini`, `gpt-4o`, `gpt-4.1`), temperatura, persona, prompt de sistema e artigos estruturados por categoria (Cardápio, Entrega, Pagamento, Promoções e FAQ).
- **Modo Demonstração Isolado**: Permite explorar todo o CRM e a vitrine (`/loja/brasa-demo`) sem alterar dados reais. Contas criadas com e-mail e senha persistem 100% no Supabase.

---

## Arquitetura & Stack

- **Frontend**: React 19 + TypeScript + Vite + Tailwind CSS v4 + `react-router-dom` (`HashRouter`) + GSAP
- **Backend**: 100% Supabase Edge Functions (Deno) — o navegador não acessa tabelas diretamente via `supabase.from()`
- **Banco de Dados & Storage**: PostgreSQL com RLS estrito (`USING (false)`) + prefixo exclusivo `bv_` + bucket `bv-media`
- **Integrações**: Evolution API (v2/v1) + OpenAI Chat Completions API (chaves armazenadas por tenant apenas no banco, nunca expostas no frontend)

### Estrutura do Projeto

```text
├── public/
│   └── guia.html                          # Guia interativo de uso (Light/Dark + GSAP)
├── supabase/
│   ├── config.toml
│   ├── migrations/
│   │   └── 20261124000001_bv_init.sql     # Schema completo (11 tabelas bv_*, RLS e bucket bv-media)
│   └── functions/
│       ├── _shared/                       # auth, cors, phone, ssrf, antiban, evolution, openai
│       ├── bv-workspace/                  # Gestão do tenant e configurações da loja
│       ├── bv-crm/                        # Dashboard, produtos, clientes, pedidos, IA, KB e workflow
│       ├── bv-evolution/                  # Config Evolution API + listagem read-only de instâncias
│       ├── bv-send-message/               # Disparo individual/massa com Anti-Ban + retry + logs
│       ├── bv-webhook-evolution/          # Webhook inbound Evolution + execução do fluxo 5 nós + simulador
│       ├── bv-public-store/               # Consulta da loja pública e criação de pedidos sem JWT
│       └── bv-media-upload/               # Upload autenticado de imagens para o bucket bv-media
└── src/
    ├── components/                        # AppShell (sidebar expansível/recolhível + mobile navbar), Toast, ToggleSwitch
    ├── contexts/                          # AuthContext, ThemeContext
    ├── pages/                             # Login, Onboarding, Dashboard, Orders, Products, Clients, Dispatch, Workflow, AiAgent, Settings, PublicStore
    ├── services/                          # supabaseClient, api, demoData
    └── utils/                             # phone (+test), antiban (+test), orderMath (+test), motion
```

---

## Banco de Dados (`bv_*`)

Todas as tabelas usam o prefixo `bv_` para convivência segura em projetos Supabase compartilhados:

| Tabela | Responsabilidade |
| --- | --- |
| `bv_tenants` | Dados da churrascaria, slug público, horários, taxas e regiões de entrega |
| `bv_tenant_members` | Vínculo entre usuários autenticados (`auth.users`) e tenants |
| `bv_products` | Cardápio (espetinhos, combos, porções, acompanhamentos e bebidas) |
| `bv_clients` | CRM de clientes com `phone_sanitized` único por tenant |
| `bv_orders` | Pedidos do Kanban, itens JSONB, origem e totais |
| `bv_evolution_config` | BaseURL, API Key, instância selecionada, templates de eventos e 7 camadas Anti-Ban |
| `bv_messages` | Histórico completo de mensagens (`phone_sanitized`, status, tentativas, delay, motivo Anti-Ban) |
| `bv_ai_agent_config` | Chave OpenAI, modelo, persona, prompt e flags de sincronização automática |
| `bv_knowledge_base` | Artigos de conhecimento injetados no contexto do Agente IA |
| `bv_workflows` | Configuração dos 5 nós do fluxo de atendimento WhatsApp |
| `bv_conversation_sessions` | Memória de curto prazo da conversa por telefone no WhatsApp |

---

## Como Executar Localmente

1. **Instale as dependências**:
   ```bash
   npm install
   ```

2. **Configure o arquivo `.env`** (baseado em `.env.example`):
   ```env
   VITE_SUPABASE_URL="https://SEU-PROJETO.supabase.co"
   VITE_SUPABASE_PUBLISHABLE_KEY="SUA_CHAVE_PUBLICA_SUPABASE"
   ```
   > As chaves da **Evolution API** e da **OpenAI** são configuradas individualmente por loja dentro do próprio painel (`Configurações` e `Agente IA`) e nunca são gravadas no código do frontend.

3. **Inicie o servidor de desenvolvimento**:
   ```bash
   npm run dev
   ```

4. **Execute os testes unitários** (sanitização BR, motor Anti-Ban e cálculo de pedidos):
   ```bash
   npx tsx --test src/utils/phone.test.ts src/utils/antiban.test.ts src/utils/orderMath.test.ts
   ```

5. **Gere o build de produção**:
   ```bash
   npm run build
   ```

---

## Configurando o Webhook na Evolution API

1. No painel BrasaViva, abra **Configurações → Evolution API**, informe a `BaseURL` e a `API Key Global`, clique em **Listar Instâncias** e selecione a instância desejada.
2. Em **Fluxo IA (5 Nós)**, copie a URL do Webhook (já com `?secret=...` do seu tenant) e cadastre na sua instância Evolution API habilitando o evento `MESSAGES_UPSERT`.
3. Em **Agente IA & Base**, informe sua chave da OpenAI, revise a base de conhecimento e ative o agente. A partir desse momento, clientes que chamarem no WhatsApp serão atendidos automaticamente com cardápio e taxas sempre atualizados.

Para o passo a passo visual completo, acesse `/guia.html` dentro da aplicação.
