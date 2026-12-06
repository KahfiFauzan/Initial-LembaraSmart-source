import "../ui/Interaction.css";
export default function BookSkeleton(){return <div aria-busy="true" role="status" aria-label="Memuat koleksi buku"><div className="ls-skeleton-grid" aria-hidden="true">{Array.from({length:5},(_,i)=><div key={i}><span className="ls-skeleton-cover"/><span className="ls-skeleton-line"/><span className="ls-skeleton-line short"/></div>)}</div></div>;}
