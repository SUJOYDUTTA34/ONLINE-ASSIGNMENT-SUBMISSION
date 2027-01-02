import React, { useState, useEffect } from 'react';
import { Sun, Moon } from 'lucide-react';
import { playAudioEffect } from '../../lib/audio';

interface ThemeToggleProps {
  id?: string;
  variant?: 'button' | 'pill' | 'switch' | 'compact';
  className?: string;
  showLabel?: boolean;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({
  id = 'theme-toggle-btn',
  variant = 'button',
  className = '',
  showLabel = false,
}) => {
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const stored = localStorage.getItem('theme');
    if (stored) return stored === 'dark';
    return document.documentElement.classList.contains('dark');
  });

  useEffect(() => {
    const syncTheme = () => {
      const dark = document.documentElement.classList.contains('dark') || localStorage.getItem('theme') === 'dark';
      setIsDark(dark);
    };

    window.addEventListener('storage', syncTheme);
    window.addEventListener('theme-changed', syncTheme);
    return () => {
      window.removeEventListener('storage', syncTheme);
      window.removeEventListener('theme-changed', syncTheme);
    };
  }, []);

  const toggleTheme = (e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
    }
    const nextDark = !isDark;
    setIsDark(nextDark);

    if (nextDark) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }

    try {
      playAudioEffect('chime');
    } catch {
      // silent fallback
    }

    window.dispatchEvent(new CustomEvent('theme-changed', { detail: { isDark: nextDark } }));
  };

  if (variant === 'switch') {
    return (
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={isDark}
        onClick={toggleTheme}
        className={`relative inline-flex h-7 w-13 items-center rounded-full p-0.5 transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-[#874FFF] cursor-pointer ${
          isDark ? 'bg-[#181236] border border-[#874FFF]/40' : 'bg-[#ECE6FF] border border-[#5427B4]/25'
        } ${className}`}
        title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      >
        <span
          className={`pointer-events-none flex h-6 w-6 transform items-center justify-center rounded-full bg-white dark:bg-[#0B091E] shadow-md transition duration-200 ease-in-out text-[#5427B4] dark:text-[#FDBA74] ${
            isDark ? 'translate-x-6' : 'translate-x-0'
          }`}
        >
          {isDark ? <Moon className="w-3.5 h-3.5 text-[#C4B5FD]" /> : <Sun className="w-3.5 h-3.5 text-[#D9480F]" />}
        </span>
      </button>
    );
  }

  if (variant === 'pill') {
    return (
      <button
        id={id}
        type="button"
        onClick={toggleTheme}
        className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl border text-xs font-semibold transition-all duration-200 cursor-pointer shadow-xs hover:-translate-y-0.5 active:scale-[0.97] ${
          isDark
            ? 'bg-[#181236] hover:bg-[#241054] text-[#FDBA74] border-[#874FFF]/35'
            : 'bg-white hover:bg-[#ECE6FF] text-[#35177A] border-[#5427B4]/20 hover:border-[#5427B4]/40'
        } ${className}`}
        title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      >
        {isDark ? (
          <>
            <Sun className="w-3.5 h-3.5 text-amber-400" />
            <span>Light Mode</span>
          </>
        ) : (
          <>
            <Moon className="w-3.5 h-3.5 text-slate-600" />
            <span>Dark Mode</span>
          </>
        )}
      </button>
    );
  }

  return (
    <button
      id={id}
      type="button"
      onClick={toggleTheme}
      className={`relative p-2 sm:p-2 rounded-xl border transition-all duration-200 flex items-center justify-center cursor-pointer shadow-xs hover:-translate-y-0.5 active:scale-[0.96] ${
        isDark
          ? 'bg-[#181236] hover:bg-[#241054] text-[#FDBA74] hover:text-amber-300 border-[#874FFF]/35 shadow-[#0B091E]/30'
          : 'bg-white hover:bg-[#ECE6FF] text-[#5427B4] hover:text-[#241054] border-[#5427B4]/20 hover:border-[#5427B4]/40 shadow-[#5427B4]/10'
      } ${className}`}
      title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
    >
      {isDark ? (
        <Sun className="w-4 h-4 text-amber-400 transition-transform duration-300 hover:rotate-45" />
      ) : (
        <Moon className="w-4 h-4 text-slate-600 transition-transform duration-300 hover:-rotate-12" />
      )}
      {showLabel && (
        <span className="ms-1.5 text-xs font-medium">
          {isDark ? 'Light' : 'Dark'}
        </span>
      )}
    </button>
  );
};
