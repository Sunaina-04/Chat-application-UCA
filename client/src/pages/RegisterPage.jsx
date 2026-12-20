import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Lock, Mail, User, FileText, MessageSquare } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const RegisterPage = () => {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [bio, setBio] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);
    try {
      await register({ username, email, password, bio });
      navigate('/chats');
    } catch (err) {
      setError(err.message || 'Registration failed');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen w-full flex flex-col justify-center items-center p-4 select-none transition-colors duration-200"
      style={{ background: 'var(--bg-chat)', color: 'var(--text-main)' }}
    >
      <div
        className="w-full max-w-md border border-chatdark-border theme-rad p-7 shadow-lg animate-slide-up"
        style={{ background: 'var(--bg-card)' }}
      >
        <div className="flex items-center gap-3 mb-6">
          <div
            className="w-10 h-10 theme-rad flex items-center justify-center shrink-0"
            style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight leading-tight">Join ChatSpace</h1>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Create your workspace account
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-2.5 bg-rose-500/10 border border-rose-500/30 theme-rad text-xs text-rose-500 text-center">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label
              className="block text-[11px] font-semibold uppercase tracking-wider mb-1.5"
              style={{ color: 'var(--text-muted)' }}
            >
              Username *
            </label>
            <div className="relative">
              <User className="w-4 h-4 absolute left-3 top-2.5" style={{ color: 'var(--text-muted)' }} />
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. Alex"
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
              Email Address *
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3 top-2.5" style={{ color: 'var(--text-muted)' }} />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="alex@domain.com"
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
              Password *
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-3 top-2.5" style={{ color: 'var(--text-muted)' }} />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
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
              Bio / Role
            </label>
            <div className="relative">
              <FileText className="w-4 h-4 absolute left-3 top-2.5" style={{ color: 'var(--text-muted)' }} />
              <input
                type="text"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="e.g. Software Engineer, Student"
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
            <span>{isLoading ? 'Creating Account...' : 'Register'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="mt-5 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold hover:underline" style={{ color: 'var(--accent)' }}>
            Sign in
          </Link>
        </div>
      </div>
    </div>
  );
};
