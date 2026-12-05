
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import "./ManajemenPenggunaPage.css";
import OwnerAdminInvites from "./OwnerAdminInvites";
import { api, jsonRequest } from "../../shared/api";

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

  const [busyId, setBusyId] =
    useState<number | null>(null);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState("");

  const [message, setMessage] =
    useState("");
  const [ownerTargetId, setOwnerTargetId] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");
  const [addingOwner, setAddingOwner] = useState(false);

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

      setMembers(body.data || []);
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

  async function addOwner() {
    if (addingOwner) return;
    const target=members.find(member=>String(member.id)===ownerTargetId && member.role!=="owner");
    if(!target || !ownerPassword){
      setError("Pilih akun yang akan dijadikan Owner dan masukkan password Owner saat ini.");
      return;
    }
    if(!window.confirm("Jadikan "+target.display_name+" ("+target.email+") sebagai Owner? Akun ini akan mendapat akses pengelolaan tertinggi.")) return;
    setAddingOwner(true);setError("");setMessage("");
    try {
      const result=await api("/api/owner/users/"+target.id+"/promote-owner",
        jsonRequest("POST",{password:ownerPassword}));
      setOwnerPassword("");
      setOwnerTargetId("");
      setMessage(result.message??"Owner baru berhasil ditambahkan. Akun tujuan perlu login kembali.");
      await loadUsers();
    } catch(cause){
      setError(cause instanceof Error?cause.message:"Penambahan Owner gagal.");
    } finally {setOwnerPassword("");setAddingOwner(false);}
  }

  const filtered = useMemo(() => {
    const key =
      search.trim().toLowerCase();

    return members.filter((member) =>
      (
        member.display_name +
        " " +
        member.email +
        " " +
        member.role
      )
        .toLowerCase()
        .includes(key)
    );
  }, [members, search]);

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

  return (
    <section className="owner-page">
      <div className="owner-title-row">
        <div>
          <span className="owner-eyebrow">
            OWNER DASHBOARD
          </span>

          <h2>Manajemen Pengguna</h2>

          <p>
            Atur akses anggota tanpa mengubah
            SQL melalui PowerShell.
          </p>
        </div>

        <button
          className="button button-ghost"
          type="button"
          onClick={() => {
            setError("");

            void loadUsers().catch(
              (cause: unknown) =>
                setError(
                  cause instanceof Error
                    ? cause.message
                    : "Gagal memperbarui."
                )
            );
          }}
        >
          Perbarui Data
        </button>
      </div>

      <div className="owner-stats">
        <div>
          <small>TOTAL PENGGUNA</small>
          <strong>{members.length}</strong>
        </div>

        <div>
          <small>OWNER</small>
          <strong>{ownerCount}</strong>
        </div>

        <div>
          <small>ADMIN</small>
          <strong>{adminCount}</strong>
        </div>

        <div>
          <small>ANGGOTA</small>
          <strong>{userCount}</strong>
        </div>
      </div>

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

      <section className="owner-create-panel" id="owner-add" aria-labelledby="owner-create-title">
        <div className="owner-create-heading">
          <span className="owner-eyebrow">KELOLA OWNER</span>
          <h3 id="owner-create-title">Tambah Owner</h3>
          <p>Pilih akun yang sudah terdaftar dan aktif. Demi keamanan, konfirmasi password LembaraSmart
            milik Owner yang sedang login, bukan password calon Owner. Akun dummy tidak bisa dipromosikan
            dan Owner baru perlu login kembali.</p>
          <p className="owner-create-identity">Owner yang sedang login: <strong>{currentOwnerEmail}</strong></p>
          <p className="owner-create-help">Lupa password atau masuk lewat Google? Buka menu akun di kanan atas, pilih <strong>Edit profil &amp; keamanan</strong>, lalu gunakan reset password melalui OTP email. Setelah mengatur password LembaraSmart, login kembali sebelum menambahkan Owner.</p>
        </div>
        <form className="owner-create-form" onSubmit={event=>{event.preventDefault();void addOwner();}}>
          <div>
            <label htmlFor="owner-candidate">Akun calon Owner</label>
            <select id="owner-candidate" value={ownerTargetId} onChange={event=>setOwnerTargetId(event.target.value)}
              disabled={addingOwner} required>
              <option value="">Pilih anggota atau Admin terdaftar</option>
              {ownerCandidates.map(member=><option key={member.id} value={member.id}>
                {member.display_name} — {member.email} ({member.role})
              </option>)}
            </select>
          </div>
          <div>
            <label htmlFor="owner-confirm-password">Password akun Owner yang sedang login</label>
            <input id="owner-confirm-password" type="password" value={ownerPassword}
              onChange={event=>setOwnerPassword(event.target.value)} minLength={10} maxLength={128}
              autoComplete="current-password" placeholder="Masukkan password Owner saat ini"
              required disabled={addingOwner} />
          </div>
          <button className="button button-primary" type="submit"
            disabled={addingOwner||!ownerTargetId||ownerPassword.length<10}>
            {addingOwner?"Memproses...":"Tambahkan Owner"}
          </button>
        </form>
        {!ownerCandidates.length&&<p className="owner-create-empty">Belum ada calon Owner. Daftarkan akun anggota asli terlebih dahulu.</p>}
        <p className="owner-create-warning">Owner memiliki akses tinggi. Hanya tambahkan orang yang dipercaya.
          Konfirmasi dilakukan server, bukan sekadar mengubah tampilan HTML.</p>
      </section>

      <OwnerAdminInvites />

      <div className="owner-table-container">
        <div className="owner-table-head">
          <strong>Daftar Akun</strong>

          <input
            type="search"
            aria-label="Cari pengguna"
            placeholder="Cari nama, email, role..."
            value={search}
            onChange={(event) =>
              setSearch(event.target.value)
            }
          />
        </div>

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
                            : "User"}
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
        Promosi Owner membutuhkan password Owner dan tercatat dalam audit backend.
      </p>
    </section>
  );
}
