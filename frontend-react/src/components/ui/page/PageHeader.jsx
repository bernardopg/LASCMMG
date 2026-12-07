import PropTypes from 'prop-types';
import { PageHeaderBadge, StatCard } from './';

/**
 * Cabeçalho de página: ícone, título, subtítulo e ações, alinhado à esquerda.
 * As ações quebram para baixo do título em telas estreitas.
 */
const PageHeader = ({
  title,
  subtitle,
  description,
  badge,
  icon: Icon,
  iconColor = 'text-lime-400',
  actions,
  stats,
  smallMargin = false,
}) => {
  return (
    <section className={`min-w-0 ${smallMargin ? 'mb-0' : 'mb-8'}`}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3 min-w-0">
          {Icon && (
            <div className="shrink-0 mt-0.5 w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center">
              <Icon className={`w-5 h-5 ${iconColor}`} aria-hidden="true" />
            </div>
          )}
          <div className="min-w-0">
            <PageHeaderBadge badge={badge} />
            <h1 className="text-2xl sm:text-3xl font-bold text-white leading-tight break-words">
              {title}
            </h1>
            {subtitle && <p className="mt-1 text-sm sm:text-base text-amber-400">{subtitle}</p>}
            {description && (
              <p className="mt-2 text-sm sm:text-base text-slate-400 max-w-3xl">{description}</p>
            )}
          </div>
        </div>

        {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
      </div>

      {stats && stats.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mt-6">
          {stats.map((stat, index) => (
            <StatCard key={stat.label} stat={stat} index={index} />
          ))}
        </div>
      )}
    </section>
  );
};

PageHeader.propTypes = {
  title: PropTypes.string.isRequired,
  subtitle: PropTypes.string,
  description: PropTypes.string,
  badge: PropTypes.shape({
    text: PropTypes.string.isRequired,
    icon: PropTypes.elementType,
  }),
  icon: PropTypes.elementType,
  iconColor: PropTypes.string,
  actions: PropTypes.node,
  smallMargin: PropTypes.bool,
  stats: PropTypes.arrayOf(
    PropTypes.shape({
      label: PropTypes.string.isRequired,
      value: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
      icon: PropTypes.elementType,
      bgColor: PropTypes.string,
      iconColor: PropTypes.string,
    })
  ),
};

export default PageHeader;
