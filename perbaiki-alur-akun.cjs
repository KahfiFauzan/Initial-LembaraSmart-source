
const fs = require("node:fs");
const path = require("node:path");

const files = {
  app: "src/App.tsx",
  header: "src/components/layout/SiteHeader.tsx",
  css: "src/components/layout/SiteHeader.css",
  types: "src/shared/types.ts",
  worker: "worker/index.ts",
};

const originals = {};
const next = {};

for (const [key, rel] of Object.entries(files)) {
  const filename = path.resolve(rel);

  if (!fs.existsSync(filename)) {
    throw new Error("File tidak ditemukan: " + rel);
  }

  originals[key] = fs.readFileSync(filename, "utf8");
  next[key] = originals[key];
}

if (
  originals.header.includes("ls-account-menu") &&
  originals.worker.includes("hasGoogleLinked")
) {
  console.log("Perbaikan sudah terpasang sebelumnya.");
  process.exit(0);
}

function replaceOnce(key, from, to, label) {
  const count = next[key].split(from).length - 1;

  if (count !== 1) {
    throw new Error(
      "Struktur file berbeda pada " + label +
      ". Tidak ada file yang diubah."
    );
  }

  next[key] = next[key].replace(from, to);
}

// BACKEND: Periksa status Google di D1
replaceOnce(
  "worker",
  "function correctOrigin(\n",
  `async function hasGoogleLinked(
  db: D1Database,
  userId: number
): Promise<boolean> {
  const row = await db.prepare(
    "SELECT 1 AS linked FROM firebase_identities WHERE user_id = ? LIMIT 1"
  ).bind(userId).first<{ linked: number }>();

  return Boolean(row?.linked);
}

function correctOrigin(
`,
  "helper Google"
);

replaceOnce(
  "worker",
  `          {
            success: true,
            user,
          },
          200,
          {
            "Set-Cookie": sessionCookie,
          }`,
  `          {
            success: true,
            user,
            google_linked: await hasGoogleLinked(env.DB, account.id),
          },
          200,
          {
            "Set-Cookie": sessionCookie,
          }`,
  "login password"
);

replaceOnce(
  "worker",
  `      if (
        method === "GET" &&
        path === "/api/auth/me"
      ) {
        return json({
          success: true,
          user: await getUser(
            request,
            env
          ),
        });
      }`,
  `      if (
        method === "GET" &&
        path === "/api/auth/me"
      ) {
        const currentUser = await getUser(request, env);

        return json({
          success: true,
          user: currentUser,
          google_linked: currentUser
            ? await hasGoogleLinked(env.DB, currentUser.id)
            : false,
        });
      }`,
  "status sesi"
);

// TYPESCRIPT: Tambahkan status Google ke respons API
replaceOnce(
  "types",
  "pending?:boolean;email?:string};",
  "pending?:boolean;email?:string;google_linked?:boolean};",
  "tipe API"
);

// APP: Simpan status Google secara benar
replaceOnce(
  "app",
  `  const [user, setUser] =
    useState<User | null>(null);`,
  `  const [user, setUser] =
    useState<User | null>(null);
  const [googleLinked, setGoogleLinked] = useState(false);`,
  "state Google"
);

replaceOnce(
  "app",
  `        setUser(current);
`,
  `        setUser(current);
        setGoogleLinked(Boolean(me.google_linked));
`,
  "status saat refresh"
);

replaceOnce(
  "app",
  `      setUser(result.user);
      setAuthMode(null);`,
  `      setUser(result.user);
      setGoogleLinked(Boolean(result.google_linked));
      setAuthMode(null);`,
  "status login email"
);

replaceOnce(
  "app",
  `      if (link) {
        setMessage("Akun Google berhasil dihubungkan. Sekarang bisa digunakan untuk masuk.");
      } else {`,
  `      if (link) {
        setGoogleLinked(true);
        setMessage("Akun Google berhasil dihubungkan. Login Google sudah aktif.");
      } else {`,
  "status Google baru terhubung"
);

replaceOnce(
  "app",
  `        setUser(result.user);
        setAuthMode(null);
        setRegisterEmail("");`,
  `        setUser(result.user);
        setGoogleLinked(true);
        setAuthMode(null);
        setRegisterEmail("");`,
  "login menggunakan Google"
);

replaceOnce(
  "app",
  `      setUser(null);
      setFavorites([]);`,
  `      setUser(null);
      setGoogleLinked(false);
      setFavorites([]);`,
  "logout"
);

replaceOnce(
  "app",
  `<SiteHeader user={user} view={view} busy={busy}`,
  `<SiteHeader user={user} googleLinked={googleLinked} view={view} busy={busy}`,
  "header"
);

replaceOnce(
  "app",
  `            setUser(account);setRegisterEmail("");setAuthForm({display_name:"",email:"",password:""});`,
  `            setUser(account);setGoogleLinked(false);setRegisterEmail("");setAuthForm({display_name:"",email:"",password:""});`,
  "registrasi OTP"
);

// HEADER: Gunakan menu akun, bukan tombol Google permanen
replaceOnce(
  "header",
  `  user: User | null;
  view: View;`,
  `  user: User | null;
  googleLinked: boolean;
  view: View;`,
  "prop header"
);

replaceOnce(
  "header",
  `export default function SiteHeader({ user, view, busy, setView, setFormOpen, onLogin, onLogout, onLinkGoogle }: Props) {`,
  `export default function SiteHeader({ user, googleLinked, view, busy, setView, setFormOpen, onLogin, onLogout, onLinkGoogle }: Props) {`,
  "parameter header"
);

replaceOnce(
  "header",
  `          {user ? <>
            <span className="user-name" title={user.email}>{user.display_name}<small>{user.role === "owner" ? "Owner" : user.role === "admin" ? "Admin" : "Anggota"}</small></span>
            <GoogleAuthButton compact label="Hubungkan Google" busy={busy} onClick={onLinkGoogle} />
            <button className="button button-ghost" type="button" onClick={onLogout} disabled={busy}>Keluar</button>
          </> : <button className="button button-primary" type="button" onClick={onLogin}>Masuk / Daftar</button>}`,
  `          {user ? (
            <details className="ls-account-menu">
              <summary className="ls-account-trigger" aria-label="Buka pengaturan akun">
                <span className="ls-account-avatar" aria-hidden="true">{user.display_name.slice(0, 1).toUpperCase()}</span>
                <span className="ls-account-identity">
                  <strong>{user.display_name}</strong>
                  <small>{user.role === "owner" ? "Owner" : user.role === "admin" ? "Admin" : "Anggota"}</small>
                </span>
                <span className="ls-account-chevron" aria-hidden="true">⌄</span>
              </summary>

              <div className="ls-account-dropdown">
                <p className="ls-account-kicker">PENGATURAN AKUN</p>
                <strong className="ls-account-email" title={user.email}>{user.email}</strong>

                {googleLinked ? (
                  <p className="ls-account-connected">✓ Google terhubung</p>
                ) : (
                  <div className="ls-account-link">
                    <p>Hubungkan Google jika ingin bisa masuk tanpa mengetik password. Opsional.</p>
                    <GoogleAuthButton compact label="Hubungkan Google" busy={busy} onClick={onLinkGoogle} />
                  </div>
                )}

                <button
                  className="ls-account-logout"
                  type="button"
                  onClick={onLogout}
                  disabled={busy}
                >
                  Keluar dari akun
                </button>
              </div>
            </details>
          ) : (
            <button className="button button-primary" type="button" onClick={onLogin}>
              Masuk / Daftar
            </button>
          )}`,
  "menu akun"
);

// STYLE: Mengikuti Light/Dark LembaraSmart v5
next.css += `
/* LembaraSmart - Account Menu */
.ls-account-menu {
  position: relative;
  min-width: 0;
}

.ls-account-trigger {
  display: flex;
  align-items: center;
  gap: 9px;
  cursor: pointer;
  list-style: none;
  border: 1px solid var(--ls-border);
  border-radius: 10px;
  padding: 6px 10px 6px 6px;
  background: var(--ls-paper);
  color: var(--ls-navy);
  min-height: 43px;
}

.ls-account-trigger::-webkit-details-marker {
  display: none;
}

.ls-account-menu[open] .ls-account-trigger,
.ls-account-trigger:hover {
  border-color: var(--ls-blue);
}

.ls-account-trigger:focus-visible {
  outline: 2px solid var(--ls-blue);
  outline-offset: 3px;
}

.ls-account-avatar {
  display: grid;
  place-items: center;
  width: 31px;
  height: 31px;
  flex: 0 0 31px;
  border-radius: 8px;
  background: var(--ls-brand-navy);
  color: white;
  font-size: 13px;
  font-weight: 750;
}

.ls-account-identity {
  min-width: 0;
  max-width: 122px;
  line-height: 1.3;
}

.ls-account-identity strong {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
}

.ls-account-identity small {
  display: block;
  font-size: 10px;
  color: var(--ls-muted);
}

.ls-account-chevron {
  color: var(--ls-muted);
  font-size: 17px;
}

.ls-account-dropdown {
  position: absolute;
  top: calc(100% + 10px);
  right: 0;
  z-index: 30;
  width: min(318px, calc(100vw - 26px));
  padding: 18px;
  background: var(--ls-paper);
  border: 1px solid var(--ls-border);
  border-radius: 14px;
  box-shadow: 0 16px 38px var(--ls-shadow);
  color: var(--ls-navy);
}

.ls-account-kicker {
  font-size: 10px;
  letter-spacing: 0.1em;
  color: var(--ls-blue);
  margin: 0 0 8px;
  font-weight: 700;
}

.ls-account-email {
  font-size: 12px;
  overflow-wrap: anywhere;
}

.ls-account-connected {
  display: block;
  margin: 15px 0;
  padding: 10px;
  border-radius: 8px;
  border: 1px solid var(--ls-border);
  color: var(--ls-success);
  font-weight: 700;
  font-size: 12px;
  background: var(--ls-elevated);
}

.ls-account-link {
  margin-top: 15px;
  padding: 12px;
  border-radius: 10px;
  border: 1px solid var(--ls-border);
}

.ls-account-link p {
  font-size: 12px;
  color: var(--ls-muted);
  margin: 0 0 10px;
  line-height: 1.5;
}

.ls-account-link .google-auth-button {
  border-color: var(--ls-border);
  background: var(--ls-elevated);
  color: var(--ls-navy);
}

.ls-account-logout {
  display: block;
  width: 100%;
  margin-top: 14px;
  text-align: left;
  padding: 11px 12px;
  border-radius: 8px;
  border: 1px solid var(--ls-border);
  background: transparent;
  color: var(--ls-navy);
  font-weight: 600;
  cursor: pointer;
}

.ls-account-logout:hover {
  background: var(--ls-elevated);
}

.ls-account-logout:disabled {
  opacity: .6;
  cursor: not-allowed;
}

@media(max-width:700px) {
  .ls-account-identity,
  .ls-account-chevron {
    display: none;
  }

  .ls-account-trigger {
    padding: 5px;
    min-height: 40px;
  }
}
`;

// Backup dahulu, kemudian tulis semua file
const timestamp = new Date()
  .toISOString()
  .replace(/[:.]/g, "-");

const backupRoot = path.resolve(
  "backup-alur-akun-" + timestamp
);

fs.mkdirSync(backupRoot, { recursive: true });

for (const [key, rel] of Object.entries(files)) {
  const target = path.resolve(rel);
  const backup = path.join(backupRoot, rel);

  fs.mkdirSync(path.dirname(backup), {
    recursive: true
  });

  fs.copyFileSync(target, backup);
}

for (const [key, rel] of Object.entries(files)) {
  fs.writeFileSync(path.resolve(rel), next[key], "utf8");
  console.log("OK " + rel);
}

console.log("\\nSelesai. Backup: " + backupRoot);
console.log("Jalankan: npm run build");
