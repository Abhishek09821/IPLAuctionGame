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
        <div className="comic-panel rounded-lg bg-[#212329] p-6 space-y-5">
          <div>
            <h1 className="font-display text-3xl text-[#FFE600]">ACCOUNT PROFILE</h1>
            <p className="text-xs text-[#A1A1AA] mt-0.5">{user.email} · Role: {user.role}</p>
          </div>

          <form onSubmit={handleProfileSave} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#D4D4D8] mb-1">Display Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-md bg-[#111216] border-2 border-[#3F3F46] text-[#F4F4F5] text-sm focus:outline-none focus:border-[#FFE600]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#D4D4D8] mb-1">Profile Image URL (optional)</label>
              <input
                type="url"
                value={profileImage}
                onChange={(e) => setProfileImage(e.target.value)}
                placeholder="https://..."
                className="w-full px-3 py-2 rounded-md bg-[#111216] border-2 border-[#3F3F46] text-[#F4F4F5] text-sm focus:outline-none focus:border-[#FFE600]"
              />
            </div>
            {error && <p className="text-xs text-[#FCA5A5] font-semibold">{error}</p>}
            {success && <p className="text-xs text-[#FFE600] font-semibold">{success}</p>}
            <button
              type="submit"
              disabled={busy}
              className="comic-btn px-5 py-2 rounded-md bg-[#FFE600] hover:bg-[#FEF08A] text-[#111216] font-bold text-sm uppercase cursor-pointer"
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
      <div className="comic-panel rounded-lg bg-[#212329] p-6 space-y-6">
        <div className="flex border-b-2 border-[#3F3F46]">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`flex-1 pb-2.5 text-sm font-bold uppercase tracking-wide border-b-3 transition-colors cursor-pointer ${
              mode === 'login' ? 'border-[#FFE600] text-[#FFE600]' : 'border-transparent text-[#A1A1AA]'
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
            className={`flex-1 pb-2.5 text-sm font-bold uppercase tracking-wide border-b-3 transition-colors cursor-pointer ${
              mode === 'register' ? 'border-[#FFE600] text-[#FFE600]' : 'border-transparent text-[#A1A1AA]'
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'login' ? (
            <div>
              <label className="block text-xs font-semibold text-[#D4D4D8] mb-1">Email or Username</label>
              <input
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                required
                placeholder="host@iplauction.local"
                className="w-full px-3 py-2 rounded-md bg-[#111216] border-2 border-[#3F3F46] text-[#F4F4F5] text-sm focus:outline-none focus:border-[#FFE600]"
              />
            </div>
          ) : (
            <>
              <div>
                <label className="block text-xs font-semibold text-[#D4D4D8] mb-1">Username</label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  placeholder="franchise_owner"
                  className="w-full px-3 py-2 rounded-md bg-[#111216] border-2 border-[#3F3F46] text-[#F4F4F5] text-sm focus:outline-none focus:border-[#FFE600]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#D4D4D8] mb-1">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="owner@example.com"
                  className="w-full px-3 py-2 rounded-md bg-[#111216] border-2 border-[#3F3F46] text-[#F4F4F5] text-sm focus:outline-none focus:border-[#FFE600]"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#D4D4D8] mb-1">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              placeholder="••••••"
              className="w-full px-3 py-2 rounded-md bg-[#111216] border-2 border-[#3F3F46] text-[#F4F4F5] text-sm focus:outline-none focus:border-[#FFE600]"
            />
          </div>

          {error && <p className="text-xs text-[#FCA5A5] font-semibold">{error}</p>}

          <button
            type="submit"
            disabled={busy}
            className="comic-btn w-full py-2.5 rounded-md bg-[#FFE600] hover:bg-[#FEF08A] text-[#111216] font-bold text-sm uppercase tracking-wider cursor-pointer"
          >
            {busy ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Register'}
          </button>
        </form>

        <div className="pt-4 border-t-2 border-[#3F3F46] space-y-2">
          <div className="text-[11px] uppercase tracking-wider text-[#A1A1AA] font-bold">
            Demo Accounts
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
              className="px-3 py-2 rounded-md bg-[#111216] hover:bg-[#991B1B] border-2 border-[#3F3F46] text-xs text-left cursor-pointer"
            >
              <div className="font-bold text-[#FFE600]">Demo Host</div>
              <div className="text-[#A1A1AA] truncate">auctioneer</div>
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
              className="px-3 py-2 rounded-md bg-[#111216] hover:bg-[#991B1B] border-2 border-[#3F3F46] text-xs text-left cursor-pointer"
            >
              <div className="font-bold text-[#F4F4F5]">Demo Admin</div>
              <div className="text-[#A1A1AA] truncate">admin</div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
