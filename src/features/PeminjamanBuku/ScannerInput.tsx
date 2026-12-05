import { useRef } from "react";
import { validScanCode } from "./QrCamera";

type ScanKind = "loan" | "copy" | "member";
type Props = {
  id: string;
  label: string;
  kind: ScanKind;
  placeholder: string;
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  onEnter?: (value: string) => void;
};

/**
 * USB and Bluetooth HID scanners behave like keyboards. Put the input in focus
 * and configure the scanner's suffix to Enter. Scanning NEVER approves/returns
 * a book by itself; the parent chooses whether to look up or just store a code.
 */
export default function ScannerInput({
  id, label, kind, placeholder, value, disabled, onChange, onEnter,
}: Props) {
  const ref = useRef<HTMLInputElement>(null);
  return <div className="circulation-scanner-input">
    <label htmlFor={id}>{label}</label>
    <input ref={ref} id={id} type="text" autoComplete="off"
      spellCheck={false} autoCapitalize="characters" inputMode="text"
      value={value} disabled={disabled} placeholder={placeholder}
      onChange={event => onChange(event.target.value.trim().toUpperCase())}
      onKeyDown={event => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        const code = event.currentTarget.value.trim().toUpperCase();
        if (!disabled && validScanCode(code, kind)) onEnter?.(code);
      }}
    />
    <button type="button" className="circulation-scanner-focus" disabled={disabled}
      onClick={() => {
        ref.current?.focus();
        ref.current?.select();
      }}> <span aria-hidden="true">⌁</span> Aktifkan input scanner USB / Bluetooth
    </button>
    <small className="circulation-scanner-tip">
      Hubungkan scanner seperti keyboard, fokuskan kolom, lalu scan.
      {kind === "member" ? " Kode kartu anggota LSU-." : kind === "loan" ? " Kode pengajuan LSL-." : " Kode buku LSB-."}
      {" "}Atur scanner agar mengirim Enter setelah kode; bisa juga diketik manual.
    </small>
  </div>;
}
