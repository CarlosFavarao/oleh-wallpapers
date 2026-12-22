import { createContext, type ReactNode, useContext, useEffect, useLayoutEffect } from "react";
import { applyTheme } from "./apply-theme";
import type { Theme } from "./theme";
import "./scale.css";

const ThemeContext = createContext<Theme | undefined>(undefined);

export function ThemeProvider({ theme, children }: { theme: Theme; children: ReactNode }) {
  useLayoutEffect(() => {
    applyTheme(document.documentElement, theme);
  }, [theme]);

  useEffect(() => {
    theme.loadFonts().catch(() => undefined);
  }, [theme]);

  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error("useTheme must be used inside a ThemeProvider");
  return theme;
}
