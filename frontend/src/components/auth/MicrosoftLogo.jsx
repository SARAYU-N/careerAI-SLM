/** Official-style Microsoft 4-square mark (simple SVG, no external asset). */
export default function MicrosoftLogo({ size = 16, style }) {
  const s = size / 2 - 0.5;
  return (
    <svg width={size} height={size} viewBox="0 0 21 21" fill="none" aria-hidden="true" style={style}>
      <rect x="1" y="1" width={s} height={s} fill="#F25022" />
      <rect x={1 + s + 1} y="1" width={s} height={s} fill="#7FBA00" />
      <rect x="1" y={1 + s + 1} width={s} height={s} fill="#00A4EF" />
      <rect x={1 + s + 1} y={1 + s + 1} width={s} height={s} fill="#FFB900" />
    </svg>
  );
}
