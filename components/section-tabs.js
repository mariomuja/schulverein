export const sectionTabs = [
  { id: 'mitglieder', href: '/mitglieder', label: 'Mitglieder' },
  { id: 'antraege', href: '/', label: 'Förderanträge' },
  { id: 'dokumente', href: '/dokumente', label: 'Dokumente' },
  { id: 'aenderungen', href: '/aenderungen', label: 'Änderungen' },
  { id: 'vorlagen', href: '/vorlagen', label: 'Vorlagen' },
  { id: 'emails', href: '/emails', label: 'eMails' },
  { id: 'statistik', href: '/statistik', label: 'Statistik' },
  { id: 'einnahmen', href: '/einnahmen', label: 'Einnahmen & Ausgaben' },
  { id: 'backup', href: '/backup', label: 'Backup & Restore' },
];

export function tabIdFromPath(pathname) {
  const path = String(pathname || '/').split(/[?#]/)[0] || '/';
  for (const tab of sectionTabs) {
    if (tab.href === '/') continue;
    if (path === tab.href || path.startsWith(`${tab.href}/`)) return tab.id;
  }
  if (path === '/') return 'antraege';
  const parts = path.split('/').filter(Boolean);
  if (parts.length === 1) return 'antraege';
  return '';
}
