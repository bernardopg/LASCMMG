import { useCallback, useEffect, useState } from 'react';
import { FaEnvelope, FaStar, FaTrophy, FaUserCircle, FaVenusMars } from 'react-icons/fa';
import { Link, useParams } from 'react-router-dom';
import LoadingSpinner from '../components/ui/loading/LoadingSpinner'; // Import LoadingSpinner
import PageHeader from '../components/ui/page/PageHeader'; // For consistent page titles
import { useMessage } from '../context/MessageContext';
import { getPlayerDetails, getScores, getTournamentDetails } from '../services/api';

const PlayerProfilePage = () => {
  const { id: playerId } = useParams();
  const { showError } = useMessage();
  const [player, setPlayer] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tournament, setTournament] = useState(null);
  const [history, setHistory] = useState([]);

  const fetchPlayerData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getPlayerDetails(playerId);
      if (data.success && data.player) {
        setPlayer(data.player);
        const tournamentId = data.player.tournament_id;
        if (tournamentId) {
          // Placares do torneio do jogador; a API identifica os lados pelo nome.
          const [details, scores] = await Promise.all([
            getTournamentDetails(tournamentId).catch(() => null),
            getScores(tournamentId).catch(() => null),
          ]);
          setTournament(details?.tournament || null);
          const name = data.player.name;
          setHistory(
            (scores?.scores || [])
              .filter((sc) => sc.player1_name === name || sc.player2_name === name)
              .map((sc) => {
                const first = sc.player1_name === name;
                return {
                  id: sc.id,
                  round: sc.match_round || sc.round || 'Partida',
                  opponent: first ? sc.player2_name : sc.player1_name,
                  own: first ? sc.player1_score : sc.player2_score,
                  theirs: first ? sc.player2_score : sc.player1_score,
                  won: sc.winner_id === data.player.id,
                };
              })
          );
        }
      } else {
        setError('Jogador não encontrado ou dados inválidos.');
        showError(data.message || 'Jogador não encontrado.');
      }
    } catch (err) {
      const errMsg = err.response?.data?.message || err.message || 'Erro desconhecido';
      setError(`Erro ao carregar dados do jogador: ${errMsg}`);
      showError(`Erro ao carregar dados do jogador: ${errMsg}`);
    } finally {
      setLoading(false);
    }
  }, [playerId, showError]);

  useEffect(() => {
    fetchPlayerData();
  }, [fetchPlayerData]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[calc(100vh-10rem)]">
        <LoadingSpinner size="lg" />
        <p className="ml-4 text-lg text-slate-300 mt-4">Carregando perfil do jogador...</p>
      </div>
    );
  }

  if (error || !player) {
    return (
      <div className="mx-auto w-full max-w-7xl text-center">
        <h1 className="text-2xl font-semibold text-red-400 mb-2">Erro ao Carregar Perfil</h1>
        <p className="text-slate-400">{error || 'Jogador não encontrado.'}</p>
        <Link
          to="/players"
          className="mt-6 inline-flex items-center px-6 py-3 border border-transparent text-base font-medium rounded-lg shadow-sm text-white bg-lime-600 hover:bg-lime-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-lime-500 focus:ring-offset-slate-900"
        >
          Voltar para Lista de Jogadores
        </Link>
      </div>
    );
  }

  const played = player.games_played || 0;
  const winRate = played > 0 ? Math.round(((player.wins || 0) / played) * 100) : 0;
  const stats = [
    ['Partidas', played, 'text-slate-100'],
    ['Vitórias', player.wins || 0, 'text-green-300'],
    ['Derrotas', player.losses || 0, 'text-red-300'],
    ['Aproveitamento', `${winRate}%`, 'text-amber-300'],
  ];

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader
        title={player.name}
        subtitle={player.nickname ? `"${player.nickname}"` : 'Perfil do jogador'}
        icon={FaUserCircle}
        smallMargin
      />

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(([label, value, color]) => (
          <div key={label} className="rounded-xl border border-slate-700 bg-slate-800/70 p-4">
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              {label}
            </dt>
            <dd className={`mt-1 text-2xl font-bold tabular-nums ${color}`}>{value}</dd>
          </div>
        ))}
      </dl>

      <section className="rounded-2xl border border-slate-700 bg-slate-800/60 p-5 sm:p-6">
        <h2 className="text-lg font-semibold text-slate-100">Sobre</h2>
        <ul className="list-none pl-0 space-y-0 mt-3 flex flex-wrap gap-2 text-sm">
          {player.gender && (
            <li className="inline-flex items-center gap-2 rounded-full border border-slate-600 px-3 py-1 text-slate-300">
              <FaVenusMars aria-hidden="true" /> {player.gender}
            </li>
          )}
          {player.skill_level && (
            <li className="inline-flex items-center gap-2 rounded-full border border-slate-600 px-3 py-1 text-slate-300">
              <FaStar aria-hidden="true" /> {player.skill_level}
            </li>
          )}
          {player.email && (
            <li className="inline-flex min-w-0 items-center gap-2 break-all rounded-full border border-slate-600 px-3 py-1 text-slate-300">
              <FaEnvelope aria-hidden="true" /> {player.email}
            </li>
          )}
          {tournament && (
            <li>
              <Link
                to={`/tournaments/${tournament.id}`}
                className="inline-flex items-center gap-2 rounded-full border border-lime-600/50 px-3 py-1 text-lime-300 hover:bg-lime-600/10"
              >
                <FaTrophy aria-hidden="true" /> {tournament.name}
              </Link>
            </li>
          )}
        </ul>
      </section>

      <section
        className="rounded-2xl border border-slate-700 bg-slate-800/60"
        aria-labelledby="history-title"
      >
        <h2
          id="history-title"
          className="border-b border-slate-700 p-5 text-lg font-semibold text-slate-100 sm:px-6"
        >
          Partidas
        </h2>
        {history.length === 0 ? (
          <p className="p-6 text-sm text-slate-400">Nenhuma partida disputada ainda.</p>
        ) : (
          <ul className="list-none pl-0 space-y-0 divide-y divide-slate-700">
            {history.map((match) => (
              <li
                key={match.id}
                className="flex items-center justify-between gap-3 px-5 py-3 sm:px-6"
              >
                <div className="min-w-0">
                  <p className="break-words text-sm text-slate-100">
                    <span className="text-slate-500">vs</span> {match.opponent}
                  </p>
                  <p className="text-xs text-slate-400">{match.round}</p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <span className="tabular-nums text-sm text-slate-200">
                    {match.own} x {match.theirs}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      match.won ? 'bg-green-500/15 text-green-300' : 'bg-red-500/15 text-red-300'
                    }`}
                  >
                    {match.won ? 'V' : 'D'}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

export default PlayerProfilePage;
