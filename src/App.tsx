import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import LoginPage from './pages/LoginPage';
import AppPage from './pages/AppPage';
import ExchangePage from './pages/ExchangePage';
import MultiChainPage from './pages/MultiChainPage';
import SendAssetPage from './pages/SendAssetPage';

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/app" element={<AppPage />} />
        <Route path="/exchange" element={<ExchangePage />} />
        <Route path="/multichain" element={<MultiChainPage />} />
        <Route path="/send" element={<SendAssetPage />} />
        <Route path="/" element={<Navigate to="/login" replace />} />
      </Routes>
    </Router>
  );
}

export default App;