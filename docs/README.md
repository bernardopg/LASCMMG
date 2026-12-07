# Documentação do LASCMMG

Sistema de torneios de sinuca da Liga Acadêmica de Sinuca da CMMG: inscrição, chaveamento automático, placares, estatísticas e painel administrativo.

![Página inicial](images/home.webp)

## Por onde começar

| Quero...                              | Leia                                   |
| ------------------------------------- | -------------------------------------- |
| Saber o que o sistema faz             | [Funcionalidades](FUNCIONALIDADES.md)  |
| Instalar, configurar ou colocar no ar | [Instalação e produção](INSTALACAO.md) |
| Entender o código, a API e o banco    | [Arquitetura](ARQUITETURA.md)          |
| Rodar testes ou contribuir            | [Desenvolvimento](DESENVOLVIMENTO.md)  |
| Reportar uma falha de segurança       | [Segurança](../SECURITY.md)            |

## Em uma frase cada

- **Funcionalidades**: perfis de acesso, todas as telas, e as regras de eliminação simples e dupla, W.O., correções e status.
- **Instalação**: requisitos, `.env`, deploy com proxy HTTPS, backups agendados e atualização.
- **Arquitetura**: pastas, rotas do frontend, endpoints da API, motor do chaveamento, banco SQLite, Socket.io e camadas de segurança.
- **Desenvolvimento**: comandos, scripts de manutenção, testes unitários, de integração e Cypress, CI e convenções.
