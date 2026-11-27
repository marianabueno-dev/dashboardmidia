# Mordomo

App da casa para os moradores: **agenda** compartilhada, **lista de compras**, **tarefas** em checklist e **mural de avisos**, com **notificações no celular**.

É um web app (PWA): abre pelo link e pode ser instalado na tela inicial do celular. O site e as notificações rodam no **Netlify**. O login e os dados ficam no **Firebase** (projeto `mordomo-8b0a9`). Não precisa do plano Blaze nem de terminal.

## Como funciona

- **Entrada:** cada pessoa entra com a própria conta Google. Só entram os e-mails cadastrados em **Moradores**.
- **Quem administra:** a primeira pessoa que entra cria a casa e vira administradora. Ela cadastra os outros moradores (nome e e-mail Google) e pode tornar outras pessoas administradoras.
- **Notificações:** cada pessoa ativa as notificações no próprio celular (ícone do sininho) e escolhe o que quer receber:

| Notificação | Vem ligada? |
| --- | --- |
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
│   ├── notify.mjs             # POST /api/notify: manda o push para os outros moradores
│   ├── config.mjs             # GET /firebase-config.js: configuração Web do Firebase
│   └── setup.mjs              # GET /api/setup: confere e arruma o Firebase
├── server/admin.mjs           # Firebase Admin a partir da variável FIREBASE_SERVICE_ACCOUNT
├── firestore.rules            # quem pode ler e escrever o quê
└── netlify.toml
```

- O Netlify roda `npm run build`, que gera `public/app.js`, o service worker e `server/rules.mjs` (cópia de `firestore.rules`).
- **Fluxo de uma notificação:** o app salva no Firestore e chama `/api/notify` com o login da pessoa. A função confere que ela é moradora, lê o registro salvo, evita repetição (coleção `notified`) e envia pelo Firebase Cloud Messaging para os aparelhos dos outros (coleção `tokens`).
- **Variáveis opcionais no Netlify:** `FIREBASE_WEB_CONFIG` (JSON do `firebaseConfig`, substitui o de `server/web-config.mjs`) e `FIREBASE_VAPID_KEY` (chave push própria; sem ela, o Firebase usa a chave padrão).
- **Testes locais com emuladores:** `firebase emulators:start --project demo-casa --only auth,firestore,hosting`. Crie um `public/firebase-config.js` de teste (`projectId: "demo-casa"`) e abra `http://127.0.0.1:5000/?emu`. No console do navegador, `__emuLogin("alguem@teste.com")` entra com uma conta falsa.
