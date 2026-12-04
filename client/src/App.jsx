import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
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
      <ToastProvider>
        <BrowserRouter>
          <div className="relative min-h-screen flex flex-col bg-[#080F1C] text-[#F4F7FC]">
            {/* Ambient Midnight Stadium Atmospheric Lighting (non-distracting backdrop) */}
            <div className="fixed inset-0 -z-20 pointer-events-none overflow-hidden bg-[#080F1C]">
              <div
                className="absolute -top-44 left-1/4 w-[620px] h-[620px] rounded-full opacity-20 blur-3xl"
                style={{ background: 'radial-gradient(circle, rgba(77,214,200,0.32) 0%, transparent 70%)' }}
              />
              <div
                className="absolute -top-36 right-1/5 w-[560px] h-[560px] rounded-full opacity-15 blur-3xl"
                style={{ background: 'radial-gradient(circle, rgba(184,243,107,0.28) 0%, transparent 70%)' }}
              />
              <div
                className="absolute inset-0 opacity-[0.06]"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(244,247,252,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(244,247,252,0.16) 1px, transparent 1px)',
                  backgroundSize: '64px 64px',
                }}
              />
            </div>

            <Navbar />
            <main className="flex-1 relative z-10">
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
      </ToastProvider>
    </AuthProvider>
  );
}
