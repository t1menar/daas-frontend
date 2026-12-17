export function NodePanel({ label }: { label: string | null }) {
  return <aside aria-label="Панель узла">{label === null ? null : <h2>{label}</h2>}</aside>;
}
