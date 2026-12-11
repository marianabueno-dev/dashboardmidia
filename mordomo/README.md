# Mordomo

App da casa para os moradores: **agenda** compartilhada, **lista de compras**, **tarefas** em checklist e **mural de avisos**, com **notificações no celular**.

É um web app (PWA): abre pelo link e pode ser instalado na tela inicial do celular. O site e as notificações rodam no **Netlify**. O login e os dados ficam no **Firebase** (projeto `mordomo-8b0a9`). Não precisa do plano Blaze nem de terminal.

## Como funciona

- **Qualquer pessoa entra com a conta Google** e escolhe **Criar uma casa** ou **Tenho um código**.
- **Uma casa por pessoa.** Quem cria a casa vira administradora e recebe um **código** (ex.: `QBD-9YH`), que manda para os outros moradores. Em Moradores, a administradora pode gerar um código novo (o antigo para de valer), tirar alguém da casa e tornar outras pessoas administradoras.
- **Cada casa é separada no banco** (`casas/{id}`). As regras de segurança só deixam os moradores daquela casa lerem e escreverem.
- **Planos:**
  - **Grátis:** agenda, até 5 pessoas.
  - **Completo, R$ 19,90/mês:** lista de compras, tarefas, mural e as notificações dessas partes.
  - Toda casa nova começa com **7 dias do plano completo** (`TRIAL_DAYS` em `netlify/functions/casa.mjs`).
  - O bloqueio vale no banco, não só na tela.
- **Pagamento pela Eduzz:** a assinatura é ligada ao **e-mail da compra**, que deve ser o mesmo da conta Google usada no app.
  - **Entrega customizada:** URL `https://mordomoapp.netlify.app/api/eduzz`. A venda aprovada (`type=create`) liga o plano. Reembolso, atraso ou cancelamento (`type=remove`, ou contrato com status 3, 4, 7, 9 ou 11) desliga. A origem é conferida pelo campo `edz_cli_origin_secret`, comparado com a variável `EDUZZ_ORIGIN_SECRET` no Netlify. Envios sem a chave certa (como o teste do "Validar URL") recebem 200, mas não mudam nada e ficam registrados em `eduzz_log`.
  - **Webhook (reforço):** URL `https://mordomoapp.netlify.app/api/eduzz-webhook`, assinado com HMAC-SHA256 no cabeçalho `x-signature`, conferido com a variável `EDUZZ_WEBHOOK_SECRET`. Tratamos `invoice_paid`, `invoice_refunded`, `contract_created` e `contract_updated`. Sempre responde 200 (a Eduzz só ativa a configuração assim), mas só muda plano com assinatura válida e para e-mails já conhecidos (assinatura vinda da entrega customizada ou conta Google no app). Os eventos de teste da ativação, sem assinatura ou com dados fictícios, ficam só em `eduzz_log`.
  - **Variável `EDUZZ_CHECKOUT_URL`:** é o link de checkout da Eduzz usado no botão "Assinar" do app.
  - **Se a pessoa comprar antes de criar a casa,** o plano é aplicado quando ela criar. Se quem paga sair da casa, a casa volta para o grátis e a assinatura vai com a pessoa.
  - **Onde os dados ficam:** as assinaturas são guardadas em `subscriptions/{email}`, que só o servidor lê. A casa guarda apenas o uid de quem paga.
  - **Para liberar uma casa à mão:** Firestore (banco `mordomo`) › `casas/{id}` › `plan` = `completo`.
- **Privacidade:** a página `/privacidade.html` explica o uso dos dados. Em Moradores, cada pessoa pode **sair da casa** ou **apagar a conta e os dados**. Quando a última pessoa sai, a casa inteira é apagada.
- **A primeira casa** (versão antiga, de uma casa só) foi migrada automaticamente no primeiro login, com plano completo.
- **Notificações:** cada pessoa ativa no sininho e escolhe o que recebe. Ninguém recebe aviso do que ela mesma fez.
- **Compromisso em casa:** no formulário, "Acontece aqui em casa" (campo `home: true`) troca o "Onde" por um selo **Em casa** na agenda e na notificação.
- **Resumo do fim de semana:** toda sexta às 8h (Brasília) cada casa com compromisso no sábado ou domingo recebe a lista, para todos os moradores e em todos os planos. Dá para desligar no sininho.

**iPhone:** só recebe notificação com o app **instalado na Tela de Início**, pelo Safari: Compartilhar › Adicionar à Tela de Início. Precisa do iOS 16.4 ou mais novo.

--- | --- |
| Novo aviso no mural | Sim |
| Alguém comprou um item da lista | Sim |
| Novo compromisso na agenda | Sim |
| Item novo na lista de compras | Não |
| Alguém concluiu uma tarefa | Não |

  Ninguém recebe notificação do que ela mesma fez.

**iPhone:** só recebe notificação com o app **instalado na Tela de Início**, pelo Safari: Compartilhar › Adicionar à Tela de Início. Precisa do iOS 16.4 ou mais novo. Depois, abra o Mordomo pelo ícone e ative no sininho. No Android funciona direto no Chrome.

---

## Configuração (uma vez só)

### No Firebase (console.firebase.google.com › projeto mordomo-8b0a9)

A configuração do app da Web (apiKey, appId e o nome do banco, `mordomo`) já está no código, em `server/web-config.mjs`.

1. **Ativar o login com Google:** Criação › **Authentication** › **Vamos começar** › **Google** › Ativar › escolha o e-mail de suporte › Salvar.
2. **Criar o banco:** Criação › **Firestore Database** › **Criar banco de dados** › ID do banco **`mordomo`** › local **southamerica-east1 (São Paulo)** › modo **produção**. Se usar outro ID, troque `databaseId` em `server/web-config.mjs`.
3. **Gerar a chave do servidor:** ⚙️ Configurações do projeto › **Contas de serviço** › **Gerar nova chave privada**. Isso baixa um arquivo `.json`. Guarde com cuidado: ele dá acesso total ao projeto. Não mande por chat nem por e-mail.

### No Netlify (app.netlify.com › projeto mordomoapp)

4. Project configuration › **Environment variables** › **Add a variable**:
   - Key: `FIREBASE_SERVICE_ACCOUNT`
   - Value: abra o `.json` baixado num editor de texto e cole **o conteúdo inteiro**.
   - Marque **Contains secret values**. O escopo precisa incluir **Functions**.
5. Publique o site. Se o Netlify já estiver ligado ao GitHub, use **Deploys › Trigger deploy**. Variáveis novas só valem depois de publicar de novo.

### Ligar tudo

6. Abra **https://mordomoapp.netlify.app/api/setup**. Essa página confere e arruma sozinha:
   - publica as regras de segurança do banco;
   - autoriza o endereço do Netlify no login;
   - confere se o login com Google e o banco estão ativos.

   Ela mostra `"tudoPronto": true` quando estiver tudo certo. Se algum passo aparecer com `"ok": false`, a mensagem diz o que falta (normalmente o passo 1 ou o 2).
7. Abra **https://mordomoapp.netlify.app**, **entre primeiro com a sua conta** (você vira a administradora) e cadastre os moradores em **Moradores** (toque na sua foto). Depois é só mandar o link para a família.

---

## Painel de gestão

`https://mordomoapp.netlify.app/admin` abre com login Google, mas só para os e-mails da variável `ADMIN_EMAILS` no Netlify (separados por vírgula). O painel tem estas seções:

- visão geral, faturamento e assinantes;
- funil, visitas, uso do app e casas;
- integrações.

Os números podem ser recortados por período (hoje, 7 dias, 30 dias, mês atual, mês anterior), com comparação com o período anterior e exportação em CSV. O painel não mostra nomes de casas nem o que as pessoas escrevem, e os e-mails de quem paga aparecem mascarados.

## Para quem for mexer no código

```
mordomo/
├── public/                    # o site
│   ├── index.html             # telas e estilos
│   ├── app.js                 # gerado de src/app.js
│   ├── firebase-messaging-sw.js  # gerado de src/sw.js
│   ├── manifest.webmanifest, icons/, _headers
├── src/app.js                 # código do app
├── src/sw.js                  # service worker: notificações e modo offline
├── netlify/functions/
│   ├── casa.mjs               # POST /api/casa: criar casa, entrar com código, sair, apagar conta…
│   ├── eduzz.mjs               # POST /api/eduzz: entrega customizada da Eduzz (liga/desliga o plano)
│   ├── eduzz-webhook.mjs       # POST /api/eduzz-webhook: webhook da Eduzz (reforço)
│   ├── notify.mjs             # POST /api/notify: manda o push para os outros moradores da casa
│   ├── config.mjs             # GET /firebase-config.js: configuração Web do Firebase
│   ├── setup.mjs              # GET /api/setup: confere e arruma o Firebase (só administração)
│   ├── admin-stats.mjs        # GET /api/admin-stats: números do painel /admin (só ADMIN_EMAILS)
│   ├── track.mjs              # POST /api/track: contador anônimo de visitas e cliques
│   ├── csp-report.mjs         # POST /api/csp-report: avisos da política de segurança (CSP)
│   ├── manutencao.mjs         # agendada, diária: apaga o que venceu (prazos da política de privacidade)
│   ├── backup.mjs             # agendada, semanal: cópia do banco no Netlify Blobs (8 últimas)
│   └── fim-de-semana.mjs      # agendada, sexta 8h: resumo dos compromissos do fim de semana
├── server/admin.mjs           # Firebase Admin a partir da variável FIREBASE_SERVICE_ACCOUNT
├── server/push.mjs            # envio de notificações (usado pela /api/notify e pelo resumo)
├── firestore.rules            # quem pode ler e escrever o quê
├── tests/                     # testes de segurança (npm test, com os emuladores do Firebase)
├── scripts/restore-backup.mjs # restaura um backup
├── SECURITY.md                # acessos, segredos, plano de incidentes, backups, vulnerabilidades
└── docs/conformidade.md       # checklist dos 40 itens de segurança e conformidade
└── netlify.toml
```

- O Netlify roda `npm run build`, que gera `public/app.js`, o service worker e `server/rules.mjs` (cópia de `firestore.rules`).
- **Dados:** `users/{uid}` (em que casa a pessoa está), `codes/{código}` e `casas/{id}`, com as subcoleções `events`, `shopping`, `chores`, `notices`, `tokens` (aparelhos) e `notified`.
- **Fluxo de uma notificação:** o app salva no Firestore e chama `/api/notify` com o login da pessoa e a casa. A função confere que ela é moradora e que o plano permite. Depois lê o registro salvo, evita repetição e envia para os aparelhos dos outros moradores.
- **Variáveis opcionais no Netlify:** `FIREBASE_WEB_CONFIG` (JSON do `firebaseConfig`, substitui o de `server/web-config.mjs`) e `FIREBASE_VAPID_KEY` (chave push própria; sem ela, o Firebase usa a chave padrão).
- **Testes de segurança:** `npm test` sobe os emuladores e roda `tests/security.test.mjs` (precisa de Java). Rodam também no GitHub a cada mudança.
- **Aviso para todo mundo** (ex.: incidente): variável `MORDOMO_AVISO` no Netlify e publicar de novo.
- **Testes locais com emuladores:** `firebase emulators:start --project demo-casa --only auth,firestore,hosting`. Crie um `public/firebase-config.js` de teste (`projectId: "demo-casa"`) e abra `http://127.0.0.1:5000/?emu`. No console do navegador, `__emuLogin("alguem@teste.com")` entra com uma conta falsa.
