
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Palette, ThemeName, palettes } from './theme';

const STORAGE_KEY = '@lira-tracker/tema';

interface ThemeContextValue {
  /** 'light' (Claro) ou 'dark' (Black) */
  themeName: ThemeName;
  colors: Palette;
  setThemeName: (name: ThemeName) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  themeName: 'light',
  colors: palettes.light,
  setThemeName: () => {},
});

/**
 * Tema do aplicativo.
 * - PADRÃO sempre o claro na primeira abertura, mesmo se o iPhone estiver
 *   em modo escuro (não seguimos o tema do sistema).
 * - Em Ajustes > Preferências > Tema o cliente escolhe Claro ou Black;
 *   a troca é imediata, sem reiniciar, e a escolha fica salva no aparelho
 *   (AsyncStorage) para as próximas aberturas.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [themeName, setThemeNameState] = useState<ThemeName>('light');

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => {
        if (!cancelled && (saved === 'light' || saved === 'dark')) setThemeNameState(saved);
      })
      .catch(() => { /* sem leitura: fica o padrão claro */ });
    return () => { cancelled = true; };
  }, []);

  const setThemeName = useCallback((name: ThemeName) => {
    setThemeNameState(name);
    AsyncStorage.setItem(STORAGE_KEY, name).catch(() => { /* troca vale nesta sessão */ });
  }, []);

  const value = useMemo<ThemeContextValue>(() => ({
    themeName,
    colors: palettes[themeName],
    setThemeName,
  }), [themeName, setThemeName]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
