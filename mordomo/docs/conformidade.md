# Mordomo · Checklist de segurança e conformidade (40 itens)

Revisado em dezembro de 2026. Legenda: ✅ já estava ok · 🔧 feito nesta revisão · ⏳ depende da dona do projeto.

| # | Item | Status | Como está no Mordomo |
|---|---|---|---|
| 1 | Autenticação segura | ✅ | Só login Google (Firebase Auth). Tokens conferidos no servidor; o painel também confere se o login foi revogado |
| 2 | Controle de acesso | ✅ 🔧 | Cada casa isolada nas regras do banco; ações sensíveis só pelo servidor; papéis de admin. 🔧 Limites de tamanho de texto e de aparelhos nas regras |
| 3 | Criptografia de dados | ✅ 🔧 | Criptografia em trânsito (TLS) e em repouso (Google/Netlify). 🔧 Código da casa agora com gerador aleatório criptográfico |
| 4 | HTTPS / TLS | ✅ | Netlify só HTTPS, com HSTS |
| 5 | Hashing de senhas | ✅ | Não há senhas no Mordomo (login Google) |
| 6 | SQL injection | ✅ | Não há SQL. Firestore com consultas parametrizadas; códigos e e-mails normalizados antes de usar |
| 7 | XSS / CSRF | ✅ 🔧 | Todo texto escapado antes de ir para a tela; APIs usam token no cabeçalho, não cookie (sem CSRF). 🔧 CSP em modo relatório, scripts inline removidos, COOP |
| 8 | Rate limiting | ✅ | Limite por IP em todas as funções (20 a 120 por minuto) |
| 9 | Proteção de APIs | ✅ 🔧 | Login obrigatório, validação de entrada, assinatura HMAC no webhook, chave de origem na entrega Eduzz. 🔧 Webhook não age em e-mails desconhecidos |
| 10 | Auditoria de dependências | 🔧 | 13 vulnerabilidades corrigidas, 0 restantes: `@grpc/grpc-js` e `uuid` fixados em versões corrigidas; `firebase-admin` fica na 12.7.0, porque a 14 não roda no Netlify. `npm audit` no CI, Dependabot semanal e checagem no build de que as funções carregam no runtime do Netlify |
| 11 | Política de privacidade | 🔧 | `/privacidade.html` reescrita: responsável, dados, finalidades, operadores, cookies, prazos, segurança, direitos, ANPD |
| 12 | Bases legais | 🔧 | Tabela finalidade × dados × base legal (LGPD art. 7º) na política |
| 13 | Minimização de dados | ✅ 🔧 | Só o necessário; painel sem nomes nem conteúdo; e-mails mascarados. 🔧 Lista de pessoas ativas vira total após 100 dias |
| 14 | Finalidades documentadas | 🔧 | Na política, seção 3 |
| 15 | Gestão de consentimento | ✅ 🔧 | Notificações só com permissão, por pessoa e por tipo, revogável. 🔧 Aceite dos Termos e da Política na tela de login |
| 16 | Política de cookies | 🔧 | Seção 6 da política: sem cookies de rastreamento; o que fica no aparelho e como apagar |
| 17 | Direitos dos titulares | 🔧 | Lista do art. 18; 🔧 botão "Baixar uma cópia dos meus dados" (acesso e portabilidade); prazo de 15 dias. ⏳ e-mail de contato |
| 18 | Exclusão de dados | ✅ 🔧 | "Apagar minha conta e meus dados" no app. 🔧 Agora também tira a pessoa das contagens de uso |
| 19 | Retenção de dados | 🔧 | Prazos na política; 🔧 função diária `manutencao` apaga o que venceu |
| 20 | Contratos com operadores | ⏳ | Operadores listados na política. ⏳ Aceitar os termos de proteção de dados (DPA) do Google Cloud e do Netlify (ver pendências) |
| 21 | Termos de uso | 🔧 | `/termos.html` novo |
| 22 | Transparência de preços | ✅ 🔧 | R$ 19,90/mês por casa no app e na landing. 🔧 Regra de mudança de preço com 30 dias de aviso |
| 23 | Cobranças transparentes | 🔧 | Cobrança mensal recorrente pela Eduzz, nome na fatura, teste sem cartão: no app, na landing e nos termos |
| 24 | Cancelamento de assinaturas | 🔧 | Como cancelar (Eduzz ou pedindo para nós), sem multa, efeito na casa: termos §5, FAQ e app |
| 25 | Política de reembolso | 🔧 | Arrependimento de 7 dias com devolução integral (CDC art. 49), cobrança indevida, prazo do estorno: termos §6 |
| 26 | Identificação do fornecedor | 🔧 ⏳ | Nome, CPF e e-mail nos termos, na política e no rodapé da página de vendas. ⏳ Falta o endereço físico (Decreto 7.962/2013, art. 2º) |
| 27 | Publicidade transparente | ✅ 🔧 | Landing sem números inventados nem promessas falsas. 🔧 Corrigida a frase de cancelamento para refletir o que o sistema faz |
| 28 | Depoimentos autênticos | ✅ | A landing não usa depoimentos. Se usar no futuro: só reais, com autorização por escrito |
| 29 | Licenças de uso | 🔧 | `/licencas.txt` gerado a cada build (233 pacotes, todos permissivos: MIT, Apache, BSD, ISC; fontes OFL) |
| 30 | Transparência sobre IA | 🔧 | Termos §9 e política: não usa IA nos dados das pessoas, nenhuma decisão automatizada; IA usada com revisão humana no código e na divulgação |
| 31 | Backups automatizados | 🔧 | Função semanal `backup` → Netlify Blobs, 8 cópias; script de restauração; alerta no painel se falhar |
| 32 | Logs seguros | ✅ 🔧 | Logs sem tokens, chaves nem conteúdo; e-mails mascarados no painel; coleções de log só para o servidor e com prazo. 🔧 Registro de acesso (IP e data) por 6 meses (Marco Civil art. 15) |
| 33 | Monitoramento de ameaças | 🔧 | `security_log` + alertas no painel: tentativas no painel, assinaturas inválidas do webhook, backup com falha; relatórios de CSP |
| 34 | Resposta a incidentes | 🔧 | Plano em `SECURITY.md` (conter, avisar, investigar, registrar, comunicar, corrigir) |
| 35 | Notificação de incidente | 🔧 | Comunicado ANPD + titulares em 3 dias úteis (Res. CD/ANPD 15/2024), modelo de texto, aviso geral no app via `MORDOMO_AVISO` |
| 36 | Testes de segurança | 🔧 | `npm test`: 59 verificações (isolamento, regras, limites, painel, exportação, exclusão, Eduzz, retenção, backup). Rodam no CI |
| 37 | Revisão de código | 🔧 | Revisão desta rodada; regra em `SECURITY.md` para mudanças em regras, funções e servidor |
| 38 | Privilégios administrativos | ✅ ⏳ | Painel só para `ADMIN_EMAILS`; tabela de acessos em `SECURITY.md`. ⏳ Ligar 2FA no Netlify, Google, Eduzz e GitHub |
| 39 | Gestão de vulnerabilidades | 🔧 | Prazos por gravidade (crítica 24 h, alta 7 dias, média 30 dias), inventário via Dependabot e `npm audit`, CI semanal |
| 40 | (em branco no vídeo) | — | — |

## Pendências da dona do projeto

1. **Endereço físico (item 26):** falta o endereço. Pode ser o de uma sala comercial ou de um endereço fiscal; se abrir um MEI, o CNPJ e o endereço dele podem substituir o CPF e o endereço de casa.
2. **Verificação em duas etapas (item 38):** ligar no Netlify, na conta Google do Firebase, na Eduzz e no GitHub.
3. **Termos de proteção de dados dos operadores (item 20):**
   - Google Cloud: no console, IAM e administrador › Configurações › aceitar o *Cloud Data Processing Addendum*.
   - Netlify: o DPA faz parte dos termos para clientes; guardar uma cópia.
4. **Chave antiga do Firebase:** confirmar que a chave que começa com `2ae4739ae9` foi apagada.
5. **CSP obrigatória:** depois de uns dias com a política em modo de relatório sem avisos de bloqueio, trocar `Content-Security-Policy-Report-Only` por `Content-Security-Policy` em `public/_headers`.
