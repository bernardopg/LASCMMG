const BRACKET_TYPE_LABELS = {
  'single-elimination': 'Eliminação simples',
  'double-elimination': 'Eliminação dupla',
  'round-robin': 'Todos contra todos',
};

/** Rótulo em português para o tipo de chaveamento salvo no torneio. */
export const formatBracketType = (type, fallback = 'Não definido') =>
  (type && BRACKET_TYPE_LABELS[type]) || type || fallback;
