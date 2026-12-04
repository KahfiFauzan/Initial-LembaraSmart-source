import { useTheme } from "./ThemeProvider";
import type { ThemeChoice } from "./ThemeProvider";
import "./ThemeSwitch.css";

export default function ThemeSwitch() {
  const { choice, effective, setChoice } = useTheme();
  return (
    <label className="ls-theme-switch" title="Tema tampilan LembaraSmart">
      <span className="ls-theme-label" aria-hidden="true">
        {effective === "dark" ? "☾" : "☼"}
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
