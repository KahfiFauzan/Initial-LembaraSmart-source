import { useEffect, useId, useRef, useState } from "react";
import "./QrCamera.css";

export type ScanKind = "loan" | "copy" | "member";
type Props = { onScan: (code: string) => void; kind?: ScanKind };
type CameraOption = { id: string; label: string };

export function validScanCode(value: string, kind: ScanKind): boolean {
  const code = value.trim().toUpperCase();
  return kind === "loan"
    ? /^LSL-\d{1,12}$/.test(code)
    : kind === "member"
      ? /^LSU-\d{1,12}$/.test(code)
      : /^LSB-\d{6}-\d{4,5}$/.test(code);
}

export function wrongScanCodeMessage(value: string, kind: ScanKind): string {
  const code = value.trim().toUpperCase();
  if (kind === "member" && (validScanCode(code, "loan") || validScanCode(code, "copy"))) {
    return "Ini bukan QR kartu anggota. Minta peminjam membuka QR akun dengan awalan LSU-...";
  }
  if (kind !== "member" && validScanCode(code, "member")) {
    return "Ini QR KARTU ANGGOTA (LSU-...), bukan QR buku atau QR pengajuan lama.";
  }
  if (kind === "copy" && validScanCode(code, "loan")) {
    return "Ini QR PENGAJUAN anggota (LSL-...), bukan QR BUKU. Untuk serah terima / pengembalian, scan QR LSB-... dari menu QR & Label Buku.";
  }
  if (kind === "loan" && validScanCode(code, "copy")) {
    return "Ini QR BUKU fisik (LSB-...), bukan QR PENGAJUAN. Untuk ACC di langkah 01, scan QR LSL-... dari menu Pinjaman Saya.";
  }
  return kind === "member"
    ? "Gunakan satu QR KARTU ANGGOTA (LSU-...) dari akun peminjam, bukan QR pengajuan atau QR buku."
    : kind === "loan"
      ? "Kode tidak sesuai. Untuk pengajuan lama gunakan QR LSL-..."
      : "Kode tidak sesuai. Untuk label buku fisik gunakan QR LSB-...";
}

export function cameraErrorMessage(cause: unknown): string {
  const error = cause instanceof Error ? cause : new Error(String(cause));
  const detail = `${error.name} ${error.message}`.toLowerCase();
  if (/notallowed|permission|denied|permission denied|securityerror/.test(detail)) {
    return "Akses kamera ditolak. Klik ikon kamera atau pengaturan situs di Chrome, pilih Izinkan, lalu coba lagi. Periksa juga Settings > Privacy > Camera di Windows.";
  }
  if (/notfound|devicesnotfound|no cameras|not found|no camera|requested device not found/.test(detail)) {
    return "Kamera tidak ditemukan di perangkat ini. Hubungkan webcam, pakai kamera HP melalui HTTPS, atau gunakan scanner USB/Bluetooth.";
  }
  if (/notreadable|trackstart|could not start video|failed to start|device in use|aborterror/.test(detail)) {
    return "Kamera sedang digunakan aplikasi lain atau gagal dibuka. Tutup aplikasi kamera/Zoom/Meet dan tab pemindai lain, lalu coba lagi.";
  }
  if (/overconstrained|constraint/.test(detail)) {
    return "Kamera yang dipilih tidak mendukung pengaturan ini. Pilih kamera lain.";
  }
  if (/secure context|insecure|https|media devices api|mediadevices/.test(detail)) {
    return "Kamera browser hanya tersedia melalui HTTPS atau localhost. Untuk HP, gunakan alamat ngrok HTTPS atau Cloudflare, bukan IP lokal HTTP.";
  }
  return `Gagal membuka kamera: ${error.message.slice(0, 180)}. Pastikan browser memiliki izin dan webcam tidak digunakan aplikasi lain.`;
}

function cameraSupported(): boolean {
  return typeof window !== "undefined" &&
    window.isSecureContext &&
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia);
}

export default function QrCamera({ onScan, kind = "copy" }: Props) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const cameraElementId = "ls-camera-" + id;
  const fileElementId = "ls-image-scan-" + id;
  const fileInput = useRef<HTMLInputElement>(null);
  const callback = useRef(onScan);
  callback.current = onScan;

  const [enabled, setEnabled] = useState(false);
  const [cameraId, setCameraId] = useState("");
  const [cameras, setCameras] = useState<CameraOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [fileLoading, setFileLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const stopOtherCamera = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== cameraElementId) setEnabled(false);
    };
    window.addEventListener("ls-open-qr-camera", stopOtherCamera);
    return () => window.removeEventListener("ls-open-qr-camera", stopOtherCamera);
  }, [cameraElementId]);

  useEffect(() => {
    if (!enabled || !cameraId) return;

    let disposed = false;
    let started = false;
    let scanner: import("html5-qrcode").Html5Qrcode | null = null;
    let recognized = false;
    let reportedWrong = false;
    let closed = false;

    const finish = async () => {
      if (!scanner || closed || !started) return;
      closed = true;
      try { await scanner.stop(); } catch { /* Already stopped. */ }
      try { await scanner.clear(); } catch { /* Element was unmounted. */ }
    };

    void (async () => {
      try {
        const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import("html5-qrcode");
        if (disposed) return;
        scanner = new Html5Qrcode(cameraElementId, {
          verbose: false,
          formatsToSupport: [
            Html5QrcodeSupportedFormats.QR_CODE,
            Html5QrcodeSupportedFormats.CODE_128,
          ],
        });
        await scanner.start(cameraId, {
          fps: 10,
          qrbox: (width, height) => {
            const side = Math.max(130, Math.min(240, Math.floor(Math.min(width, height) * 0.7)));
            return { width: side, height: side };
          },
        }, (raw) => {
          const code = raw.trim().toUpperCase();
          if (disposed || recognized) return;
          if (validScanCode(code, kind)) {
            recognized = true;
            setError("");
            callback.current(code);
            setEnabled(false);
          } else if (!reportedWrong && (
            validScanCode(code, kind === "loan" ? "copy" : "loan") ||
            validScanCode(code, "member")
          )) {
            reportedWrong = true;
            setError(wrongScanCodeMessage(code, kind));
          }
        }, () => { /* Unrecognized frame is normal. */ });
        started = true;
        if (disposed) await finish();
      } catch (cause) {
        if (!disposed) {
          setError(cameraErrorMessage(cause));
          setEnabled(false);
        }
      }
    })();

    return () => { disposed = true; void finish(); };
  }, [enabled, cameraId, cameraElementId, kind]);

  async function openCamera() {
    if (enabled) { setEnabled(false); return; }
    setError("");
    if (!cameraSupported()) {
      setError("Browser tidak dapat membuka kamera. Gunakan HTTPS atau localhost, beri izin kamera, dan pastikan ada webcam/kamera perangkat.");
      return;
    }
    setLoading(true);
    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const devices = await Html5Qrcode.getCameras();
      if (!devices.length) throw new Error("No cameras found");
      setCameras(devices);
      const back = devices.find(device => /back|rear|environment|belakang/i.test(device.label));
      const chosen = devices.find(device => device.id === cameraId) || back || devices[0];
      setCameraId(chosen.id);
      // Each QrCamera instance closes the other scan panels before opening.
      window.dispatchEvent(new CustomEvent("ls-open-qr-camera", { detail: cameraElementId }));
      setEnabled(true);
    } catch (cause) {
      setError(cameraErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  }

  async function scanImage(file: File) {
    setEnabled(false);
    setError("");
    setFileLoading(true);
    let scanner: import("html5-qrcode").Html5Qrcode | null = null;
    try {
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import("html5-qrcode");
      scanner = new Html5Qrcode(fileElementId, {
        verbose: false,
        formatsToSupport: [
          Html5QrcodeSupportedFormats.QR_CODE,
          Html5QrcodeSupportedFormats.CODE_128,
        ],
      });
      const raw = await scanner.scanFile(file, true);
      const code = raw.trim().toUpperCase();
      if (!validScanCode(code, kind)) {
        setError(wrongScanCodeMessage(code, kind));
        return;
      }
      callback.current(code);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      setError("Kode tidak terbaca dari gambar. Pastikan foto tajam, seluruh QR/barcode terlihat, dan tidak terpotong. " + message.slice(0, 100));
    } finally {
      try { await scanner?.clear(); } catch { /* Scanner cleared. */ }
      if (fileInput.current) fileInput.current.value = "";
      setFileLoading(false);
    }
  }

  return <div className="qr-scanner">
    <div id={cameraElementId} className={enabled ? "qr-video active" : "qr-video"} aria-label="Pratinjau kamera QR" />
    {cameras.length > 1 && (
      <label className="qr-device-label">Pilih kamera
        <select value={cameraId} disabled={enabled || loading} onChange={event => setCameraId(event.target.value)}>
          {cameras.map(camera => <option value={camera.id} key={camera.id}>{camera.label || "Kamera " + camera.id.slice(0, 6)}</option>)}
        </select>
      </label>
    )}
    <div className="qr-scanner-actions">
      <button type="button" className="button button-ghost" disabled={loading || fileLoading}
        aria-pressed={enabled} onClick={() => void openCamera()}>
        {loading ? "Memeriksa kamera..." : enabled ? "Tutup kamera" : "Buka kamera / scan QR"}
      </button>
      <button type="button" className="button button-ghost" disabled={fileLoading || loading}
        onClick={() => fileInput.current?.click()}>
        {fileLoading ? "Membaca gambar..." : "Scan dari foto"}
      </button>
    </div>
    <input ref={fileInput} className="qr-file-input" type="file" accept="image/*"
      aria-label="Pilih foto kode QR atau barcode" onChange={event => {
        const file = event.currentTarget.files?.[0];
        if (file) void scanImage(file);
      }}/>
    <div id={fileElementId} className="qr-file-reader" aria-hidden="true" />
    {error && <p className="qr-error" role="alert">{error}</p>}
    <p className="qr-instruction">
      {kind === "member"
        ? "Scan QR Kartu Anggota dari akun peminjam (LSU-...). Tidak perlu scan QR buku."
        : kind === "loan"
          ? "Scan QR pengajuan lama (LSL-...)."
          : "Scan label buku fisik (LSB-...)."}
      {" "}Di komputer tanpa webcam, gunakan scanner USB/Bluetooth atau foto. Kamera HP memerlukan HTTPS.
    </p>
  </div>;
}
