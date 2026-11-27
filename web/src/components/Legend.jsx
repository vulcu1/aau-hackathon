export default function Legend() {
  const items = [
    ['occupied', 'occupied'],
    ['ghost', 'ghost booking'],
    ['booked', 'booked · nobody yet'],
    ['free', 'free now'],
    ['open', 'open area'],
    ['muted', 'not bookable'],
  ];
  return (
    <ul className="legend">
      {items.map(([k, label]) => (
        <li key={k}>
          <span className={`swatch sw-${k}`} />
          {label}
        </li>
      ))}
    </ul>
  );
}
