# Mordomo

App da casa para os moradores: **agenda** compartilhada, **lista de compras**, **tarefas** em checklist e **mural de avisos**, com **notificações no celular**.

É um web app (PWA): abre pelo link e pode ser instalado na tela inicial do celular, como um app normal. O site pode ficar no **Netlify** (ou no Firebase Hosting). Os dados, o login e as notificações ficam no seu **Firebase**.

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
3. Abra o Mordomo pelo ícone, entre com a conta Google e toque no sininho para ativar.

No Android, as notificações funcionam direto no Chrome. Instalar o app também é recomendado.

---

## Passo a passo para colocar no ar

Faça tudo uma vez só.

### 1. Criar o projeto no Firebase

1. Entre em <https://console.firebase.google.com> e clique em **Criar um projeto**. Pode chamar de `mordomo`.
2. Anote o **ID do projeto**, que aparece embaixo do nome (por exemplo, `mordomo-1a2b3`).

### 2. Ativar o login com Google

**Criação › Authentication › Vamos começar › Google › Ativar**. Escolha o e-mail de suporte e salve.

### 3. Criar o banco de dados

**Criação › Firestore Database › Criar banco de dados**:

- Local: **`southamerica-east1` (São Paulo)**. Esse precisa ser o local, porque as notificações estão configuradas para essa região. Se escolher outro, troque `REGION` em `functions/index.js`.
- Modo: **produção**.

### 4. Registrar o app da Web e preencher a configuração

1. **Configurações do projeto** (engrenagem) **› Geral › Seus apps ›** ícone **`</>`** (Web). Dê um apelido como `mordomo-web`.
2. Copie os valores de `firebaseConfig` (apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId) para o arquivo **`firebase-config.js`**. Ele fica dentro da pasta `public/`, ou na raiz do zip do Netlify.
3. **Configurações do projeto › Cloud Messaging › Configuração da Web › Certificados push da Web › Gerar par de chaves**. Copie a chave e cole em `FIREBASE_VAPID_KEY` no mesmo arquivo.

Esses valores não são senhas: todo app Firebase deixa eles visíveis no navegador. O que protege os dados são as regras de segurança.

### 5. Publicar o site no Netlify

1. Em <https://app.netlify.com>, vá em **Add new site › Deploy manually** e arraste o zip (ou a pasta `public/`, já com o `firebase-config.js` preenchido).
2. Anote o endereço do site, por exemplo `https://mordomo-casa.netlify.app`. Para escolher um nome melhor, use **Site configuration › Change site name**.
3. **Volte ao Firebase:** **Authentication › Configurações › Domínios autorizados › Adicionar domínio** e coloque o domínio do Netlify, sem `https://` (por exemplo, `mordomo-casa.netlify.app`). Sem isso, o botão "Entrar com Google" não funciona.

### 6. Publicar as regras do banco e as notificações

As regras de segurança e as funções que mandam as notificações são enviadas para o Firebase pelo terminal, uma vez só.

Primeiro, mude o projeto para o plano **Blaze** (pagamento por uso). As Cloud Functions exigem esse plano. Clique em **Fazer upgrade**, embaixo à esquerda no console. Para uma casa com 5 pessoas o uso fica dentro da cota gratuita, então na prática o custo é **R$ 0**. Se quiser, crie um alerta de orçamento de R$ 5.

No seu computador, com o [Node.js](https://nodejs.org) 22 ou mais novo, dentro da pasta `mordomo`:

```bash
npm install -g firebase-tools
firebase login
(cd functions && npm install)
firebase deploy --only firestore:rules,functions --project SEU-ID-DO-PROJETO
```

> Na primeira vez, o Firebase pode pedir para ativar algumas APIs ou mostrar um erro de permissão do Eventarc. Espere uns 2 minutos e rode o último comando de novo.

Se preferir hospedar no próprio Firebase em vez do Netlify: troque o ID em `.firebaserc` e rode `npm install && npm run deploy`. O site fica em `https://SEU-ID.web.app`.

### 7. Criar a casa

1. Abra o endereço do app e **entre primeiro com a sua conta**. A primeira pessoa a entrar vira a administradora.
2. Em **Moradores** (toque na sua foto no canto de cima), cadastre cada pessoa com o nome e o **e-mail da conta Google** dela.
3. Mande o link para a família. Cada pessoa entra, instala o app na tela inicial e ativa as notificações no sininho.

---

## Para quem for mexer no código

```
mordomo/
├── public/                  # o site (é isso que vai para o Netlify)
│   ├── index.html           # telas e estilos
│   ├── app.js               # gerado a partir de src/app.js (npm run build)
│   ├── firebase-messaging-sw.js  # gerado a partir de src/sw.js
│   ├── firebase-config.js   # configuração do seu projeto (passo 4)
│   ├── manifest.webmanifest # nome e ícone na tela inicial
│   ├── _headers             # cache no Netlify
│   └── icons/
├── src/app.js               # código do app
├── src/sw.js                # service worker: notificações e modo offline
├── functions/index.js       # Cloud Functions que enviam as notificações
├── firestore.rules          # quem pode ler e escrever o quê
└── firebase.json
```

- Depois de editar `src/`, rode `npm install` (só na primeira vez) e `npm run build`.
- **Dados no Firestore:** `casa/config` (moradores, e-mails liberados e admins), `events`, `shopping`, `chores`, `notices` e `tokens/{uid}` (aparelhos, preferências de notificação e endereço do site de cada pessoa).
- Ao tocar numa notificação, o app abre no mesmo endereço em que a pessoa ativou as notificações (Netlify ou Firebase).
- **Testar localmente com os emuladores:**

  ```bash
  firebase emulators:start --project demo-casa
  ```

  Use uma configuração de teste em `firebase-config.js` (`projectId: "demo-casa"`) e abra `http://127.0.0.1:5000/?emu`. No console do navegador, `__emuLogin("alguem@teste.com")` entra com uma conta falsa. Isso só funciona em `localhost` com `?emu`.
