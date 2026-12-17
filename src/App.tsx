import { BrowserRouter, Link, Route, Routes } from 'react-router';
import { JobScreen } from './screens/admin/JobScreen.tsx';
import { JobsScreen } from './screens/admin/JobsScreen.tsx';
import { DlqScreen } from './screens/admin/DlqScreen.tsx';
import { ServiceEdit } from './screens/admin/ServiceEdit.tsx';
import { StubsScreen } from './screens/admin/StubsScreen.tsx';
import { TenantEdit } from './screens/admin/TenantEdit.tsx';
import { CreateService } from './screens/CreateService.tsx';
import { CreateTenant } from './screens/CreateTenant.tsx';
import { GraphScreen } from './screens/GraphScreen.tsx';
import { SearchScreen } from './screens/SearchScreen.tsx';

export function App() {
  return (
    <BrowserRouter>
      <header>
        <nav aria-label="Разделы">
          <Link to="/">Граф</Link>
          <Link to="/tenants/new">Создание тенанта</Link>
          <Link to="/services/new">Добавление сервиса</Link>
          <Link to="/search">Поиск</Link>
          <Link to="/admin/jobs">Админка</Link>
        </nav>
      </header>
      <Routes>
        <Route path="/" element={<GraphScreen />} />
        <Route path="/tenants/new" element={<CreateTenant />} />
        <Route path="/services/new" element={<CreateService />} />
        <Route path="/search" element={<SearchScreen />} />
        <Route path="/admin/jobs" element={<JobsScreen />} />
        <Route path="/admin/jobs/:id" element={<JobScreen />} />
        <Route path="/admin/dlq" element={<DlqScreen />} />
        <Route path="/admin/stubs" element={<StubsScreen />} />
        <Route path="/admin/services/:id" element={<ServiceEdit />} />
        <Route path="/admin/tenants/:id" element={<TenantEdit />} />
      </Routes>
    </BrowserRouter>
  );
}
