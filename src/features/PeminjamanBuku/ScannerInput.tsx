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
  return <div className="circulation-scanner-input">
    <label htmlFor={id}>{label}</label>
    <input id={id} type="text" autoComplete="off"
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
  </div>;
}
