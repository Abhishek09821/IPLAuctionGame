import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import Navbar from '@/components/layout/Navbar';
import RouteWicketWindow from '@/components/common/RouteWicketWindow';
import ErrorBoundary from '@/components/common/ErrorBoundary';
import LandingPage from './pages/LandingPage';
import AuthPage from './pages/AuthPage';
import HostDashboard from './pages/HostDashboard';
import AdminPlayers from './pages/AdminPlayers';
import RoomLobby from './pages/RoomLobby';
import LiveAuction from './pages/LiveAuction';
import TeamDashboard from './pages/TeamDashboard';
import PlayingXIBuilder from './pages/PlayingXIBuilder';
import VotingArena from './pages/VotingArena';
import ResultsLeaderboard from './pages/ResultsLeaderboard';

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <div className="relative min-h-screen flex flex-col comic-pitch-bg text-[#111827]">
            {/* Ambient Comic Australia (MCG) & England (Lord's) Stadium Background Layer */}
            <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden opacity-[0.14]">
              <div className="grid grid-cols-1 md:grid-cols-2 h-full w-full">
                <img
                  src="/assets/mcg-comic.webp"
                  alt=""
                  aria-hidden="true"
                  className="w-full h-full object-cover"
                />
                <img
                  src="/assets/lords-comic.webp"
                  alt=""
                  aria-hidden="true"
                  className="hidden md:block w-full h-full object-cover"
                />
              </div>
              <div className="absolute inset-0 bg-gradient-to-b from-[#ECFDF5]/60 via-[#ECFDF5]/45 to-[#ECFDF5]/85" />
            </div>

            <Navbar />
            <RouteWicketWindow />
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
                <Route path="/room/:roomId/vote" element={<VotingArena />} />
                <Route path="/room/:roomId/results" element={<ResultsLeaderboard />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </main>
          </div>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
    </ErrorBoundary>
  );
}
