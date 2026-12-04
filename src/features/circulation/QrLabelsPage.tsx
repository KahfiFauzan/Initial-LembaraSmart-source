import { useEffect, useMemo, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { QRCodeSVG } from "qrcode.react";
import Code128Barcode from "./Code128Barcode";
import { api } from "../../shared/api";
import "./QrLabelsPage.css";

type CopyLabel = {
  id: number;
  book_id: number;
  copy_number: number;
  copy_code: string;
  title: string;
  author: string;
  isbn: string;
  rack_code: string | null;
  rack_name: string | null;
  rack_room: string | null;
  retired_at: number | null;
  condition_state: "good" | "lost" | "damaged";
  edition_isbn: string | null;
  report_open: number;
  borrowed: number;
};
type Format = "compact" | "medium";
const MAX_BATCH = 150;

function status(copy: CopyLabel) {
  return copy.retired_at
    ? copy.condition_state==="lost"?"Hilang (ditarik)":copy.condition_state==="damaged"?"Rusak (ditarik)":"Ditarik"
    : copy.report_open?"Laporan kondisi pending":copy.borrowed?"Sedang dipinjam":"Siap dipinjam";
}

export function PrintedLabel({ copy, includeLaserBarcode = false }: { copy: CopyLabel; includeLaserBarcode?: boolean }) {
  return (
    <div className={`ls-label-print-card${includeLaserBarcode ? " with-barcode" : ""}`}>
      <div className="ls-label-print-head">
        <span className="ls-label-brand">LEMBARA<strong>SMART</strong></span>
        <span>INVENTARIS BUKU</span>
      </div>
      <div className="ls-label-print-main">
        <QRCodeSVG value={copy.copy_code} level="M" marginSize={2} size={150} fgColor="#112D46" bgColor="#FFFFFF" />
        <div className="ls-label-print-info">
          <strong>{copy.title}</strong>
          <span>{copy.author}</span>
          <small>Eksemplar {String(copy.copy_number).padStart(2, "0")}</small>
          <small>Rak: {copy.rack_code || "Belum ditetapkan"}</small>
        </div>
      </div>
      {includeLaserBarcode && <div className="ls-label-print-barcode"><Code128Barcode value={copy.copy_code} /></div>}
      <div className="ls-label-print-code">{copy.copy_code}</div>
    </div>
  );
}

export default function QrLabelsPage() {
  const [copies, setCopies] = useState<CopyLabel[]>([]);
  const [bookId, setBookId] = useState("all");
  const [availability, setAvailability] = useState("active");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [layout, setLayout] = useState<Format>("compact");
  const [includeLaserBarcode, setIncludeLaserBarcode] = useState(false);
  const [printing, setPrinting] = useState<CopyLabel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [printRoot] = useState(() => {
    const el = document.createElement("div");
    el.id = "ls-qr-print-root";
    return el;
  });

  useEffect(() => {
    document.body.appendChild(printRoot);
    return () => {
      document.body.classList.remove("ls-qr-printing");
      printRoot.remove();
    };
  }, [printRoot]);

  useEffect(() => {
    const done = () => {
      document.body.classList.remove("ls-qr-printing");
      setPrinting([]);
    };
    window.addEventListener("afterprint", done);
    return () => window.removeEventListener("afterprint", done);
  }, []);

  useEffect(() => {
    let mounted = true;
    void (async () => {
      try {
        const result = await api<CopyLabel[]>("/api/book-copies?scope=all");
        if (!mounted) return;
        setCopies(result.data || []);
        setSelectedId((result.data || [])[0]?.id ?? null);
        setError("");
      } catch (cause) {
        if (mounted) setError(cause instanceof Error ? cause.message : "Tidak dapat memuat label QR.");
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, []);

  const books = useMemo(() => {
    const entries = new Map<number, string>();
    for (const copy of copies) entries.set(copy.book_id, copy.title);
    return [...entries].sort((a, b) => a[1].localeCompare(b[1], "id-ID"));
  }, [copies]);

  const filtered = useMemo(() => copies.filter(copy =>
    (bookId === "all" || String(copy.book_id) === bookId) &&
    (availability === "all" ||
      (availability === "active" && !copy.retired_at) ||
      (availability === "ready" && !copy.retired_at && !copy.borrowed && !copy.report_open) ||
      (availability === "borrowed" && !copy.retired_at && !!copy.borrowed) ||
      (availability === "reported" && !!copy.report_open) ||
      (availability === "retired" && !!copy.retired_at))
  ), [copies, bookId, availability]);
  const active = filtered.find(copy => copy.id === selectedId) ?? filtered[0] ?? null;

  function startPrint(items: CopyLabel[]) {
    if (!items.length || items.length > MAX_BATCH || items.some(copy=>!!copy.retired_at||!!copy.report_open)) return;
    // Render the print-only labels synchronously BEFORE the print dialog opens.
    // This avoids blank print previews caused by asynchronous state updates.
    flushSync(() => setPrinting(items));
    document.body.classList.add("ls-qr-printing");
    window.print();
  }

  const ready = copies.filter(copy => !copy.retired_at && !copy.borrowed && !copy.report_open).length;
  const borrowed = copies.filter(copy => !copy.retired_at && !!copy.borrowed).length;
  const printable = filtered.filter(copy => !copy.retired_at && !copy.report_open);

  return (
    <section className="ls-qr-page" aria-labelledby="ls-qr-title">
      <header className="ls-qr-intro">
        <div>
          <span className="ls-qr-eyebrow">INVENTARIS FISIK / 01</span>
          <h1 id="ls-qr-title">QR & Label Buku</h1>
          <p>Setiap eksemplar memiliki kode QR unik. Petugas memindainya saat penyerahan dan pengembalian buku. Persetujuan pengajuan tetap dilakukan melalui menu Sirkulasi.</p>
        </div>
        <div className="ls-qr-summary">
          <span><strong>{copies.length}</strong> label</span>
          <span><strong>{ready}</strong> tersedia</span>
          <span><strong>{borrowed}</strong> dipinjam</span>
        </div>
      </header>

      <div className="ls-qr-steps" aria-label="Cara kerja label QR">
        <div><span>01</span><strong>Tempel label</strong><small>Cetak, lalu pasang pada buku fisik</small></div>
        <div><span>02</span><strong>ACC pengajuan</strong><small>Setujui permintaan di Sirkulasi</small></div>
        <div><span>03</span><strong>Scan saat serah terima</strong><small>Validasi kode unik dan catat transaksi</small></div>
      </div>

      {error && <p className="ls-qr-alert" role="alert">{error}</p>}

      <div className="ls-qr-layout">
        <div className="ls-qr-panel">
          <header className="ls-qr-panel-title"><h2>Daftar eksemplar</h2><span>{filtered.length} ditampilkan</span></header>
          <div className="ls-qr-filters">
            <label>Judul buku
              <select value={bookId} onChange={event => { setBookId(event.target.value); setSelectedId(null); }}>
                <option value="all">Semua judul buku</option>
                {books.map(([id, title]) => <option key={id} value={id}>{title}</option>)}
              </select>
            </label>
            <label>Status
              <select value={availability} onChange={event => { setAvailability(event.target.value); setSelectedId(null); }}>
                <option value="active">Semua label aktif</option>
                <option value="ready">Tersedia</option>
                <option value="borrowed">Sedang dipinjam</option>
                <option value="reported">Dalam pemeriksaan</option>
                <option value="retired">Ditarik</option>
                <option value="all">Semua status</option>
              </select>
            </label>
          </div>
          <div className="ls-qr-copy-list">
            {loading ? <p className="ls-qr-placeholder">Memuat eksemplar...</p> :
              !filtered.length ? <p className="ls-qr-placeholder">Tidak ada eksemplar sesuai filter.</p> :
              filtered.map(copy => (
                <button type="button" key={copy.id} onClick={() => setSelectedId(copy.id)}
                  aria-pressed={active?.id === copy.id} className={"ls-qr-copy-row" + (active?.id === copy.id ? " selected" : "")}>
                  <span className="ls-qr-copy-info">
                    <strong>{copy.title}</strong>
                    <small>{copy.copy_code}</small>
                    <small>{copy.rack_code ? "Rak " + copy.rack_code : "Rak belum diatur"}</small>
                  </span>
                  <span className={copy.retired_at ? "ls-qr-status retired" : copy.report_open ? "ls-qr-status loaned" : copy.borrowed ? "ls-qr-status loaned" : "ls-qr-status ready"}>
                    {status(copy)}
                  </span>
                </button>
              ))}
          </div>
          <p className="ls-qr-footnote">Menampilkan maksimal 1.000 eksemplar. Kode QR tetap sama walaupun buku dipindahkan ke rak lain.</p>
        </div>

        <div className="ls-qr-panel ls-qr-preview">
          <header className="ls-qr-panel-title"><h2>Pratinjau label</h2><span>Siap dicetak</span></header>
          {active ? <>
            <div className="ls-qr-preview-paper">
              <div className="ls-qr-preview-head"><span>LEMBARA<strong>SMART</strong></span><small>QR BUKU FISIK</small></div>
              <QRCodeSVG value={active.copy_code} level="Q" marginSize={3} size={234} bgColor="#FFFFFF" fgColor="#112D46"/>
              <strong className="ls-qr-preview-code">{active.copy_code}</strong>
              {includeLaserBarcode && <div className="ls-qr-preview-linear"><Code128Barcode value={active.copy_code}/></div>}
              <p className="ls-qr-preview-book">{active.title}</p>
              <p className="ls-qr-preview-author">{active.author}</p>
              <div className="ls-qr-preview-meta"><span>Eksemplar {active.copy_number}</span><span>{active.rack_code ? "Rak " + active.rack_code : "Rak belum diatur"}</span></div>
            </div>
            <p className="ls-qr-note">
              {active.retired_at
                ? "Label ini sudah TIDAK AKTIF karena buku ditarik. Jangan cetak atau gunakan kembali. Jika ada pengganti, gunakan kode LSB baru."
                : active.report_open
                  ? "Eksemplar sedang dalam pemeriksaan hilang/rusak. Label diblokir sementara sampai keputusan dibuat."
                  : "QR ini adalah identitas buku fisik (LSB-...), untuk scan saat penyerahan dan pengembalian. Bukan untuk ACC anggota."}
            </p>
          </> : <p className="ls-qr-placeholder">Pilih eksemplar untuk melihat QR ukuran besar.</p>}
          <div className="ls-qr-print-actions">
            <label>Ukuran kertas label
              <select value={layout} onChange={event => setLayout(event.target.value as Format)}>
                <option value="compact">Kecil (62 × 46 mm)</option>
                <option value="medium">Sedang (92 × 64 mm)</option>
              </select>
            </label>
            <label className="ls-qr-label-extra-option">
              <input type="checkbox" checked={includeLaserBarcode}
                onChange={event => setIncludeLaserBarcode(event.target.checked)} />
              Tambahkan barcode garis (opsional, hanya untuk scanner laser 1D)
            </label>
            <button className="ls-qr-print-primary" type="button" disabled={!active||!!active.retired_at||!!active.report_open}
              onClick={() => active && startPrint([active])}>Cetak label ini</button>
            <button className="ls-qr-print-secondary" type="button" disabled={!printable.length || printable.length > MAX_BATCH}
              onClick={() => startPrint(printable)}>Cetak {printable.length} label aktif (A4)</button>
            {filtered.length > MAX_BATCH && <small>Untuk cetak massal, batasi pilihan hingga {MAX_BATCH} label per proses.</small>}
          </div>
        </div>
      </div>

      {createPortal(
        <div className={"ls-label-print-grid format-" + layout} aria-hidden="true">
          {printing.map(copy => <PrintedLabel key={copy.id} copy={copy} includeLaserBarcode={includeLaserBarcode}/>)}
        </div>,
        printRoot
      )}
    </section>
  );
}
