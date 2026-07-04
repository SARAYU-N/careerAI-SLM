export function getInitials(name) {
  if (!name) return 'U';
  const initials = name
    .split(' ')
    .filter(Boolean)
    .map(n => n[0] || '')
    .join('')
    .toUpperCase()
    .slice(0, 2);
  return initials || 'U';
}
