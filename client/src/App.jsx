import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import Navbar from './components/Navbar';
import LandingPage from './pages/LandingPage';
import AuthPage from './pages/AuthPage';
import HostDashboard from './pages/HostDashboard';
import AdminPlayers from './pages/AdminPlayers';
import RoomLobby from './pages/RoomLobby';
import LiveAuction from './pages/LiveAuction';
import TeamDashboard from './pages/TeamDashboard';
import PlayingXIBuilder from './pages/PlayingXIBuilder';
import ResultsLeaderboard from './pages/ResultsLeaderboard';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="min-h-screen flex flex-col bg-[#080c14] text-slate-100">
          <Navbar />
          <main className="flex-1">
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/auth" element={<AuthPage />} />
              <Route path="/host" element={<HostDashboard />} />
              <Route path="/players" element={<AdminPlayers />} />
              <Route path="/room/:roomId/lobby" element={<RoomLobby />} />
              <Route path="/room/:roomId/auction" element={<LiveAuction />} />
              <Route path="/room/:roomId/team/:teamId" element={<TeamDashboard />} />
              <Route path="/room/:roomId/xi" element={<PlayingXIBuilder />} />
              <Route path="/room/:roomId/results" element={<ResultsLeaderboard />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
}

