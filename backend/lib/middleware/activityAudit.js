/**
 * Registra no log de auditoria cada alteração feita por um administrador
 * pela API (métodos que mudam dados e terminam com sucesso). Alimenta a
 * página "Log de Atividades" do painel.
 */
const auditLogger = require('../logger/auditLogger');
const { logger } = require('../logger/logger');

const SEG = '([^/?#]+)';
const ADMIN_ROLES = new Set(['admin', 'super_admin']);

/** [método, caminho (regex), ação, entidade, índice do grupo com o id] */
const ACTIONS = [
  ['POST', `^/api/tournaments/create$`, 'TOURNAMENT_CREATE', 'tournament', null],
  [
    'PATCH',
    `^/api/tournaments/${SEG}/(name|description|entry_fee|prize_pool|rules|date|num_players_expected|bracket_type)$`,
    'TOURNAMENT_UPDATE',
    'tournament',
    1,
  ],
  ['PATCH', `^/api/tournaments/${SEG}/status$`, 'TOURNAMENT_STATUS', 'tournament', 1],
  ['POST', `^/api/tournaments/${SEG}/generate-bracket$`, 'BRACKET_GENERATE', 'tournament', 1],
  ['POST', `^/api/tournaments/${SEG}/reset$`, 'BRACKET_RESET', 'tournament', 1],
  ['POST', `^/api/tournaments/${SEG}/assign_player$`, 'PLAYER_ASSIGN', 'tournament', 1],
  ['PATCH', `^/api/tournaments/${SEG}/matches/${SEG}/winner$`, 'MATCH_RESULT', 'tournament', 1],
  ['PATCH', `^/api/tournaments/${SEG}/matches/${SEG}/schedule$`, 'MATCH_SCHEDULE', 'tournament', 1],
  ['POST', `^/api/scores/?$`, 'MATCH_RESULT', 'score', null],
  ['POST', `^/api/admin/players$`, 'PLAYER_CREATE', 'player', null],
  ['PUT', `^/api/admin/players/${SEG}$`, 'PLAYER_UPDATE', 'player', 1],
  ['DELETE', `^/api/admin/players/${SEG}$`, 'PLAYER_DELETE', 'player', 1],
  ['PUT', `^/api/admin/scores/${SEG}$`, 'SCORE_UPDATE', 'score', 1],
  ['DELETE', `^/api/admin/scores/${SEG}$`, 'SCORE_DELETE', 'score', 1],
  ['POST', `^/api/admin/trash/${SEG}/${SEG}/restore$`, 'TRASH_RESTORE', null, 2],
  ['DELETE', `^/api/admin/trash/${SEG}/${SEG}$`, 'TRASH_PURGE', null, 2],
  ['POST', `^/api/admin/import/players$`, 'PLAYER_IMPORT', 'player', null],
  ['POST', `^/api/admin/import/tournaments$`, 'TOURNAMENT_IMPORT', 'tournament', null],
  ['POST', `^/api/admin/users$`, 'ADMIN_CREATE', 'admin', null],
  ['POST', `^/api/admin/backup/create$`, 'BACKUP_CREATE', 'backup', null],
  ['POST', `^/api/admin/backup/restore$`, 'BACKUP_RESTORE', 'backup', null],
  ['DELETE', `^/api/admin/backup/${SEG}$`, 'BACKUP_DELETE', 'backup', 1],
  ['POST', `^/api/system/security/honeypot-config$`, 'HONEYPOT_CONFIG', 'security', null],
  ['POST', `^/api/system/security/blocked-ips$`, 'IP_BLOCK', 'security', null],
  ['DELETE', `^/api/system/security/blocked-ips/${SEG}$`, 'IP_UNBLOCK', 'security', 1],
].map(([method, pattern, action, entity, idGroup]) => ({
  method,
  regex: new RegExp(pattern),
  action,
  entity,
  idGroup,
}));

/** Ação correspondente a uma requisição, ou null se ela não é registrada. */
function classify(method, path) {
  for (const rule of ACTIONS) {
    if (rule.method !== method) continue;
    const match = rule.regex.exec(path);
    if (!match) continue;
    const entity = rule.entity || (rule.action.startsWith('TRASH') ? match[1] : 'system');
    const entityId = rule.idGroup ? decodeURIComponent(match[rule.idGroup]) : null;
    const field = rule.action === 'TOURNAMENT_UPDATE' ? match[2] : undefined;
    return { action: rule.action, entity, entityId, field };
  }
  return null;
}

function activityAudit(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  res.on('finish', () => {
    try {
      if (res.statusCode >= 400 || !req.user || !ADMIN_ROLES.has(req.user.role)) return;
      const path = req.originalUrl.split('?')[0];
      const entry = classify(req.method, path);
      if (!entry) return;
      const details = { username: req.user.username, status: res.statusCode };
      if (entry.field) details.field = entry.field;
      if (res.locals.auditLabel) details.label = String(res.locals.auditLabel).slice(0, 200);
      auditLogger.logAction(
        String(req.user.id),
        entry.action,
        entry.entity,
        entry.entityId ?? res.locals.auditEntityId ?? null,
        details
      );
    } catch (error) {
      logger.warn({ component: 'ActivityAudit', err: error }, 'Falha ao registrar atividade.');
    }
  });
  return next();
}

module.exports = { activityAudit, classify, ACTIVITY_ACTIONS: ACTIONS.map((a) => a.action) };
