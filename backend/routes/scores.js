const express = require('express');
const router = express.Router();
const { authMiddleware } = require('../lib/middleware/authMiddleware');
const { roleMiddleware } = require('../lib/middleware/roleMiddleware');
const scoreModel = require('../lib/models/scoreModel');
const tournamentModel = require('../lib/models/tournamentModel');
const matchModel = require('../lib/models/matchModel'); // Import matchModel
const matchResultService = require('../lib/services/matchResultService');
const { logger } = require('../lib/logger/logger');
// isValidTournamentId will be handled by Joi schema if tournamentId is part of a schema
const { validateRequest, newScoreSchema } = require('../lib/utils/validationUtils');

// POST /api/scores - Create a new score (admin only: o placar altera o chaveamento)
router.post(
  '/',
  authMiddleware,
  roleMiddleware('admin'),
  validateRequest(newScoreSchema),
  async (req, res) => {
    // Validation handled by newScoreSchema
    const { tournamentId, matchId, player1Score, player2Score, winnerId, stateMatchKey } = req.body; // req.body is validated

    try {
      const tournament = await tournamentModel.getTournamentById(tournamentId);
      if (!tournament) {
        logger.warn(
          { component: 'ScoresRoute', tournamentId, requestId: req.id }, // Standardized logger
          `Torneio ${tournamentId} não encontrado em POST /api/scores.`
        );
        return res.status(404).json({ success: false, message: 'Torneio não encontrado.' });
      }

      // Ensure match exists within the tournament
      const match = await matchModel.getMatchById(matchId);
      if (!match || match.tournament_id !== tournamentId) {
        logger.warn(
          {
            component: 'ScoresRoute',
            matchId,
            tournamentId,
            requestId: req.id,
          },
          `Partida ${matchId} não encontrada ou não pertence ao torneio ${tournamentId} em POST /api/scores.`
        );
        return res.status(404).json({
          success: false,
          message: 'Partida não encontrada ou não pertence ao torneio.',
        });
      }

      const p1 = parseInt(player1Score, 10);
      const p2 = parseInt(player2Score, 10);

      // O chaveamento valida o resultado antes de qualquer gravação: assim um
      // placar recusado (empate, partida incompleta) não fica salvo pela metade.
      const state = tournament.state_json ? JSON.parse(tournament.state_json) : { matches: {} };
      const stateMatch = matchResultService.getOwnMatch(state, stateMatchKey);
      let bracketResult = null;
      if (stateMatch) {
        let winnerIndex = null;
        if (winnerId != null) {
          if (winnerId === match.player1_id) winnerIndex = 0;
          else if (winnerId === match.player2_id) winnerIndex = 1;
        }
        try {
          bracketResult = matchResultService.applyMatchResult(state, stateMatchKey, {
            player1Score: p1,
            player2Score: p2,
            winnerIndex,
          });
        } catch (bracketError) {
          if (!(bracketError instanceof matchResultService.BracketError)) throw bracketError;
          return res
            .status(matchResultService.BRACKET_ERROR_STATUS[bracketError.code] || 400)
            .json({ success: false, code: bracketError.code, message: bracketError.message });
        }
      }

      const winnerFromBracket =
        bracketResult && stateMatch.players[bracketResult.winnerIndex]
          ? stateMatch.players[bracketResult.winnerIndex].db_id
          : null;
      const savedScore = await scoreModel.addScore({
        tournament_id: tournamentId,
        match_id: matchId,
        player1_score: p1,
        player2_score: p2,
        winner_id: winnerId || winnerFromBracket || null,
      });

      if (!bracketResult) {
        logger.warn(
          {
            component: 'ScoresRoute',
            scoreId: savedScore.id,
            tournamentId,
            stateMatchKey,
            requestId: req.id,
          },
          `Partida ${stateMatchKey} não está no chaveamento do torneio ${tournamentId}. Placar salvo.`
        );
        return res.status(201).json({
          success: true,
          message:
            'Placar salvo, mas partida não encontrada no estado do chaveamento para atualização automática.',
          score: savedScore,
        });
      }

      await tournamentModel.updateTournamentState(tournamentId, JSON.stringify(state));
      await matchResultService.syncMatchPlayers(tournamentId, state);
      const nextStatus = matchResultService.statusAfterResult(
        tournament.status,
        bracketResult.champion
      );
      if (nextStatus !== tournament.status) {
        await tournamentModel.updateTournamentStatus(tournamentId, nextStatus);
      }

      logger.info(
        {
          component: 'ScoresRoute',
          scoreId: savedScore.id,
          tournamentId,
          stateMatchKey,
          requestId: req.id,
        },
        `Placar salvo e chaveamento atualizado para partida ${stateMatchKey} do torneio ${tournamentId}.`
      );
      res.status(201).json({
        success: true,
        message: 'Placar salvo e chaveamento atualizado!',
        score: savedScore,
        champion: bracketResult.champion,
        tournamentStatus: nextStatus,
        newState: state,
      });
    } catch (error) {
      logger.error(
        {
          component: 'ScoresRoute',
          err: error,
          body: req.body,
          requestId: req.id,
        },
        'Erro ao salvar placar via /api/scores.'
      ); // Standardized logger
      res.status(500).json({ success: false, message: 'Erro interno ao salvar placar.' });
    }
  }
);

module.exports = router;
