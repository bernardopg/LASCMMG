# Funcionalidades

O que o LASCMMG faz, organizado por quem usa. No fim, as regras do chaveamento.

## Perfis de acesso

| Perfil            | Como entra                                                                                    | O que pode fazer                                                                        |
| ----------------- | --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| **Jogador**       | Cria a conta em `/register` e entra como "Usuário"                                            | Ver torneios, chaveamentos, placares, estatísticas e jogadores; alterar a própria senha |
| **Administrador** | Conta criada por outro admin ou pelo script `initialize_admin.js`; entra como "Administrador" | Tudo que o jogador faz, mais o painel administrativo inteiro                            |

Quem não está logado vê só as telas de entrada e cadastro. Um jogador que tenta abrir uma página do admin vai para "Acesso negado".

## Para todos os usuários

| Tela                | Endereço           | O que mostra                                                      |
| ------------------- | ------------------ | ----------------------------------------------------------------- |
| Início              | `/`                | Números da liga e o torneio em destaque (o que está em andamento) |
| Torneios            | `/tournaments`     | Lista com busca e filtro por status                               |
| Detalhes do torneio | `/tournaments/:id` | Informações, jogadores inscritos e partidas recentes              |
| Chaveamento         | `/brackets/:id`    | Chave principal ou chave superior, inferior e Grande Final        |
| Placares            | `/scores`          | Resultados do torneio selecionado                                 |
| Estatísticas        | `/stats`           | Desempenho do torneio e de cada jogador                           |
| Jogadores           | `/players`         | Cartões com partidas, vitórias e aproveitamento                   |
| Perfil do jogador   | `/players/:id`     | Números do jogador, torneio e histórico de partidas               |
| Meu perfil          | `/profile`         | Dados da conta e troca de senha                                   |

O seletor no topo da tela define o torneio usado em Placares, Estatísticas e Início. O sino mostra avisos em tempo real (novo torneio, placar lançado, jogador inscrito).

O app pode ser instalado no celular ou no computador (PWA) e funciona em qualquer largura de tela, de 320 px em diante.

## Para administradores

### Torneios

- **Criar** (`/admin/tournaments/create`): nome, data, formato (eliminação simples ou dupla), número de vagas, taxa, premiação e regras. Todo torneio começa **Pendente**.
- **Gerenciar** (`/admin/tournaments/:id/manage`): inscrever jogadores, gerar o chaveamento, lançar e corrigir placares, ver o progresso e o campeão.
- **Editar** (`/admin/tournaments/:id/edit`): depois que o chaveamento existe, formato e número de vagas ficam travados.
- **Excluir**: o torneio vai para a lixeira, cancelado, e pode ser restaurado.

### Jogadores

- Cadastro, edição e exclusão (para a lixeira).
- **Importação** por arquivo CSV (colunas `name,nickname,email,gender,skill_level`) ou JSON (lista de objetos com `name` ou `PlayerName`). Outros formatos são recusados.
- Exportação da lista.
- Cada jogador participa de um torneio por vez.

### Placares

- Lançados na tela de gerenciamento do torneio (`Lançar placar`).
- Não existe empate: o placar precisa ter um vencedor.
- Para corrigir, use `Editar placar`. Trocar o vencedor só é aceito enquanto a partida seguinte não foi jogada. Se já foi, corrija primeiro a seguinte.

### Agenda (`/admin/match-schedule`)

Lista as partidas que já têm os dois jogadores e ainda não foram jogadas. Cada uma recebe dia e hora, e a tela mostra quantas já estão agendadas.

### Relatórios (`/admin/reports`)

- Totais: torneios, em andamento, concluídos e partidas jogadas.
- Andamento de cada torneio, com barra de progresso e campeão.
- Ranking de jogadores por vitórias e aproveitamento.
- Exportação das duas listas em CSV (abre direto no Excel em português).

### Log de atividades (`/admin/activity-log`)

Toda alteração feita por um administrador fica registrada: quem fez, o quê, quando e de qual IP. Inclui criação de torneios, chaveamentos, placares, agenda, jogadores, importações, lixeira, backups, bloqueios de IP e acessos ao painel (com tentativas recusadas). Dá para filtrar por tipo de ação.

### Usuários (`/admin/users`)

Lista os administradores e cria novos. A senha exige 8 caracteres, com maiúscula, minúscula, número e símbolo.

### Segurança (`/admin/security`)

- **Visão geral**: eventos dos honeypots, IPs mais ativos e padrões de ataque.
- **Honeypots**: campos e rotas-armadilha que detectam robôs. Configure quantos acessos bloqueiam um IP, por quantas horas, e quais IPs nunca são bloqueados.
- **IPs bloqueados**: bloqueio manual com motivo e duração, e desbloqueio.

### Lixeira (`/admin/trash`)

Jogadores, placares e torneios excluídos ficam aqui. Cada item pode ser restaurado ou apagado de vez. Um torneio restaurado volta como "Em Andamento" se já tinha chaveamento, ou "Pendente" se não tinha.

### Configurações (`/admin/settings`)

Backups do banco: criar, restaurar (substitui todos os dados atuais) e excluir.

## Regras do chaveamento

### Eliminação simples

1. As posições são sorteadas.
2. Se o número de jogadores não é potência de 2 (por exemplo, 6), faltam adversários: entram **BYEs**. Eles são espalhados para que nenhuma partida tenha dois BYEs.
3. Quem enfrenta um BYE vence por **W.O.** e avança sozinho.
4. Cada placar leva o vencedor para a vaga dele na rodada seguinte.
5. Quando a final é decidida, o torneio vira **Concluído** e o campeão aparece.

### Dupla eliminação

Ninguém sai na primeira derrota.

1. Todos começam na **chave superior**.
2. Quem perde na chave superior cai para a **chave inferior**, numa vaga definida desde o início. A ordem é invertida para adiar revanches da primeira rodada.
3. Quem perde na chave inferior está eliminado. Ou seja: todos perdem duas vezes, menos o campeão.
4. A **Grande Final** reúne o campeão da chave superior e o da chave inferior.
5. Se o campeão da chave superior vence, o torneio acaba.
6. Se o campeão da chave inferior vence, os dois têm uma derrota cada, e uma **partida de desempate** decide o título. Ela só aparece nesse caso.

### Correções

- Mudar só o placar, mantendo o vencedor, é sempre permitido.
- Mudar o vencedor desfaz o avanço anterior e refaz com o novo vencedor, inclusive os W.O. que dependiam dele.
- Se a partida seguinte já foi jogada, a troca é recusada para não deixar o chaveamento inconsistente.
- Se uma correção na final muda o campeão, o painel mostra o novo campeão.

### Status do torneio

| Status           | Quando                           |
| ---------------- | -------------------------------- |
| **Pendente**     | Recém-criado; inscrições abertas |
| **Em Andamento** | Depois de gerar o chaveamento    |
| **Concluído**    | Quando o campeão é conhecido     |
| **Cancelado**    | Quando é enviado para a lixeira  |
