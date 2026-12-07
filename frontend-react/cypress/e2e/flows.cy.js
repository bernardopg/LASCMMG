/**
 * Fluxos administrativos de ponta a ponta: dupla eliminação até o campeão,
 * correção de placar, importação, lixeira, backups, segurança, agenda,
 * administradores, log de atividades e relatórios.
 */
const suffix = Date.now();

/** Lança o placar da primeira partida pronta da página de gerenciamento. */
const playFirstReadyMatch = (first = 7, second = 3) => {
  cy.contains('a', 'Lançar placar').first().click();
  cy.get('input[name="player1Score"]').clear().type(String(first));
  cy.get('input[name="player2Score"]').clear().type(String(second));
  cy.contains('button[type="submit"]', 'Atualizar Placar').click();
  cy.location('pathname').should('match', /\/manage$/);
};

/** Joga todas as partidas, sempre com vitória do primeiro jogador. */
const playAllMatches = (remaining = 12) => {
  if (remaining === 0) throw new Error('O chaveamento não terminou.');
  // Espera a lista de partidas carregar antes de procurar a próxima.
  cy.contains('h2', 'Partidas e resultados').should('be.visible');
  cy.get('main').then(($main) => {
    if ($main.find('a:contains("Lançar placar")').length === 0) return;
    playFirstReadyMatch();
    playAllMatches(remaining - 1);
  });
};

describe('Chaveamento de dupla eliminação', () => {
  const name = `Dupla ${suffix}`;
  let tournamentId;

  before(() => {
    cy.loginAsAdmin();
    cy.visit('/admin');
    cy.createTournamentWithPlayers({
      name,
      bracketType: 'double-elimination',
      playerNames: ['Ana', 'Bia', 'Caio'].map((n) => `${n} ${suffix}`),
    }).then((id) => {
      tournamentId = id;
    });
  });

  beforeEach(() => cy.loginAsAdmin());

  it('gera o chaveamento, joga até o fim e mostra o campeão', () => {
    cy.visit(`/admin/tournaments/${tournamentId}/manage`);
    cy.contains('button', 'Gerar chaveamento').click();
    cy.contains('Chave inferior');
    // Com 3 jogadores há um BYE: a partida dele termina sozinha.
    cy.contains('W.O.');

    playAllMatches();

    cy.contains('Campeão').parent().should('contain', suffix);
    cy.contains('dd', 'Concluído');
    cy.contains('a', 'Lançar placar').should('not.exist');
  });

  it('recusa empate e mudança de vencedor depois da partida seguinte', () => {
    cy.visit(`/admin/tournaments/${tournamentId}/manage`);
    cy.contains('a', 'Editar placar').first().click();

    cy.get('input[name="player1Score"]').clear().type('4');
    cy.get('input[name="player2Score"]').clear().type('4');
    cy.contains('[role="alert"]', 'Não há empate');
    cy.contains('button[type="submit"]', 'Atualizar Placar').should('be.disabled');

    // Inverter o vencedor da primeira partida mudaria jogos já disputados.
    cy.get('input[name="player1Score"]').clear().type('1');
    cy.get('input[name="player2Score"]').clear().type('9');
    cy.intercept('PATCH', '**/matches/*/winner').as('winner');
    cy.contains('button[type="submit"]', 'Atualizar Placar').click();
    cy.wait('@winner').its('response.statusCode').should('eq', 409);
    cy.contains('a partida seguinte já foi disputada');
  });

  it('mostra as duas chaves e a Grande Final na página pública', () => {
    cy.visit(`/brackets/${tournamentId}`);
    cy.contains('Chave Superior');
    cy.contains('Chave Inferior');
    cy.contains('Grande Final');
  });
});

describe('Gestão de jogadores e lixeira', () => {
  beforeEach(() => cy.loginAsAdmin());

  it('importa jogadores de um arquivo JSON', () => {
    const players = [{ name: `Importado A ${suffix}` }, { name: `Importado B ${suffix}` }];
    cy.visit('/admin/players');
    cy.contains('button', 'Importar').click();
    cy.get('input[type="file"]').selectFile(
      {
        contents: Cypress.Buffer.from(JSON.stringify(players)),
        fileName: 'jogadores.json',
        mimeType: 'application/json',
      },
      { force: true }
    );
    cy.intercept('POST', '**/api/admin/import/players').as('import');
    cy.get('[role="dialog"]').contains('button', 'Importar Jogadores').click();
    cy.wait('@import').its('response.body.imported').should('eq', 2);
    cy.contains(`Importado A ${suffix}`);
  });

  it('envia um jogador para a lixeira, restaura e exclui de vez', () => {
    const name = `Lixeira ${suffix}`;
    cy.visit('/admin');
    cy.api('POST', '/api/admin/players', { name });

    cy.visit('/admin/players');
    cy.get(`button[aria-label="Excluir jogador ${name}"]`).first().click({ force: true });
    cy.contains('vai para a lixeira');
    cy.contains('button', /^Excluir$/).click();

    cy.visit('/admin/trash');
    cy.contains('li', name).contains('button', 'Restaurar').click();
    cy.get('[role="alertdialog"]').contains('button', 'Restaurar').click();
    cy.contains('Jogador restaurado');
    cy.contains('li', name).should('not.exist');

    // Na lista de jogadores de novo; agora apaga de vez.
    cy.visit('/admin/players');
    cy.get(`button[aria-label="Excluir jogador ${name}"]`).first().click({ force: true });
    cy.contains('button', /^Excluir$/).click();
    cy.visit('/admin/trash');
    cy.get('select[aria-label="Filtrar por tipo"]').select('player');
    cy.contains('li', name).contains('button', 'Excluir').click();
    cy.get('[role="alertdialog"]').contains('button', 'Excluir para sempre').click();
    cy.contains('excluído permanentemente');
    cy.contains('li', name).should('not.exist');
  });
});

describe('Backups', () => {
  beforeEach(() => cy.loginAsAdmin());

  it('restaura um backup e desfaz o que veio depois dele', () => {
    const lateName = `Depois do backup ${suffix}`;
    cy.intercept('POST', '**/api/admin/backup/create').as('backup');
    cy.visit('/admin/settings');
    cy.contains('button', 'Criar backup').click();
    cy.wait('@backup').its('response.statusCode').should('eq', 201);

    cy.api('POST', '/api/admin/players', { name: lateName });

    cy.intercept('POST', '**/api/admin/backup/restore').as('restore');
    cy.get('main li').first().contains('button', 'Restaurar').click();
    cy.get('[role="alertdialog"]').contains('button', 'Restaurar').click();
    cy.wait('@restore').its('response.statusCode').should('eq', 200);

    cy.visit('/admin/players');
    cy.contains(lateName).should('not.exist');
  });
});

describe('Segurança', () => {
  beforeEach(() => cy.loginAsAdmin());

  it('bloqueia e desbloqueia um IP', () => {
    const ip = `10.${suffix % 200}.7.9`;
    cy.visit('/admin/security/blocked-ips');
    cy.get('#ip_address').type(ip);
    cy.get('#reason').type('Teste automatizado');
    cy.contains('button', 'Bloquear IP').click();
    cy.contains('li', ip).contains('button', 'Desbloquear').click();
    cy.get('[role="alertdialog"]').contains('button', 'Desbloquear').click();
    cy.contains(`IP ${ip} desbloqueado`);
    cy.contains('li', ip).should('not.exist');
  });

  it('salva a configuração dos honeypots', () => {
    cy.intercept('POST', '**/honeypot-config').as('config');
    cy.visit('/admin/security/honeypots');
    // Troca o valor atual para garantir que o formulário tenha alteração.
    cy.get('#threshold')
      .invoke('val')
      .then((current) => {
        const next = current === '7' ? '8' : '7';
        cy.get('#threshold').clear().type(next);
        cy.contains('button', 'Salvar Configuração').click();
        cy.wait('@config').its('response.statusCode').should('eq', 200);
        cy.reload();
        cy.get('#threshold').should('have.value', next);
      });
  });
});

describe('Agenda, administradores, log e relatórios', () => {
  beforeEach(() => cy.loginAsAdmin());

  it('agenda uma partida e mantém a data depois de recarregar', () => {
    const name = `Agenda ${suffix}`;
    cy.visit('/admin');
    cy.createTournamentWithPlayers({
      name,
      bracketType: 'single-elimination',
      playerNames: [`Rui ${suffix}`, `Sol ${suffix}`],
    }).then((id) => {
      cy.api('POST', `/api/tournaments/${id}/generate-bracket`);
      cy.visit('/admin/match-schedule');
      cy.get('#schedule-tournament').select(id);
      cy.get('input[type="datetime-local"]').first().type('2031-06-10T19:30');
      cy.contains('button', 'Salvar').click();
      cy.contains('Partida agendada');
      cy.reload();
      cy.get('#schedule-tournament').select(id);
      cy.get('input[type="datetime-local"]').first().should('have.value', '2031-06-10T19:30');
      cy.contains('1 de 1 partidas agendadas');
    });
  });

  it('cria outro administrador', () => {
    const email = `admin${suffix}@example.com`;
    cy.visit('/admin/users');
    cy.get('#username').type(email);
    cy.get('#password').type('Outro#Admin123', { log: false });
    cy.get('#confirmPassword').type('Outro#Admin123', { log: false });
    cy.contains('button', 'Criar Administrador').click();
    cy.contains('td', email);
  });

  it('lista as ações no log de atividades', () => {
    cy.visit('/admin/activity-log');
    cy.contains('Criou um torneio');
    cy.contains('Gerou o chaveamento');
    cy.contains('Registrou um placar');
    cy.get('#activity-filter').select('Backups');
    cy.contains('Criou um backup');
    cy.contains('Criou um torneio').should('not.exist');
  });

  it('mostra o relatório com o campeão e exporta CSV', () => {
    cy.visit('/admin/reports');
    cy.contains('h2', 'Torneios');
    cy.contains('li', `Dupla ${suffix}`).should('contain', suffix);
    cy.contains('Ranking de jogadores');
    cy.contains('button', 'Exportar CSV').should('not.be.disabled');
  });
});

describe('Usuário comum', () => {
  it('cadastra, vê a página inicial sem erro e não entra no admin', () => {
    const email = `jogador${suffix}@example.com`;
    cy.visit('/register');
    cy.get('input[name="email"], input[name="username"]').first().type(email);
    cy.get('input[name="password"]').type('Jogador#12345', { log: false });
    cy.get('input[name="confirmPassword"]').type('Jogador#12345', { log: false });
    cy.get('button[type="submit"]').click();

    cy.location('pathname').should('not.include', '/register');
    // O cadastro pode entrar direto ou mandar para o login.
    cy.location('pathname').then((path) => {
      if (path === '/login') {
        cy.fillLogin(email, 'Jogador#12345', { admin: false });
        cy.location('pathname').should('not.eq', '/login');
      }
    });
    cy.intercept('GET', '**/api/system/summary').as('summary');
    cy.visit('/');
    cy.wait('@summary').its('response.statusCode').should('eq', 200);
    cy.contains('Partidas jogadas');
    cy.contains('Erro ao carregar').should('not.exist');

    cy.visit('/admin');
    cy.location('pathname').should('eq', '/unauthorized');
  });
});
