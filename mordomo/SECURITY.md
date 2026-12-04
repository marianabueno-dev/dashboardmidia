# Segurança do Mordomo

## Como avisar sobre uma falha

Encontrou uma falha de segurança? Escreva para o contato em `https://mordomoapp.netlify.app/termos.html#fornecedor`, com o passo a passo para reproduzir. Não divulgue antes da correção. Respondemos em até 3 dias úteis.

## Quem tem acesso a quê (privilégios administrativos)

| Acesso | Quem | Como é protegido |
|---|---|---|
| Painel `/admin` | E-mails em `ADMIN_EMAILS` (Netlify) | Login Google verificado; tentativas de outras contas ficam em `security_log` e viram alerta no painel |
| Netlify (site `mordomoapp`, variáveis) | Dona do projeto | Verificação em duas etapas **obrigatória** |
| Firebase / Google Cloud (`mordomo-8b0a9`) | Dona do projeto | Verificação em duas etapas no Google; só a conta de serviço do Admin SDK tem chave |
| Eduzz (produto, webhook) | Dona do produto | Verificação em duas etapas na Eduzz |
| GitHub (código) | Dona do repositório | Verificação em duas etapas; Dependabot ligado |

Regras: ninguém compartilha senha ou chave por chat ou e-mail; chaves só em variáveis do Netlify marcadas como secretas; quem sair do projeto perde o acesso no mesmo dia; revisar essa lista a cada 6 meses.

## Segredos

| Variável (Netlify) | O que é | Como trocar |
|---|---|---|
| `FIREBASE_SERVICE_ACCOUNT` | Chave do Firebase Admin | Firebase › Configurações › Contas de serviço › gerar nova; colar no Netlify; publicar; **apagar a chave antiga** no Google Cloud › IAM › Contas de serviço |
| `EDUZZ_ORIGIN_SECRET` | Chave de origem da entrega customizada | Eduzz › produto › entrega; trocar nos dois lados e publicar |
| `EDUZZ_WEBHOOK_SECRET` | Secret do webhook (Developer Hub › Chaves de acesso) | Gerar nova na Eduzz; trocar no Netlify; publicar |
| `ADMIN_EMAILS` | Quem abre o painel | Editar e publicar |

## Plano de resposta a incidentes

**Incidente** é qualquer acesso, vazamento, perda ou alteração indevida de dados, ou suspeita disso (chave vazada, conta invadida, dados de uma casa vistos por outra, painel acessado por estranho).

1. **Conter (na primeira hora).**
   - Chave vazada: trocar o segredo (tabela acima) e publicar.
   - Conta invadida: trocar a senha, encerrar as sessões e conferir a verificação em duas etapas.
   - Falha no app: publicar a correção ou voltar para o deploy anterior (Netlify › Deploys › Publish deploy).
   - Em último caso, travar o banco: publicar regras com `allow read, write: if false;` em `/api/setup` ou no console do Firebase.
2. **Avisar quem usa, se precisar:** variável `MORDOMO_AVISO` no Netlify com o texto do aviso e publicar. Ele aparece no topo do app para todo mundo; para tirar, apague a variável e publique de novo.
3. **Entender o que aconteceu.**
   - Logs das funções e de requisições do Netlify.
   - `security_log`, `eduzz_log` e `access_log` no Firestore.
   - Histórico de deploys.
   - Responder: o quê, quando, quais dados, quantas pessoas, se ainda está acontecendo.
4. **Registrar** num documento: data e hora, descrição, dados e pessoas afetadas, medidas tomadas. Guardar por 5 anos, mesmo que não precise comunicar ninguém (Resolução CD/ANPD nº 15/2024, art. 10).
5. **Comunicar (notificação de incidente).** Se o incidente puder causar risco ou dano relevante às pessoas: comunicar a **ANPD** e as **pessoas afetadas** em até **3 dias úteis** a partir de quando ficou sabendo (Resolução CD/ANPD nº 15/2024). Exemplos de risco relevante: dados de casas expostos, e-mails de compradores vazados, acesso a muitas contas.
   - ANPD: formulário de comunicação de incidente em `gov.br/anpd`.
   - Pessoas afetadas: por e-mail e com o aviso no app (passo 2), usando o modelo abaixo.
6. **Corrigir a causa e revisar.** Adicionar um teste em `tests/security.test.mjs` que cobre o problema e atualizar este documento.

### Modelo de comunicado às pessoas afetadas

> **Aviso de segurança do Mordomo**
> Em [data], identificamos [o que aconteceu, em uma frase]. Os dados envolvidos foram [quais: ex. nomes de casas e itens da lista de compras]. Senhas e dados de cartão não são guardados pelo Mordomo e não foram afetados. Já [medidas: ex. corrigimos a falha e trocamos as chaves de acesso]. Recomendamos que você [o que a pessoa pode fazer, se houver]. Dúvidas: [contato]. Pedimos desculpas pelo transtorno.

## Backups

- **Agendamento:** a função `backup` roda toda semana e guarda uma cópia do banco no Netlify Blobs, na store `backups`. Ficam as 8 cópias mais recentes.
- **Falhas:** quando um backup falha, o painel mostra um alerta.
- **Para restaurar:**
  1. Baixe a cópia: `npx netlify blobs:get backups firestore/AAAA-MM-DD.json --output backup.json`.
  2. Simule: `FIREBASE_SERVICE_ACCOUNT="$(cat chave.json)" node scripts/restore-backup.mjs backup.json`.
  3. Grave com `--gravar`. Para restaurar só uma casa, use `--so=casas/ID`.
  4. A chave é baixada para o computador só durante a restauração. Apague o arquivo dela em seguida.
- **Teste:** fazer uma restauração de teste a cada 6 meses.

## Retenção de dados

A função `manutencao` roda todos os dias e aplica os prazos da Política de privacidade:

| Dado | Prazo |
|---|---|
| `access_log` | 6 meses |
| `security_log` | 180 dias |
| `eduzz_log` | 90 dias |
| `notified` | 30 dias |
| Lista diária de pessoas ativas | 100 dias; depois fica só o total |
| Contas paradas sem casa | 24 meses |

## Gestão de vulnerabilidades

| Nível | Exemplo | Prazo para corrigir |
|---|---|---|
| Crítica | Acesso a dados de outra casa, chave vazada | 24 horas |
| Alta | Falha explorável sem login | 7 dias |
| Média | Falha que exige login ou condição rara | 30 dias |
| Baixa | Melhoria de proteção | Próxima versão |

- **Dependências:**
  - o Dependabot abre PRs semanais;
  - `npm audit` roda no CI a cada mudança;
  - manualmente: `npm run audit`.
- **Testes de segurança:** `npm test` (emuladores do Firebase). Rodam no CI em todo push.
- **Revisão de código:** toda mudança em `firestore.rules`, `netlify/functions/` ou `server/` passa por revisão antes de publicar, com atenção a controle de acesso, entrada de dados e logs.
- **Logs:** nunca registrar tokens, chaves, conteúdo das casas ou e-mails completos.
- **Cabeçalhos de segurança:** em `public/_headers` (HSTS, CSP, X-Frame-Options e outros). A CSP começou em modo de relatório. Os avisos chegam em `/api/csp-report` e aparecem no log das funções.
