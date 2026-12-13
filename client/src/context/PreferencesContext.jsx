import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

/*
 * UI preferences that persist in localStorage:
 *   theme   'light' | 'dark' | 'system'  (system follows the OS setting live)
 *   density 'comfortable' | 'compact'    (row height in data tables)
 * public/theme-init.js applies the theme before React loads, so there is no
 * flash of the wrong theme on refresh.
 */
const PreferencesContext = createContext(null);

const read = (key, fallback) => {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
};
const write = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable (private mode): keep the in-memory value */
  }
};

const systemPrefersDark = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-color-scheme: dark)')?.matches);

export function PreferencesProvider({ children }) {
  const [theme, setThemeState] = useState(() => read('ht-theme', 'system'));
  const [density, setDensityState] = useState(() => read('ht-density', 'comfortable'));
  const [systemDark, setSystemDark] = useState(systemPrefersDark);

  // Follow OS changes while in "system" mode.
  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!media) return undefined;
    const onChange = (e) => setSystemDark(e.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  const resolvedTheme = theme === 'system' ? (systemDark ? 'dark' : 'light') : theme;

  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
  }, [resolvedTheme]);

  const setTheme = useCallback((value) => {
    setThemeState(value);
    write('ht-theme', value);
  }, []);

  const setDensity = useCallback((value) => {
    setDensityState(value);
    write('ht-density', value);
  }, []);

  const toggleTheme = useCallback(() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark'), [resolvedTheme, setTheme]);

  const value = useMemo(
    () => ({ theme, resolvedTheme, setTheme, toggleTheme, density, setDensity }),
    [theme, resolvedTheme, setTheme, toggleTheme, density, setDensity],
  );
  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences() {
  const context = useContext(PreferencesContext);
  if (!context) throw new Error('usePreferences must be used inside <PreferencesProvider>');
  return context;
}
