import React, { createContext, useContext, useEffect, useState } from 'react';

const STORAGE_KEY = 'chatspace:theme';

const DEFAULT_THEME = {
  baseColor: '#1b5e3a',
  mode: 'light',
  radius: '6px',
  density: '16px',
};

const ThemeContext = createContext(null);

function hexToHsl(hex) {
  const clean = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : DEFAULT_THEME.baseColor;
  const r = parseInt(clean.slice(1, 3), 16) / 255;
  const g = parseInt(clean.slice(3, 5), 16) / 255;
  const b = parseInt(clean.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }

  return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)];
}

function applyThemeToDom({ baseColor, mode, radius, density }) {
  const root = document.documentElement;
  const [h, s, l] = hexToHsl(baseColor);
  const sat = Math.min(s, 22);
  const isDark = mode === 'dark';
  const accentFg = l > 60 ? '#111111' : '#ffffff';

  root.dataset.mode = mode;
  root.classList.toggle('dark', isDark);

  if (isDark) {
    root.style.setProperty('--bg-rail', `hsl(${h}, ${sat}%, 5%)`);
    root.style.setProperty('--bg-sidebar', `hsl(${h}, ${sat}%, 10%)`);
    root.style.setProperty('--bg-chat', `hsl(${h}, ${Math.min(s, 18)}%, 8%)`);
    root.style.setProperty('--bg-card', `hsl(${h}, ${sat}%, 14%)`);
    root.style.setProperty('--bg-hover', `hsl(${h}, ${sat}%, 18%)`);
    root.style.setProperty('--bg-input', `hsl(${h}, ${sat}%, 13%)`);
    root.style.setProperty('--border', `hsl(${h}, ${sat}%, 22%)`);
    root.style.setProperty('--text-main', `hsl(${h}, 14%, 94%)`);
    root.style.setProperty('--text-secondary', `hsl(${h}, 10%, 76%)`);
    root.style.setProperty('--text-muted', `hsl(${h}, 10%, 58%)`);
    root.style.setProperty('--bubble-me', `hsl(${h}, ${Math.min(s, 55)}%, 28%)`);
    root.style.setProperty('--bubble-me-fg', '#ffffff');
    root.style.setProperty('--bubble-them', `hsl(${h}, ${sat}%, 14%)`);
  } else {
    root.style.setProperty('--bg-rail', `hsl(${h}, ${sat}%, 87%)`);
    root.style.setProperty('--bg-sidebar', `hsl(${h}, ${sat}%, 90%)`);
    root.style.setProperty('--bg-chat', `hsl(${h}, ${Math.min(s, 14)}%, 96%)`);
    root.style.setProperty('--bg-card', '#ffffff');
    root.style.setProperty('--bg-hover', `hsl(${h}, ${sat}%, 88%)`);
    root.style.setProperty('--bg-input', '#ffffff');
    root.style.setProperty('--border', `hsl(${h}, ${sat}%, 82%)`);
    root.style.setProperty('--text-main', `hsl(${h}, 24%, 12%)`);
    root.style.setProperty('--text-secondary', `hsl(${h}, 16%, 26%)`);
    root.style.setProperty('--text-muted', `hsl(${h}, 12%, 44%)`);
    root.style.setProperty('--bubble-me', baseColor);
    root.style.setProperty('--bubble-me-fg', accentFg);
    root.style.setProperty('--bubble-them', '#ffffff');
  }

  root.style.setProperty('--accent', baseColor);
  root.style.setProperty('--accent-fg', accentFg);
  root.style.setProperty('--accent-soft', `hsla(${h}, ${Math.min(s, 65)}%, 50%, 0.14)`);
  root.style.setProperty('--radius', radius);
  root.style.setProperty('--msg-gap', density);
}

export const ThemeProvider = ({ children }) => {
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? { ...DEFAULT_THEME, ...JSON.parse(saved) } : DEFAULT_THEME;
    } catch {
      return DEFAULT_THEME;
    }
  });

  useEffect(() => {
    applyThemeToDom(theme);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(theme));
    } catch {
      // Ignore storage quota errors
    }
  }, [theme]);

  const updateTheme = (patch) => setTheme((prev) => ({ ...prev, ...patch }));
  const resetTheme = () => setTheme(DEFAULT_THEME);

  return (
    <ThemeContext.Provider value={{ theme, updateTheme, resetTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
};
