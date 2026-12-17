export function MarkdownView({ source }: { source: string }) {
  if (source.trim() === '') {
    return null;
  }
  return <p>{source}</p>;
}
