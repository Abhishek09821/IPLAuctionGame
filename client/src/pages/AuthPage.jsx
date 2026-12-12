import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, Sparkles, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function AuthPage() {
  const { user, login, register, updateProfile } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [mode, setMode] = useState('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState(user?.username || '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [profileImage, setProfileImage] = useState(user?.profile_image || '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'login') {
        const loggedUser = await login(identifier, password);
        toast.success('Signed in! Welcome to IPL Auction Game.');
        navigate(loggedUser?.role === 'admin' ? '/host' : '/');
      } else {
        await register(username, email, password);
        toast.success('Player account created! Ready to draft.');
        navigate('/');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await updateProfile({ username, profile_image: profileImage || null });
      toast.success('Profile updated!');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-12 comic-animate-in">
        <div className="comic-card p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#166534] text-[#FACC15] border-2 border-[#111827] flex items-center justify-center">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-comic text-3xl text-[#111827]">OWNER PROFILE</h1>
              <p className="text-xs text-[#4B5563]">{user.email} · Role: {user.role}</p>
            </div>
          </div>

          <form onSubmit={handleProfileSave} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-[#374151] mb-1">Display Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border-2 border-[#111827] text-sm focus:outline-none focus:border-[#166534]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#374151] mb-1">Profile Image URL (optional)</label>
              <input
                type="url"
                value={profileImage}
                onChange={(e) => setProfileImage(e.target.value)}
                placeholder="https://..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border-2 border-[#111827] text-sm focus:outline-none focus:border-[#166534]"
              />
            </div>
            {error && <p className="text-xs text-[#B91C1C] font-bold">{error}</p>}
            <button type="submit" disabled={busy} className="comic-btn-green px-6 py-2.5 text-sm cursor-pointer">
              {busy ? 'Saving...' : 'Save Profile'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto px-4 py-12 comic-animate-in">
      <div className="comic-card p-6 sm:p-7 space-y-5">
        <div className="text-center space-y-1">
          <span className="comic-burst bg-[#FACC15] text-[#111827] text-xs">
            <ShieldCheck className="w-3.5 h-3.5" /> PLAYER ACCESS
          </span>
          <h1 className="font-comic text-4xl text-[#166534] pt-1">
            {mode === 'login' ? 'ENTER THE STADIUM' : 'NEW FRANCHISE OWNER'}
          </h1>
        </div>

        <div className="grid grid-cols-2 p-1 rounded-xl bg-[#ECFDF5] border-2 border-[#111827]">
          {[
            ['login', 'Sign In'],
            ['register', 'Register'],
          ].map(([m, label]) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMode(m);
                setError('');
              }}
              className={`py-2 rounded-lg text-xs font-display font-bold uppercase cursor-pointer ${
                mode === m ? 'bg-[#166534] text-[#FACC15]' : 'text-[#374151] hover:text-[#111827]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'login' ? (
            <div>
              <label className="block text-xs font-bold text-[#374151] mb-1">Email or Username</label>
              <input
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                required
                placeholder="host@iplauction.local"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border-2 border-[#111827] text-sm focus:outline-none focus:border-[#166534]"
              />
            </div>
          ) : (
            <>
              <div>
                <label className="block text-xs font-bold text-[#374151] mb-1">Username</label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  placeholder="cricket_boss"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border-2 border-[#111827] text-sm focus:outline-none focus:border-[#166534]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#374151] mb-1">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="owner@example.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border-2 border-[#111827] text-sm focus:outline-none focus:border-[#166534]"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-bold text-[#374151] mb-1">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              placeholder="••••••"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border-2 border-[#111827] text-sm focus:outline-none focus:border-[#166534]"
            />
          </div>

          {error && <p className="text-xs text-[#B91C1C] font-bold">{error}</p>}

          <button type="submit" disabled={busy} className="comic-btn-red w-full py-3 text-sm cursor-pointer">
            {busy ? 'Please wait...' : mode === 'login' ? 'Sign In & Play' : 'Create Account'}
          </button>
        </form>

        <div className="pt-4 border-t-2 border-[#111827]/15 space-y-2.5">
          <div className="text-[11px] uppercase tracking-wider text-[#4B5563] font-bold flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#B91C1C]" /> 1-Click Demo Accounts
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={async () => {
                setBusy(true);
                try {
                  await login('host@iplauction.local', 'Host@123');
                  toast.success('Signed in as Player');
                  navigate('/');
                } catch (err) {
                  setError(err.message);
                } finally {
                  setBusy(false);
                }
              }}
              className="p-3 rounded-xl bg-[#FEF9C3] hover:bg-[#FACC15] border-2 border-[#111827] text-xs text-left cursor-pointer"
            >
              <div className="font-display font-bold text-[#111827]">Demo Player</div>
              <div className="text-[#4B5563] truncate">auctioneer · Play Rooms</div>
            </button>
            <button
              type="button"
              onClick={async () => {
                setBusy(true);
                try {
                  await login('admin@iplauction.local', 'Admin@123');
                  toast.success('Signed in as Host / Admin');
                  navigate('/host');
                } catch (err) {
                  setError(err.message);
                } finally {
                  setBusy(false);
                }
              }}
              className="p-3 rounded-xl bg-[#DCFCE7] hover:bg-[#BBF7D0] border-2 border-[#111827] text-xs text-left cursor-pointer"
            >
              <div className="font-display font-bold text-[#166534]">Host / Admin</div>
              <div className="text-[#4B5563] truncate">admin · Full Host Control</div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
