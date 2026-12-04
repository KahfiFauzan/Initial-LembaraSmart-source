import type { MouseEvent } from "react";
import "./GoogleAuthButton.css";

type Props = {
  busy?: boolean;
  onClick: () => Promise<void>;
  label?: string;
  compact?: boolean;
};

export default function GoogleAuthButton({
  busy = false,
  onClick,
  label = "Lanjutkan dengan Google",
  compact = false,
}: Props) {
  function click(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    if (!busy) void onClick();
  }
  return (
    <button
      type="button"
      className={compact ? "google-auth-button compact" : "google-auth-button"}
      onClick={click}
      disabled={busy}
      aria-label={label}
    >
      <span className="google-auth-mark" aria-hidden="true">G</span>
      <span>{busy ? "Menghubungkan..." : label}</span>
    </button>
  );
}
