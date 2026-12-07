/**
 * Testes de ponta a ponta do fluxo principal.
 *
 * Pré-requisitos: backend e Vite rodando (npm run dev) e uma conta de
 * administrador; veja cypress/support/e2e.js.
 */
const fillLogin = (email, password) => cy.fillLogin(email, password);
const loginAsAdmin = () => cy.loginAsAdmin();

describe('Acesso', () => {
  it('mostra a tela de login', () => {
    cy.visit('/login');
    cy.contains('Entrar no Sistema');
    cy.get('input[name="email"]').should('be.visible');
  });

  it('redireciona visitante de rota protegida para o login', () => {
    cy.visit('/admin');
    cy.location('pathname').should('eq', '/login');
  });

  it('recusa credenciais inválidas', () => {
    fillLogin('ninguem@example.com', 'SenhaErrada#123');
    cy.location('pathname').should('eq', '/login');
    cy.contains(/incorret|inválid|falha/i, { timeout: 8000 });
  });

  it('entra como administrador e abre o painel', () => {
    loginAsAdmin();
    cy.visit('/admin');
    cy.contains('Dashboard Administrativo');
  });

  it('mostra a página 404 para rota inexistente', () => {
    cy.visit('/rota-que-nao-existe', { failOnStatusCode: false });
    cy.contains('404');
  });
});

describe('Fluxo de torneio', () => {
  const suffix = Date.now();
  const tournamentName = `Copa Cypress ${suffix}`;
  const players = [`Alfa ${suffix}`, `Beta ${suffix}`];

  beforeEach(() => {
    loginAsAdmin();
  });

  it('cria um torneio uma única vez', () => {
    cy.intercept('POST', '**/api/tournaments/create').as('create');
    cy.visit('/admin/tournaments/create');
    cy.get('#name').type(tournamentName);
    cy.get('#date').type('2031-03-15');
    cy.get('#numPlayersExpected').type('2');
    cy.contains('button[type="submit"]', 'Criar Torneio').click();

    cy.wait('@create').its('response.statusCode').should('eq', 201);
    cy.location('pathname').should('match', /^\/admin\/tournaments\/\d+-copa-cypress-/);
    cy.contains(tournamentName);
    // A data é de calendário: não pode aparecer um dia antes por causa do fuso.
    cy.contains('15 de março de 2031');
    cy.get('@create.all').should('have.length', 1);
  });

  it('cadastra jogadores, gera o chaveamento e lança o placar', () => {
    players.forEach((name) => {
      cy.visit('/admin/players/create');
      cy.get('#name').type(name);
      cy.contains('button[type="submit"]', 'Salvar Jogador').click();
      cy.location('pathname').should('eq', '/admin/players');
    });

    cy.visit('/admin/tournaments');
    cy.contains('tr', tournamentName).contains('a', 'Gerenciar').click();
    cy.location('pathname').should('match', /\/manage$/);

    players.forEach((name) => {
      cy.get('#player-to-add')
        .contains('option', name)
        .then(($option) => cy.get('#player-to-add').select($option.val()));
      cy.contains('button', 'Inscrever').click();
      cy.contains('li', name);
    });

    cy.contains('button', 'Gerar chaveamento').click();
    cy.contains('a', 'Lançar placar').click();

    cy.get('input[name="player1Score"]').type('7');
    cy.get('input[name="player2Score"]').type('4');
    cy.contains(/Vencedor: (Alfa|Beta)/);
    cy.contains('button[type="submit"]', 'Atualizar Placar').click();

    cy.location('pathname').should('match', /\/manage$/);
    cy.contains('Placar: 7 x 4');
    cy.contains('Campeão');
    cy.contains('dd', 'Concluído');
  });

  it('mostra o chaveamento e o placar nas páginas públicas', () => {
    cy.visit('/admin/tournaments');
    cy.contains('tr', tournamentName).contains('a', 'Gerenciar').click();
    cy.contains('a', 'Ver chaveamento').click();

    cy.location('pathname').should('match', /^\/brackets/);
    cy.contains(`Chaveamento do Torneio (${tournamentName})`);
    cy.contains('Final');
    players.forEach((name) => cy.contains(name));
  });
});

describe('Layout e conta', () => {
  beforeEach(() => {
    loginAsAdmin();
  });

  it('navega pelo menu lateral no celular sem rolagem horizontal', () => {
    cy.viewport(375, 760);
    cy.visit('/admin');
    cy.get('button[aria-label="Abrir menu"]').click();
    cy.get('#app-sidebar').within(() => {
      cy.contains('a', 'Torneios').click();
    });
    cy.location('pathname').should('eq', '/tournaments');
    cy.get('#app-sidebar').should('not.be.visible');
    cy.document().then((doc) => {
      expect(doc.documentElement.scrollWidth).to.be.at.most(doc.documentElement.clientWidth);
    });
  });

  it('cria um backup pela tela de configurações', () => {
    cy.intercept('POST', '**/api/admin/backup/create').as('backup');
    cy.visit('/admin/settings');
    cy.contains('h1', 'Configurações');
    cy.contains('button', 'Criar backup').click();
    cy.wait('@backup').its('response.statusCode').should('eq', 201);
    cy.contains('li', /\.(sqlite|db)/);
  });

  it('sai da conta pelo menu lateral', () => {
    cy.viewport(1280, 800);
    cy.visit('/admin');
    cy.get('#app-sidebar').contains('button', 'Sair').click();
    cy.location('pathname').should('eq', '/login');
    cy.visit('/admin');
    cy.location('pathname').should('eq', '/login');
  });
});
