import { useTheme } from "./ThemeProvider";
import type { ThemeChoice } from "./ThemeProvider";
import "./ThemeSwitch.css";

export default function ThemeSwitch() {
  const { choice, effective, setChoice } = useTheme();
  return (
    <label className="ls-theme-switch" title="Tema tampilan LembaraSmart">
      <span className="ls-theme-label" aria-hidden="true">
        {effective === "dark" ? <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20.2 15.4A8.7 8.7 0 0 1 8.6 3.8 8.7 8.7 0 1 0 20.2 15.4Z" /></svg> : <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" /></svg>}
      </span>
      <span className="sr-only">Tema tampilan</span>
      <select
        aria-label="Tema tampilan: otomatis, terang atau gelap"
        value={choice}
        onChange={(event) => setChoice(event.target.value as ThemeChoice)}
      >
        <option value="system">Otomatis</option>
        <option value="light">Terang</option>
        <option value="dark">Gelap</option>
      </select>
    </label>
  );
}
