
const fs = require("node:fs");
const path = require("node:path");

// LembaraSmart - Setup Dashboard Owner
// Jalankan: node setup-owner.cjs

const appPath = path.join("src", "App.tsx");
const workerPath = path.join("worker", "index.ts");
const ownerPath = path.join("src", "OwnerUsers.tsx");
const ownerCssPath = path.join("src", "OwnerUsers.css");
const indexCssPath = path.join("src", "index.css");

function read(file) {
  if (!fs.existsSync(file)) {
    throw new Error("File tidak ditemukan: " + file);
  }

  return fs
    .readFileSync(file, "utf8")
    .replace(/\r\n/g, "\n");
}

function replaceOne(source, before, after, label) {
  const parts = source.split(before);

  if (parts.length !== 2) {
    throw new Error(
      "Bagian '" + label +
      "' harus ditemukan tepat satu kali. Ditemukan " +
      (parts.length - 1) +
      ". Tidak ada file yang diubah."
    );
  }

  return parts.join(after);
}

function replaceCount(
  source,
  before,
  after,
  expected,
  label
) {
  const parts = source.split(before);

  if (parts.length - 1 !== expected) {
    throw new Error(
      "Bagian '" + label +
      "' seharusnya " + expected +
      " kali, tetapi ditemukan " +
      (parts.length - 1) +
      ". Tidak ada file yang diubah."
    );
  }

  return parts.join(after);
}

function replaceRegexOne(
  source,
  regex,
  replacement,
  label
) {
  const matches = [
    ...source.matchAll(new RegExp(regex.source, "g"))
  ];

  if (matches.length !== 1) {
    throw new Error(
      "Bagian '" + label +
      "' harus ditemukan sekali. Ditemukan " +
      matches.length +
      ". Tidak ada file yang diubah."
    );
  }

  return source.replace(regex, replacement);
}

let app = read(appPath);
let worker = read(workerPath);

if (
  app.includes('import OwnerUsers from "./OwnerUsers";') ||
  worker.includes("/api/owner/users")
) {
  throw new Error(
    "Integrasi Owner tampaknya sudah terpasang. " +
    "Jangan menjalankan script pemasangan dua kali."
  );
}

// ========================================
// 1. UPDATE REACT - APP.TSX
// ========================================

app = replaceOne(
  app,
  'import "./App.css";',
  'import "./App.css";\nimport OwnerUsers from "./OwnerUsers";',
  "import App.css"
);

app = replaceOne(
  app,
`type View =
  | "catalog"
  | "favorites"
  | "admin";`,
`type View =
  | "catalog"
  | "favorites"
  | "admin"
  | "owner";

function isStaff(role: Role | undefined): boolean {
  return role === "admin" || role === "owner";
}`,
  "tipe View"
);

app = replaceOne(
  app,
  'if (current.role === "admin")',
  'if (isStaff(current.role))',
  "load admin setelah refresh"
);

app = replaceOne(
  app,
  'if (result.user.role === "admin")',
  'if (isStaff(result.user.role))',
  "load admin setelah login"
);

app = replaceCount(
  app,
  'user?.role !== "admin"',
  '!isStaff(user?.role)',
  3,
  "pengecekan izin admin"
);

app = replaceCount(
  app,
  'user?.role === "admin"',
  'isStaff(user?.role)',
  2,
  "menu dan halaman Kelola Buku"
);

app = replaceOne(
  app,
`{user.role === "admin"
                      ? "Admin"
                      : "Anggota"}`,
`{user.role === "owner"
                      ? "Owner"
                      : user.role === "admin"
                        ? "Admin"
                        : "Anggota"}`,
  "label role"
);

app = replaceOne(
  app,
  '        {view !== "admin" && (',
  '        {(view === "catalog" || view === "favorites") && (',
  "kondisi halaman katalog"
);

app = replaceOne(
  app,
  "          </nav>",
`            {user?.role === "owner" && (
              <button
                type="button"
                className={view === "owner" ? "nav-active" : ""}
                onClick={() => setView("owner")}
              >
                Manajemen Pengguna
              </button>
            )}
          </nav>`,
  "navigasi Owner"
);

app = replaceOne(
  app,
  "      </main>",
`        {view === "owner" && user?.role === "owner" && (
          <OwnerUsers />
        )}
      </main>`,
  "halaman Owner"
);

app = replaceOne(
  app,
`{view === "admin"
                ? "Kelola perpustakaan."`,
`{view === "owner"
                ? "Kelola pengguna."
                : view === "admin"
                  ? "Kelola perpustakaan."`,
  "judul halaman Owner"
);

app = replaceOne(
  app,
`{view === "admin"
                ? "Tambah, edit, arsipkan, dan perbarui sampul buku."`,
`{view === "owner"
                ? "Kelola anggota dan tentukan siapa yang mendapat akses Admin."
                : view === "admin"
                  ? "Tambah, edit, arsipkan, dan perbarui sampul buku."`,
  "deskripsi halaman Owner"
);

// ========================================
// 2. UPDATE WORKER - LOGIN OWNER
// ========================================

if (
  !worker.includes(
    "LEFT JOIN owner_accounts o ON o.user_id = u.id"
  )
) {
  throw new Error(
    "getUser belum membaca tabel owner_accounts. " +
    "Periksa worker/index.ts terlebih dahulu."
  );
}

worker = replaceRegexOne(
  worker,
  /const account = await env\.DB\.prepare\(`\s*SELECT\s+id,\s+display_name,\s+email,\s+role,\s+password_hash,\s+password_salt\s+FROM users\s+WHERE email = \?\s*`\)\s*\.bind\(email\)\s*\.first<Account>\(\);/,
`const account = await env.DB.prepare(
          "SELECT u.id, u.display_name, u.email, " +
          "CASE WHEN o.user_id IS NOT NULL THEN 'owner' ELSE u.role END AS role, " +
          "u.password_hash, u.password_salt " +
          "FROM users u LEFT JOIN owner_accounts o ON o.user_id = u.id " +
          "WHERE u.email = ?"
        )
          .bind(email)
          .first<Account>();`,
  "query login Owner"
);

// ========================================
// 3. API OWNER MANAGEMENT
// ========================================

const ownerEndpoints = String.raw`
      // OWNER: MELIHAT SEMUA PENGGUNA
      if (method === "GET" && path === "/api/owner/users") {
        if (user.role !== "owner") {
          return fail(
            "Hanya Owner yang dapat melihat daftar akun.",
            403
          );
        }

        const result = await env.DB.prepare(
          "SELECT u.id, u.display_name, u.email, u.created_at, " +
          "CASE WHEN o.user_id IS NOT NULL THEN 'owner' ELSE u.role END AS role " +
          "FROM users u LEFT JOIN owner_accounts o ON o.user_id = u.id " +
          "ORDER BY u.id ASC"
        ).all();

        return json({
          success: true,
          data: result.results,
        });
      }

      // OWNER: UBAH USER MENJADI ADMIN / SEBALIKNYA
      const roleMatch = path.match(
        /^\/api\/owner\/users\/([1-9]\d*)\/role$/
      );

      if (method === "PATCH" && roleMatch) {
        if (user.role !== "owner") {
          return fail(
            "Hanya Owner yang dapat mengubah role.",
            403
          );
        }

        const targetId = Number(roleMatch[1]);

        const body = await request.json().catch(() => null) as
          | { role?: unknown }
          | null;

        const nextRole = body?.role;

        if (nextRole !== "admin" && nextRole !== "user") {
          return fail(
            "Role yang diizinkan hanya admin atau user."
          );
        }

        if (targetId === user.id) {
          return fail(
            "Role Owner utama tidak bisa diubah sendiri.",
            403
          );
        }

        const target = await env.DB.prepare(
          "SELECT u.id, u.display_name, " +
          "CASE WHEN o.user_id IS NOT NULL THEN 'owner' ELSE u.role END AS role " +
          "FROM users u LEFT JOIN owner_accounts o ON o.user_id = u.id " +
          "WHERE u.id = ?"
        )
          .bind(targetId)
          .first<{
            id: number;
            display_name: string;
            role: Role;
          }>();

        if (!target) {
          return fail("Pengguna tidak ditemukan.", 404);
        }

        if (target.role === "owner") {
          return fail(
            "Akun Owner utama tidak dapat diubah.",
            403
          );
        }

        const updated = await env.DB.prepare(
          "UPDATE users SET role = ? WHERE id = ? " +
          "AND NOT EXISTS (SELECT 1 FROM owner_accounts WHERE user_id = ?)"
        )
          .bind(nextRole, targetId, targetId)
          .run();

        if (!updated.meta.changes) {
          return fail(
            "Akun tidak dapat diperbarui.",
            409
          );
        }

        return json({
          success: true,
          message:
            nextRole === "admin"
              ? "Akun berhasil dijadikan Admin."
              : "Akses Admin berhasil dicabut.",
        });
      }

`;

worker = replaceOne(
  worker,
  "      // --------------------------------------\n      // GET FAVORITES",
  ownerEndpoints +
    "      // --------------------------------------\n      // GET FAVORITES",
  "endpoint Owner"
);

// ========================================
// 4. HALAMAN OWNER - REACT COMPONENT
// ========================================

const ownerTsx = String.raw`
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import "./OwnerUsers.css";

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

export default function OwnerUsers() {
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
                          Akun utama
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
        Registrasi publik selalu menghasilkan
        akun User. Hanya Owner yang dapat
        mengubah hak akses. Verifikasi kode
        email belum diaktifkan pada versi ini.
      </p>
    </section>
  );
}
`;

// ========================================
// 5. CSS DASHBOARD OWNER
// ========================================

const ownerCss = String.raw`
.owner-page {
  margin-top: 42px;
  color: #17354d;
}

.owner-title-row {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 18px;
  margin-bottom: 24px;
}

.owner-eyebrow {
  font-size: 11px;
  font-weight: 750;
  letter-spacing: 1.6px;
  color: #507f9d;
}

.owner-title-row h2 {
  font: 400 32px Georgia, serif;
  margin: 10px 0;
}

.owner-title-row p {
  margin: 0;
  color: #738a9a;
  font-size: 13px;
  line-height: 1.65;
}

.owner-stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 14px;
  margin-bottom: 22px;
}

.owner-stats > div {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 20px;
  background: #fff;
  border: 1px solid #dce6ed;
  border-radius: 11px;
}

.owner-stats small {
  font-size: 10px;
  letter-spacing: 1px;
  font-weight: 750;
  color: #7790a0;
}

.owner-stats strong {
  font-size: 30px;
  color: #163d5b;
}

.owner-table-container {
  background: #fff;
  border: 1px solid #dce6ed;
  border-radius: 12px;
  overflow: hidden;
}

.owner-table-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 18px 20px;
}

.owner-table-head strong {
  font-size: 15px;
}

.owner-table-head input {
  min-width: 190px;
  max-width: 350px;
  width: 100%;
  border: 1px solid #d7e2eb;
  border-radius: 8px;
  padding: 11px 12px;
  color: #163149;
  background: #fff;
}

.owner-table-scroll {
  overflow-x: auto;
}

.owner-table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
}

.owner-table th {
  padding: 15px 20px;
  background: #f3f7fa;
  color: #678197;
  font-size: 11px;
  letter-spacing: 0.6px;
}

.owner-table td {
  padding: 18px 20px;
  border-top: 1px solid #e7edf2;
  font-size: 13px;
}

.owner-member {
  display: flex;
  align-items: center;
  gap: 12px;
}

.owner-member strong,
.owner-member small {
  display: block;
}

.owner-member small {
  color: #8193a2;
  margin-top: 4px;
  overflow-wrap: anywhere;
}

.owner-avatar {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 43px;
  height: 43px;
  border-radius: 50%;
  background: #3d728f;
  color: #fff;
  font-weight: 750;
}

.owner-role {
  display: inline-flex;
  border-radius: 999px;
  padding: 7px 11px;
  font-weight: 750;
  font-size: 11px;
}

.owner-role-owner {
  color: #254b73;
  background: #e3edf8;
}

.owner-role-admin {
  color: #276749;
  background: #e5f5eb;
}

.owner-role-user {
  color: #607588;
  background: #eef2f5;
}

.owner-role-action {
  font-size: 12px;
  padding: 9px 11px;
}

.owner-protected,
.owner-hint {
  color: #7b8e9f;
  font-size: 12px;
}

.owner-hint {
  line-height: 1.7;
  margin-top: 17px;
}

.owner-alert {
  border-radius: 8px;
  padding: 12px 15px;
  font-size: 13px;
}

.owner-alert-error {
  background: #fff1f1;
  color: #9e3434;
}

.owner-alert-success {
  background: #e9f8ef;
  color: #236e4c;
}

@media (max-width: 700px) {
  .owner-title-row {
    flex-direction: column;
    align-items: flex-start;
  }

  .owner-stats {
    grid-template-columns: repeat(2, 1fr);
  }

  .owner-table {
    min-width: 570px;
  }

  .owner-table-head {
    flex-direction: column;
    align-items: stretch;
  }

  .owner-table-head input {
    max-width: none;
  }
}
`;

// ========================================
// 6. PERBARUI INDEX.CSS
// ========================================

const indexCss = String.raw`
:root {
  font-family: Inter, "Segoe UI", Arial, sans-serif;
  color: #163149;
  background: #f4f7fa;
  font-synthesis: none;
  text-rendering: optimizeLegibility;
  -webkit-font-smoothing: antialiased;
}

*,
*::before,
*::after {
  box-sizing: border-box;
}

body {
  margin: 0;
  min-width: 320px;
}

#root {
  width: 100%;
  min-height: 100vh;
}
`;

// ========================================
// 7. SIMPAN SEMUA FILE + BACKUP
// ========================================

const filesToWrite = [
  [appPath, app],
  [workerPath, worker],
  [ownerPath, ownerTsx],
  [ownerCssPath, ownerCss],
  [indexCssPath, indexCss],
];

const stamp = new Date()
  .toISOString()
  .replace(/[:.]/g, "-");

for (const [file, contents] of filesToWrite) {
  if (fs.existsSync(file)) {
    fs.copyFileSync(
      file,
      file + ".backup-" + stamp
    );
  }

  fs.writeFileSync(file, contents, "utf8");

  console.log("OK:", file);
}

console.log("");
console.log("Setup Owner selesai.");
console.log("Backup file lama sudah dibuat.");
console.log("");
console.log("Langkah berikutnya:");
console.log("1. npm run cf-typegen");
console.log("2. npx tsc --noEmit");
console.log("3. npm run dev");
