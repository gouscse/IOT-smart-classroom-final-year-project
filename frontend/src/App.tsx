import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import DashboardPage  from '@/pages/DashboardPage';
import ClassroomPage  from '@/pages/ClassroomPage';
import SensorsPage    from '@/pages/SensorsPage';
import EnergyPage     from '@/pages/EnergyPage';
import ControlPage    from '@/pages/ControlPage';
import HistoryPage    from '@/pages/HistoryPage';
import SettingsPage   from '@/pages/SettingsPage';
import StatusPage     from '@/pages/StatusPage';
import ComponentsPreviewPage from '@/pages/ComponentsPreviewPage';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/"                   element={<DashboardPage />} />
          <Route path="/classroom"          element={<ClassroomPage />} />
          <Route path="/sensors"            element={<SensorsPage />} />
          <Route path="/energy"             element={<EnergyPage />} />
          <Route path="/control"            element={<ControlPage />} />
          <Route path="/history"            element={<HistoryPage />} />
          <Route path="/settings"           element={<SettingsPage />} />
          <Route path="/status"             element={<StatusPage />} />
          <Route path="/components-preview" element={<ComponentsPreviewPage />} />
        </Route>
        {/* fallback */}
        <Route path="*"                   element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
