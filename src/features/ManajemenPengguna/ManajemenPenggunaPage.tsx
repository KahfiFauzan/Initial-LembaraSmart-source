
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import "./ManajemenPenggunaPage.css";
import OwnerAdminInvites from "./OwnerAdminInvites";
import OwnerInvites from "./OwnerInvites";
import PageHeader from "../../components/layout/PageHeader";
import {Button} from "../../components/ui/button";
import {Input} from "../../components/ui/input";
import {RefreshCw,Search} from "lucide-react";

type Role = "owner" | "admin" | "user";

type Member = {
  id: number;
  display_name: string;
  email: string;
  role: Role;
  created_at: string;
};

type MemberResponse = {
  success: boolean;
  message?: string;
  data?: Member[];
};

export default function ManajemenPenggunaPage({ currentOwnerEmail }: { currentOwnerEmail: string }) {
  const [members, setMembers] =
    useState<Member[]>([]);

  const [search, setSearch] =
    useState("");
  const [tab,setTab]=useState<"accounts"|"invites">("accounts");
  const [filter,setFilter]=useState<"all"|Role>("all");

  const [busyId, setBusyId] =
    useState<number | null>(null);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState("");

  const [message, setMessage] =
    useState("");

  const loadUsers = useCallback(async () => {
    setLoading(true);

    try {
      const response = await fetch(
        "/api/owner/users",
        {
          credentials: "same-origin",
          cache: "no-store",
        }
      );

      const body =
        (await response.json()) as MemberResponse;

      if (!response.ok || !body.success) {
        throw new Error(
          body.message ||
          "Gagal membaca pengguna."
        );
      }

      if(!Array.isArray(body.data))throw new Error("Daftar pengguna tidak valid.");
      setMembers(body.data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers().catch((cause: unknown) => {
      setError(
        cause instanceof Error
          ? cause.message
          : "Gagal memuat pengguna."
      );
    });
  }, [loadUsers]);

  async function updateRole(member: Member) {
    if (
      member.role === "owner" ||
      busyId !== null
    ) {
      return;
    }

    const nextRole: "user" | "admin" =
      member.role === "admin"
        ? "user"
        : "admin";

    const action =
      nextRole === "admin"
        ? "menjadikan Admin"
        : "mencabut akses Admin";

    if (
      !window.confirm(
        "Yakin ingin " +
        action +
        " untuk " +
        member.display_name +
        "?"
      )
    ) {
      return;
    }

    setBusyId(member.id);
    setError("");
    setMessage("");

    try {
      const response = await fetch(
        "/api/owner/users/" +
          member.id +
          "/role",
        {
          method: "PATCH",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            role: nextRole,
          }),
        }
      );

      const body =
        (await response.json()) as MemberResponse;

      if (!response.ok || !body.success) {
        throw new Error(
          body.message ||
          "Gagal mengubah role."
        );
      }

      await loadUsers();

      setMessage(
        body.message ||
        "Role berhasil diperbarui."
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Gagal mengubah role."
      );
    } finally {
      setBusyId(null);
    }
  }

  const filtered = useMemo(() => {
    const key =
      search.trim().toLowerCase();

    return members.filter((member) =>
      (filter==="all"||member.role===filter)&&(
        member.display_name +
        " " +
        member.email +
        " " +
        member.role
      )
        .toLowerCase()
        .includes(key)
    );
  }, [members, search,filter]);

  const ownerCandidates=members.filter(member=>member.role!=="owner" &&
    !["owner@example.com","admin@example.com","rexxazstore@example.com"].includes(member.email.toLowerCase()) &&
    !member.email.toLowerCase().endsWith("@example.com"));

  const ownerCount = members.filter(
    (member) => member.role === "owner"
  ).length;

  const adminCount = members.filter(
    (member) => member.role === "admin"
  ).length;

  const userCount = members.filter(
    (member) => member.role === "user"
  ).length;

  return <section className="owner-page ls-team-page">
      <PageHeader title="Tim & Akses" description="Kelola peran dan undangan perpustakaan." actions={<Button variant="outline" disabled={loading} onClick={()=>{setError("");void loadUsers().catch((cause:unknown)=>setError(cause instanceof Error?cause.message:"Gagal memperbarui."));}}><RefreshCw/>Perbarui</Button>}/>
      <nav className="ls-team-tabs" aria-label="Tim dan akses"><button type="button" aria-pressed={tab==="accounts"} onClick={()=>setTab("accounts")}>Daftar akun</button><button type="button" aria-pressed={tab==="invites"} onClick={()=>setTab("invites")}>Undangan</button></nav>
      {error && (
        <p
          className="owner-alert owner-alert-error"
          role="alert"
        >
          {error}
        </p>
      )}

      {message && (
        <p
          className="owner-alert owner-alert-success"
          role="status"
        >
          {message}
        </p>
      )}

      <div hidden={tab!=="invites"} className="ls-team-invites"><OwnerInvites currentOwnerEmail={currentOwnerEmail} candidates={ownerCandidates} /><OwnerAdminInvites /></div>
      <div hidden={tab!=="accounts"} className="ls-team-accounts"><div className="owner-table-container"><div className="ls-team-filters" aria-label="Filter peran">{([["all","Semua",members.length],["owner","Owner",ownerCount],["admin","Admin",adminCount],["user","Anggota",userCount]] as const).map(([id,label,count])=><button key={id} type="button" aria-pressed={filter===id} onClick={()=>setFilter(id)}>{label}<span>{loading||error?"—":count}</span></button>)}</div>
        <div className="owner-table-head"><label><Search size={16}/><Input type="search" aria-label="Cari pengguna" placeholder="Cari nama atau email..." value={search} onChange={event=>setSearch(event.target.value)}/></label><span>{filtered.length} akun</span></div>
        <div className="owner-table-scroll">
          <table className="owner-table">
            <thead>
              <tr>
                <th>Pengguna</th>
                <th>Role</th>
                <th>Tindakan</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={3}>
                    Memuat data...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={3}>
                    Tidak ada pengguna yang sesuai.
                  </td>
                </tr>
              ) : (
                filtered.map((member) => (
                  <tr key={member.id}>
                    <td>
                      <div className="owner-member">
                        <span className="owner-avatar">
                          {member.display_name
                            .charAt(0)
                            .toUpperCase()}
                        </span>

                        <span>
                          <strong>
                            {member.display_name}
                          </strong>

                          <small>
                            {member.email}
                          </small>

                          <small>
                            ID akun #{member.id}
                          </small>
                        </span>
                      </div>
                    </td>

                    <td>
                      <span
                        className={
                          "owner-role owner-role-" +
                          member.role
                        }
                      >
                        {member.role === "owner"
                          ? "Owner"
                          : member.role === "admin"
                            ? "Admin"
                            : "Anggota"}
                      </span>
                    </td>

                    <td>
                      {member.role === "owner" ? (
                        <span className="owner-protected">
                          Akses Owner dilindungi
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="button button-ghost owner-role-action"
                          disabled={busyId !== null}
                          onClick={() =>
                            void updateRole(member)
                          }
                        >
                          {busyId === member.id
                            ? "Menyimpan..."
                            : member.role === "admin"
                              ? "Cabut Admin"
                              : "Jadikan Admin"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <p className="owner-hint">
        Registrasi publik selalu menghasilkan akun User.
        Gunakan undangan email untuk calon Admin baru.
        Akun yang sudah terdaftar juga dapat dipromosikan oleh Owner.
        Cabut akses Admin melalui daftar pengguna jika diperlukan.
        Undangan Owner memerlukan konfirmasi password akun Owner yang sedang login, dan penerima harus menerima link email sebelum akses aktif.
      </p></div>
    </section>;
}
