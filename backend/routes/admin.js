const express = require('express');
const router = express.Router();
const multer = require('multer'); // For file uploads
const Joi = require('joi');
const fs = require('fs');
const path = require('path');
const csv = require('csv-parser');
const { resolveInside } = require('../lib/utils/pathUtils');
const { authMiddleware } = require('../lib/middleware/authMiddleware');
const { roleMiddleware } = require('../lib/middleware/roleMiddleware'); // Import roleMiddleware
const playerModel = require('../lib/models/playerModel');
const scoreModel = require('../lib/models/scoreModel');
const matchModel = require('../lib/models/matchModel');
const tournamentModel = require('../lib/models/tournamentModel');
const { logger } = require('../lib/logger/logger');
const {
  validateRequest,
  playerSchema,
  optionalPlayerIdSchema, // For routes like PUT/DELETE /players/:playerId
  scoreIdParamSchema, // For routes like PUT/DELETE /scores/:scoreId
  scoreUpdateSchema,
  trashItemSchema,
  adminGetPlayersQuerySchema,
  adminGetTrashQuerySchema, // Import the new schema for trash
  // Schemas for query params if needed for GET routes (e.g., pagination, filters)
  // For now, GET routes will not have Joi validation unless specified.
  adminUserCreateSchema, // Schema for creating admin users
  paginationQuerySchema, // Generic pagination schema
} = require('../lib/utils/validationUtils');
const adminModel = require('../lib/models/adminModel'); // Import adminModel

// Diretório fixo para uploads temporários de importação.
const UPLOAD_DIR = path.resolve(__dirname, '..', '..', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

/**
 * Caminho do arquivo temporário gravado pelo multer, validado para ficar
 * dentro de UPLOAD_DIR. O nome é gerado pelo multer (hex aleatório).
 */
function uploadedFilePath(file) {
  if (!file || !/^[a-f0-9]{16,64}$/.test(file.filename)) {
    throw new Error('Arquivo de upload inválido.');
  }
  return resolveInside(UPLOAD_DIR, file.filename);
}

/**
 * Lê um CSV inteiro e devolve as linhas como objetos.
 */
function readCsvRows(filePath) {
  return new Promise((resolve, reject) => {
    const rows = [];
    fs.createReadStream(filePath)
      .on('error', reject)
      .pipe(csv())
      .on('data', (row) => rows.push(row))
      .on('end', () => resolve(rows))
      .on('error', reject);
  });
}

// Criação de placar pelo admin: os mesmos campos da atualização, mais a partida.
const adminScoreCreateBody = scoreUpdateSchema.body.keys({
  match_id: Joi.number().integer().positive().required(),
});

/**
 * Converte os campos da API de admin (score1/score2) para os do scoreModel.
 */
function toScoreModelFields(body) {
  return {
    match_id: body.match_id,
    player1_score: body.score1,
    player2_score: body.score2,
    winner_id: body.winner_id,
  };
}

function removeUploadedFile(file) {
  try {
    fs.unlinkSync(uploadedFilePath(file));
  } catch {
    // Arquivo já removido ou upload inválido: nada a limpar.
  }
}

// Configure multer for file uploads
const upload = multer({
  dest: UPLOAD_DIR,
  // Só CSV e JSON: são os únicos formatos que a importação sabe ler. A
  // extensão decide; o tipo MIME enviado pelo navegador não é confiável.
  fileFilter: (req, file, cb) => {
    const name = file.originalname.toLowerCase();
    if (name.endsWith('.csv') || name.endsWith('.json')) {
      cb(null, true);
    } else {
      cb(new Error('Apenas arquivos CSV ou JSON são permitidos'), false);
    }
  },
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
});

/** Upload de um arquivo com erro de formato ou tamanho respondido como 400. */
const uploadFile = (req, res, next) =>
  upload.single('file')(req, res, (err) => {
    if (!err) return next();
    const message =
      err.code === 'LIMIT_FILE_SIZE' ? 'O arquivo passa do limite de 5 MB.' : err.message;
    return res.status(400).json({ success: false, message });
  });

router.use(authMiddleware);
router.use(roleMiddleware('admin')); // Use the new roleMiddleware

// == PLAYER MANAGEMENT ==
router.get('/players', validateRequest(adminGetPlayersQuerySchema), async (req, res) => {
  try {
    // Query parameters are now validated and coerced by adminGetPlayersQuerySchema
    // Default values for page and limit are handled by the schema if not provided
    const { page, limit, sortBy, order, filters } = req.query;

    const { players, total } = await playerModel.getAllPlayers({
      limit,
      offset: (page - 1) * limit,
      sortBy,
      order,
      filters, // filters will be an empty object by default if not provided
    });

    res.json({
      success: true,
      players,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
      totalPlayers: total,
    });
  } catch (error) {
    logger.error(
      { component: 'AdminPlayersRoute', err: error, requestId: req.id },
      'Erro ao buscar todos os jogadores (admin).'
    );
    res.status(500).json({ success: false, message: 'Erro ao buscar jogadores.' });
  }
});

router.post('/players', validateRequest({ body: playerSchema.body }), async (req, res) => {
  // playerData is validated by playerSchema
  const playerData = req.body;
  try {
    // Assuming createGlobalPlayer is the intended function for admin creation
    // or playerModel.addPlayer if a tournament_id context is implicitly managed or not required for admin creation
    const newPlayer = await playerModel.createGlobalPlayer(playerData);
    logger.info(
      {
        component: 'AdminPlayersRoute',
        playerId: newPlayer.id,
        playerName: newPlayer.name,
        requestId: req.id,
      },
      `Novo jogador criado (admin): ${newPlayer.name}.`
    );
    res.status(201).json({
      success: true,
      player: newPlayer,
      message: 'Jogador criado com sucesso.',
    });
  } catch (error) {
    logger.error(
      {
        component: 'AdminPlayersRoute',
        err: error,
        body: req.body,
        requestId: req.id,
      },
      'Erro ao criar jogador (admin).'
    );
    if (error.message && error.message.includes('UNIQUE constraint failed')) {
      return res.status(409).json({
        success: false,
        message: 'Um jogador com este nome ou apelido já existe.',
      });
    }
    res.status(500).json({ success: false, message: 'Erro ao criar jogador.' });
  }
});

router.put(
  '/players/:playerId',
  validateRequest({
    params: optionalPlayerIdSchema.params,
    body: playerSchema.body,
  }),
  async (req, res) => {
    const { playerId } = req.params; // Validated
    const playerData = req.body; // Validated
    try {
      const updatedPlayer = await playerModel.updatePlayer(playerId, playerData);
      if (!updatedPlayer) {
        return res.status(404).json({ success: false, message: 'Jogador não encontrado.' });
      }
      logger.info(
        { component: 'AdminPlayersRoute', playerId, requestId: req.id },
        `Jogador atualizado (admin): ${playerId}.`
      );
      res.json({
        success: true,
        player: updatedPlayer,
        message: 'Jogador atualizado com sucesso.',
      });
    } catch (error) {
      logger.error(
        {
          component: 'AdminPlayersRoute',
          err: error,
          playerId,
          body: playerData,
          requestId: req.id,
        },
        `Erro ao atualizar jogador ${playerId} (admin).`
      );
      res.status(500).json({ success: false, message: 'Erro ao atualizar jogador.' });
    }
  }
);

router.delete(
  '/players/:playerId',
  validateRequest({ params: optionalPlayerIdSchema.params }),
  async (req, res) => {
    const { playerId } = req.params; // Validated
    const permanent = req.query.permanent === 'true'; // Query params can also be validated if needed
    try {
      const success = await playerModel.deletePlayer(playerId, permanent);
      if (!success) {
        return res.status(404).json({
          success: false,
          message: 'Jogador não encontrado ou já excluído.',
        });
      }
      logger.info(
        {
          component: 'AdminPlayersRoute',
          playerId,
          permanent,
          requestId: req.id,
        },
        `Jogador ${permanent ? 'permanentemente excluído' : 'movido para lixeira'} (admin): ${playerId}.`
      );
      res.json({
        success: true,
        message: `Jogador ${permanent ? 'permanentemente excluído' : 'movido para lixeira'} com sucesso.`,
      });
    } catch (error) {
      logger.error(
        {
          component: 'AdminPlayersRoute',
          err: error,
          playerId,
          permanent,
          requestId: req.id,
        },
        `Erro ao excluir jogador ${playerId} (admin).`
      );
      res.status(500).json({ success: false, message: 'Erro ao excluir jogador.' });
    }
  }
);

// == SCORES MANAGEMENT ==
router.get('/scores', validateRequest(paginationQuerySchema), async (req, res) => {
  try {
    const { page, limit, sortBy, order } = req.query;

    const { scores, total } = await scoreModel.getAllScores({
      limit,
      offset: (page - 1) * limit,
      sortBy,
      order,
      includeDeleted: false, // Admin can see all scores but not deleted ones by default
    });

    res.json({
      success: true,
      scores,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
      totalScores: total,
    });
  } catch (error) {
    logger.error(
      { component: 'AdminScoresRoute', err: error, requestId: req.id },
      'Erro ao buscar todas as pontuações (admin).'
    );
    res.status(500).json({ success: false, message: 'Erro ao buscar pontuações.' });
  }
});

router.post('/scores', validateRequest({ body: adminScoreCreateBody }), async (req, res) => {
  try {
    const newScore = await scoreModel.addScore(toScoreModelFields(req.body));
    logger.info(
      {
        component: 'AdminScoresRoute',
        scoreId: newScore.id,
        requestId: req.id,
      },
      `Nova pontuação criada (admin): ${newScore.id}.`
    );
    res.status(201).json({
      success: true,
      score: newScore,
      message: 'Pontuação criada com sucesso.',
    });
  } catch (error) {
    logger.error(
      {
        component: 'AdminScoresRoute',
        err: error,
        body: req.body,
        requestId: req.id,
      },
      'Erro ao criar pontuação (admin).'
    );
    res.status(500).json({ success: false, message: 'Erro ao criar pontuação.' });
  }
});

router.put(
  '/scores/:scoreId',
  validateRequest({
    params: scoreIdParamSchema.params,
    body: scoreUpdateSchema.body,
  }),
  async (req, res) => {
    const { scoreId } = req.params;
    try {
      const updatedScore = await scoreModel.updateScore(scoreId, toScoreModelFields(req.body));
      if (!updatedScore) {
        return res.status(404).json({ success: false, message: 'Pontuação não encontrada.' });
      }
      logger.info(
        { component: 'AdminScoresRoute', scoreId, requestId: req.id },
        `Pontuação atualizada (admin): ${scoreId}.`
      );
      res.json({
        success: true,
        score: updatedScore,
        message: 'Pontuação atualizada com sucesso.',
      });
    } catch (error) {
      logger.error(
        {
          component: 'AdminScoresRoute',
          err: error,
          scoreId,
          body: req.body,
          requestId: req.id,
        },
        `Erro ao atualizar pontuação ${scoreId} (admin).`
      );
      res.status(500).json({ success: false, message: 'Erro ao atualizar pontuação.' });
    }
  }
);

router.delete(
  '/scores/:scoreId',
  validateRequest({ params: scoreIdParamSchema.params }),
  async (req, res) => {
    const { scoreId } = req.params;
    const permanent = req.query.permanent === 'true';
    try {
      const success = await scoreModel.deleteScore(scoreId, permanent);
      if (!success) {
        return res.status(404).json({
          success: false,
          message: 'Pontuação não encontrada ou já excluída.',
        });
      }
      logger.info(
        {
          component: 'AdminScoresRoute',
          scoreId,
          permanent,
          requestId: req.id,
        },
        `Pontuação ${permanent ? 'permanentemente excluída' : 'movida para lixeira'} (admin): ${scoreId}.`
      );
      res.json({
        success: true,
        message: `Pontuação ${permanent ? 'permanentemente excluída' : 'movida para lixeira'} com sucesso.`,
      });
    } catch (error) {
      logger.error(
        {
          component: 'AdminScoresRoute',
          err: error,
          scoreId,
          permanent,
          requestId: req.id,
        },
        `Erro ao excluir pontuação ${scoreId} (admin).`
      );
      res.status(500).json({ success: false, message: 'Erro ao excluir pontuação.' });
    }
  }
);

// == TRASH MANAGEMENT ==
router.get('/trash', validateRequest(adminGetTrashQuerySchema), async (req, res) => {
  try {
    const { page, limit, itemType } = req.query;

    // Os models não filtram só os excluídos: busca tudo com os excluídos
    // incluídos e filtra aqui, para que total e páginas batam com os itens.
    const isDeleted = (item) => Number(item.is_deleted) === 1;
    let trashItems = [];

    if (!itemType || itemType === 'player') {
      const { players } = await playerModel.getAllPlayers({
        includeDeleted: true,
        filters: { is_deleted: true },
      });
      trashItems = trashItems.concat(
        players.filter(isDeleted).map((player) => ({ ...player, type: 'player' }))
      );
    }

    if (!itemType || itemType === 'tournament') {
      const { tournaments } = await tournamentModel.getAllTournaments({ includeDeleted: true });
      trashItems = trashItems.concat(
        tournaments.filter(isDeleted).map((tournament) => ({ ...tournament, type: 'tournament' }))
      );
    }

    if (!itemType || itemType === 'score') {
      const { scores } = await scoreModel.getAllScores({
        includeDeleted: true,
        filters: { is_deleted: true },
      });
      trashItems = trashItems.concat(
        scores.filter(isDeleted).map((score) => ({ ...score, type: 'score' }))
      );
    }

    trashItems.sort((a, b) => new Date(b.deleted_at) - new Date(a.deleted_at));

    const total = trashItems.length;
    const startIndex = (page - 1) * limit;

    res.json({
      success: true,
      items: trashItems.slice(startIndex, startIndex + limit),
      totalPages: Math.max(1, Math.ceil(total / limit)),
      currentPage: page,
      totalItems: total,
    });
  } catch (error) {
    logger.error(
      { component: 'AdminTrashRoute', err: error, requestId: req.id },
      'Erro ao buscar itens da lixeira (admin).'
    );
    res.status(500).json({ success: false, message: 'Erro ao buscar itens da lixeira.' });
  }
});

router.post(
  '/trash/:itemType/:itemId/restore',
  validateRequest({ params: trashItemSchema.params }),
  async (req, res) => {
    const { itemType, itemId } = req.params;
    try {
      let success = false;
      let itemName = '';

      switch (itemType) {
        case 'player':
          success = await playerModel.restorePlayer(itemId);
          itemName = 'Jogador';
          break;
        case 'tournament':
          success = await tournamentModel.restoreTournament(itemId);
          itemName = 'Torneio';
          break;
        case 'score':
          success = await scoreModel.restoreScore(itemId);
          itemName = 'Pontuação';
          break;
        default:
          return res.status(400).json({
            success: false,
            message: 'Tipo de item inválido.',
          });
      }

      if (!success) {
        return res.status(404).json({
          success: false,
          message: `${itemName} não encontrado na lixeira.`,
        });
      }

      logger.info(
        {
          component: 'AdminTrashRoute',
          itemType,
          itemId,
          requestId: req.id,
        },
        `${itemName} restaurado da lixeira (admin): ${itemId}.`
      );

      res.json({
        success: true,
        message: `${itemName} restaurado com sucesso.`,
      });
    } catch (error) {
      logger.error(
        {
          component: 'AdminTrashRoute',
          err: error,
          itemType,
          itemId,
          requestId: req.id,
        },
        `Erro ao restaurar item ${itemId} da lixeira (admin).`
      );
      res.status(500).json({ success: false, message: 'Erro ao restaurar item.' });
    }
  }
);

router.delete(
  '/trash/:itemType/:itemId',
  validateRequest({ params: trashItemSchema.params }),
  async (req, res) => {
    const { itemType, itemId } = req.params;
    try {
      let success = false;
      let itemName = '';

      switch (itemType) {
        case 'player':
          success = await playerModel.deletePlayer(itemId, true); // permanent = true
          itemName = 'Jogador';
          break;
        case 'tournament':
          success = await tournamentModel.deleteTournament(itemId, true); // permanent = true
          itemName = 'Torneio';
          break;
        case 'score':
          success = await scoreModel.deleteScore(itemId, true); // permanent = true
          itemName = 'Pontuação';
          break;
        default:
          return res.status(400).json({
            success: false,
            message: 'Tipo de item inválido.',
          });
      }

      if (!success) {
        return res.status(404).json({
          success: false,
          message: `${itemName} não encontrado.`,
        });
      }

      logger.info(
        {
          component: 'AdminTrashRoute',
          itemType,
          itemId,
          requestId: req.id,
        },
        `${itemName} excluído permanentemente (admin): ${itemId}.`
      );

      res.json({
        success: true,
        message: `${itemName} excluído permanentemente.`,
      });
    } catch (error) {
      logger.error(
        {
          component: 'AdminTrashRoute',
          err: error,
          itemType,
          itemId,
          requestId: req.id,
        },
        `Erro ao excluir permanentemente item ${itemId} (admin).`
      );
      res.status(500).json({ success: false, message: 'Erro ao excluir item permanentemente.' });
    }
  }
);

// == IMPORT/UPLOAD MANAGEMENT ==
router.post('/import/players', uploadFile, async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Arquivo é obrigatório.',
      });
    }

    const { tournamentId } = req.body;
    const filePath = uploadedFilePath(req.file);
    const fileExtension = req.file.originalname.toLowerCase().split('.').pop();

    // Process file based on extension
    let players = [];

    const processFile = () => {
      return new Promise((resolve, reject) => {
        if (fileExtension === 'json') {
          // Process JSON file
          try {
            const fileContent = fs.readFileSync(filePath, 'utf8');
            const jsonData = JSON.parse(fileContent);

            // Handle both array format and object with players array
            const playersArray = Array.isArray(jsonData) ? jsonData : jsonData.players || [];

            players = playersArray
              .map((player) => ({
                name: player.name?.trim() || player.PlayerName?.trim(),
                nickname: player.nickname?.trim() || player.Nickname?.trim() || null,
                email: player.email?.trim() || null,
                gender: player.gender?.trim() || null,
                skill_level: player.skill_level?.trim() || player.skillLevel?.trim() || null,
                tournament_id: tournamentId || null,
              }))
              .filter((player) => player.name); // Filter out players without names

            resolve();
          } catch (error) {
            reject(new Error(`Erro ao processar arquivo JSON: ${error.message}`));
          }
        } else {
          // Process CSV file
          fs.createReadStream(filePath)
            .pipe(csv())
            .on('data', (row) => {
              // Expected CSV format: name, nickname, email, gender, skill_level
              players.push({
                name: row.name?.trim(),
                nickname: row.nickname?.trim() || null,
                email: row.email?.trim() || null,
                gender: row.gender?.trim() || null,
                skill_level: row.skill_level?.trim() || null,
                tournament_id: tournamentId || null,
              });
            })
            .on('end', () => resolve())
            .on('error', (error) => reject(error));
        }
      });
    };

    await processFile();

    let result;

    if (tournamentId) {
      // Import players for a specific tournament
      result = await playerModel.importPlayers(tournamentId, players);
    } else {
      // Import players as global players (no tournament assignment)
      let importedCount = 0;
      const errors = [];

      for (const playerData of players) {
        try {
          await playerModel.createGlobalPlayer(playerData);
          importedCount++;
        } catch (error) {
          errors.push(`Erro ao importar jogador ${playerData.name}: ${error.message}`);
        }
      }

      result = { count: importedCount, errors };
    }

    // Clean up uploaded file
    removeUploadedFile(req.file);

    logger.info(
      {
        component: 'AdminImportRoute',
        imported: result.count,
        total: players.length,
        errors: result.errors?.length || 0,
        requestId: req.id,
      },
      `Importação de jogadores concluída (admin): ${result.count}/${players.length}. Erros: ${result.errors?.length || 0}.`
    );

    res.json({
      success: true,
      imported: result.count,
      total: players.length,
      errors: result.errors || [],
      message: `${result.count} jogadores importados com sucesso de ${players.length} registros.${result.errors?.length ? ` ${result.errors.length} erros encontrados.` : ''}`,
    });
  } catch (error) {
    logger.error(
      {
        component: 'AdminImportRoute',
        err: error,
        requestId: req.id,
      },
      'Erro ao importar jogadores (admin).'
    );

    // Clean up uploaded file on error
    removeUploadedFile(req.file);

    res.status(500).json({ success: false, message: 'Erro ao importar jogadores.' });
  }
});

router.post('/import/tournaments', uploadFile, async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Arquivo CSV é obrigatório.',
      });
    }

    // Expected CSV format: id, name, date, description, num_players_expected, bracket_type, status
    const rows = await readCsvRows(uploadedFilePath(req.file));
    const tournaments = rows.map((row) => ({
      id: row.id?.trim(),
      name: row.name?.trim(),
      date: row.date?.trim(),
      description: row.description?.trim() || null,
      num_players_expected: parseInt(row.num_players_expected, 10) || null,
      bracket_type: row.bracket_type?.trim() || 'single-elimination',
      status: row.status?.trim() || 'Pendente',
      entry_fee: parseFloat(row.entry_fee) || 0.0,
      prize_pool: row.prize_pool?.trim() || '',
      rules: row.rules?.trim() || '',
    }));

    const imported = await tournamentModel.importTournaments(tournaments);

    logger.info(
      {
        component: 'AdminImportRoute',
        imported,
        total: tournaments.length,
        requestId: req.id,
      },
      `Importação de torneios concluída (admin): ${imported}/${tournaments.length}.`
    );

    res.json({
      success: true,
      imported,
      total: tournaments.length,
      message: `${imported} torneios importados com sucesso de ${tournaments.length} registros.`,
    });
  } catch (error) {
    logger.error(
      {
        component: 'AdminImportRoute',
        err: error,
        requestId: req.id,
      },
      'Erro ao importar torneios (admin).'
    );
    res.status(500).json({ success: false, message: 'Erro ao importar torneios.' });
  } finally {
    removeUploadedFile(req.file);
  }
});

// == ADMIN MATCH SCHEDULING ==
router.get('/matches/unscheduled', async (req, res) => {
  try {
    const tournamentId =
      typeof req.query.tournamentId === 'string' ? req.query.tournamentId : undefined;
    const matches = await matchModel.getUnscheduledMatches({
      tournamentId,
      limit: req.query.limit,
    });
    res.json({ success: true, matches });
  } catch (error) {
    logger.error(
      { component: 'AdminMatchesRoute', err: error, requestId: req.id },
      'Erro ao listar partidas não agendadas.'
    );
    res.status(500).json({ success: false, message: 'Erro ao listar partidas não agendadas.' });
  }
});

// == ACTIVITY LOG ==
const auditLogger = require('../lib/logger/auditLogger');
const { ACTIVITY_ACTIONS } = require('../lib/middleware/activityAudit');
const LOG_ACTIONS = [
  ...new Set([...ACTIVITY_ACTIONS, 'ADMIN_LOGIN_SUCCESS', 'ADMIN_LOGIN_FAILURE']),
];

router.get('/activity-log', async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const pageSize = Math.min(Math.max(parseInt(req.query.pageSize, 10) || 20, 1), 100);
    const action =
      typeof req.query.action === 'string' && LOG_ACTIONS.includes(req.query.action)
        ? req.query.action
        : undefined;
    const result = await auditLogger.queryAuditLog(
      { actionIn: LOG_ACTIONS, action },
      { page, pageSize }
    );
    const entries = result.data.map((entry) => ({
      id: entry.id,
      timestamp: entry.timestamp,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId,
      username: entry.details?.username || null,
      field: entry.details?.field,
      ipAddress: entry.ipAddress && entry.ipAddress !== 'unknown' ? entry.ipAddress : null,
    }));
    res.json({ success: true, entries, actions: LOG_ACTIONS, pagination: result.pagination });
  } catch (error) {
    logger.error(
      { component: 'AdminActivityLogRoute', err: error, requestId: req.id },
      'Erro ao ler o log de atividades.'
    );
    res.status(500).json({ success: false, message: 'Erro ao carregar o log de atividades.' });
  }
});

// == ADMIN USER MANAGEMENT ==
router.get('/users', async (req, res) => {
  try {
    const users = await adminModel.getAllAdmins();
    res.json({ success: true, users });
  } catch (error) {
    logger.error(
      { component: 'AdminUsersRoute', err: error, requestId: req.id },
      'Erro ao listar usuários admin.'
    );
    res.status(500).json({ success: false, message: 'Erro ao listar usuários.' });
  }
});

router.post('/users', validateRequest({ body: adminUserCreateSchema.body }), async (req, res) => {
  const userData = req.body;
  try {
    const newUser = await adminModel.createAdmin(userData);
    logger.info(
      {
        component: 'AdminUsersRoute',
        userId: newUser.id,
        username: newUser.username,
        requestId: req.id,
      },
      `Novo usuário admin criado: ${newUser.username}.`
    );
    res.status(201).json({
      success: true,
      user: {
        id: newUser.id,
        username: newUser.username,
        role: newUser.role,
        created_at: newUser.created_at,
      },
      message: 'Usuário administrativo criado com sucesso.',
    });
  } catch (error) {
    logger.error(
      {
        component: 'AdminUsersRoute',
        err: error,
        body: req.body,
        requestId: req.id,
      },
      'Erro ao criar usuário admin.'
    );
    if (error.message && error.message.includes('UNIQUE constraint failed')) {
      return res.status(409).json({
        success: false,
        message: 'Nome de usuário já existe.',
      });
    }
    res.status(500).json({ success: false, message: 'Erro ao criar usuário.' });
  }
});

// == STATISTICS ==
router.get('/stats', async (req, res) => {
  try {
    const [tournamentStats, activePlayers, allPlayers, activeScores, allScores] = await Promise.all(
      [
        tournamentModel.getTournamentStats(),
        playerModel.countPlayers(false),
        playerModel.countPlayers(true),
        scoreModel.countScores(false),
        scoreModel.countScores(true),
      ]
    );
    const playerStats = { total: activePlayers, softDeleted: allPlayers - activePlayers };
    const scoreStats = { total: activeScores, softDeleted: allScores - activeScores };

    const overallStats = {
      tournaments: tournamentStats,
      players: playerStats,
      scores: scoreStats,
      summary: {
        totalTournaments: tournamentStats.total,
        totalPlayers: playerStats.total,
        totalScores: scoreStats.total,
        activeTournaments: tournamentStats.active,
        deletedItems: {
          tournaments: tournamentStats.softDeleted || 0,
          players: playerStats.softDeleted || 0,
          scores: scoreStats.softDeleted || 0,
        },
      },
    };

    res.json({
      success: true,
      stats: overallStats,
    });
  } catch (error) {
    logger.error(
      { component: 'AdminStatsRoute', err: error, requestId: req.id },
      'Erro ao buscar estatísticas administrativas.'
    );
    res.status(500).json({ success: false, message: 'Erro ao buscar estatísticas.' });
  }
});

module.exports = router;
