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
      setSuccess('Profile updated.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-12">
        <div className="rounded-lg border border-[#DCDFD8] bg-white p-6 space-y-5">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#14213D]">Account Profile</h1>
            <p className="text-xs text-[#64707D] mt-0.5">{user.email} · Role: {user.role}</p>
          </div>

          <form onSubmit={handleProfileSave} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#526071] mb-1">Display Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-md bg-white border border-[#CFD4CB] text-[#14213D] text-sm focus:outline-none focus:border-[#166534]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#526071] mb-1">Profile Image URL (optional)</label>
              <input
                type="url"
                value={profileImage}
                onChange={(e) => setProfileImage(e.target.value)}
                placeholder="https://..."
                className="w-full px-3 py-2 rounded-md bg-white border border-[#CFD4CB] text-[#14213D] text-sm focus:outline-none focus:border-[#166534]"
              />
            </div>
            {error && <p className="text-xs text-[#991B1B]">{error}</p>}
            {success && <p className="text-xs text-[#166534]">{success}</p>}
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2 rounded-md bg-[#166534] hover:bg-[#14532D] text-white font-medium text-sm cursor-pointer"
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
      <div className="rounded-lg border border-[#DCDFD8] bg-white p-6 space-y-6">
        <div className="flex border-b border-[#DCDFD8]">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`flex-1 pb-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
              mode === 'login' ? 'border-[#166534] text-[#14532D]' : 'border-transparent text-[#64707D]'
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
            className={`flex-1 pb-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
              mode === 'register' ? 'border-[#166534] text-[#14532D]' : 'border-transparent text-[#64707D]'
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'login' ? (
            <div>
              <label className="block text-xs font-medium text-[#526071] mb-1">Email or Username</label>
              <input
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                required
                placeholder="host@iplauction.local"
                className="w-full px-3 py-2 rounded-md bg-white border border-[#CFD4CB] text-[#14213D] text-sm focus:outline-none focus:border-[#166534]"
              />
            </div>
          ) : (
            <>
              <div>
                <label className="block text-xs font-medium text-[#526071] mb-1">Username</label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  placeholder="franchise_owner"
                  className="w-full px-3 py-2 rounded-md bg-white border border-[#CFD4CB] text-[#14213D] text-sm focus:outline-none focus:border-[#166534]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#526071] mb-1">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="owner@example.com"
                  className="w-full px-3 py-2 rounded-md bg-white border border-[#CFD4CB] text-[#14213D] text-sm focus:outline-none focus:border-[#166534]"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-[#526071] mb-1">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              placeholder="••••••"
              className="w-full px-3 py-2 rounded-md bg-white border border-[#CFD4CB] text-[#14213D] text-sm focus:outline-none focus:border-[#166534]"
            />
          </div>

          {error && <p className="text-xs text-[#991B1B]">{error}</p>}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 rounded-md bg-[#166534] hover:bg-[#14532D] text-white font-medium text-sm transition-colors cursor-pointer"
          >
            {busy ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Register'}
          </button>
        </form>

        <div className="pt-4 border-t border-[#ECEEE8] space-y-2">
          <div className="text-[11px] uppercase tracking-wider text-[#64707D] font-semibold">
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
              className="px-3 py-2 rounded-md bg-[#F7F8F5] hover:bg-[#EFEFE9] border border-[#DCDFD8] text-xs text-left cursor-pointer"
            >
              <div className="font-semibold text-[#166534]">Demo Host</div>
              <div className="text-[#64707D] truncate">auctioneer</div>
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
              className="px-3 py-2 rounded-md bg-[#F7F8F5] hover:bg-[#EFEFE9] border border-[#DCDFD8] text-xs text-left cursor-pointer"
            >
              <div className="font-semibold text-[#14213D]">Demo Admin</div>
              <div className="text-[#64707D] truncate">admin</div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
