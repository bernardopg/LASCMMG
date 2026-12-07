# Desenvolvimento

Como rodar, testar e contribuir com o LASCMMG.

## Preparar o ambiente

Siga a seção "Ambiente local" de [INSTALACAO.md](INSTALACAO.md). Em resumo:

```bash
npm run install:all
cp .env.example .env && node scripts/generate-keys.js
node scripts/initialize_admin.js --username voce@exemplo.com --password 'Senha#Forte123'
npm run dev
```

`npm run dev` sobe o backend com nodemon (reinicia a cada alteração) e o Vite com recarga instantânea.

## Comandos

### Raiz do projeto

| Comando                 | O que faz                                     |
| ----------------------- | --------------------------------------------- |
| `npm run dev`           | Backend e frontend juntos                     |
| `npm run dev:backend`   | Só o backend, com nodemon                     |
| `npm start`             | Backend sem recarga (produção)                |
| `npm test`              | Testes do backend (unitários e de integração) |
| `npm run test:all`      | Testes do backend e do frontend               |
| `npm run test:coverage` | Testes do backend com cobertura               |
| `npx eslint .`          | Lint do backend                               |

### `frontend-react/`

| Comando                | O que faz                           |
| ---------------------- | ----------------------------------- |
| `npm run dev`          | Vite em http://localhost:5173       |
| `npm run build`        | Compila para `dist/`                |
| `npm test`             | Testes de componentes (Vitest)      |
| `npm run lint`         | ESLint                              |
| `npm run test:e2e`     | Cypress, sem interface              |
| `npm run cypress:open` | Cypress com interface, para depurar |

### Scripts de manutenção (`scripts/`)

| Script                | Uso                                                               |
| --------------------- | ----------------------------------------------------------------- |
| `initialize_admin.js` | `--username <email> --password <senha>` cria ou atualiza um admin |
| `generate-keys.js`    | Gera as chaves `JWT_SECRET`, `COOKIE_SECRET` e `CSRF_SECRET`      |
| `backup-manager.js`   | `create`, `list`, `restore <arquivo> --force`, `test`             |
| `manage-database.js`  | `backup` ou `vacuum` (compacta o banco)                           |
| `health-check.js`     | Confere se o servidor responde (útil em deploy)                   |
| `security-audit.js`   | Procura segredos expostos e padrões inseguros no código           |

## Testes

| Camada        | Ferramenta               | Onde                                              | Rodar                                      |
| ------------- | ------------------------ | ------------------------------------------------- | ------------------------------------------ |
| Backend       | Vitest + Supertest       | `backend/tests/unit`, `backend/tests/integration` | `npm test`                                 |
| Componentes   | Vitest + Testing Library | `frontend-react/src/**/*.test.jsx`                | `npm test --prefix frontend-react`         |
| Ponta a ponta | Cypress                  | `frontend-react/cypress/e2e`                      | `npm run test:e2e --prefix frontend-react` |

### Backend

Os testes nunca tocam no seu banco: o `vitest.config.mjs` aponta `DATA_DIR`, `AUDIT_DIR` e `BACKUP_DIR` para uma pasta temporária e define chaves de teste. Os de integração sobem o app em memória e fazem requisições reais, com login e CSRF.

Destaques:

- `bracketEngine.test.js` joga torneios completos de 2 a 17 jogadores, em eliminação simples e dupla, e confere que todos perdem o número certo de vezes;
- `tournamentFlow.test.js` percorre o ciclo de um torneio pela API, de criar a concluir, incluindo lixeira, backup e log de atividades;
- `security.test.js` cobre CSRF, autenticação, papéis, caminhos de arquivo e entradas maliciosas.

### Ponta a ponta (Cypress)

Pré-requisitos: backend e Vite rodando e um administrador `admin@example.com` / `Admin#12345`. Use dados descartáveis, nunca o banco de verdade:

```bash
export DATA_DIR=/tmp/lascmmg/data AUDIT_DIR=/tmp/lascmmg/audit BACKUP_DIR=/tmp/lascmmg/backups
npm run dev &
node scripts/initialize_admin.js --username admin@example.com --password 'Admin#12345'
cd frontend-react && npx cypress run --browser chrome
```

No Linux sem interface gráfica (ou em Wayland), rode com `xvfb-run -a npx cypress run --browser chrome`. Para usar outra conta: `--expose ADMIN_EMAIL=...` e `CYPRESS_ADMIN_PASSWORD=...`.

| Spec              | O que cobre                                                                                                                                                                  |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `smoke.cy.js`     | Login, rotas protegidas, 404, ciclo de um torneio, menu no celular, backup e sair                                                                                            |
| `flows.cy.js`     | Dupla eliminação até o campeão, empate e correção recusados, importação, lixeira, restauração de backup, IPs, honeypots, agenda, novo admin, log, relatórios e usuário comum |
| `viewports.cy.js` | 24 telas em 8 tamanhos (320×568 a 1920×1080) sem rolagem horizontal                                                                                                          |

Comandos reutilizáveis (`cy.loginAsAdmin`, `cy.api`, `cy.createTournamentWithPlayers`, `cy.assertNoHorizontalScroll`) estão em `cypress/support/e2e.js`.

## Integração contínua

Cada push e pull request roda no GitHub Actions:

| Job      | Passos                                                          |
| -------- | --------------------------------------------------------------- |
| Backend  | Lint, testes e `npm audit`, em Node 24 e 26                     |
| Frontend | Lint, testes, build e `npm audit`                               |
| E2E      | Sobe backend e Vite com dados temporários e roda todo o Cypress |
| CodeQL   | Análise estática de segurança do JavaScript e dos workflows     |

O Dependabot abre PRs semanais para dependências do backend, do frontend e das Actions.

## Convenções

- **Formatação**: Prettier (`.prettierrc.json`). O lint falha com código fora do padrão.
- **Lint**: ESLint com regras de segurança (`eslint-plugin-security`) no backend e de React/hooks no frontend.
- **Commits**: [Conventional Commits](https://www.conventionalcommits.org/pt-br/), por exemplo `fix(backend): ...`, `feat(frontend): ...`, `docs: ...`.
- **Textos da interface**: português do Brasil, com acentuação correta.
- **Comentários no código**: explicam o porquê, não o quê.
- **Tema**: só escuro; o Tailwind usa a classe `.dark` no `<html>`.

## Fluxo de contribuição

1. Crie um branch a partir de `main` (`fix/...`, `feat/...`, `docs/...`).
2. Faça a mudança com testes. Mudou uma tela? Rode também o `viewports.cy.js`.
3. Rode `npx eslint .`, `npm test` e, no frontend, `npm run lint` e `npm test`.
4. Abra o pull request explicando o problema e a solução. O merge acontece com o CI verde.

## Dicas

- **Swagger** em http://localhost:3000/api-docs ajuda a testar a API sem o frontend.
- **Redis**: sem ele tudo funciona; `REDIS_DISABLED=true` silencia as tentativas de conexão.
- **Banco de testes manual**: aponte `DATA_DIR` para uma pasta temporária antes de subir o backend, e o seu banco de desenvolvimento fica intacto.
