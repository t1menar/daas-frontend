import { useParams } from 'react-router';

export function JobScreen() {
  const { id } = useParams();
  return (
    <main>
      <h1>Задача</h1>
      <p>{id ?? ''}</p>
    </main>
  );
}
