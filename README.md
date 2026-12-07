<div align="center">

# 🎱 LASCMMG

**Torneios de sinuca organizados de ponta a ponta: inscrição, chaveamento, placar, campeão.**

Sistema da Liga Acadêmica de Sinuca da CMMG. Gera o chaveamento sozinho, avança os jogadores a cada placar e avisa as novidades na hora, do celular ao telão.

[![CI](https://github.com/bernardopg/LASCMMG/actions/workflows/ci.yml/badge.svg)](https://github.com/bernardopg/LASCMMG/actions/workflows/ci.yml)
[![CodeQL](https://github.com/bernardopg/LASCMMG/actions/workflows/codeql.yml/badge.svg)](https://github.com/bernardopg/LASCMMG/actions/workflows/codeql.yml)
![Node](https://img.shields.io/badge/node-%E2%89%A522.12-339933?logo=nodedotjs&logoColor=white)
![React](https://img.shields.io/badge/react-19-61DAFB?logo=react&logoColor=black)
[![Licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-blue)](LICENSE)

[Site](https://lascmmg.com.br/) · [Funcionalidades](docs/FUNCIONALIDADES.md) · [Instalação](docs/INSTALACAO.md) · [Arquitetura](docs/ARQUITETURA.md) · [Desenvolvimento](docs/DESENVOLVIMENTO.md)

![Página inicial do LASCMMG](docs/images/home.webp)

</div>

## Por que o LASCMMG

Organizar torneio em planilha dá errado no meio do caminho: alguém some da chave, o placar não fecha, ninguém sabe quem joga a seguir. O LASCMMG resolve isso.

- **Chaveamento sem erro.** Eliminação simples ou dupla, com BYEs distribuídos e W.O. automático. Cada partida sabe para onde vão o vencedor e o perdedor.
- **Placar que move o torneio.** Lançou o resultado, os jogadores avançam. Na final, o campeão aparece e o torneio fecha sozinho.
- **Correção segura.** Dá para corrigir um placar enquanto a partida seguinte não foi jogada. Empates e trocas que bagunçariam a chave são recusados com uma mensagem clara.
- **Feito para o celular.** Testado de 320 px a 1920 px, com menu lateral em gaveta e botões do tamanho do dedo.
- **Seguro de verdade.** JWT, CSRF, limite de tentativas, honeypots contra robôs, log de auditoria e backups com restauração em um clique.

## Funcionalidades

| Para quem joga                                  | Para quem organiza                                     |
| ----------------------------------------------- | ------------------------------------------------------ |
| Chaveamentos públicos e avisos em tempo real    | Criação de torneios e inscrição de jogadores           |
| Placares e histórico de cada partida            | Chaveamento gerado com um clique                       |
| Perfil do jogador com vitórias e aproveitamento | Lançamento e correção de placares                      |
| Estatísticas da liga e dos torneios             | Agenda com dia e hora de cada partida                  |
| Instalável como app (PWA)                       | Relatórios com exportação para planilha (CSV)          |
|                                                 | Importação de jogadores por CSV ou JSON                |
|                                                 | Log de atividades de todos os administradores          |
|                                                 | Lixeira com restauração, backups e painel de segurança |

Detalhes de cada tela e das regras do chaveamento em [docs/FUNCIONALIDADES.md](docs/FUNCIONALIDADES.md).

<table>
  <tr>
    <td width="50%"><img src="docs/images/bracket.webp" alt="Chaveamento de dupla eliminação"><br><sub><b>Chaveamento</b>: chave superior, inferior e Grande Final.</sub></td>
    <td width="50%"><img src="docs/images/manage.webp" alt="Gerenciamento de torneio com campeão"><br><sub><b>Gerenciar torneio</b>: partidas por rodada, placares e campeão.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/reports.webp" alt="Relatórios com ranking e exportação CSV"><br><sub><b>Relatórios</b>: andamento dos torneios e ranking, com CSV.</sub></td>
    <td width="50%"><img src="docs/images/mobile.webp" alt="Telas no celular"><br><sub><b>No celular</b>: mesma experiência, sem rolagem lateral.</sub></td>
  </tr>
</table>

## Comece em 5 minutos

Requisitos: **Node.js 22.12 ou mais novo** e npm. O Redis é opcional: sem ele, o sistema usa memória.

```bash
# 1. Baixe e instale as dependências
git clone https://github.com/bernardopg/LASCMMG.git
cd LASCMMG
npm run install:all

# 2. Configure o ambiente e gere as chaves secretas
cp .env.example .env
node scripts/generate-keys.js     # cole as chaves geradas no .env

# 3. Crie o primeiro administrador
node scripts/initialize_admin.js --username voce@exemplo.com --password 'Senha#Forte123'

# 4. Suba backend e frontend juntos
npm run dev
```

Abra **http://localhost:5173**, entre como administrador e crie o primeiro torneio. A API fica em http://localhost:3000 e a documentação interativa em http://localhost:3000/api-docs.

Para colocar em produção, veja [docs/INSTALACAO.md](docs/INSTALACAO.md).

## Como funciona o chaveamento

1. **Inscrição.** O torneio nasce pendente. O admin inscreve os jogadores, um a um ou por importação.
2. **Geração.** Um clique sorteia as posições. Se o número de jogadores não é potência de 2, os BYEs são espalhados para que nunca haja BYE contra BYE. Quem pega BYE avança por W.O.
3. **Disputa.** Cada placar lançado leva o vencedor (e, na dupla eliminação, o perdedor) para a vaga certa da próxima partida.
4. **Dupla eliminação.** Todos perdem duas vezes antes de sair, exceto o campeão. Se o campeão da chave inferior vencer a Grande Final, há uma partida de desempate.
5. **Campeão.** Decidida a última partida, o torneio vira "Concluído" e o campeão aparece no painel e nos relatórios.

## Tecnologia

| Camada    | Ferramentas                                                                   |
| --------- | ----------------------------------------------------------------------------- |
| Frontend  | React 19, Vite 8, Tailwind CSS 4, React Router 7, Formik + Yup, Chart.js, PWA |
| Backend   | Node.js, Express 5, SQLite (better-sqlite3), Socket.io, Joi, Pino, Swagger    |
| Segurança | JWT, CSRF de cookie duplo, Helmet com CSP, bcrypt, rate limit, honeypots      |
| Qualidade | Vitest, Cypress 16, ESLint, Prettier, GitHub Actions, CodeQL                  |

## Comandos úteis

| Comando                                    | O que faz                                           |
| ------------------------------------------ | --------------------------------------------------- |
| `npm run dev`                              | Backend (porta 3000) e frontend (porta 5173) juntos |
| `npm start`                                | Backend de produção, servindo o frontend compilado  |
| `npm run test:all`                         | Testes do backend e do frontend (Vitest)            |
| `npm run test:e2e --prefix frontend-react` | Testes de ponta a ponta (Cypress)                   |
| `npm run build --prefix frontend-react`    | Compila o frontend em `frontend-react/dist`         |

Todos os scripts e a rotina de testes estão em [docs/DESENVOLVIMENTO.md](docs/DESENVOLVIMENTO.md).

## Documentação

| Documento                                   | Para quê                                                    |
| ------------------------------------------- | ----------------------------------------------------------- |
| [Funcionalidades](docs/FUNCIONALIDADES.md)  | O que cada perfil pode fazer e as regras do chaveamento     |
| [Instalação e produção](docs/INSTALACAO.md) | Configuração, variáveis de ambiente, deploy, backups        |
| [Arquitetura](docs/ARQUITETURA.md)          | Estrutura do código, rotas, API, banco de dados, tempo real |
| [Desenvolvimento](docs/DESENVOLVIMENTO.md)  | Scripts, testes, CI e como contribuir                       |
| [Segurança](SECURITY.md)                    | Proteções do sistema e como reportar vulnerabilidades       |

## Contribuindo

Contribuições são bem-vindas. Abra uma issue para discutir a ideia, crie um branch a partir de `main` e envie o pull request com testes. O CI roda lint, testes unitários, de integração e de ponta a ponta, mais a análise do CodeQL. O passo a passo está em [docs/DESENVOLVIMENTO.md](docs/DESENVOLVIMENTO.md).

Encontrou uma falha de segurança? Não abra issue pública: siga o [SECURITY.md](SECURITY.md).

## Licença

[MIT](LICENSE) © Bernardo Pinto Gomes
