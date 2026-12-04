import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function AuthPage() {
  const { user, login, register, updateProfile } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState(user?.username || '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [profileImage, setProfileImage] = useState(user?.profile_image || '');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setBusy(true);
    try {
      if (mode === 'login') {
        await login(identifier, password);
        navigate('/');
      } else {
        await register(username, email, password);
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
    setSuccess('');
    setBusy(true);
    try {
      await updateProfile({ username, profile_image: profileImage || null });
      setSuccess('Profile updated!');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-12">
        <div className="arena-panel rounded-xl p-6 space-y-5">
          <div>
            <h1 className="font-display text-3xl font-bold text-[#FBBF24] uppercase">Account Profile</h1>
            <p className="text-xs text-slate-400 mt-0.5">{user.email} · Role: {user.role}</p>
          </div>

          <form onSubmit={handleProfileSave} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Display Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-md bg-[#07090F] border border-slate-700 text-white text-sm focus:outline-none focus:border-[#F59E0B]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Profile Image URL (optional)</label>
              <input
                type="url"
                value={profileImage}
                onChange={(e) => setProfileImage(e.target.value)}
                placeholder="https://..."
                className="w-full px-3 py-2 rounded-md bg-[#07090F] border border-slate-700 text-white text-sm focus:outline-none focus:border-[#F59E0B]"
              />
            </div>
            {error && <p className="text-xs text-[#F43F5E] font-semibold">{error}</p>}
            {success && <p className="text-xs text-[#22D3EE] font-semibold">{success}</p>}
            <button
              type="submit"
              disabled={busy}
              className="console-btn-yellow px-5 py-2 text-sm cursor-pointer"
            >
              {busy ? 'Saving...' : 'Save Profile'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="arena-panel rounded-xl p-6 space-y-6">
        <div className="flex border-b border-slate-800">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`flex-1 pb-2.5 text-sm font-display font-bold uppercase tracking-wider border-b-2 transition-colors cursor-pointer ${
              mode === 'login' ? 'border-[#F59E0B] text-[#FBBF24]' : 'border-transparent text-slate-400'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
            }}
            className={`flex-1 pb-2.5 text-sm font-display font-bold uppercase tracking-wider border-b-2 transition-colors cursor-pointer ${
              mode === 'register' ? 'border-[#F59E0B] text-[#FBBF24]' : 'border-transparent text-slate-400'
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'login' ? (
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Email or Username</label>
              <input
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                required
                placeholder="host@iplauction.local"
                className="w-full px-3 py-2 rounded-md bg-[#07090F] border border-slate-700 text-white text-sm focus:outline-none focus:border-[#F59E0B]"
              />
            </div>
          ) : (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Username</label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  placeholder="franchise_owner"
                  className="w-full px-3 py-2 rounded-md bg-[#07090F] border border-slate-700 text-white text-sm focus:outline-none focus:border-[#F59E0B]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="owner@example.com"
                  className="w-full px-3 py-2 rounded-md bg-[#07090F] border border-slate-700 text-white text-sm focus:outline-none focus:border-[#F59E0B]"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              placeholder="••••••"
              className="w-full px-3 py-2 rounded-md bg-[#07090F] border border-slate-700 text-white text-sm focus:outline-none focus:border-[#F59E0B]"
            />
          </div>

          {error && <p className="text-xs text-[#F43F5E] font-semibold">{error}</p>}

          <button
            type="submit"
            disabled={busy}
            className="console-btn-yellow w-full py-2.5 text-sm cursor-pointer"
          >
            {busy ? 'Please wait...' : mode === 'login' ? 'Enter Arena' : 'Register'}
          </button>
        </form>

        <div className="pt-4 border-t border-slate-800 space-y-2">
          <div className="text-[11px] uppercase tracking-wider text-slate-400 font-bold">
            Quick Demo Access
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={async () => {
                setBusy(true);
                try {
                  await login('host@iplauction.local', 'Host@123');
                  navigate('/');
                } catch (err) {
                  setError(err.message);
                } finally {
                  setBusy(false);
                }
              }}
              className="px-3 py-2 rounded-md bg-[#07090F] hover:bg-slate-800 border border-slate-700 hover:border-[#F59E0B] text-xs text-left cursor-pointer"
            >
              <div className="font-bold text-[#FBBF24]">Demo Host</div>
              <div className="text-slate-400 truncate">auctioneer</div>
            </button>
            <button
              type="button"
              onClick={async () => {
                setBusy(true);
                try {
                  await login('admin@iplauction.local', 'Admin@123');
                  navigate('/players');
                } catch (err) {
                  setError(err.message);
                } finally {
                  setBusy(false);
                }
              }}
              className="px-3 py-2 rounded-md bg-[#07090F] hover:bg-slate-800 border border-slate-700 hover:border-[#22D3EE] text-xs text-left cursor-pointer"
            >
              <div className="font-bold text-[#22D3EE]">Demo Admin</div>
              <div className="text-slate-400 truncate">admin</div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
