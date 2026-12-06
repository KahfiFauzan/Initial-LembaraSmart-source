import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { ReactNode } from "react";
import "./theme.css";

export type ThemeChoice = "system" | "light" | "dark";
type EffectiveTheme = "light" | "dark";
type ThemeContextValue = {
  choice: ThemeChoice;
  effective: EffectiveTheme;
  setChoice: (choice: ThemeChoice) => void;
};
const STORAGE_KEY = "lembarasmart-theme";
const ThemeContext = createContext<ThemeContextValue | null>(null);

function getSavedChoice(): ThemeChoice {
  if (typeof window === "undefined") return "system";
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return saved === "light" || saved === "dark" ? saved : "system";
  } catch {
    return "system";
  }
}

function systemIsDark(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [choice, setChoice] = useState<ThemeChoice>(getSavedChoice);
  const [systemDark, setSystemDark] = useState(systemIsDark);
  const effective: EffectiveTheme =
    choice === "system" ? (systemDark ? "dark" : "light") : choice;

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const update = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    setSystemDark(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = effective;
    document.documentElement.dataset.themeChoice = choice;
    document.documentElement.style.colorScheme = effective;
    const tag = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    tag?.setAttribute("content", effective === "dark" ? "#111B29" : "#F5F8FC");
    try {
      if (choice === "system") window.localStorage.removeItem(STORAGE_KEY);
      else window.localStorage.setItem(STORAGE_KEY, choice);
    } catch { /* Private browsing can restrict storage */ }
  }, [choice, effective]);

  const value = useMemo(
    () => ({ choice, effective, setChoice }),
    [choice, effective],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error("useTheme must be used inside ThemeProvider");
  return theme;
}
