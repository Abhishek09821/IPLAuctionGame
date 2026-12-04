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
        await login(identifier, password);
        toast.success('Welcome to Midnight Stadium.');
        navigate('/host');
      } else {
        await register(username, email, password);
        toast.success('Account created! Ready to draft.');
        navigate('/host');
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
      <div className="max-w-lg mx-auto px-4 py-14 ms-animate-fade-up">
        <div className="ms-card-gold rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#B8F36B]/15 border border-[#B8F36B]/40 flex items-center justify-center text-[#B8F36B]">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display font-extrabold text-2xl text-[#F4F7FC]">Franchise Manager Profile</h1>
              <p className="text-xs text-[#91A0B3]">{user.email} · Role: {user.role}</p>
            </div>
          </div>

          <form onSubmit={handleProfileSave} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#91A0B3] mb-1.5">Display Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#080F1C] border border-white/15 text-[#F4F7FC] text-sm focus:outline-none focus:border-[#B8F36B]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#91A0B3] mb-1.5">Profile Image URL (optional)</label>
              <input
                type="url"
                value={profileImage}
                onChange={(e) => setProfileImage(e.target.value)}
                placeholder="https://..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#080F1C] border border-white/15 text-[#F4F7FC] text-sm focus:outline-none focus:border-[#B8F36B]"
              />
            </div>
            {error && <p className="text-xs text-red-400 font-semibold">{error}</p>}
            <button type="submit" disabled={busy} className="ms-btn-primary px-6 py-2.5 text-sm cursor-pointer">
              {busy ? 'Saving...' : 'Save Profile'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto px-4 py-12 ms-animate-fade-up">
      <div className="ms-surface rounded-2xl p-6 sm:p-7 space-y-6">
        <div className="space-y-1 text-center">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#4DD6C8]">
            <ShieldCheck className="w-4 h-4" /> MIDNIGHT STADIUM ACCESS
          </div>
          <h1 className="font-display font-extrabold text-2xl text-[#F4F7FC]">
            {mode === 'login' ? 'Sign In to Draft' : 'Create Owner Account'}
          </h1>
        </div>

        <div className="grid grid-cols-2 p-1 rounded-xl bg-[#080F1C] border border-white/10">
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
              className={`py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                mode === m ? 'bg-[#1B2A3D] text-[#B8F36B]' : 'text-[#91A0B3] hover:text-[#F4F7FC]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'login' ? (
            <div>
              <label className="block text-xs font-semibold text-[#91A0B3] mb-1.5">Email or Username</label>
              <input
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                required
                placeholder="host@iplauction.local"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#080F1C] border border-white/15 text-[#F4F7FC] text-sm focus:outline-none focus:border-[#B8F36B]"
              />
            </div>
          ) : (
            <>
              <div>
                <label className="block text-xs font-semibold text-[#91A0B3] mb-1.5">Username</label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  placeholder="franchise_owner"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#080F1C] border border-white/15 text-[#F4F7FC] text-sm focus:outline-none focus:border-[#B8F36B]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#91A0B3] mb-1.5">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="owner@example.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#080F1C] border border-white/15 text-[#F4F7FC] text-sm focus:outline-none focus:border-[#B8F36B]"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#91A0B3] mb-1.5">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              placeholder="••••••"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#080F1C] border border-white/15 text-[#F4F7FC] text-sm focus:outline-none focus:border-[#B8F36B]"
            />
          </div>

          {error && <p className="text-xs text-red-400 font-semibold">{error}</p>}

          <button type="submit" disabled={busy} className="ms-btn-primary w-full py-3 text-sm cursor-pointer">
            {busy ? 'Authenticating...' : mode === 'login' ? 'Enter Stadium' : 'Create Account'}
          </button>
        </form>

        <div className="pt-4 border-t border-white/10 space-y-2.5">
          <div className="text-[11px] uppercase tracking-wider text-[#91A0B3] font-semibold flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#E6BD70]" /> Quick Demo Access
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={async () => {
                setBusy(true);
                try {
                  await login('host@iplauction.local', 'Host@123');
                  toast.success('Signed in as Demo Host');
                  navigate('/host');
                } catch (err) {
                  setError(err.message);
                } finally {
                  setBusy(false);
                }
              }}
              className="p-3 rounded-xl bg-[#080F1C] hover:bg-[#1B2A3D] border border-white/10 hover:border-[#E6BD70]/50 text-xs text-left transition-colors cursor-pointer"
            >
              <div className="font-bold text-[#E6BD70]">Demo Host</div>
              <div className="text-[#91A0B3] truncate">auctioneer</div>
            </button>
            <button
              type="button"
              onClick={async () => {
                setBusy(true);
                try {
                  await login('admin@iplauction.local', 'Admin@123');
                  toast.success('Signed in as Demo Admin');
                  navigate('/players');
                } catch (err) {
                  setError(err.message);
                } finally {
                  setBusy(false);
                }
              }}
              className="p-3 rounded-xl bg-[#080F1C] hover:bg-[#1B2A3D] border border-white/10 hover:border-[#4DD6C8]/50 text-xs text-left transition-colors cursor-pointer"
            >
              <div className="font-bold text-[#4DD6C8]">Demo Admin</div>
              <div className="text-[#91A0B3] truncate">admin</div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
