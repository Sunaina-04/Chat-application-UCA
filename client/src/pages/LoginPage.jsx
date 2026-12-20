import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Lock, Mail, MessageSquare } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Avatar } from '../components/common/Avatar';

export const LoginPage = () => {
  const { login, demoLogin, demoUsers } = useAuth();
  const navigate = useNavigate();

  const [emailOrUsername, setEmailOrUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);
    try {
      await login(emailOrUsername, password);
      navigate('/chats');
    } catch (err) {
      setError(err.message || 'Login failed');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDemoSignIn = async (userId) => {
    setError('');
    setIsLoading(true);
    try {
      await demoLogin(userId);
      navigate('/chats');
    } catch (err) {
      setError(err.message || 'Demo login failed');
    } finally {
      setIsLoading(false);
    }
  };

  const accounts =
    demoUsers.length > 0
      ? demoUsers
      : [
          { _id: 'user_soham', username: 'Soham', bio: 'CSE Owner' },
          { _id: 'user_rahul', username: 'Rahul', bio: 'Admin' },
          { _id: 'user_aman', username: 'Aman', bio: 'Backend' },
          { _id: 'user_priya', username: 'Priya', bio: 'Design' },
        ];

  return (
    <div
      className="min-h-screen w-full flex flex-col justify-center items-center p-4 select-none transition-colors duration-200"
      style={{ background: 'var(--bg-chat)', color: 'var(--text-main)' }}
    >
      <div
        className="w-full max-w-md border border-chatdark-border theme-rad p-7 shadow-lg animate-slide-up"
        style={{ background: 'var(--bg-card)' }}
      >
        {/* Clean Header */}
        <div className="flex items-center gap-3 mb-6">
          <div
            className="w-10 h-10 theme-rad flex items-center justify-center shrink-0"
            style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight leading-tight">ChatSpace</h1>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Sign in to your workspace
            </p>
          </div>
        </div>

        {/* 1-Click Quick Demo Sign-In */}
        <div
          className="mb-5 p-3 border border-chatdark-border theme-rad"
          style={{ background: 'var(--bg-sidebar)' }}
        >
          <div className="flex items-center justify-between mb-2">
            <span
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              Quick Demo Accounts
            </span>
            <span className="text-[10px] font-mono" style={{ color: 'var(--text-muted)' }}>
              1-click
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {accounts.map((demo) => (
              <button
                key={demo._id}
                type="button"
                disabled={isLoading}
                onClick={() => handleDemoSignIn(demo._id)}
                className="flex items-center gap-2 p-2 theme-rad border border-chatdark-border hover:border-brand-500 transition-colors text-left"
                style={{ background: 'var(--bg-card)' }}
              >
                <Avatar src={demo.avatar} name={demo.username} size="xs" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">{demo.username}</p>
                  <p className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                    {demo.bio || 'Member'}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="mb-4 p-2.5 bg-rose-500/10 border border-rose-500/30 theme-rad text-xs text-rose-500 text-center">
            {error}
          </div>
        )}

        {/* Credentials Form */}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label
              className="block text-[11px] font-semibold uppercase tracking-wider mb-1.5"
              style={{ color: 'var(--text-muted)' }}
            >
              Email or Username
            </label>
            <div className="relative">
              <Mail
                className="w-4 h-4 absolute left-3 top-2.5"
                style={{ color: 'var(--text-muted)' }}
              />
              <input
                type="text"
                required
                value={emailOrUsername}
                onChange={(e) => setEmailOrUsername(e.target.value)}
                placeholder="soham@chatspace.dev or Soham"
                className="w-full border border-chatdark-border focus:border-brand-500 theme-rad pl-9 pr-3 py-2 text-sm focus:outline-none transition-colors"
                style={{ background: 'var(--bg-input)', color: 'var(--text-main)' }}
              />
            </div>
          </div>

          <div>
            <label
              className="block text-[11px] font-semibold uppercase tracking-wider mb-1.5"
              style={{ color: 'var(--text-muted)' }}
            >
              Password
            </label>
            <div className="relative">
              <Lock
                className="w-4 h-4 absolute left-3 top-2.5"
                style={{ color: 'var(--text-muted)' }}
              />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full border border-chatdark-border focus:border-brand-500 theme-rad pl-9 pr-3 py-2 text-sm focus:outline-none transition-colors"
                style={{ background: 'var(--bg-input)', color: 'var(--text-main)' }}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-2.5 theme-rad text-sm font-semibold transition-opacity hover:opacity-90 disabled:opacity-40 flex items-center justify-center gap-2 mt-1"
            style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            <span>{isLoading ? 'Signing in...' : 'Sign In'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="mt-5 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
          Don&apos;t have an account?{' '}
          <Link to="/register" className="font-semibold hover:underline" style={{ color: 'var(--accent)' }}>
            Register now
          </Link>
        </div>
      </div>
    </div>
  );
};
