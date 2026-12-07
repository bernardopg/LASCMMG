import { FaGithub } from 'react-icons/fa';

export const socialLinks = [
  {
    name: 'GitHub',
    url: 'https://github.com/bernardopg/LASCMMG',
    icon: FaGithub,
    label: 'Código-fonte do LASCMMG no GitHub',
  },
];

// Só rotas que existem no app.
export const footerLinks = [
  { name: 'Torneios', path: '/tournaments' },
  { name: 'Jogadores', path: '/players' },
  { name: 'Placares', path: '/scores' },
  { name: 'Estatísticas', path: '/stats' },
];
