/** Creates LOCAL-ONLY staff demo accounts for LembaraSmart D1.
 * Never upload the generated SQL, never run it with --remote.
 * Does not read .env.local, .dev.vars, or any existing credentials.
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const readline = require('node:readline/promises');
const sqlQuote = (text) => "'" + String(text).replaceAll("'", "''") + "'";
const accounts = [
  { display_name: 'LembaraSmart Owner', email: 'owner@example.com', role: 'user', first_login: 0 },
  { display_name: 'LembaraSmart Admin', email: 'admin@example.com', role: 'admin', first_login: 0 },
  { display_name: 'rexxazstore', email: 'rexxazstore@example.com', role: 'user', first_login: 0 },
];
(async () => {
  const io = readline.createInterface({input: process.stdin, output: process.stdout});
  let password;
  try {
    console.log('SEED DEMO LOKAL SAJA. Jangan dipakai pada D1 --remote / produksi.');
    console.log('Akun lama dan data buku tetap dipertahankan; Owner lokal akan dipindahkan ke owner@example.com.');
    console.log('Semua akun demo langsung siap login di localhost tanpa aktivasi email atau setup tambahan.');
    password = await io.question('Password sementara untuk 3 akun (minimal 10 karakter): ');
  } finally {
    io.close();
  }
  if (password.length < 10 || password.length > 128) throw Error('Password harus 10–128 karakter.');
  const values = accounts.map(account => {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.pbkdf2Sync(password, salt, 210000, 32, 'sha256').toString('hex');
    return `(${sqlQuote(account.display_name)},${sqlQuote(account.email)},${sqlQuote(hash)},${sqlQuote(salt)},${sqlQuote(account.role)},${account.first_login})`;
  });
  const where = accounts.map(a => sqlQuote(a.email)).join(',');
  const sql = `-- HANYA database D1 lokal. BUKAN --remote.\n
INSERT INTO users(display_name,email,password_hash,password_salt,role,must_complete_setup)
VALUES ${values.join(',\n')}
ON CONFLICT(email) DO UPDATE SET
 display_name=excluded.display_name,
 password_hash=excluded.password_hash,
 password_salt=excluded.password_salt,
 role=excluded.role,
 must_complete_setup=excluded.must_complete_setup;

-- Turunkan Owner lama menjadi anggota di database lokal tanpa menghapus data/riwayat.
UPDATE users SET role='user' WHERE id=(SELECT user_id FROM owner_accounts WHERE slot=1)
 AND email<>'owner@example.com';
INSERT INTO owner_accounts(slot,user_id)
SELECT 1,id FROM users WHERE email='owner@example.com'
ON CONFLICT(slot) DO UPDATE SET user_id=excluded.user_id;

DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE email IN (${where}));
DELETE FROM password_reset_codes WHERE user_id IN (SELECT id FROM users WHERE email IN (${where}));
DELETE FROM pending_account_emails WHERE user_id IN (SELECT id FROM users WHERE email IN (${where}));
DELETE FROM pending_registrations WHERE email IN (${where});
DELETE FROM firebase_identities WHERE user_id IN (SELECT id FROM users WHERE email IN (${where}));

SELECT u.email,CASE WHEN o.user_id IS NOT NULL THEN 'owner' ELSE u.role END AS akses,
 u.must_complete_setup AS perlu_aktivasi
FROM users u LEFT JOIN owner_accounts o ON o.user_id=u.id
WHERE u.email IN (${where}) ORDER BY u.id;
`;
  // Configure a development-only OTP secret when no local Worker secret exists.
  // Never read or overwrite an existing .dev.vars file or the user's .env.local.
  const localVars = path.join(process.cwd(), '.dev.vars');
  if (!fs.existsSync(localVars)) {
    const secret = crypto.randomBytes(48).toString('hex');
    fs.writeFileSync(localVars, `PASSWORD_RESET_SECRET=${secret}\n`, {mode: 0o600, flag: 'wx'});
    console.log('Secret OTP lokal baru dibuat di .dev.vars (tidak dikirim ke GitHub).');
  } else {
    console.log('.dev.vars sudah ada; tidak dibaca atau diubah. Pastikan PASSWORD_RESET_SECRET sudah disetel di sana.');
  }
  const filename = path.join(os.tmpdir(), 'lembarasmart-seed-local.sql');
  fs.writeFileSync(filename, sql, {mode:0o600});
  console.log('\nSQL seed lokal:', filename);
  console.log('Jalankan dari folder proyek:');
  console.log(`npx wrangler d1 execute lembarasmart-db --local --file "${filename}"`);
  console.log('Setelah berhasil, hapus SQL sementara karena mengandung hash password.');
})().catch(error => {console.error(error.message); process.exitCode=1;});
