import React, { useState, useEffect, useRef } from 'react';
import { LogOut, RefreshCw, ChevronUp, Volume2, VolumeX, Palette } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { useTheme } from '../../context/ThemeContext';
import { useNotifications } from '../../context/NotificationContext';
import { Avatar } from '../common/Avatar';
import { sounds } from '../../utils/sound';

export const UserFooter = () => {
  const { user, logout, updateStatus } = useAuth();
  const { setIsDemoSwitcherOpen, setIsProfileOpen } = useChat();
  const { unreadCount } = useNotifications();
  const { theme, updateTheme, resetTheme } = useTheme();
  const [isStatusOpen, setIsStatusOpen] = useState(false);
  const [isCustomizeOpen, setIsCustomizeOpen] = useState(false);
  const [isMuted, setIsMuted] = useState(sounds.isMuted());
  const customizeRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (customizeRef.current && !customizeRef.current.contains(e.target)) {
        setIsCustomizeOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    const handleMuteChange = (e) => {
      setIsMuted(e.detail.muted);
    };
    window.addEventListener('chatspace:mute-changed', handleMuteChange);
    return () => window.removeEventListener('chatspace:mute-changed', handleMuteChange);
  }, []);

  const handleToggleMute = () => {
    const nextState = sounds.toggleMute();
    setIsMuted(nextState);
  };

  if (!user) return null;

  const statuses = [
    { id: 'online', label: 'Online', color: 'bg-emerald-500' },
    { id: 'away', label: 'Away', color: 'bg-amber-500' },
    { id: 'busy', label: 'Do Not Disturb', color: 'bg-rose-500' },
    { id: 'offline', label: 'Invisible', color: 'bg-slate-500' },
  ];

  return (
    <div className="relative h-14 bg-chatdark-rail/90 px-3 border-t border-r border-chatdark-border flex items-center justify-between select-none">
      {/* Current User Info */}
      <div
        onClick={() => setIsProfileOpen(true)}
        className="flex items-center gap-2.5 cursor-pointer p-1 -ml-1 rounded-lg hover:bg-chatdark-hover/70 transition-colors truncate max-w-[130px]"
        title="View Profile"
      >
        <Avatar src={user.avatar} name={user.username} size="sm" status={user.status || 'online'} />
        <div className="truncate">
          <p className="text-xs font-bold text-slate-100 truncate leading-tight">{user.username}</p>
          <p className="text-[10px] text-slate-400 truncate leading-tight capitalize">
            {user.status || 'online'}
          </p>
        </div>
      </div>

      {/* Action Controls */}
      <div className="flex items-center gap-1">
        {/* Status selector */}
        <div className="relative">
          <button
            onClick={() => setIsStatusOpen(!isStatusOpen)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-chatdark-card transition-colors"
            title="Set Status"
          >
            <ChevronUp className="w-3.5 h-3.5" />
          </button>

          {isStatusOpen && (
            <div className="absolute bottom-10 left-0 w-36 glass-dropdown rounded-xl p-1 z-50 animate-slide-up shadow-xl">
              {statuses.map((s) => (
                <button
                  key={s.id}
                  onClick={() => {
                    updateStatus(s.id);
                    setIsStatusOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-brand-600 rounded-lg transition-colors"
                >
                  <span className={`w-2 h-2 rounded-full ${s.color}`} />
                  <span>{s.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Sound Mute/Unmute Toggle */}
        <button
          onClick={handleToggleMute}
          className={`p-1.5 rounded-lg transition-colors ${
            isMuted ? 'text-rose-400 hover:bg-rose-950/40' : 'text-slate-400 hover:text-slate-200 hover:bg-chatdark-card'
          }`}
          title={isMuted ? 'Unmute notification sounds' : 'Mute notification sounds'}
        >
          {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
        </button>

        {/* Customize UI Theme Popover */}
        <div className="relative" ref={customizeRef}>
          <button
            onClick={() => setIsCustomizeOpen((prev) => !prev)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-chatdark-card transition-colors"
            title="Customize UI"
          >
            <Palette className="w-3.5 h-3.5" />
          </button>

          {isCustomizeOpen && (
            <div
              className="fixed sm:absolute bottom-14 sm:bottom-11 left-3 sm:left-auto sm:right-0 w-64 glass-dropdown theme-rad p-3 z-50 animate-slide-up space-y-3 text-xs"
              style={{ color: 'var(--text-main)' }}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  Customize UI
                </span>
                <button
                  onClick={resetTheme}
                  className="text-[11px] underline hover:opacity-80"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Reset
                </button>
              </div>

              {/* Base Color */}
              <div className="flex items-center justify-between">
                <span>Base Color</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {theme.baseColor}
                  </span>
                  <input
                    type="color"
                    value={theme.baseColor}
                    onChange={(e) => updateTheme({ baseColor: e.target.value })}
                    className="w-7 h-6 p-0 border-0 rounded cursor-pointer bg-transparent"
                    title="Pick any base color"
                  />
                </div>
              </div>

              {/* Mode */}
              <div className="flex items-center justify-between">
                <span>Mode</span>
                <div className="flex gap-1">
                  {['light', 'dark'].map((m) => (
                    <button
                      key={m}
                      onClick={() => updateTheme({ mode: m })}
                      className="px-2 py-1 theme-rad border border-chatdark-border text-[11px] font-medium capitalize transition-colors"
                      style={
                        theme.mode === m
                          ? { background: 'var(--accent)', color: 'var(--accent-fg)', borderColor: 'var(--accent)' }
                          : { color: 'var(--text-muted)' }
                      }
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              {/* Corners */}
              <div className="flex items-center justify-between">
                <span>Corners</span>
                <div className="flex gap-1">
                  {[
                    { label: 'Sharp', val: '2px' },
                    { label: 'Soft', val: '6px' },
                    { label: 'Pill', val: '16px' },
                  ].map((c) => (
                    <button
                      key={c.val}
                      onClick={() => updateTheme({ radius: c.val })}
                      className="px-2 py-1 theme-rad border border-chatdark-border text-[11px] font-medium transition-colors"
                      style={
                        theme.radius === c.val
                          ? { background: 'var(--accent)', color: 'var(--accent-fg)', borderColor: 'var(--accent)' }
                          : { color: 'var(--text-muted)' }
                      }
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Spacing */}
              <div className="flex items-center justify-between">
                <span>Spacing</span>
                <div className="flex gap-1">
                  {[
                    { label: 'Compact', val: '8px' },
                    { label: 'Cozy', val: '18px' },
                  ].map((d) => (
                    <button
                      key={d.val}
                      onClick={() => updateTheme({ density: d.val })}
                      className="px-2 py-1 theme-rad border border-chatdark-border text-[11px] font-medium transition-colors"
                      style={
                        theme.density === d.val
                          ? { background: 'var(--accent)', color: 'var(--accent-fg)', borderColor: 'var(--accent)' }
                          : { color: 'var(--text-muted)' }
                      }
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Demo Switcher Quick Button */}
        <button
          onClick={() => setIsDemoSwitcherOpen(true)}
          className="p-1.5 rounded-lg text-brand-400 hover:text-brand-300 hover:bg-chatdark-card transition-colors"
          title="Switch Demo User"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </button>

        {/* Logout */}
        <button
          onClick={logout}
          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-chatdark-card transition-colors"
          title="Logout"
        >
          <LogOut className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
