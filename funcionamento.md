# Como Funciona o RCS Prime Food

O **RCS Prime Food** é uma plataforma completa de **Cardápio Digital, Gestão de Pedidos (Caixa + Cozinha), Comanda Mobile para Garçons e Atendimento Automatizado no WhatsApp com IA**. Ele atende múltiplos nichos de alimentação em um único sistema: **Churrascaria, Assadeira, Salgaderia, Pastelaria, Sushi, Hamburgueria, Pizzaria e Açaiteria**.

---

## 1. Canais de Entrada de Pedidos

Os pedidos chegam automaticamente no painel do restaurante por **4 caminhos**:

1. **Cardápio Digital (Delivery & Retirada):**
   - Cada loja tem um link próprio (ex.: `https://rcsprimefood.vercel.app/loja/sua-loja`).
   - O cliente escolhe os itens, adicionais gratuitos ou pagos, informa endereço (com cálculo automático de taxa por bairro ou frete grátis acima de um valor) e finaliza o pedido.
2. **QR Code nas Mesas (Autoatendimento):**
   - Nas **Configurações**, você gera e imprime placas de QR Code numeradas (`Mesa 01`, `Mesa 02`, etc.).
   - Quando o cliente escaneia na mesa, o cardápio abre já marcado com a mesa e **sem taxa de entrega**.
3. **Modo Atendente / Garçom (Comanda no Celular):**
   - Sem precisar instalar nenhum aplicativo na Play Store/App Store, o garçom usa o próprio navegador do celular.
   - Ele acessa o **Link do Garçom** (`?garcom=1`) ou escaneia o QR Code da mesa, toca em **Atendente** e digita o seu **PIN pessoal (4 a 6 dígitos)**.
   - O acesso fica salvo durante o turno dele.
   - Na hora de fechar o pedido:
     - Não exige endereço nem WhatsApp do cliente (opcionais);
     - Basta informar/confirmar o **número da mesa** e as observações (*"ao ponto", "sem cebola"*);
     - Ao clicar em **Lançar para Produção**, o pedido é gravado com o **nome do atendente** e o **número da mesa**, indo **direto para a Cozinha**.
4. **Atendimento com IA no WhatsApp (Evolution API + OpenAI):**
   - O cliente manda mensagem no WhatsApp da loja, o Agente IA consulta o cardápio e a base de conhecimento em tempo real, tira dúvidas, monta o pedido e registra direto no painel.

---

## 2. Fluxo Operacional: Caixa → Produção → Cozinha

### Etapa A — Caixa / Recepção (`/app/pedidos`)
- Todos os pedidos recebidos via Delivery, Retirada ou WhatsApp entram na coluna **Novos**.
- Cada cartão mostra claramente:
  - Código do pedido (`#BV-1042`)
  - Origem (`Loja Pública`, `WhatsApp IA`, `CRM Manual`)
  - Etiqueta de **Mesa** e **Atendente** (quando aplicável)
- Ao conferir o pedido, o operador clica em **"Enviar p/ Produção"**.
  - Isso move o pedido para **Em Produção / Preparo**, grava a hora de envio e dispara a notificação automática para o cliente no WhatsApp (se ativado).

### Etapa B — Cozinha Distante / KDS + Impressão (`/app/cozinha`)
- Mesmo que a cozinha fique em outro andar ou em outra sala longe do caixa, basta deixar a tela **Cozinha (KDS)** aberta em um computador, notebook, tablet ou celular conectado à impressora térmica da cozinha (USB, Bluetooth ou Wi-Fi).
- **Funcionamento em Tempo Real:**
  - A tela atualiza automaticamente a cada 5 segundos.
  - Quando entra um pedido enviado pelo caixa ou lançado por um garçom, a cozinha recebe:
    1. **Alerta sonoro** (bip automático);
    2. **Cartão grande na tela** com número da mesa, nome do atendente, itens, adicionais e observações em destaque;
    3. **Impressão automática da comanda (58mm/80mm)** se a chave **"Auto-imprimir"** estiver ligada.
- **Dica para impressão direta sem clicar "OK":**
  - No Windows, abra o Google Chrome da cozinha com o parâmetro `--kiosk-printing` no atalho: o cupom sai direto na impressora padrão sem abrir janela de confirmação.
  - Em tablets/celulares Android, pode-se usar o app **RawBT** para impressão térmica direta via Bluetooth/Wi-Fi.
- Quando o prato fica pronto, a equipe da cozinha clica em **"Pronto p/ Entrega"** (ou **"Pronto / Entregue"**), avançando o pedido no Kanban do caixa e avisando o cliente no WhatsApp.

---

## 3. Cadastro de Atendentes & Segurança

Em **Configurações → Atendentes & Garçons**:
- O dono da loja cadastra cada funcionário com **Nome** e **PIN numérico (4 a 6 dígitos)**.
- É possível **ativar/desativar** um atendente a qualquer momento (ex.: desligamento ou troca de turno) sem apagar o histórico dos pedidos que ele já lançou.
- Apenas quem possui um PIN ativo consegue ativar o Modo Garçom na loja, evitando que clientes comuns lancem pedidos direto na cozinha sem autorização.

---

## 4. WhatsApp Automatizado & Proteção Anti-Ban

- **Status automáticos:** avisa o cliente quando o pedido é recebido, entra em preparo, sai para entrega ou é finalizado.
- **Disparos em massa com Anti-Ban:** 13 parâmetros configuráveis (intervalo aleatório entre mensagens, pausas por lote, limite por hora/dia, horário silencioso, simulação de digitação, Spintax para variar textos e janela de deduplicação).

---

## 5. Multi-Nicho e Super Admin (`/admin`)

- Um único painel pode operar em **8 nichos diferentes** (com cardápios, terminologias e cores próprias), liberados por cliente pelo **Super Admin**.
- O Super Admin também possui um **Editor de Lojas Demo** para personalizar fotos, nomes e descrições de demonstração e links rápidos com QR Code para apresentar o sistema a novos clientes.
