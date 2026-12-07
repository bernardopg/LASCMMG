/**
 * Comandos compartilhados dos testes de ponta a ponta.
 *
 * O e-mail do admin vem de `--expose ADMIN_EMAIL=...` e a senha de
 * CYPRESS_ADMIN_PASSWORD; os padrões são os da conta criada por
 * `node scripts/initialize_admin.js --username admin@example.com --password 'Admin#12345'`.
 */
export const ADMIN_EMAIL = Cypress.expose('ADMIN_EMAIL') || 'admin@example.com';
const DEFAULT_ADMIN_PASSWORD = 'Admin#12345';

Cypress.Commands.add('fillLogin', (email, password, { admin = true } = {}) => {
  cy.visit('/login');
  if (admin) cy.contains('button', 'Administrador').click();
  cy.get('input[name="email"]').clear().type(email);
  cy.get('input[name="password"]').clear().type(password, { log: false });
  cy.get('button[type="submit"]').click();
});

/** Entra como admin uma vez por execução (o login tem limite de tentativas). */
Cypress.Commands.add('loginAsAdmin', () => {
  cy.session('admin', () => {
    cy.env(['ADMIN_PASSWORD']).then(({ ADMIN_PASSWORD }) => {
      cy.fillLogin(ADMIN_EMAIL, ADMIN_PASSWORD || DEFAULT_ADMIN_PASSWORD);
      cy.location('pathname').should('eq', '/admin');
    });
  });
});

/**
 * Chamada direta à API com o token do admin logado e o token CSRF, para
 * preparar dados sem passar pela interface.
 */
Cypress.Commands.add('api', (method, url, body) => {
  // Reaproveita o cookie CSRF que o app já usa: pedir um token novo trocaria
  // o cookie e invalidaria o token guardado pela página aberta.
  const csrfToken = () =>
    cy
      .getCookie('csrfToken', { log: false })
      .then((cookie) =>
        cookie
          ? cookie.value
          : cy.request({ url: '/api/csrf-token', log: false }).its('body.csrfToken')
      );
  return cy.window({ log: false }).then((win) => {
    const token = win.localStorage.getItem('authToken');
    return csrfToken().then((csrf) =>
      cy.request({
        method,
        url,
        body,
        headers: { Authorization: `Bearer ${token}`, 'X-CSRF-Token': csrf },
      })
    );
  });
});

/** Cria um torneio e inscreve jogadores novos; devolve o id do torneio. */
Cypress.Commands.add('createTournamentWithPlayers', ({ name, bracketType, playerNames }) => {
  return cy
    .api('POST', '/api/tournaments/create', {
      name,
      date: '2031-06-10',
      numPlayersExpected: playerNames.length,
      bracket_type: bracketType,
    })
    .then(({ body }) => {
      const tournamentId = body.tournamentId;
      playerNames.forEach((playerName) => {
        cy.api('POST', '/api/admin/players', { name: playerName }).then(({ body: created }) =>
          cy.api('POST', `/api/tournaments/${tournamentId}/assign_player`, {
            playerId: created.player?.id ?? created.playerId ?? created.id,
          })
        );
      });
      return cy.wrap(tournamentId);
    });
});

/** A página não rola na horizontal (só contêineres internos podem rolar). */
Cypress.Commands.add('assertNoHorizontalScroll', () => {
  cy.document().then((doc) => {
    const { scrollWidth, clientWidth } = doc.documentElement;
    expect(scrollWidth, `largura da página em ${doc.location.pathname}`).to.be.at.most(clientWidth);
  });
});
