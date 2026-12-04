import {useCallback,useEffect,useState} from "react";
import {QRCodeSVG} from "qrcode.react";
import type {Book,User} from "../../shared/types";
import {isStaff} from "../../shared/types";
import {api,jsonRequest} from "../../shared/api";
import QrCamera from "./QrCamera";
import Barcode128 from "./Barcode128";
import "./CirculationPage.css";

type Loan={id:number;book_id:number;user_id:number;status:string;duration_days:number;title:string;author:string;borrower:string;borrower_email:string;copy_code:string|null;requested_at:number;issued_at:number|null;due_at:number|null;returned_at:number|null;fine_idr:number};
type Copy={id:number;book_id:number;copy_code:string;copy_number:number;retired_at:number|null;borrowed:number};
type Props={user:User;books:Book[];focusLoanId?:number|null;refresh:()=>Promise<void>};
const rupiah=(n:number)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(n);
const date=(ms:number|null)=>ms?new Intl.DateTimeFormat("id-ID",{dateStyle:"medium",timeStyle:"short"}).format(ms):"—";
const statusText:Record<string,string>={pending:"Menunggu petugas",active:"Sedang dipinjam",returned:"Sudah dikembalikan",cancelled:"Dibatalkan",rejected:"Ditolak"};

export default function CirculationPage({user,books,focusLoanId,refresh}:Props){
 const staff=isStaff(user.role);
 const [loans,setLoans]=useState<Loan[]>([]);
 const [copies,setCopies]=useState<Copy[]>([]);
 const [bookId,setBookId]=useState<string>("");
 const [loanId,setLoanId]=useState<string>("");
 const [checkoutCode,setCheckoutCode]=useState("");
 const [returnCode,setReturnCode]=useState("");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [message,setMessage]=useState("");
 const load=useCallback(async()=>{const r=await api<Loan[]>(staff?"/api/loans?scope=all":"/api/loans");setLoans(r.data||[]);},[staff]);
 useEffect(()=>{void load().catch(e=>setError(e instanceof Error?e.message:"Gagal memuat peminjaman."));},[load]);
 useEffect(()=>{
  if(staff && focusLoanId) setLoanId(String(focusLoanId));
 },[staff,focusLoanId]);
 useEffect(()=>{
  if(!focusLoanId || !loans.some(loan=>loan.id===focusLoanId))return;
  const id=window.requestAnimationFrame(()=>{
    document.getElementById("ls-loan-"+focusLoanId)?.scrollIntoView({behavior:"smooth",block:"center"});
  });
  return ()=>window.cancelAnimationFrame(id);
 },[focusLoanId,loans]);
 const reload=async()=>{await load();await refresh();};
 async function action(url:string,body:object={}){
  setBusy(true);setError("");setMessage("");
  try{const r=await api(url,jsonRequest("POST",body));setMessage(r.message||"Berhasil diproses.");await reload();window.dispatchEvent(new Event("ls-notifications-updated"));}
  catch(e){setError(e instanceof Error?e.message:"Proses gagal.");}
  finally{setBusy(false);}
 }
 async function getCopies(id:string){setBookId(id);setCopies([]);if(!id)return;try{const r=await api<Copy[]>(`/api/book-copies?book_id=${encodeURIComponent(id)}`);setCopies(r.data||[]);}catch(e){setError(e instanceof Error?e.message:"Gagal memuat label QR.");}}
 const pending=loans.filter(l=>l.status==="pending");
 return <section className="circulation-section">
  <div className="circulation-heading"><div><span className="eyebrow light">PEMINJAMAN BUKU FISIK</span><h2>{staff?"Sirkulasi perpustakaan":"Peminjaman saya"}</h2><p>{staff?"Setujui pengajuan, scan eksemplar, dan catat pengembalian.":"Pantau pengajuan dan tanggal pengembalian bukumu."}</p></div></div>
  {message&&<p className="circulation-notice" role="status">{message}</p>}{error&&<p className="circulation-error" role="alert">{error}</p>}
  {staff&&<>
   <div className="circulation-grid">
    <section className="circulation-box"><h3>01 / Serahkan buku</h3><p>Pilih pengajuan lalu scan label QR pada buku fisik yang akan diserahkan.</p>
     <label htmlFor="loan-select">Pengajuan menunggu</label>
     <select id="loan-select" value={loanId} onChange={e=>setLoanId(e.target.value)}><option value="">Pilih pengajuan...</option>{pending.map(l=><option key={l.id} value={l.id}>#{l.id} — {l.borrower} — {l.title}</option>)}</select>
     <label htmlFor="copy-scan">Kode eksemplar hasil scan</label><input id="copy-scan" placeholder="LSB-000001-0001" value={checkoutCode} onChange={e=>setCheckoutCode(e.target.value.toUpperCase())}/>
     <QrCamera onScan={setCheckoutCode}/>
     <button className="button button-primary" disabled={busy||!loanId||!checkoutCode} type="button" onClick={()=>void action(`/api/loans/${loanId}/checkout`,{copy_code:checkoutCode})}>Konfirmasi penyerahan</button>
    </section>
    <section className="circulation-box"><h3>02 / Terima pengembalian</h3><p>Scan label buku yang dikembalikan. Buku akan otomatis kembali tersedia.</p>
     <label htmlFor="return-scan">Kode eksemplar</label><input id="return-scan" placeholder="LSB-000001-0001" value={returnCode} onChange={e=>setReturnCode(e.target.value.toUpperCase())}/>
     <QrCamera onScan={setReturnCode}/>
     <button className="button button-primary" disabled={busy||!returnCode} type="button" onClick={()=>void action("/api/loans/return",{copy_code:returnCode})}>Konfirmasi pengembalian</button>
     <small>Jika melewati tenggat, denda simulasi dicatat pada transaksi. Tidak ada pembayaran otomatis.</small>
    </section>
   </div>
   <div className="circulation-box circulation-labels"><div><h3>03 / Label QR eksemplar</h3><p>Pilih judul dan cetak label QR untuk ditempel pada setiap buku fisik.</p></div>
    <select value={bookId} onChange={e=>void getCopies(e.target.value)}><option value="">Pilih judul buku...</option>{books.map(b=><option key={b.id} value={b.id}>{b.title}</option>)}</select>
    <div className="copy-label-grid">{copies.map(c=><div className="copy-label" key={c.id}><QRCodeSVG value={c.copy_code} size={110} level="M" bgColor="#ffffff" fgColor="#112D46"/><Barcode128 value={c.copy_code}/><strong>{c.copy_code}</strong><small>{c.borrowed?"Dipinjam":"Siap dipinjam"}</small></div>)}</div>
    {copies.length>0&&<button type="button" className="button button-ghost label-print" onClick={()=>window.print()}>Cetak label QR</button>}
   </div>
  </>}
  <div className="circulation-box"><h3>{staff?"Semua pengajuan & transaksi":"Riwayat dan status peminjaman"}</h3>
   {loans.length===0?<p>Belum ada pengajuan buku.</p>:<div className="circulation-table-wrap"><table className="circulation-table"><thead><tr><th>Pinjaman</th>{staff&&<th>Anggota</th>}<th>Status</th><th>Tanggal</th><th>QR / Denda</th><th>Aksi</th></tr></thead><tbody>{loans.map(l=><tr key={l.id} id={`ls-loan-${l.id}`} className={focusLoanId===l.id?"circulation-target":undefined}><td><strong>{l.title}</strong><small>#{l.id} · {l.duration_days} hari</small></td>{staff&&<td>{l.borrower}</td>}<td><span className={`loan-pill ${l.status}`}>{statusText[l.status]||l.status}</span></td><td><small>Diajukan: {date(l.requested_at)}</small><small>Jatuh tempo: {date(l.due_at)}</small></td><td><small>{l.copy_code||"Belum dipilih"}</small>{l.fine_idr>0&&<small>Denda: {rupiah(l.fine_idr)}</small>}</td><td>{l.status==="pending"&&(!staff||l.user_id===user.id)&&<button className="action-link" disabled={busy} onClick={()=>void action(`/api/loans/${l.id}/cancel`)}>Batalkan</button>}{staff&&l.status==="pending"&&<button className="action-link" disabled={busy} onClick={()=>void action(`/api/loans/${l.id}/reject`)}>Tolak</button>}</td></tr>)}</tbody></table></div>}
  </div>
 </section>;
}
