# Nossa Casa

App da casa para os moradores: **agenda** compartilhada, **lista de compras**, **tarefas** em checklist e **mural de avisos**, com **notificações no celular**.

Ele é um web app (PWA): abre no navegador e pode ser instalado na tela inicial do celular, como um app normal. Os dados ficam no seu Firebase.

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

### Notificações no iPhone

O iPhone só recebe notificação de web app **instalado na Tela de Início** (iOS 16.4 ou mais novo):

1. Abra o link do app no **Safari**.
2. Toque em **Compartilhar** e depois em **Adicionar à Tela de Início**.
3. Abra o Nossa Casa pelo ícone, entre com a conta Google e toque no sininho para ativar.

No Android, as notificações funcionam direto no Chrome. Instalar o app também é recomendado.

---

## Passo a passo para colocar no ar

Faça tudo uma vez só. Leva uns 20 minutos.

### 1. Criar o projeto no Firebase

1. Entre em <https://console.firebase.google.com> com a sua conta Google e clique em **Criar um projeto**. Pode chamar de `nossa-casa`. O Google Analytics é opcional.
2. Anote o **ID do projeto**, que aparece embaixo do nome (por exemplo, `nossa-casa-1a2b3`).

### 2. Ativar o login com Google

**Criação › Authentication › Vamos começar › Google › Ativar**. Escolha o e-mail de suporte e salve.

### 3. Criar o banco de dados

**Criação › Firestore Database › Criar banco de dados**:

- Local: **`southamerica-east1` (São Paulo)**. Esse precisa ser o local, porque as notificações estão configuradas para essa região. Se escolher outro, troque `REGION` em `functions/index.js`.
- Modo: **produção**. As regras de segurança do app são enviadas no passo 7.

### 4. Mudar para o plano Blaze

As notificações rodam em Cloud Functions, que exigem o plano **Blaze** (pagamento por uso). Clique em **Fazer upgrade**, embaixo à esquerda no console, e cadastre um cartão.

Para uma casa com 5 pessoas o uso fica muito abaixo da cota gratuita, então na prática o custo é **R$ 0**. Se quiser, crie um alerta de orçamento de R$ 5 no Google Cloud para ser avisado se algo mudar.

### 5. Registrar o app da Web e pegar a configuração

1. **Configurações do projeto** (engrenagem) **› Geral › Seus apps ›** ícone **`</>`** (Web). Dê um apelido como `nossa-casa-web` e marque **Também configurar o Firebase Hosting**.
2. Copie os valores de `firebaseConfig` (apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId) para **`public/firebase-config.js`**.
3. **Configurações do projeto › Cloud Messaging › Configuração da Web › Certificados push da Web › Gerar par de chaves**. Copie a chave e cole em `FIREBASE_VAPID_KEY` no mesmo arquivo.
4. Em **`.firebaserc`**, troque `COLOQUE-AQUI-O-ID-DO-PROJETO` pelo ID do projeto.

Esses valores não são senhas: todo app Firebase deixa eles visíveis no navegador. O que protege os dados são as regras de segurança.

### 6. Instalar as ferramentas (no seu computador)

Precisa do [Node.js](https://nodejs.org) 22 ou mais novo. No terminal, dentro da pasta `nossa-casa`:

```bash
npm install -g firebase-tools
firebase login
npm install
(cd functions && npm install)
```

### 7. Publicar

```bash
npm run deploy
```

Esse comando gera o app e publica tudo: site, regras do banco e funções de notificação. No final aparece o endereço do app, algo como `https://SEU-PROJETO.web.app`.

> Na primeira publicação das funções, o Firebase pode pedir para ativar algumas APIs do Google Cloud ou mostrar um erro de permissão do Eventarc. Nesse caso, espere uns 2 minutos e rode `npm run deploy` de novo.

### 8. Criar a casa

1. Abra o endereço do app e **entre primeiro com a sua conta**. A primeira pessoa a entrar vira a administradora.
2. Em **Moradores**, cadastre cada pessoa com o nome e o **e-mail da conta Google** dela.
3. Mande o link para elas. Cada uma entra, instala o app na tela inicial e ativa as notificações no sininho.

---

## Para quem for mexer no código

```
nossa-casa/
├── public/                  # o que vai para o ar (Firebase Hosting)
│   ├── index.html           # telas e estilos
│   ├── app.js               # gerado a partir de src/app.js (npm run build)
│   ├── firebase-messaging-sw.js  # gerado a partir de src/sw.js
│   ├── firebase-config.js   # configuração do seu projeto (passo 5)
│   ├── manifest.webmanifest # instalação na tela inicial
│   └── icons/
├── src/app.js               # código do app
├── src/sw.js                # service worker: notificações e modo offline
├── functions/index.js       # Cloud Functions que enviam as notificações
├── firestore.rules          # quem pode ler e escrever o quê
└── firebase.json
```

- Depois de editar `src/`, rode `npm run build` (ou `npm run deploy`, que já faz o build).
- **Dados no Firestore:** `casa/config` (moradores, e-mails liberados e admins), `events`, `shopping`, `chores`, `notices` e `tokens/{uid}` (aparelhos e preferências de notificação de cada pessoa).
- **Testar localmente com os emuladores:**

  ```bash
  firebase emulators:start --project demo-casa
  ```

  Use uma configuração de teste em `firebase-config.js` (`projectId: "demo-casa"`) e abra `http://127.0.0.1:5000/?emu`. No console do navegador, `__emuLogin("alguem@teste.com")` entra com uma conta falsa. Isso só funciona em `localhost` com `?emu`. O envio real de notificações não funciona no emulador.
