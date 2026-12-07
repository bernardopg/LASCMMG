# Segurança

## Versões com suporte

Só a versão atual do branch `main` recebe correções de segurança. Atualize sempre antes de reportar.

## Como reportar uma vulnerabilidade

**Não abra issue pública.** Use o reporte privado do GitHub:

1. Abra a aba [Security](https://github.com/bernardopg/LASCMMG/security) do repositório.
2. Clique em **Report a vulnerability**.
3. Descreva o problema, os passos para reproduzir, o impacto e, se tiver, uma sugestão de correção.

O que esperar:

- resposta inicial em até 7 dias;
- atualização a cada avanço da análise;
- correção priorizada pela gravidade, com crédito no aviso de segurança, se você quiser.

## Proteções do sistema

| Área       | Como o LASCMMG se protege                                                                   |
| ---------- | ------------------------------------------------------------------------------------------- |
| Login      | Senhas com bcrypt; 5 erros bloqueiam a conta por 15 min; 10 tentativas por IP a cada 15 min |
| Sessão     | JWT com expiração (24 h por padrão), renovação e encerramento após 30 min sem uso           |
| Permissões | Papéis `admin` e `user` verificados em cada rota do backend                                 |
| CSRF       | Token de cookie duplo em toda requisição que altera dados                                   |
| Entrada    | Validação com Joi; consultas SQL parametrizadas; proteção contra poluição de protótipo      |
| Cabeçalhos | Helmet com Content Security Policy restritiva, HSTS e bloqueio de iframes                   |
| Abuso      | Limite de requisições por IP; honeypots que detectam robôs e bloqueiam o IP sozinhos        |
| Uploads    | Só CSV e JSON, até 5 MB                                                                     |
| Rastreio   | Log de auditoria com cadeia de hash e log de atividades de todos os administradores         |
| Código     | CodeQL, `npm audit` e ESLint com regras de segurança a cada pull request                    |

## Boas práticas para quem instala

- Defina `JWT_SECRET`, `COOKIE_SECRET` e `CSRF_SECRET` fixos, longos e diferentes entre si (`node scripts/generate-keys.js`). O servidor não sobe em produção sem `JWT_SECRET`.
- Nunca envie o `.env` para o repositório; deixe-o com `chmod 600`.
- Sirva o sistema só por HTTPS, atrás de um proxy reverso.
- Mantenha `DATA_DIR`, `BACKUP_DIR` e `AUDIT_DIR` fora da pasta pública, com acesso só para o usuário do serviço.
- Se usar Redis, ative senha e restrinja o acesso à rede interna.
- Agende backups e teste uma restauração de vez em quando.
- Acompanhe o **Log de atividades** e a **Visão geral de segurança** do painel.

## Verificações locais

```bash
npm audit                         # dependências com falhas conhecidas
npm audit --prefix frontend-react
node scripts/security-audit.js    # segredos expostos e padrões inseguros no código
npx eslint .                      # inclui as regras de segurança
```
