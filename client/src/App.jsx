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
        <div className="relative min-h-screen flex flex-col text-[#F8FAFC]">
          {/* Looping Stadium Floodlights Background Video */}
          <div className="fixed inset-0 -z-20 overflow-hidden bg-[#07090F]">
            <video
              autoPlay
              muted
              loop
              playsInline
              className="w-full h-full object-cover opacity-55 scale-105"
            >
              <source src="/arena-bg.mp4" type="video/mp4" />
            </video>
            <div
              className="absolute inset-0"
              style={{
                background:
                  'radial-gradient(circle at 50% 20%, rgba(15, 23, 42, 0.35) 0%, rgba(7, 9, 15, 0.88) 75%, rgba(7, 9, 15, 0.96) 100%)',
              }}
            />
            <div
              className="absolute inset-0 opacity-20"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(34,211,238,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(34,211,238,0.08) 1px, transparent 1px)',
                backgroundSize: '48px 48px',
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
    </AuthProvider>
  );
}
