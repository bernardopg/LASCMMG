# Instalação e produção

Do zero ao sistema no ar: ambiente local, variáveis de configuração, deploy e backups.

## Requisitos

| Item        | Versão               | Observação                                     |
| ----------- | -------------------- | ---------------------------------------------- |
| Node.js     | 22.12 ou mais novo   | O CI testa nas versões 24 e 26                 |
| npm         | o que vem com o Node | O projeto declara `npm@12` em `packageManager` |
| Redis       | opcional             | Sem ele, sessões e limites ficam em memória    |
| Proxy HTTPS | em produção          | nginx, Caddy ou o painel da hospedagem         |

O banco é SQLite: não há servidor de banco para instalar.

## Ambiente local

```bash
git clone https://github.com/bernardopg/LASCMMG.git
cd LASCMMG
npm run install:all                 # dependências do backend e do frontend

cp .env.example .env
node scripts/generate-keys.js       # copie as chaves para o .env

node scripts/initialize_admin.js --username voce@exemplo.com --password 'Senha#Forte123'

npm run dev                         # backend :3000 + frontend :5173
```

- Interface: http://localhost:5173
- API: http://localhost:3000
- Documentação interativa da API (Swagger): http://localhost:3000/api-docs
- Teste de vida: http://localhost:3000/ping

O frontend lê o endereço da API em `frontend-react/.env.development` (`VITE_API_URL=http://localhost:3000`).

### Criar administradores

```bash
# Administrador com e-mail e senha escolhidos
node scripts/initialize_admin.js --username voce@exemplo.com --password 'Senha#Forte123'
```

Depois do primeiro, os próximos podem ser criados pela tela **Usuários** do painel.

## Variáveis de ambiente

O `.env` fica na raiz do projeto. As que importam:

| Variável                             | Padrão                   | Para quê                                                                     |
| ------------------------------------ | ------------------------ | ---------------------------------------------------------------------------- |
| `NODE_ENV`                           | `development`            | Use `production` no servidor                                                 |
| `PORT`                               | `3000`                   | Porta do backend                                                             |
| `CORS_ORIGIN`                        | `http://localhost:5173`  | Endereço do frontend que pode chamar a API                                   |
| `JWT_SECRET`                         | gerado a cada início     | **Obrigatório em produção** (o servidor não sobe sem ela)                    |
| `COOKIE_SECRET`                      | gerado a cada início     | Assina os cookies; defina em produção                                        |
| `CSRF_SECRET`                        | gerado a cada início     | Protege os formulários; defina em produção                                   |
| `JWT_EXPIRATION`                     | `24h`                    | Validade do login                                                            |
| `SESSION_INACTIVITY_TIMEOUT_SECONDS` | `1800`                   | Encerra a sessão após 30 min sem uso                                         |
| `DATA_DIR`                           | `./data`                 | Banco SQLite, configuração dos honeypots, IPs bloqueados e log dos honeypots |
| `BACKUP_DIR`                         | `./backups`              | Onde ficam os backups                                                        |
| `AUDIT_DIR`                          | `backend/lib/audit`      | Log de auditoria (alimenta o Log de atividades)                              |
| `REDIS_URL`                          | `redis://localhost:6379` | Redis, se houver                                                             |
| `REDIS_DISABLED`                     | não definido             | `true` força o modo em memória                                               |
| `RATE_LIMIT_WINDOW_MS`               | `900000` (15 min)        | Janela do limite de requisições                                              |
| `RATE_LIMIT_MAX_REQUESTS`            | 5000 (dev) / 1000 (prod) | Requisições por IP dentro da janela                                          |
| `LOG_LEVEL`                          | `info`                   | `debug`, `info`, `warn` ou `error`                                           |

Sem `JWT_SECRET`, `COOKIE_SECRET` e `CSRF_SECRET` no desenvolvimento, o servidor gera chaves temporárias: todo login cai quando ele reinicia. Gere chaves fixas com `node scripts/generate-keys.js`.

## Produção

O backend serve a API e o frontend compilado no mesmo endereço. Basta um processo Node atrás de um proxy HTTPS.

```bash
# 1. Código e dependências
git clone https://github.com/bernardopg/LASCMMG.git && cd LASCMMG
npm ci && npm ci --prefix frontend-react

# 2. Configuração (NODE_ENV=production, chaves fixas, CORS_ORIGIN com o seu domínio)
cp .env.example .env && chmod 600 .env

# 3. Frontend compilado em frontend-react/dist
npm run build --prefix frontend-react

# 4. Primeiro administrador
node scripts/initialize_admin.js --username voce@exemplo.com --password 'Senha#Forte123'

# 5. Subir (com um gerenciador de processos, para reiniciar sozinho)
npx pm2 start backend/server.js --name lascmmg
```

### Proxy reverso (nginx)

```nginx
server {
  server_name lascmmg.exemplo.com.br;

  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;      # Socket.io
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

Em produção o backend confia no primeiro proxy (`trust proxy`), para registrar o IP real de cada acesso e aplicar os limites por IP.

### Lista de verificação

- [ ] `NODE_ENV=production`
- [ ] `JWT_SECRET`, `COOKIE_SECRET` e `CSRF_SECRET` fixos e diferentes entre si
- [ ] `CORS_ORIGIN` com o domínio real
- [ ] HTTPS ativo no proxy
- [ ] `DATA_DIR`, `BACKUP_DIR` e `AUDIT_DIR` fora da pasta do código, com permissão só para o usuário do serviço
- [ ] Backup automático agendado (veja abaixo) e uma restauração testada
- [ ] Redis com senha, se for usado

## Backups

Pelo painel: **Configurações → Backups do banco** cria, restaura e exclui backups. Restaurar substitui todos os dados atuais.

Pela linha de comando:

```bash
node scripts/backup-manager.js create        # novo backup
node scripts/backup-manager.js list          # lista os backups
node scripts/backup-manager.js restore <arquivo> --force
node scripts/backup-manager.js test          # confere se os backups abrem
```

Para backup diário, agende o `create` no cron do servidor:

```cron
0 3 * * * cd /srv/LASCMMG && node scripts/backup-manager.js create >> /var/log/lascmmg-backup.log 2>&1
```

Copie a pasta `BACKUP_DIR` para outro lugar de tempos em tempos: um backup no mesmo disco não protege contra falha do disco.

## Atualizar uma instalação

```bash
node scripts/backup-manager.js create    # sempre antes de atualizar
git pull
npm ci && npm ci --prefix frontend-react
npm run build --prefix frontend-react
npx pm2 restart lascmmg
```

As alterações no banco são aplicadas sozinhas quando o servidor sobe.

### Ao atualizar para a versão com o novo motor de chaveamento

- Torneios de **dupla eliminação** criados antes dessa versão têm o chaveamento antigo, que perdia jogadores entre as chaves. Reinicie o chaveamento desses torneios (`POST /api/tournaments/:id/reset`) e gere de novo. Eliminação simples segue funcionando.
- A configuração dos honeypots e os IPs bloqueados passam de `backend/lib/data/` para o `DATA_DIR`. A cópia é feita sozinha na primeira vez que o servidor sobe.

## Problemas comuns

| Sintoma                                  | Causa provável e solução                                                                                          |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Todo mundo é deslogado ao reiniciar      | Chaves não definidas no `.env`; gere com `scripts/generate-keys.js`                                               |
| "Token CSRF inválido ou expirado"        | Recarregue a página; se repetir, confira se `CORS_ORIGIN` é o endereço usado para abrir o site                    |
| "Muitas requisições deste IP" (erro 429) | Limite atingido; ajuste `RATE_LIMIT_MAX_REQUESTS`. O login tem limite próprio: 10 tentativas por IP a cada 15 min |
| Conta bloqueada no login                 | 5 senhas erradas bloqueiam a conta por 15 minutos                                                                 |
| Servidor não sobe em produção            | Falta `JWT_SECRET` no `.env`                                                                                      |
