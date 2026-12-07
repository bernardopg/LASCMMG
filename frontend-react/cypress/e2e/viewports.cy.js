/**
 * Nenhuma página pode rolar na horizontal, do celular pequeno ao monitor
 * largo. Tabelas e o chaveamento rolam dentro do próprio contêiner.
 */
const VIEWPORTS = [
  [320, 568],
  [375, 667],
  [390, 844],
  [740, 360], // celular deitado
  [768, 1024],
  [1024, 768],
  [1440, 900],
  [1920, 1080],
];

const suffix = Date.now();
let tournamentId;

const routes = () => [
  '/',
  '/tournaments',
  `/tournaments/${tournamentId}`,
  `/brackets/${tournamentId}`,
  '/scores',
  '/stats',
  '/players',
  '/profile',
  '/admin',
  '/admin/tournaments',
  '/admin/tournaments/create',
  `/admin/tournaments/${tournamentId}/manage`,
  `/admin/tournaments/${tournamentId}/edit`,
  '/admin/players',
  '/admin/users',
  '/admin/security',
  '/admin/security/honeypots',
  '/admin/security/blocked-ips',
  '/admin/match-schedule',
  '/admin/reports',
  '/admin/activity-log',
  '/admin/trash',
  '/admin/settings',
  '/rota-que-nao-existe',
];

describe('Layout sem rolagem horizontal', () => {
  before(() => {
    cy.loginAsAdmin();
    cy.visit('/admin');
    cy.createTournamentWithPlayers({
      name: `Campeonato de Layout com um Nome Bem Comprido ${suffix}`,
      bracketType: 'double-elimination',
      playerNames: ['Henrique Albuquerque de Vasconcelos Filho', 'Ana', 'Bia', 'Caio', 'Davi'].map(
        (n) => `${n} ${suffix}`
      ),
    }).then((id) => {
      tournamentId = id;
      cy.api('POST', `/api/tournaments/${id}/generate-bracket`);
    });
  });

  beforeEach(() => cy.loginAsAdmin());

  VIEWPORTS.forEach(([width, height]) => {
    it(`${width}x${height}`, () => {
      cy.viewport(width, height);
      routes().forEach((route) => {
        cy.visit(route);
        cy.get('#root').should('not.be.empty');
        // Espera o conteúdo assíncrono sair do estado de carregamento.
        cy.get('[aria-busy="true"], .animate-spin', { timeout: 10000 }).should('not.exist');
        cy.assertNoHorizontalScroll();
      });
    });
  });

  it('abre e fecha o menu no celular', () => {
    cy.viewport(320, 568);
    cy.visit('/admin');
    cy.get('button[aria-label="Abrir menu"]').click();
    cy.get('#app-sidebar').should('be.visible').contains('a', 'Atividades');
    cy.get('body').type('{esc}');
    cy.get('#app-sidebar').should('not.be.visible');
  });
});
