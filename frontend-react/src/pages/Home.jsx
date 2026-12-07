import { useEffect, useState } from 'react';
import {
  FaArrowRight,
  FaAward,
  FaCalendarAlt,
  FaChartBar,
  FaClock,
  FaGamepad,
  FaGem,
  FaSitemap,
  FaTrophy,
  FaUsers,
} from 'react-icons/fa';
import { Link } from 'react-router-dom';
import { useTournament } from '../context/TournamentContext';
import { getLeagueSummary } from '../services/api';
import { formatBracketType } from '../utils/tournamentLabels';

const numberFormat = new Intl.NumberFormat('pt-BR');
const currencyFormat = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

const formatFee = (fee) => {
  const value = Number(fee);
  if (fee === null || fee === undefined || fee === '' || Number.isNaN(value)) return 'A definir';
  return value === 0 ? 'Grátis' : currencyFormat.format(value);
};

const formatDate = (date) =>
  date
    ? new Date(date).toLocaleDateString('pt-BR', {
        timeZone: 'UTC',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : 'Data a definir';

const STATUS_STYLES = {
  'Em Andamento': 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  Pendente: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  Concluído: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
  Cancelado: 'bg-red-500/15 text-red-300 border-red-500/40',
};

const actionBase =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900';

const HeroSection = ({ summary, loading }) => {
  const stats = [
    { label: 'Torneios', value: summary?.tournaments, icon: FaTrophy },
    { label: 'Jogadores', value: summary?.players, icon: FaUsers },
    { label: 'Partidas jogadas', value: summary?.matchesPlayed, icon: FaGamepad },
    { label: 'Partidas a jogar', value: summary?.pendingMatches, icon: FaClock },
  ];

  return (
    <section className="relative overflow-hidden rounded-3xl border border-green-700/40 bg-gradient-to-br from-green-900 via-green-800 to-amber-900 px-5 py-10 text-white sm:px-10 sm:py-14">
      <div className="mx-auto max-w-3xl text-center">
        <p className="mb-5 inline-flex rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-white/90">
          Liga Acadêmica de Sinuca da CMMG
        </p>
        <h1 className="text-3xl font-black leading-tight sm:text-5xl lg:text-6xl">
          <span className="block">Liga Acadêmica</span>
          <span className="block text-amber-300">Sinuca CMMG</span>
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-white/85 sm:text-lg">
          Chaveamentos automáticos, placares e estatísticas dos torneios da liga em um só lugar.
        </p>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Link
            to="/brackets"
            className={`${actionBase} bg-amber-500 text-slate-900 hover:bg-amber-400 focus-visible:ring-amber-300`}
          >
            <FaSitemap aria-hidden="true" /> Ver chaveamentos
          </Link>
          <Link
            to="/tournaments"
            className={`${actionBase} border border-white/30 bg-white/10 hover:bg-white/20 focus-visible:ring-white`}
          >
            <FaTrophy aria-hidden="true" /> Torneios
          </Link>
          <Link
            to="/stats"
            className={`${actionBase} border border-white/30 bg-white/10 hover:bg-white/20 focus-visible:ring-white`}
          >
            <FaChartBar aria-hidden="true" /> Estatísticas
          </Link>
        </div>
      </div>

      <dl className="mx-auto mt-10 grid max-w-4xl grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {stats.map(({ label, value, icon: Icon }) => (
          <div
            key={label}
            className="flex min-w-0 flex-col items-center rounded-2xl border border-white/15 bg-black/15 px-3 py-4 text-center"
          >
            <Icon className="mb-2 h-6 w-6 text-amber-300" aria-hidden="true" />
            <dd className="text-2xl font-black sm:text-3xl" aria-busy={loading}>
              {loading ? '—' : numberFormat.format(value || 0)}
            </dd>
            <dt className="mt-1 text-xs font-medium uppercase tracking-wide text-white/75">
              {label}
            </dt>
          </div>
        ))}
      </dl>
    </section>
  );
};

const FeaturedTournament = ({ tournament }) => {
  if (!tournament) {
    return (
      <section className="rounded-2xl border border-slate-700 bg-slate-800/60 p-6 text-center text-slate-300">
        Nenhum torneio cadastrado ainda.
      </section>
    );
  }

  const facts = [
    {
      label: 'Participantes',
      value: tournament.num_players_expected || 'A definir',
      icon: FaUsers,
    },
    { label: 'Formato', value: formatBracketType(tournament.bracket_type), icon: FaSitemap },
    { label: 'Inscrição', value: formatFee(tournament.entry_fee), icon: FaGem },
    { label: 'Premiação', value: tournament.prize_pool || 'A definir', icon: FaAward },
  ];

  return (
    <section aria-labelledby="featured-title">
      <h2
        id="featured-title"
        className="mb-4 flex items-center gap-3 text-xl font-bold text-slate-100 sm:text-2xl"
      >
        <FaTrophy className="shrink-0 text-amber-400" aria-hidden="true" />
        Torneio em destaque
      </h2>

      <article className="overflow-hidden rounded-2xl border border-slate-700 bg-slate-800/70 shadow-xl">
        <header className="flex flex-col gap-4 border-b border-slate-700 bg-gradient-to-br from-green-900/25 to-slate-900/30 p-5 sm:flex-row sm:items-start sm:justify-between sm:p-7">
          <div className="min-w-0">
            <h3 className="break-words text-2xl font-black text-green-400 sm:text-3xl">
              {tournament.name}
            </h3>
            {tournament.description && (
              <p className="mt-2 text-slate-300">{tournament.description}</p>
            )}
            <p className="mt-3 flex items-center gap-2 text-sm text-slate-400">
              <FaCalendarAlt aria-hidden="true" /> {formatDate(tournament.date)}
            </p>
          </div>
          <span
            className={`inline-flex shrink-0 self-start rounded-full border px-4 py-1.5 text-xs font-bold uppercase tracking-wide ${
              STATUS_STYLES[tournament.status] || 'border-slate-600 text-slate-300'
            }`}
          >
            {tournament.status || 'Sem status'}
          </span>
        </header>

        <dl className="grid grid-cols-1 gap-3 p-5 min-[420px]:grid-cols-2 sm:p-7 xl:grid-cols-4">
          {facts.map(({ label, value, icon: Icon }) => (
            <div
              key={label}
              className="flex min-w-0 items-center gap-3 rounded-xl border border-slate-700 bg-slate-900/40 p-4"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-green-600/20 text-green-300">
                <Icon aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  {label}
                </dt>
                <dd className="truncate text-base font-bold text-slate-100" title={String(value)}>
                  {value}
                </dd>
              </div>
            </div>
          ))}
        </dl>

        <div className="flex flex-col gap-3 border-t border-slate-700 p-5 sm:flex-row sm:p-7">
          <Link
            to={`/brackets/${tournament.id}`}
            className={`${actionBase} bg-green-600 text-white hover:bg-green-500 focus-visible:ring-green-400`}
          >
            <FaSitemap aria-hidden="true" /> Ver chaveamento
          </Link>
          <Link
            to={`/tournaments/${tournament.id}`}
            className={`${actionBase} border border-slate-600 text-slate-200 hover:border-green-500 hover:text-green-300 focus-visible:ring-green-400`}
          >
            Detalhes do torneio <FaArrowRight aria-hidden="true" />
          </Link>
        </div>
      </article>
    </section>
  );
};

const Home = () => {
  const { currentTournament } = useTournament();
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    getLeagueSummary()
      .then((data) => active && setSummary(data))
      .catch(() => active && setSummary(null))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-10">
      <HeroSection summary={summary} loading={loading} />
      <FeaturedTournament tournament={currentTournament} />
    </div>
  );
};

export default Home;
