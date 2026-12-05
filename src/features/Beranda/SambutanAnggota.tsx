import { useEffect, useRef } from "react";
import type { User } from "../../shared/types";
import ArrowIcon from "../../components/ui/ArrowIcon";
import "./SambutanAnggota.css";

type Props = {
  member: User;
  onExplore: () => void;
  onFavorites: () => void;
  onClose: () => void;
};

/** Shown once in the current app session after a brand-new registration. */
export default function SambutanAnggota({ member, onExplore, onFavorites, onClose }: Props) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
    if (typeof window !== "undefined") {
      const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
      headingRef.current?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
    }
  }, []);

  const firstName = member.display_name.trim().split(/\s+/)[0] || "Pembaca";
  return (
    <section className="ls-welcome" aria-labelledby="welcome-heading" id="ls-welcome">
      <div className="ls-welcome-topline">
        <span className="ls-welcome-brand"><span className="ls-welcome-dot" /> LEMBARASMART / SELAMAT DATANG</span>
        <button type="button" className="ls-welcome-close" onClick={onClose} aria-label="Tutup pesan selamat datang" title="Tutup pesan">
          <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
      </div>
      <div className="ls-welcome-layout">
        <div className="ls-welcome-intro">
          <span className="ls-welcome-hello">Halo, {firstName}! Akunmu sudah aktif.</span>
          <h2 id="welcome-heading" tabIndex={-1} ref={headingRef}>Selamat bergabung <em>di LembaraSmart.</em></h2>
          <p>Senang kamu menjadi bagian dari perpustakaan kami. Jelajahi koleksi buku dan temukan bacaan yang sesuai dengan minatmu—mulai dari cerita fiksi sampai pengetahuan baru.</p>
          <p>Yuk, tumbuhkan kebiasaan membaca. Satu buku yang kamu mulai hari ini bisa membuka banyak hal baru.</p>
          <div className="ls-welcome-actions">
            <button type="button" className="ls-welcome-primary" onClick={onExplore}>Jelajahi koleksi <ArrowIcon direction="right" size={18} /></button>
            <button type="button" className="ls-welcome-secondary" onClick={onFavorites}>Lihat rak favorit <ArrowIcon direction="right" size={16} /></button>
          </div>
        </div>
        <div className="ls-welcome-visual" aria-hidden="true">
          <span className="ls-welcome-visual-label">TEMUKAN / BACA / PINJAM</span>
          <div className="ls-welcome-book-stack">
            <div className="ls-welcome-book ls-welcome-book--back"><span>LEMBARASMART</span><strong>Bab pertama</strong><i /></div>
            <div className="ls-welcome-book ls-welcome-book--front"><span>RUANG BACA</span><strong>Cerita baru dimulai.</strong><i /></div>
          </div>
          <span className="ls-welcome-visual-number">01 — 03</span>
        </div>
      </div>
      <div className="ls-welcome-guide" aria-label="Cara memulai di LembaraSmart">
        <div className="ls-welcome-guide-item"><span>01</span><div><strong>Jelajahi buku</strong><p>Temukan bacaan berdasarkan kategori dan penulis.</p></div></div>
        <div className="ls-welcome-guide-item"><span>02</span><div><strong>Simpan favorit</strong><p>Tandai buku menarik untuk dibaca nanti.</p></div></div>
        <div className="ls-welcome-guide-item"><span>03</span><div><strong>Ajukan peminjaman</strong><p>Pilih buku, ajukan permintaan, dan pantau statusnya.</p></div></div>
      </div>
    </section>
  );
}
