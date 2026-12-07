# Arquitetura

Como o código está organizado e como as partes conversam.

## Visão geral

```
 Navegador (React + Vite, PWA)
        │  HTTPS: REST /api/*  +  WebSocket (Socket.io)
        ▼
 Express 5 (backend/server.js)
   ├─ segurança: Helmet/CSP, CORS, CSRF, rate limit, honeypots, JWT
   ├─ rotas: /api/auth, /api/tournaments, /api/players, /api/scores,
   │         /api/users, /api/admin, /api/system
   ├─ serviços: chaveamento, resultados, estatísticas, notificações
   └─ modelos ──► SQLite (better-sqlite3, WAL)       ◄── DATA_DIR
                  Redis opcional (sessões, limites, cache)
                  Log de auditoria (JSONL + cadeia de hash) ◄── AUDIT_DIR
```

Em produção um único processo Node entrega a API e os arquivos do frontend compilado (`frontend-react/dist`).

## Estrutura de pastas

```
LASCMMG/
├── backend/
│   ├── server.js              # monta o app, middlewares e rotas
│   ├── routes/                # um arquivo por grupo de rotas da API
│   ├── lib/
│   │   ├── config/            # variáveis de ambiente e Swagger
│   │   ├── db/                # conexão SQLite, esquema e migrações
│   │   ├── models/            # acesso aos dados (torneios, jogadores, placares...)
│   │   ├── services/          # resultado de partida, estatísticas, notificações
│   │   ├── utils/             # motor do chaveamento, validação (Joi), arquivos
│   │   ├── middleware/        # auth, papéis, CSRF, honeypot, log de atividades
│   │   ├── logger/            # Pino e log de auditoria
│   │   ├── backup/            # criação e restauração de backups
│   │   └── performance/       # cache e análise de consultas
│   └── tests/                 # unitários e de integração (Vitest + Supertest)
├── frontend-react/
│   ├── src/
│   │   ├── pages/             # uma tela por arquivo; admin/ para o painel
│   │   ├── components/        # layout, UI reutilizável e componentes por domínio
│   │   ├── context/           # autenticação, torneio atual, mensagens, notificações
│   │   ├── router/            # rotas e proteção por papel
│   │   ├── services/api.js    # cliente HTTP (axios) com CSRF e renovação de token
│   │   └── hooks/, utils/
│   └── cypress/               # testes de ponta a ponta
├── scripts/                   # admin, chaves, backups, banco, auditoria
└── docs/                      # esta documentação
```

## Telas do frontend

| Rota                                                                 | Tela                      | Acesso  |
| -------------------------------------------------------------------- | ------------------------- | ------- |
| `/login`, `/register`                                                | Entrada e cadastro        | Público |
| `/`                                                                  | Início                    | Logado  |
| `/tournaments`, `/tournaments/:id`                                   | Torneios e detalhes       | Logado  |
| `/brackets`, `/brackets/:id`                                         | Chaveamento               | Logado  |
| `/scores`, `/stats`                                                  | Placares e estatísticas   | Logado  |
| `/players`, `/players/:id`                                           | Jogadores e perfil        | Logado  |
| `/profile`                                                           | Minha conta               | Logado  |
| `/admin`                                                             | Painel                    | Admin   |
| `/admin/tournaments` (`/create`, `/:id`, `/:id/manage`, `/:id/edit`) | Torneios                  | Admin   |
| `/admin/tournaments/:id/matches/:match/score`                        | Lançar ou corrigir placar | Admin   |
| `/admin/players` (`/create`, `/:id/edit`)                            | Jogadores                 | Admin   |
| `/admin/match-schedule`                                              | Agenda                    | Admin   |
| `/admin/reports`                                                     | Relatórios                | Admin   |
| `/admin/activity-log`                                                | Log de atividades         | Admin   |
| `/admin/users`                                                       | Administradores           | Admin   |
| `/admin/security` (`/honeypots`, `/blocked-ips`)                     | Segurança                 | Admin   |
| `/admin/trash`                                                       | Lixeira                   | Admin   |
| `/admin/settings`                                                    | Backups                   | Admin   |

As telas são carregadas sob demanda (`React.lazy`). Abaixo de 1024 px a barra lateral vira gaveta, aberta pelo botão de menu. O tema é escuro em todos os dispositivos.

## API

A referência completa, com exemplos, fica no Swagger em `/api-docs`. Resumo por grupo:

| Prefixo                    | Acesso                         | Principais rotas                                                                                                                                                                                                                                                                           |
| -------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/api/auth`, `/api/me`     | Público / logado               | `POST /auth/login`, `POST /auth/logout`, `POST /auth/refresh-token`, `GET /me`, `POST /change-password`                                                                                                                                                                                    |
| `/api/users`               | Público / logado               | `POST /register`, `POST /login`, `PUT /password` (jogadores)                                                                                                                                                                                                                               |
| `/api/tournaments`         | Leitura pública, escrita admin | `GET /`, `GET /:id`, `GET /:id/state`, `GET /:id/players`, `GET /:id/scores`, `GET /:id/stats`, `POST /create`, `POST /:id/assign_player`, `POST /:id/generate-bracket`, `POST /:id/reset`, `PATCH /:id/matches/:match/winner`, `PATCH /:id/matches/:match/schedule`, `PATCH /:id/{campo}` |
| `/api/players`             | Público (leitura)              | `GET /`, `GET /:id`                                                                                                                                                                                                                                                                        |
| `/api/scores`              | Admin                          | `POST /` (placar por id de partida)                                                                                                                                                                                                                                                        |
| `/api/admin`               | Admin                          | jogadores, placares, `GET /trash`, restaurar e apagar da lixeira, `POST /import/players`, `GET /users`, `POST /users`, `GET /activity-log`, `GET /matches/unscheduled`                                                                                                                     |
| `/api/admin/backup`        | Admin                          | `GET /list`, `POST /create`, `POST /restore`, `DELETE /:arquivo`                                                                                                                                                                                                                           |
| `/api/admin/performance`   | Admin                          | relatório, consultas lentas, cache                                                                                                                                                                                                                                                         |
| `/api/system`              | `summary` público; resto admin | `GET /summary`, `GET /stats`, `GET /health`, honeypots e IPs bloqueados                                                                                                                                                                                                                    |
| `/api/csrf-token`, `/ping` | Público                        | Token CSRF e teste de vida                                                                                                                                                                                                                                                                 |

### Erros do chaveamento

`PATCH /api/tournaments/:id/matches/:match/winner` e `POST /api/scores` recusam resultados que quebrariam o chaveamento, com `code` no corpo:

| Código              | HTTP | Quando                                                      |
| ------------------- | ---- | ----------------------------------------------------------- |
| `DRAW`              | 400  | Placar empatado                                             |
| `NOT_READY`         | 409  | A partida ainda não tem os dois jogadores                   |
| `DOWNSTREAM_PLAYED` | 409  | Trocar o vencedor mudaria uma partida seguinte já disputada |
| `NOT_FOUND`         | 404  | A partida não existe no chaveamento                         |

## Motor do chaveamento

Fica em `backend/lib/utils/bracketUtils.js`; `lib/services/matchResultService.js` aplica os resultados e sincroniza a tabela `matches`.

- O estado de cada torneio é um JSON (`tournaments.state_json`) com as partidas em `matches`.
- Cada partida guarda `nextMatch`/`nextMatchSlot` (vaga do vencedor) e, na chave superior da dupla eliminação, `nextLoserMatch`/`nextLoserMatchSlot` (vaga do perdedor). As vagas são fixas desde a geração, então uma correção devolve cada jogador ao lugar certo.
- `resolveWalkovers` encerra em cascata as partidas contra BYE.
- `recordMatchResult` valida e registra um resultado; `getChampion` diz se já há campeão.
- `bracket` vale `WB` (chave principal ou superior), `LB` (inferior) ou `GF` (Grande Final). O desempate tem `isReset: true` e fica `skipped` quando não é necessário.

Os testes em `backend/tests/unit/bracketEngine.test.js` jogam torneios inteiros de 2 a 17 jogadores nos dois formatos.

## Banco de dados

SQLite em modo WAL, arquivo `DATA_DIR/database.sqlite`.

| Tabela             | Conteúdo                                                         |
| ------------------ | ---------------------------------------------------------------- |
| `tournaments`      | Dados do torneio, status e o estado do chaveamento (JSON)        |
| `players`          | Jogadores, torneio atual e totais (partidas, vitórias, derrotas) |
| `matches`          | Uma linha por partida do chaveamento, com jogadores e agenda     |
| `scores`           | Placares registrados                                             |
| `users`            | Contas de administradores e jogadores                            |
| `tournament_state` | Estado auxiliar do chaveamento                                   |
| `trash`            | Apoio à lixeira                                                  |

Jogadores, placares e torneios usam exclusão lógica (`is_deleted`, `deleted_at`): saem das listas, mas ficam na lixeira até serem apagados de vez. Os totais de cada jogador são recalculados a partir dos placares sempre que um placar muda e quando o servidor sobe.

**Migrações** rodam sozinhas no início do servidor (`lib/db/db-init.js` e `lib/db/schema.js`): as tabelas são criadas com `CREATE TABLE IF NOT EXISTS` e colunas novas entram com `addColumnIfNotExists`. Para mudar o esquema, acrescente o passo em `schema.js` de forma que rodar duas vezes não cause erro.

## Tempo real

O backend usa Socket.io (`lib/services/notificationService.js`). O cliente entra na sala do torneio selecionado (`subscribe`) e recebe:

- `global_notification`: por exemplo, torneio criado;
- `tournament_notification`: jogador inscrito ou removido, placar lançado ou corrigido, torneio alterado.

O frontend mostra esses avisos no sino do cabeçalho (`context/NotificationContext.jsx`).

## Segurança

| Camada       | Como                                                                               |
| ------------ | ---------------------------------------------------------------------------------- |
| Autenticação | JWT (24 h por padrão) com renovação; sessão expira após 30 min sem uso             |
| Senhas       | bcrypt; 5 erros bloqueiam a conta por 15 min                                       |
| Autorização  | Papéis `admin` e `user` no backend (`roleMiddleware`) e no frontend (`AdminRoute`) |
| CSRF         | Cookie duplo: o token vem de `/api/csrf-token` e volta no cabeçalho `X-CSRF-Token` |
| Limites      | Geral por IP, login com 10 tentativas a cada 15 min, escrita admin limitada        |
| Cabeçalhos   | Helmet com CSP restritiva, HSTS, `frame-ancestors 'none'`                          |
| Entrada      | Validação com Joi em todas as rotas que recebem dados; consultas parametrizadas    |
| Robôs        | Honeypots em formulários e rotas; bloqueio automático do IP                        |
| Rastreio     | Log de auditoria com cadeia de hash; log de atividades dos admins                  |
| Uploads      | Só CSV e JSON, até 5 MB                                                            |

Política de divulgação de falhas em [SECURITY.md](../SECURITY.md).
