import { useParams } from 'react-router';

export function TenantEdit() {
  const { id } = useParams();
  return (
    <main>
      <h1>Правка тенанта</h1>
      <p>{id ?? ''}</p>
    </main>
  );
}
