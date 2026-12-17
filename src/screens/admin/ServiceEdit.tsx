import { useParams } from 'react-router';

export function ServiceEdit() {
  const { id } = useParams();
  return (
    <main>
      <h1>Правка сервиса</h1>
      <p>{id ?? ''}</p>
    </main>
  );
}
