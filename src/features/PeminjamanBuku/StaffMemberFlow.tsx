import { useCallback, useEffect, useState } from "react";
import {Button} from "../../components/ui/button";
import BookCover from "../../components/books/BookCover";
import {Input} from "../../components/ui/input";
import {Dialog,DialogContent,DialogTitle,DialogDescription} from "../../components/ui/dialog";
import {QrCode, RefreshCw, Search} from "lucide-react";
import type { User } from "../../shared/types";
import { api, jsonRequest } from "../../shared/api";
import QrCamera from "./QrCamera";
import ScannerInput from "./ScannerInput";
import { memberQrValue, parseMemberQr } from "./memberQr";
import type { CopyOption, Loan, LossCase, MemberLookup } from "./memberTypes";
import { idr, localDate } from "./memberTypes";
import ReturnConditionDesk, {type ReturnResult} from "./ReturnConditionDesk";
import ReturnPaymentPreview from "./ReturnPaymentPreview";

type Workflow = "pinjam" | "kembali" | "hilang";
type Props = {
  user: User;
  focusLoanId?: number | null;
  onRefresh: () => Promise<void>;
  onOpenFines: (loanId?:number) => void;
};

export default function StaffMemberFlow({ user, focusLoanId, onRefresh, onOpenFines }: Props) {
  const [step, setStep] = useState<Workflow>("pinjam");
  const [memberCode, setMemberCode] = useState("");
  const [lookup, setLookup] = useState<MemberLookup | null>(null);
  const [selectedLoanId, setSelectedLoanId] = useState<number | null>(null);
  const [availableCopies, setAvailableCopies] = useState<CopyOption[]>([]);
  const [copyCode, setCopyCode] = useState("");
  const [recent, setRecent] = useState<Loan[]>([]);
  const [overviewLoading,setOverviewLoading]=useState(true);
  const [queueQuery,setQueueQuery]=useState("");
  const [queueTab,setQueueTab]=useState<"pending"|"active"|"loss">("pending");
  const [cameraOpen,setCameraOpen]=useState(false);
  const [confirmedCopy,setConfirmedCopy]=useState(false);
  const [replacementId,setReplacementId]=useState<number|null>(null);
  const [returnWorking,setReturnWorking]=useState(false);
  const [copiesLoading,setCopiesLoading]=useState(false);
  const [losses, setLosses] = useState<LossCase[]>([]);
  const [returnReceipt,setReturnReceipt] = useState<ReturnResult|null>(null);
  const [replacementIsbn, setReplacementIsbn] = useState("");
  const [replacementStore, setReplacementStore] = useState("");
  const [replacementReceipt, setReplacementReceipt] = useState("");
  const [verifiedOriginal, setVerifiedOriginal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [recentlyIssued, setRecentlyIssued] = useState<{copy_code:string;due_at:number;title:string}|null>(null);

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    try{const [loans, cases] = await Promise.all([
      api<Loan[]>("/api/loans?scope=all"),
      api<LossCase[]>("/api/loss-cases?scope=all"),
    ]);
    setRecent(loans.data ?? []);
    setLosses(cases.data ?? []);
    }finally{setOverviewLoading(false);}
  }, []);
  useEffect(() => { void loadOverview().catch(() => setError("Tidak dapat memuat antrean layanan.")); }, [loadOverview]);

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

  async function scanMember(raw:string, target?:{id:number;step:Workflow}) {
    const memberId = parseMemberQr(raw);
    if (memberId === null) { setError("Kode tidak valid. Scan QR Kartu Anggota berawalan LSU-."); return; }
    if(busy||returnWorking)return;
    setBusy(true);setCameraOpen(false);setConfirmedCopy(false);setReplacementId(null);setError("");setMessage("");setRecentlyIssued(null);setReturnReceipt(null);
    setLookup(null);setSelectedLoanId(null);setAvailableCopies([]);setCopyCode("");setReplacementIsbn("");setReplacementStore("");setReplacementReceipt("");setVerifiedOriginal(false);
    try { const data=await loadMember(memberId);setStep(target?.step??(data.some(loan=>loan.status==="pending")?"pinjam":"kembali"));if(target?.step==="hilang")setReplacementId(target.id);else if(target&&data.some(loan=>loan.id===target.id))setSelectedLoanId(target.id); }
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
        if(live){setSelectedLoanId(r.data.id);setStep(r.data.status==="pending"?"pinjam":"kembali");}
      } catch { /* Loan notification may refer to already processed history. */ }
    })();
    return () => {live=false;};
  }, [focusLoanId,loadMember]);

  const selected = lookup?.loans.find(loan=>loan.id===selectedLoanId) ?? null;
  useEffect(() => {
    setConfirmedCopy(false);
    if (!selected || selected.status !== "pending") {
      setAvailableCopies([]);setCopyCode("");setCopiesLoading(false);return;
    }
    let live=true;
    setAvailableCopies([]);setCopyCode("");setCopiesLoading(true);
    void api<CopyOption[]>("/api/loans/" + selected.id + "/issue-copies")
      .then(result => {
        if(!live)return;
        const choices=result.data ?? [];
        setAvailableCopies(choices);
        setCopyCode("");
      }).catch(cause=>{if(live){setAvailableCopies([]);setCopyCode("");
        setError(cause instanceof Error?cause.message:"Gagal memuat kode buku.");}}).finally(()=>{if(live)setCopiesLoading(false);});
    return () => {live=false;};
  }, [selected?.id,selected?.status]);

  const refresh = async () => {
    if (lookup) await loadMember(lookup.member.id);
    await loadOverview();
    await onRefresh();
    window.dispatchEvent(new Event("ls-notifications-updated"));
  };
  async function task(endpoint:string,body:object,done?:()=>void) {
    if(busy||returnWorking)return;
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
    if(busy||returnWorking||!lookup||!selected||selected.status!=="pending"||!confirmedCopy||!copyCode||!availableCopies.some(copy=>copy.copy_code===copyCode))return;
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
  const reported=losses.filter(item=>item.status==="reported"&&item.user_id===lookup?.member.id);
  const history=losses.filter(item=>item.status==="replaced"&&item.user_id===lookup?.member.id);
  const locked=busy||returnWorking;
  const chosenReplacement=reported.find(item=>item.id===replacementId);
  const queue=recent.filter(loan=>loan.status===queueTab&&[loan.title,loan.borrower,loan.copy_code,loan.id].join(" ").toLowerCase().includes(queueQuery.trim().toLowerCase()));
  const lossQueue=losses.filter(item=>item.status==="reported"&&[item.title,item.borrower,item.old_copy_code,item.loan_id].join(" ").toLowerCase().includes(queueQuery.trim().toLowerCase()));
  const selectedCopy=availableCopies.find(copy=>copy.copy_code===copyCode);
  function clearReplacement(){setReplacementIsbn("");setReplacementStore("");setReplacementReceipt("");setVerifiedOriginal(false);}
  function changeStep(value:Workflow){if(locked)return;setStep(value);setSelectedLoanId(value==="pinjam"?pending[0]?.id??null:value==="kembali"?active[0]?.id??null:null);setConfirmedCopy(false);setReturnReceipt(null);setReplacementId(null);clearReplacement();}
  function resetMember(){if(locked)return;setLookup(null);setSelectedLoanId(null);setMemberCode("");setRecentlyIssued(null);setReturnReceipt(null);setError("");setMessage("");setReplacementId(null);clearReplacement();}
  return <section className="ls-loan-workspace ls-staff-desk">
    <header className="ls-loan-title"><div><h1>Layanan Peminjaman</h1><p>Proses pengajuan, terima pengembalian, atau periksa penggantian buku.</p></div><div className="ls-loan-actions"><Button variant="outline" disabled={overviewLoading||locked} onClick={()=>void loadOverview().catch(()=>setError("Daftar transaksi belum dapat dimuat."))}><RefreshCw/>Perbarui</Button><Button variant="outline" onClick={()=>onOpenFines()} disabled={locked}>Denda & Pembayaran</Button></div></header>
    {message&&<p role="status" className="ls-ops-success">{message}</p>}{error&&<p role="alert" className="ls-ops-error">{error}</p>}
    {!lookup?<><div className="ls-desk-start">
      <div><h2>Cari anggota</h2><p>Gunakan nomor LSU, scanner USB, atau kamera.</p></div>
      <div className="ls-desk-lookup"><ScannerInput id="ls-member-lookup" kind="member" label="Nomor anggota" placeholder="LSU-00000001" value={memberCode} disabled={locked} onChange={setMemberCode} onEnter={code=>void scanMember(code)}/><Button disabled={locked||parseMemberQr(memberCode)===null} onClick={()=>void scanMember(memberCode)}><Search/>Cari</Button><Button variant="outline" disabled={locked} onClick={()=>setCameraOpen(true)}><QrCode/>Pindai QR</Button></div>
    </div>
    <div className="ls-loan-list-panel"><div className="ls-loan-list-toolbar"><nav className="ls-loan-tabs" aria-label="Antrean layanan">{(["pending","active","loss"] as const).map(value=><Button key={value} variant="ghost" aria-pressed={queueTab===value} onClick={()=>setQueueTab(value)}>{value==="pending"?"Pengajuan ("+recent.filter(loan=>loan.status==="pending").length+")":value==="active"?"Pengembalian ("+recent.filter(loan=>loan.status==="active").length+")":"Pengganti buku ("+losses.filter(item=>item.status==="reported").length+")"}</Button>)}</nav><Input type="search" aria-label="Cari transaksi" placeholder="Cari anggota, buku atau kode" value={queueQuery} onChange={e=>setQueueQuery(e.target.value)}/></div>
      <div className="ls-ops-scroll"><table className="ls-ops-table"><thead><tr><th>Transaksi</th><th>Buku</th><th>Anggota</th><th>{queueTab==="pending"?"Durasi":queueTab==="active"?"Jatuh tempo":"Kode hilang"}</th><th>Aksi</th></tr></thead><tbody>{overviewLoading?<tr><td colSpan={5}>Memuat antrean...</td></tr>:queueTab==="loss"?lossQueue.length?lossQueue.map(item=><tr key={item.id}><td>#{item.loan_id}</td><td><strong>{item.title}</strong></td><td>{item.borrower}</td><td>{item.old_copy_code}</td><td><Button size="sm" variant="outline" disabled={locked} onClick={()=>void scanMember(memberQrValue(item.user_id),{id:item.id,step:"hilang"})}>Buka anggota</Button></td></tr>):<tr><td colSpan={5}>Tidak ada penggantian yang menunggu.</td></tr>:queue.length?queue.map(loan=><tr key={loan.id}><td>#{loan.id}</td><td><div className="ls-desk-book"><div className="ls-desk-cover"><BookCover book={loan} compact/></div><div><strong>{loan.title}</strong><small>{loan.copy_code??"Belum diserahkan"}</small></div></div></td><td>{loan.borrower}</td><td>{queueTab==="pending"?(loan.test_duration_minutes===2?"2 menit (uji lokal)":loan.duration_days+" hari"):localDate(loan.due_at)}</td><td><Button size="sm" variant="outline" disabled={locked} onClick={()=>void scanMember(memberQrValue(loan.user_id),{id:loan.id,step:queueTab==="pending"?"pinjam":"kembali"})}>Buka anggota</Button></td></tr>):<tr><td colSpan={5}>Tidak ada transaksi sesuai filter.</td></tr>}</tbody></table></div>
      <footer className="ls-loan-list-footer">Antrean menampilkan hingga 150 transaksi terbaru. Nomor LSU dapat digunakan untuk mencari anggota lain.</footer>
    </div></>:<>
    <div className="ls-desk-member"><div><small>Anggota dipilih</small><h2>{lookup.member.display_name}</h2><p>{memberQrValue(lookup.member.id)} · {lookup.member.email}</p></div><div className="ls-loan-actions"><Button variant="outline" disabled={locked} onClick={resetMember}>Ganti anggota</Button></div></div>
    <nav className="ls-loan-tabs ls-desk-tabs" aria-label="Layanan anggota"><Button variant="ghost" disabled={locked} aria-pressed={step==="pinjam"} onClick={()=>changeStep("pinjam")}>Proses pengajuan ({pending.length})</Button><Button variant="ghost" disabled={locked} aria-pressed={step==="kembali"} onClick={()=>changeStep("kembali")}>Terima pengembalian ({active.length})</Button><Button variant="ghost" disabled={locked} aria-pressed={step==="hilang"} onClick={()=>changeStep("hilang")}>Pengganti buku ({reported.length})</Button></nav>
    {recentlyIssued&&<div className="ls-desk-receipt"><div><strong>Peminjaman tercatat</strong><p>{recentlyIssued.title} · {recentlyIssued.copy_code} · Tenggat {localDate(recentlyIssued.due_at)}</p></div><Button size="sm" variant="ghost" onClick={()=>setRecentlyIssued(null)}>Tutup</Button></div>}
    {step==="pinjam"||step==="kembali"?<div className="ls-desk-grid">
      <aside className="ls-desk-list"><h3>{step==="pinjam"?"Pilih pengajuan":"Pilih buku yang kembali"}</h3>{(step==="pinjam"?pending:active).length===0?<p className="ls-loan-empty">Tidak ada transaksi di bagian ini.</p>:(step==="pinjam"?pending:active).map(loan=><button type="button" key={loan.id} className="ls-desk-pick" aria-pressed={selectedLoanId===loan.id} disabled={locked} onClick={()=>{setSelectedLoanId(loan.id);setConfirmedCopy(false);setReturnReceipt(null);setError("");}}><div className="ls-desk-book"><div className="ls-desk-cover"><BookCover book={loan} compact/></div><div><strong>{loan.title}</strong><small>#{loan.id} · {step==="pinjam"?(loan.test_duration_minutes===2?"2 menit · uji lokal":loan.duration_days+" hari"):loan.copy_code??"—"}</small><span>{step==="pinjam"?"Menunggu serah terima":localDate(loan.due_at)}</span></div></div></button>)}</aside>
      <div className="ls-desk-detail">
        {step==="pinjam"&&selected?.status==="pending"?<><div className="ls-desk-book ls-desk-book-detail"><div className="ls-desk-cover"><BookCover book={selected} compact/></div><div><h2>{selected.title}</h2><p className="ls-loan-muted">Pengajuan #{selected.id} · {selected.author}</p></div></div><dl className="ls-ops-facts"><div><dt>Anggota</dt><dd>{lookup.member.display_name}</dd></div><div><dt>Durasi</dt><dd>{selected.test_duration_minutes===2?"2 menit (uji lokal)":selected.duration_days+" hari"}</dd></div></dl><div className="ls-ops-form"><label htmlFor="ls-flow-copy-code">Pilih eksemplar fisik<select id="ls-flow-copy-code" value={copyCode} disabled={locked||copiesLoading} onChange={event=>{setCopyCode(event.target.value);setConfirmedCopy(false);}}><option value="">{copiesLoading?"Memuat eksemplar...":availableCopies.length?"Pilih kode buku":"Tidak ada eksemplar tersedia"}</option>{availableCopies.map(copy=><option key={copy.id} value={copy.copy_code}>{copy.copy_code} {copy.rack_code?" · Rak "+copy.rack_code:" · Belum ditempatkan"}</option>)}</select></label>{selectedCopy&&<div className="ls-loan-note"><strong>Lokasi: {selectedCopy.rack_code??"Belum ditentukan"}</strong><p>Cocokkan label {selectedCopy.copy_code} pada buku fisik.</p></div>}<label className="ls-ops-check-label"><input type="checkbox" checked={confirmedCopy} disabled={!copyCode||locked} onChange={event=>setConfirmedCopy(event.target.checked)}/>Saya sudah mencocokkan buku dan siap menyerahkannya kepada anggota.</label></div><div className="ls-ops-dialog-actions"><Button disabled={locked||!copyCode||!confirmedCopy} onClick={()=>void issue()}>{busy?"Mencatat…":"Konfirmasi serah terima"}</Button></div><p className="ls-loan-muted">Tenggat dan pengurangan stok berlaku setelah serah terima tercatat.</p></>:step==="kembali"&&selected?.status==="active"&&!returnReceipt?<ReturnConditionDesk key={selected.id} loan={selected} memberId={lookup.member.id} role={user.role} busy={busy} onWorkingChange={setReturnWorking} onCompleted={async receipt=>{setReturnReceipt(receipt);setMessage(receipt.pendingOwner?"Laporan rusak menunggu Owner.":"Kondisi buku berhasil dicatat.");await refresh();}} onViewBill={setReturnReceipt}/>:returnReceipt&&step==="kembali"?<ReturnPaymentPreview key={returnReceipt.loanId+"-"+returnReceipt.condition} receipt={returnReceipt} onOpenFines={()=>onOpenFines(returnReceipt.loanId)} onDismiss={()=>setReturnReceipt(null)}/>:<div className="ls-loan-empty">Pilih satu transaksi dari daftar.</div>}
      </div>
    </div>:<div className="ls-desk-grid"><aside className="ls-desk-list"><h3>Kasus kehilangan</h3>{reported.length===0?<p className="ls-loan-empty">Tidak ada kasus aktif.</p>:reported.map(item=><button type="button" className="ls-desk-pick" key={item.id} disabled={locked} aria-pressed={replacementId===item.id} onClick={()=>{setReplacementId(item.id);clearReplacement();}}><strong>{item.title}</strong><small>#{item.loan_id} · {item.old_copy_code}</small><span>{item.compensation_status==="open"?"Menunggu penyelesaian":"Penggantian fisik"}</span></button>)}</aside><div className="ls-desk-detail">{chosenReplacement?<><h2>{chosenReplacement.title}</h2><p className="ls-loan-muted">Penggantian buku asli · #{chosenReplacement.loan_id}</p><dl className="ls-ops-facts"><div><dt>Kode hilang</dt><dd>{chosenReplacement.old_copy_code}</dd></div><div><dt>ISBN wajib sama</dt><dd>{chosenReplacement.old_isbn}</dd></div><div><dt>Kompensasi tercatat</dt><dd>{chosenReplacement.compensation_idr===null?"Kasus lama":idr(chosenReplacement.compensation_idr)}</dd></div></dl><p className="ls-loan-note">Kompensasi uang dan penggantian fisik merupakan alternatif, bukan dua kewajiban. Penyelesaian uang dilakukan melalui Kasus Buku setelah pembayaran diverifikasi.</p><div className="ls-ops-form"><label>ISBN buku pengganti<Input value={replacementIsbn} onChange={e=>setReplacementIsbn(e.target.value)} placeholder={chosenReplacement.old_isbn} maxLength={20}/></label><label>Toko pembelian<Input value={replacementStore} onChange={e=>setReplacementStore(e.target.value)} maxLength={100}/></label><label>Nomor bukti pembelian<Input value={replacementReceipt} onChange={e=>setReplacementReceipt(e.target.value)} maxLength={120}/></label><label className="ls-ops-check-label"><input type="checkbox" checked={verifiedOriginal} onChange={e=>setVerifiedOriginal(e.target.checked)}/>Saya sudah memeriksa keaslian dan edisi buku fisik.</label></div><div className="ls-ops-dialog-actions"><Button disabled={locked||!verifiedOriginal||!replacementIsbn.trim()||!replacementStore.trim()||!replacementReceipt.trim()} onClick={()=>void task("/api/loans/"+chosenReplacement.loan_id+"/accept-replacement",{isbn:replacementIsbn,store:replacementStore,receipt_number:replacementReceipt,checked_original:true},()=>{setReplacementId(null);clearReplacement();})}>Terima pengganti</Button></div></>:<p className="ls-loan-empty">Pilih kasus kehilangan untuk menerima buku pengganti.</p>}{history.length>0&&<details className="ls-ops-help"><summary>Riwayat penyelesaian ({history.length})</summary>{history.map(item=><p key={item.id}>{item.title} · {item.compensation_status==="paid"?"Kompensasi dibayar":item.replacement_copy_code??"Pengganti diterima"}</p>)}</details>}</div></div>}
    </>}
    <Dialog open={cameraOpen} onOpenChange={setCameraOpen}><DialogContent className="ls-ops-dialog"><DialogTitle>Pindai kartu anggota</DialogTitle><DialogDescription>Scan QR LSU melalui kamera atau foto. Hasil scan hanya mencari anggota.</DialogDescription><QrCamera kind="member" onScan={code=>void scanMember(code)}/></DialogContent></Dialog>
  </section>;
}
