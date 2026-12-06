import { useCallback, useEffect, useState } from "react";
import { Button } from "../../components/ui/button";
import type { User } from "../../shared/types";
import { api, jsonRequest } from "../../shared/api";
import QrCamera from "./QrCamera";
import ScannerInput from "./ScannerInput";
import { memberQrValue, parseMemberQr } from "./memberQr";
import type { CopyOption, Loan, LossCase, DamageCase, MemberLookup } from "./memberTypes";
import { idr, localDate, statusLabel } from "./memberTypes";
import ReturnConditionDesk, {type ReturnResult} from "./ReturnConditionDesk";
import ReturnPaymentPreview from "./ReturnPaymentPreview";

type Workflow = "pinjam" | "kembali" | "hilang" | "rusak";
type Props = {
  user: User;
  focusLoanId?: number | null;
  onRefresh: () => Promise<void>;
  onOpenFines: () => void;
};

export default function StaffMemberFlow({ user, focusLoanId, onRefresh, onOpenFines }: Props) {
  const [step, setStep] = useState<Workflow>("pinjam");
  const [memberCode, setMemberCode] = useState("");
  const [lookup, setLookup] = useState<MemberLookup | null>(null);
  const [selectedLoanId, setSelectedLoanId] = useState<number | null>(null);
  const [availableCopies, setAvailableCopies] = useState<CopyOption[]>([]);
  const [copyCode, setCopyCode] = useState("");
  const [recent, setRecent] = useState<Loan[]>([]);
  const [losses, setLosses] = useState<LossCase[]>([]);
  const [damages, setDamages] = useState<DamageCase[]>([]);
  const [damageNotes, setDamageNotes] = useState("");
  const [returnReceipt,setReturnReceipt] = useState<ReturnResult|null>(null);
  const [lossNotes, setLossNotes] = useState("");
  const [replacementIsbn, setReplacementIsbn] = useState("");
  const [replacementStore, setReplacementStore] = useState("");
  const [replacementReceipt, setReplacementReceipt] = useState("");
  const [verifiedOriginal, setVerifiedOriginal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [recentlyIssued, setRecentlyIssued] = useState<{copy_code:string;due_at:number;title:string}|null>(null);

  const loadOverview = useCallback(async () => {
    const [loans, cases, damageCases] = await Promise.all([
      api<Loan[]>("/api/loans?scope=all"),
      api<LossCase[]>("/api/loss-cases?scope=all"),
      api<DamageCase[]>("/api/damage-cases?scope=all"),
    ]);
    setRecent(loans.data ?? []);
    setLosses(cases.data ?? []);
    setDamages(damageCases.data ?? []);
  }, []);
  useEffect(() => { void loadOverview().catch(() => setError("Tidak dapat memuat daftar sirkulasi.")); }, [loadOverview]);

  const loadMember = useCallback(async (memberId:number) => {
    const response = await api<Loan[]>("/api/members/" + memberId + "/circulation");
    const details = response as typeof response & {member:MemberLookup["member"]};
    if (!details.member) throw new Error("Kartu anggota tidak ditemukan.");
    const data = response.data ?? [];
    setLookup({member:details.member,loans:data});
    setMemberCode(memberQrValue(memberId));
    setSelectedLoanId((prev) => data.some(loan => loan.id === prev) ? prev :
      (data.find(loan => loan.status === "pending")?.id ??
       data.find(loan => loan.status === "active")?.id ?? null));
    return data;
  }, []);

  async function scanMember(raw:string) {
    const memberId = parseMemberQr(raw);
    if (memberId === null) { setError("Kode tidak valid. Scan QR Kartu Anggota berawalan LSU-."); return; }
    if(busy)return;
    setBusy(true);setError("");setMessage("");setRecentlyIssued(null);setReturnReceipt(null);
    setLookup(null);setSelectedLoanId(null);setAvailableCopies([]);setCopyCode("");setDamageNotes("");setLossNotes("");setReplacementIsbn("");setReplacementStore("");setReplacementReceipt("");setVerifiedOriginal(false);
    try { const data=await loadMember(memberId);setStep(data.some(loan=>loan.status==="pending")?"pinjam":"kembali"); }
    catch (cause) {setError(cause instanceof Error?cause.message:"Tidak dapat membaca kartu anggota.");}
    finally {setBusy(false);}
  }

  useEffect(() => {
    if (!focusLoanId) return;
    let live=true;
    void (async () => {
      try {
        const r=await api<Loan>("/api/loans/" + focusLoanId);
        if(!live||!r.data)return;
        await loadMember(r.data.user_id);
        if(live) setSelectedLoanId(r.data.id);
      } catch { /* Loan notification may refer to already processed history. */ }
    })();
    return () => {live=false;};
  }, [focusLoanId,loadMember]);

  const selected = lookup?.loans.find(loan=>loan.id===selectedLoanId) ?? null;
  useEffect(() => {
    if (!selected || selected.status !== "pending") {
      setAvailableCopies([]);setCopyCode("");return;
    }
    let live=true;
    setAvailableCopies([]);setCopyCode("");
    void api<CopyOption[]>("/api/loans/" + selected.id + "/issue-copies")
      .then(result => {
        if(!live)return;
        const choices=result.data ?? [];
        setAvailableCopies(choices);
        setCopyCode(choices[0]?.copy_code??"");
      }).catch(cause=>{if(live){setAvailableCopies([]);setCopyCode("");
        setError(cause instanceof Error?cause.message:"Gagal memuat kode buku.");}});
    return () => {live=false;};
  }, [selected?.id,selected?.status]);

  const refresh = async () => {
    if (lookup) await loadMember(lookup.member.id);
    await loadOverview();
    await onRefresh();
    window.dispatchEvent(new Event("ls-notifications-updated"));
  };
  async function task(endpoint:string,body:object,done?:()=>void) {
    if(busy)return;
    setBusy(true);setMessage("");setError("");
    try {
      const result=await api(endpoint,jsonRequest("POST",body));
      setMessage(result.message??"Berhasil diproses.");
      done?.();
      await refresh();
    } catch(cause) {
      setError(cause instanceof Error?cause.message:"Aksi gagal diproses.");
    } finally {setBusy(false);}
  }

  async function issue() {
    if(busy||!lookup||!selected||selected.status!=="pending"||!copyCode||!availableCopies.some(copy=>copy.copy_code===copyCode))return;
    setBusy(true);setError("");setMessage("");
    try {
      const result=await api("/api/loans/" + selected.id + "/issue-by-member",
        jsonRequest("POST",{member_id:lookup.member.id,copy_code:copyCode}));
      const issued = result as typeof result & {copy_code:string;due_at:number};
      setRecentlyIssued({title:selected.title,copy_code:issued.copy_code,due_at:issued.due_at});
      setMessage("Peminjaman berhasil. Sistem sudah mencatat kode eksemplar " + issued.copy_code + ".");
      await refresh();
    } catch(cause) {
      setError(cause instanceof Error?cause.message:"Gagal mencatat peminjaman.");
    } finally {setBusy(false);}
  }

  const pending=lookup?.loans.filter(loan=>loan.status==="pending")??[];
  const active=lookup?.loans.filter(loan=>loan.status==="active")??[];
  const reported=losses.filter(item=>item.status==="reported" && item.user_id===lookup?.member.id);
  const history=losses.filter(item=>item.status==="replaced" && item.user_id===lookup?.member.id);
  const memberDamages=damages.filter(item=>item.user_id===lookup?.member.id);

  return <section className="ls-flow">
    <header className="ls-flow-header">
      <div>
        <span className="ls-flow-kicker">LAYANAN PEMINJAMAN / ADMIN</span>
        <h2>Proses pengajuan dan pengembalian</h2>
        <p>Satu QR dari akun peminjam. Petugas memilih kode eksemplar tanpa memindai QR buku kedua.
          Kode yang dipilih langsung tercatat saat penyerahan dikonfirmasi.
          Admin tidak membuat pengajuan pinjaman atas nama dirinya.</p>
      </div>
    </header>
    <details className="ls-workflow-help"><summary>Panduan layanan</summary><div className="ls-flow-steps" aria-label="Alur layanan Admin">
      <span><b>01</b> Anggota mengajukan</span>
      <span><b>02</b> Admin memeriksa pengajuan</span>
      <span><b>03</b> Serahkan buku &amp; catat kode LSB</span>
      <span><b>04</b> Terima kembali &amp; periksa denda</span>
    </div></details>

    {message && <p className="ls-flow-success" role="status">{message}</p>}
    {error && <p className="ls-flow-error" role="alert">{error}</p>}

    <section className="ls-flow-scan" aria-label="Cari kartu anggota">
      <div>
        <h3>01 / Scan Kartu Anggota</h3>
        <p>Minta anggota membuka <strong>Pinjaman Saya → Kartu Anggota</strong>. QR akun sama untuk setiap pinjaman.</p>
        <ScannerInput id="ls-member-lookup" kind="member" label="Nomor anggota"
          placeholder="LSU-00000001" value={memberCode} disabled={busy}
          onChange={setMemberCode} onEnter={code=>void scanMember(code)} />
        <button className="ls-flow-primary" disabled={busy||parseMemberQr(memberCode)===null}
          type="button" onClick={()=>void scanMember(memberCode)}>Cari pengajuan anggota</button>
      </div>
      <div className="ls-flow-camera">
        <QrCamera kind="member" onScan={code=>void scanMember(code)} />
      </div>
    </section>

    {lookup ? <section className="ls-flow-current">
      <div className="ls-flow-memberline">
        <div><span>ANGGOTA TERVERIFIKASI DI DATABASE</span>
          <h3>{lookup.member.display_name}</h3>
          <p>{memberQrValue(lookup.member.id)} · {lookup.member.email}</p></div>
        <Button variant="outline" type="button" disabled={busy} onClick={()=>{setLookup(null);setSelectedLoanId(null);setMemberCode("");setRecentlyIssued(null);setReturnReceipt(null);setError("");setMessage("");setDamageNotes("");setLossNotes("");setReplacementIsbn("");setReplacementStore("");setReplacementReceipt("");setVerifiedOriginal(false);}}>
          Ganti anggota</Button>
      </div>
      <div className="ls-flow-tabs" role="group" aria-label="Pilihan layanan perpustakaan">
        <button type="button" aria-pressed={step==="pinjam"} onClick={()=>setStep("pinjam")}>Proses pengajuan</button>
        <button type="button" aria-pressed={step==="kembali"} onClick={()=>setStep("kembali")}>Terima pengembalian</button>
        <button type="button" aria-pressed={step==="rusak"} onClick={()=>setStep("rusak")}>Kasus rusak</button>
        <button type="button" aria-pressed={step==="hilang"} onClick={()=>setStep("hilang")}>Kasus hilang & pengganti</button>
      </div>

      {step==="pinjam" && <div className="ls-flow-action">
        <div className="ls-flow-action-top">
          <span>02 / PILIH BUKU YANG DIAJUKAN</span>
          <p>Scan QR akun hanya mencari pengajuan. Satu klik konfirmasi petugas akan mengaktifkan pinjaman.</p>
        </div>
        {!pending.length ? <p className="ls-flow-empty">Anggota ini tidak punya pengajuan yang menunggu.</p> :
          <>
            <div className="ls-flow-loan-picks">
              {pending.map(loan=><button key={loan.id} type="button"
                aria-pressed={selectedLoanId===loan.id}
                onClick={()=>setSelectedLoanId(loan.id)}>
                <strong>{loan.title}</strong>
                <small>Pengajuan #{loan.id} · {loan.test_duration_minutes===2?"2 menit (UJI LOKAL)":loan.duration_days+" hari"}</small>
              </button>)}
            </div>
            {selected?.status==="pending" && <>
              <div className="ls-flow-copy-select">
                <label htmlFor="ls-flow-copy-code">Kode buku fisik yang akan diserahkan</label>
                <select id="ls-flow-copy-code" value={copyCode}
                  onChange={event=>setCopyCode(event.target.value)}>
                  {!availableCopies.length && <option value="">Tidak ada eksemplar tersedia</option>}
                  {availableCopies.map(copy=><option key={copy.id} value={copy.copy_code}>
                    {copy.copy_code}{copy.rack_code ? " — rak "+copy.rack_code : ""}
                  </option>)}
                </select>
                <small>Ini dipilih dari inventaris, <strong>bukan hasil scan QR kedua</strong>.
                  Cocokkan kode pada buku fisik sebelum menyerahkannya.</small>
              </div>
              <button type="button" className="ls-flow-primary" disabled={busy||!copyCode}
                onClick={()=>void issue()}>Konfirmasi pinjam & catat kode buku</button>
              <p className="ls-flow-rule">Setelah dikonfirmasi, status menjadi Dipinjam, stok berkurang,
                dan batas pengembalian otomatis dihitung.</p>
            </>}
          </>}
        {recentlyIssued && <div className="ls-flow-receipt">
          <span>PEMINJAMAN BERHASIL</span>
          <strong>{recentlyIssued.title}</strong>
          <p>Kode yang dicatat: <b>{recentlyIssued.copy_code}</b></p>
          <p>Jatuh tempo: {localDate(recentlyIssued.due_at)}</p>
        </div>}
      </div>}

      {step==="kembali" && <div className="ls-flow-action">
        <div className="ls-flow-action-top"><span>PENGEMBALIAN / PILIH KONDISI</span>
          <p>Pilih keadaan buku Normal, Rusak, atau Hilang. Denda telat dan
            kompensasi dihitung otomatis; tidak perlu scan QR buku kedua.
            Setelah dicatat, tagihan dan QRIS dapat diperiksa di bawah.</p></div>
        {returnReceipt&&<ReturnPaymentPreview
          key={returnReceipt.loanId+"-"+returnReceipt.condition}
          receipt={returnReceipt} onOpenFines={onOpenFines}
          onDismiss={()=>setReturnReceipt(null)}/>}
        {!active.length&&!returnReceipt?
          <p className="ls-flow-empty">Tidak ada buku aktif yang perlu dikembalikan.</p>:
          active.map(loan=><ReturnConditionDesk key={loan.id}
            loan={loan} memberId={lookup.member.id}
            role={user.role} busy={busy}
            onCompleted={async receipt=>{
              setReturnReceipt(receipt);
              setMessage(receipt.pendingOwner?
                "Laporan rusak dikirim ke Owner. Tagihan belum berlaku sebelum disetujui.":
                "Kondisi buku tercatat. Periksa rincian dan QRIS pada hasil di atas.");
              await refresh();
            }}
            onViewBill={setReturnReceipt}/>)}
      </div>}


      {step==="rusak" && <div className="ls-flow-action">
        <div className="ls-flow-action-top"><span>BUKU RUSAK / HARGA PENGGANTIAN</span>
          <p>Laporan kerusakan dapat dibuat saat pengembalian pada tab Kembalikan.
            Di sini petugas menyelesaikan kasus yang sudah dilaporkan.
            Tarif kasus baru Rp150.000 ditambah denda terlambat.</p></div>
        {active.filter(loan=>!loan.loss_status&&!loan.damage_status).map(loan=><article
          className="ls-flow-active" key={loan.id}>
          <strong>{loan.title}</strong>
          <p>Kode: <b>{loan.copy_code}</b> · Kompensasi kerusakan tetap: <b>{idr(150_000)}</b></p>
          {user.role==="admin"&&<p className="ls-flow-hint">Admin mencatat kerusakan saat buku fisik diterima. Tagihan hanya berlaku setelah Owner menyetujui laporan.</p>}
          <label htmlFor={"ls-damage-notes-"+loan.id}>Keterangan kerusakan (wajib)
            <textarea id={"ls-damage-notes-"+loan.id} maxLength={500} rows={2}
              placeholder="Contoh: halaman sobek, sampul rusak berat..."
              value={selectedLoanId===loan.id?damageNotes:""}
              onFocus={()=>setSelectedLoanId(loan.id)}
              onChange={event=>setDamageNotes(event.target.value)} />
          </label>
          <button className="ls-flow-secondary" type="button"
            disabled={busy||selectedLoanId!==loan.id||damageNotes.trim().length<5}
            onClick={()=>void task("/api/loans/"+loan.id+"/damage-report",
              {notes:damageNotes,physically_received:true},
              ()=>{setDamageNotes("");setSelectedLoanId(null);})}>
            {user.role==="admin"?"Ajukan laporan rusak ke Owner":"Catat buku diterima dalam keadaan rusak"}
          </button>
        </article>)}
        {memberDamages.map(item=><article className="ls-flow-replacement" key={item.id}>
          <span>{item.status==="settled"?"KERUSAKAN SUDAH SELESAI":"MENUNGGU PEMBAYARAN GANTI RUGI"}</span>
          <h4>{item.title}</h4>
          <div className="ls-flow-code-pair">
            <div><small>KODE EKSEMPLAR RUSAK</small><strong>{item.old_copy_code}</strong></div>
            <div><small>HARGA PENGGANTIAN</small><strong>{idr(item.amount_idr)}</strong></div>
          </div>
          <p>Denda telat saat buku diperiksa: {idr(item.late_idr)}.
            Total tagihan: <b>{idr(item.amount_idr+item.late_idr)}</b>. Pembayaran dan verifikasinya ada di halaman Denda & Pembayaran, terpisah dari Layanan Peminjaman.</p>
          <p>Catatan: {item.notes}</p>
          {item.status==="reported"&&<>
            <p>Setelah pembayaran masuk di mutasi merchant dan terverifikasi, klik penyelesaian.
              Kode buku rusak akan ditarik dari inventaris.</p>
            <button type="button" className="ls-flow-primary" disabled={busy}
              onClick={()=>void task("/api/loans/"+item.loan_id+"/damage-settle",{confirmed:true})}>
              Selesaikan setelah seluruh pembayaran terverifikasi
            </button>
          </>}
        </article>)}
      </div>}

      {step==="hilang" && <div className="ls-flow-action">
        <div className="ls-flow-action-top"><span>BUKU HILANG / KOMPENSASI</span>
          <p>Saat buku hilang dicatat, tagihan Rp150.000 dibuat otomatis. Anggota memilih bayar kompensasi atau mengganti buku asli ber-ISBN sama, bukan keduanya.</p></div>
        {active.filter(loan=>!loan.loss_status&&!loan.damage_status).map(loan=><article className="ls-flow-active" key={loan.id}>
          <strong>{loan.title}</strong>
          <p>Kode hilang: <b>{loan.copy_code}</b> · ISBN: <b>{loan.isbn}</b></p>
          <label htmlFor={"ls-loss-notes-"+loan.id}>Catatan kejadian (opsional)</label>
          <textarea id={"ls-loss-notes-"+loan.id} maxLength={500} rows={2}
            placeholder="Kapan diketahui hilang, keterangan peminjam..."
            value={selectedLoanId===loan.id?lossNotes:""}
            onFocus={()=>setSelectedLoanId(loan.id)}
            onChange={e=>setLossNotes(e.target.value)} />
          <button type="button" className="ls-flow-secondary" disabled={busy}
            onClick={()=>void task("/api/loans/"+loan.id+"/loss-report",
              {notes:selectedLoanId===loan.id?lossNotes:""},
              ()=>{setLossNotes("");setSelectedLoanId(null);})}>Catat buku hilang</button>
        </article>)}
        {reported.map(item=><article className="ls-flow-replacement" key={item.id}>
          <span>MENUNGGU KOMPENSASI ATAU PENGGANTI ASLI</span>
          <h4>{item.title}</h4>
          <div className="ls-flow-code-pair">
            <div><small>KODE BUKU HILANG</small><strong>{item.old_copy_code}</strong></div>
            <div><small>ISBN EDISI WAJIB SAMA</small><strong>{item.old_isbn}</strong></div>
             <div><small>KOMPENSASI HILANG</small><strong>{item.compensation_idr?idr(item.compensation_idr):"Kasus lama"}</strong></div>
          </div>
          <p>Untuk penggantian fisik, petugas memeriksa kualitas cetak, penerbit, ISBN
             yang sama dan nota toko tepercaya (contoh: Gramedia). Jika buku asli diterima,
             tagihan kompensasi Rp150.000 dibatalkan.</p>
           {item.compensation_status==="open"&&<>
             <p>Alternatif: setelah pembayaran Rp150.000 diverifikasi melalui Denda &amp; Pembayaran,
               petugas dapat menutup kasus tanpa menambah stok.</p>
             <button type="button" className="ls-flow-secondary" disabled={busy}
               onClick={()=>void task("/api/loans/"+item.loan_id+"/loss-settle",{confirmed:true})}>
               Selesaikan kompensasi setelah verifikasi QRIS
             </button>
           </>}
          <label>ISBN buku pengganti
            <input value={replacementIsbn} onChange={e=>setReplacementIsbn(e.target.value)}
              placeholder={item.old_isbn} maxLength={20}/></label>
          <label>Toko pembelian
            <input value={replacementStore} onChange={e=>setReplacementStore(e.target.value)}
              placeholder="Contoh: Gramedia" maxLength={100}/></label>
          <label>Nomor nota/bukti pembelian
            <input value={replacementReceipt} onChange={e=>setReplacementReceipt(e.target.value)}
              placeholder="Nomor struk yang diperiksa petugas" maxLength={120}/></label>
          <label className="ls-flow-check"><input type="checkbox" checked={verifiedOriginal}
            onChange={e=>setVerifiedOriginal(e.target.checked)}/>
            Saya sudah memeriksa bahwa buku pengganti fisik asli dan sesuai edisi
          </label>
          <button type="button" className="ls-flow-primary"
            disabled={busy||!verifiedOriginal||!replacementIsbn.trim()||!replacementStore.trim()||!replacementReceipt.trim()}
            onClick={()=>void task("/api/loans/"+item.loan_id+"/accept-replacement",
              {isbn:replacementIsbn,store:replacementStore,receipt_number:replacementReceipt,
                checked_original:true},
              ()=>{setReplacementIsbn("");setReplacementStore("");setReplacementReceipt("");setVerifiedOriginal(false);})}>
            Terima pengganti & buat kode buku baru
          </button>
        </article>)}
        {history.length>0&&<div className="ls-flow-replacement-history">
          <h4>Riwayat penggantian</h4>
          {history.map(item=><div key={item.id}>
            <strong>{item.title}</strong>
            {item.compensation_status==="paid"?<>
               <p>Kompensasi <b>{idr(item.compensation_idr??150_000)}</b> sudah diverifikasi.</p>
               <small>Eksemplar lama {item.old_copy_code} diarsipkan; stok tidak bertambah.</small>
             </>:<>
               <p>Kode lama: <b>{item.old_copy_code}</b> → Pengganti: <b>{item.replacement_copy_code}</b></p>
               <small>ISBN {item.replacement_isbn} · {item.replacement_store} · Nota {item.purchase_receipt_number}</small>
             </>}
          </div>)}
        </div>}
      </div>}
    </section> :
      <section className="ls-flow-guide">
        <h3>Belum ada anggota yang dipilih</h3>
        <p>Scan satu QR kartu anggota di atas, atau pilih pengajuan dari daftar berikut untuk uji lokal.</p>
      </section>}

    <section className="ls-flow-recent" aria-labelledby="ls-recent-title">
      <h3 id="ls-recent-title">Pengajuan terbaru</h3>
      {recent.filter(loan=>loan.status==="pending").slice(0,12).length===0?<p>Belum ada pengajuan menunggu.</p>:
        <div className="ls-flow-recent-list">
          {recent.filter(loan=>loan.status==="pending").slice(0,12).map(loan=><article key={loan.id}>
            <div><strong>{loan.title}</strong>
              <p>{loan.borrower} · {loan.test_duration_minutes===2?"2 menit (UJI LOKAL)":loan.duration_days+" hari"} · {statusLabel(loan)}</p></div>
            <Button variant="outline" type="button" disabled={busy} onClick={async()=>{await scanMember(memberQrValue(loan.user_id));}}>Buka anggota</Button>
          </article>)}
        </div>}
    </section>
    <footer className="ls-flow-footer">
      Denda keterlambatan: {idr(50_000)} setiap 2 hari telat, maksimal {idr(250_000)}. Buku rusak: {idr(150_000)} + denda telat. Buku hilang: {idr(150_000)} atau buku pengganti asli.
      QRIS statis dan verifikasi pembayaran tersedia pada halaman Denda & Pembayaran.
    </footer>
  </section>;
}
