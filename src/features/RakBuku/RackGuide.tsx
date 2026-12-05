/** Local-first explanation: example cards are illustrated scenarios, not live DB rows. */
export default function RackGuide({onCatalog,onDigital,onAddBook,isOwner}:{onCatalog:()=>void;onDigital:()=>void;onAddBook:()=>void;isOwner:boolean}) {
  return <section className="rack-guide" aria-label="Panduan memahami rak fisik dan rak digital">
    <div className="rack-guide-intro">
      <div><span className="rack-guide-label">PANDUAN RAK / MULAI DARI SINI</span>
        <h3>Dua rak, dua fungsi.</h3>
        <p>Rak Fisik melacak di mana <strong>buku asli</strong> disimpan.
          Rak Digital hanya menyimpan judul favorit seseorang di akunnya, bukan file PDF atau e-book.</p>
      </div>
      <div className="rack-guide-links">
        <button type="button" onClick={onAddBook}>{isOwner?"Tambah Buku · Kelola Koleksi":"Ajukan Buku · Dashboard Admin"}</button>
        <button type="button" onClick={onCatalog}>Lihat Katalog (daftar judul)</button>
        <button type="button" onClick={onDigital}>Rak Digital Saya (favorit)</button>
      </div>
    </div>
    <details className="rack-guide-details">
      <summary><span>Contoh lokasi dan alur kerja 5 langkah</span><span className="rack-guide-expand">Lihat panduan</span></summary>
      <div className="rack-guide-types">
      <article>
        <span className="rack-guide-label">01 / PETUGAS</span>
        <h4>Rak Fisik</h4>
        <div className="rack-guide-example">
          <span>CONTOH LOKASI DUMMY</span>
          <strong>A-02 · Pengembangan Diri</strong>
          <small>Ruang Baca 1 • Eksemplar LSB-000001-0001</small>
          <small>Buku: Atomic Habits</small>
        </div>
        <p>Petugas dapat menemukan, memindahkan, dan mengembalikan eksemplar ke raknya.</p>
      </article>
      <article>
        <span className="rack-guide-label">02 / PERSONAL</span>
        <h4>Rak Digital Saya</h4>
        <div className="rack-guide-example">
          <span>CONTOH FAVORIT DUMMY</span>
          <strong>Atomic Habits</strong>
          <small>Disimpan oleh anggota untuk dipinjam nanti</small>
          <small>Belum berarti sedang dipinjam</small>
        </div>
        <p>Setiap akun punya favoritnya sendiri. Menyimpan buku tidak mengurangi stok fisik.</p>
      </article>
    </div>
    <div className="rack-guide-roadmap" aria-label="Alur pengelolaan buku">
      {[
        ["01","Tambah buku","Owner menyimpan atau menyetujui judul baru"],
        ["02","Tempatkan","Petugas memilih Rak Fisik"],
        ["03","Tampil di katalog","Anggota memilih dan mengajukan pinjaman"],
        ["04","Serahkan","Admin memindai kartu dan kode buku"],
        ["05","Kembalikan","Kondisi dicatat; rak dan stok diperbarui"],
      ].map(([number,title,detail])=><div key={number}>
        <span>{number}</span><strong>{title}</strong><small>{detail}</small>
      </div>)}
    </div>
      <p className="rack-guide-warning">Semua kotak contoh di atas adalah <strong>ilustrasi</strong>.
        Jika rak masih kosong, Owner di localhost bisa mengisi enam rak contoh melalui tombol di bawah. Di website online, tambahkan rak fisik sebenarnya secara manual.</p>
    </details>
  </section>;
}
