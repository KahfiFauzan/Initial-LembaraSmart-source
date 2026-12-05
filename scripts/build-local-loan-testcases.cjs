/**
 * Generate D1 LOCAL-only tester loan fixtures.
 * This only WRITES A SQL FILE. The PowerShell wrapper explicitly runs it with --local.
 * Each demo book and member is namespaced; existing real books, loans, sessions,
 * payments and role grants are never touched. Reruns do not reset scenario loans.
 */
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const DAY = 86400000;
const NOW = Date.now();
const RUN_ID = "ls-local-" + NOW + "-" + crypto.randomBytes(4).toString("hex");
const TEST_PASSWORD = crypto.randomBytes(12).toString("base64url") + "Aa1!";
const STAFF = "ls-test-admin@demo.invalid";
const groups = {
  A: "ls-test-a@demo.invalid",
  B: "ls-test-b@demo.invalid",
  C: "ls-test-c@demo.invalid",
  D: "ls-test-d@demo.invalid",
  E: "ls-test-e@demo.invalid",
  F: "ls-test-f@demo.invalid"
};

const scenarios = [
  {key:"menunggu-acc", g:"A", kind:"pending", days:3, label:"Menunggu ACC", requestedAgo:0.2},
  {key:"sudah-acc", g:"A", kind:"approved", days:7, label:"Sudah ACC, belum diserahkan", requestedAgo:0.2},
  {key:"sedang-dipinjam", g:"A", kind:"active", days:7, label:"Aktif, belum jatuh tempo", issuedAgo:1},
  {key:"sudah-dikembalikan", g:"B", kind:"returned", days:4, label:"Sudah dikembalikan tepat waktu", issuedAgo:3, returnedAgo:0.7},
  {key:"denda-kembali-1", g:"B", kind:"returned", days:3, label:"Dikembalikan terlambat 1 hari", overdue:1},
  {key:"denda-kembali-3", g:"B", kind:"returned", days:3, label:"Dikembalikan terlambat 3 hari", overdue:3},
  {key:"denda-kembali-5", g:"B", kind:"returned", days:3, label:"Dikembalikan terlambat 5 hari", overdue:5},
  {key:"denda-kembali-7", g:"B", kind:"returned", days:3, label:"Dikembalikan terlambat 7 hari", overdue:7},
  {key:"denda-kembali-11", g:"B", kind:"returned", days:3, label:"Dikembalikan terlambat 11 hari", overdue:11},
  {key:"grafik-14-hari", g:"B", kind:"returned", days:7, label:"Riwayat untuk grafik dua minggu", issuedAgo:15, returnedAgo:8},
  {key:"grafik-35-hari", g:"B", kind:"returned", days:7, label:"Riwayat untuk grafik bulan lalu", issuedAgo:36, returnedAgo:29},
  {key:"grafik-70-hari", g:"B", kind:"returned", days:7, label:"Riwayat untuk grafik dua bulan lalu", issuedAgo:71, returnedAgo:64},
  {key:"grafik-370-hari", g:"B", kind:"returned", days:7, label:"Riwayat untuk grafik tahun lalu", issuedAgo:371, returnedAgo:364},
  {key:"telat-1-hari", g:"C", kind:"active", days:2, label:"Sedang dipinjam, telat 1 hari", overdue:1},
  {key:"telat-3-hari", g:"C", kind:"active", days:3, label:"Sedang dipinjam, telat 3 hari", overdue:3},
  {key:"telat-5-hari", g:"C", kind:"active", days:5, label:"Sedang dipinjam, telat 5 hari", overdue:5},
  {key:"telat-7-hari", g:"D", kind:"active", days:7, label:"Sedang dipinjam, telat 7 hari", overdue:7},
  {key:"telat-11-hari", g:"D", kind:"active", days:7, label:"Sedang dipinjam, telat 11 hari (maksimum)", overdue:11},
  {key:"jatuh-tempo-besok", g:"D", kind:"active", days:7, label:"Jatuh tempo besok / pengingat H-1", issuedAgo:6},
  {key:"hilang-belum-bayar", g:"E", kind:"loss-open", days:7, label:"Buku hilang, tagihan Rp150.000", issuedAgo:1},
  {key:"rusak-belum-bayar", g:"E", kind:"damage-open", days:7, label:"Buku rusak, tagihan Rp150.000", issuedAgo:1},
  {key:"rusak-laporan-bayar", g:"E", kind:"damage-claim", days:7, label:"Buku rusak, klaim bayar menunggu", issuedAgo:1},
  {key:"hilang-sudah-bayar", g:"F", kind:"loss-paid", days:7, label:"Buku hilang, pembayaran Rp150.000 sudah diverifikasi (SIMULASI)", issuedAgo:5},
  {key:"hilang-diganti-asli", g:"F", kind:"loss-original", days:7, label:"Buku hilang, diganti buku asli", issuedAgo:5},
  {key:"rusak-sudah-bayar", g:"F", kind:"damage-paid", days:7, label:"Buku rusak, Rp150.000 diverifikasi (SIMULASI)", issuedAgo:5}
];

const q = value => "'" + String(value).replaceAll("'", "''") + "'";
const ms = value => Math.round(value);
const originalPrice = 120000;
const damageCharge = 150000;
function isbn13(index) {
  const prefix = "978000003" + String(index).padStart(3, "0");
  if (prefix.length !== 12) throw Error("Bad test ISBN prefix");
  const weighted = [...prefix].reduce((sum, n, i) => sum + Number(n) * (i % 2 ? 3 : 1), 0);
  return prefix + ((10 - weighted % 10) % 10);
}
function accountSql(email, label, role) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.pbkdf2Sync(TEST_PASSWORD, salt, 210000, 32, "sha256").toString("hex");
  return "INSERT INTO users(display_name,email,password_hash,password_salt,role,must_complete_setup) VALUES(" +
    [label,email,hash,salt,role].map(q).join(",") + ",0) " +
    "ON CONFLICT(email) DO UPDATE SET password_hash=excluded.password_hash," +
    "password_salt=excluded.password_salt,must_complete_setup=0;";
}
function derivedTimes(s) {
  const returnAt = s.kind === "returned" || s.kind.endsWith("-paid") || s.kind === "loss-original"
    ? NOW - ms((s.returnedAgo ?? 0.14) * DAY) : null;
  if (s.kind === "pending" || s.kind === "approved") {
    return {requested:NOW-ms((s.requestedAgo??0.2)*DAY), issued:null, due:null, returned:null, fine:0};
  }
  let issued, due;
  if (s.overdue) {
    due = (returnAt ?? NOW) - ms((s.overdue - 0.2) * DAY);
    issued = due - s.days * DAY;
  } else {
    issued = NOW - ms((s.issuedAgo ?? 2) * DAY);
    due = issued + s.days * DAY;
  }
  const fine = returnAt !== null && s.overdue
    ? Math.min(250000, Math.ceil((returnAt - due)/(2*DAY))*50000) : 0;
  return {requested:issued-ms(0.2*DAY),issued,due,returned:returnAt,fine};
}
function generate() {
  const sql = [
    "-- GENERATED LOCAL-ONLY TEST FIXTURES. NEVER RUN WITH --remote.",
    "-- Demo emails use .invalid and cannot receive real email.",
    "-- Payments marked verified are SYNTHETIC TEST RECORDS, NOT GoPay receipts.",
    "CREATE TABLE IF NOT EXISTS local_loan_test_scenarios (" +
      "scenario TEXT PRIMARY KEY, loan_id INTEGER NOT NULL UNIQUE REFERENCES loan_requests(id) ON DELETE RESTRICT," +
      "run_id TEXT NOT NULL, created_at INTEGER NOT NULL);"
  ];
  sql.push(accountSql(STAFF, "TEST / Admin Operasional", "admin"));
  for (const [code,email] of Object.entries(groups)) {
    sql.push(accountSql(email, "TEST / Anggota " + code, "user"));
  }
  for (let i = 0; i < scenarios.length; i++) {
    const s = scenarios[i], isbn = isbn13(i + 1);
    const t = derivedTimes(s);
    const mapping = "(SELECT loan_id FROM local_loan_test_scenarios WHERE scenario=" +
      q(s.key) + " AND run_id=" + q(RUN_ID) + ")";
    const before = "UPDATE loan_requests SET approved_at=" + (t.issued === null ? t.requested+300000 : t.issued-600000) +
      ",approved_by=(SELECT id FROM users WHERE email=" + q(STAFF) + ") WHERE id=" + mapping + ";";
    const loan = "INSERT INTO loan_requests(user_id,book_id,status,duration_days,requested_at) " +
      "SELECT u.id,b.id,'pending'," + s.days + "," + t.requested +
      " FROM users u JOIN books b ON b.isbn=" + q(isbn) +
      " WHERE u.email=" + q(groups[s.g]) +
      " AND NOT EXISTS(SELECT 1 FROM local_loan_test_scenarios WHERE scenario=" + q(s.key) + ");";
    sql.push(
      "-- " + s.key + ": " + s.label,
      "INSERT OR IGNORE INTO books(title,author,isbn,category,stock,replacement_price_idr) VALUES(" +
        [ "[TEST] " + s.label, "LembaraSmart • DATA UJI", isbn, "Lainnya" ].map(q).join(",") +
        ",2," + originalPrice + ");",
      loan,
      "INSERT OR IGNORE INTO local_loan_test_scenarios(scenario,loan_id,run_id,created_at) " +
        "SELECT " + q(s.key) + ",l.id," + q(RUN_ID) + "," + NOW +
        " FROM loan_requests l JOIN books b ON b.id=l.book_id JOIN users u ON u.id=l.user_id" +
        " WHERE b.isbn=" + q(isbn) + " AND u.email=" + q(groups[s.g]) +
        " ORDER BY l.id DESC LIMIT 1;"
    );
    if (s.kind !== "pending") sql.push(before);
    if (t.issued !== null) {
      sql.push("UPDATE loan_requests SET status='active'," +
        "copy_id=(SELECT id FROM book_copies WHERE book_id=loan_requests.book_id " +
          "AND retired_at IS NULL ORDER BY copy_number LIMIT 1)," +
        "issued_at=" + t.issued + ",due_at=" + t.due +
        " WHERE id=" + mapping + " AND status='pending';");
    }
    if (s.kind === "returned") {
      sql.push("UPDATE loan_requests SET status='returned',returned_at=" + t.returned +
        ",fine_idr=" + t.fine + " WHERE id=" + mapping + " AND status='active';");
    }
    if (s.kind.startsWith("loss-")) {
      const incidentAt = (t.returned ?? NOW) - ms(0.12 * DAY);
      sql.push(
        "INSERT OR IGNORE INTO book_loss_cases(loan_id,book_id,old_copy_id,old_copy_code,old_isbn," +
          "reported_by,reported_at,condition_note) SELECT l.id,l.book_id,l.copy_id,c.copy_code,b.isbn," +
          "(SELECT id FROM users WHERE email=" + q(STAFF) + ")," + incidentAt + "," +
          q("SIMULASI LOKAL – tidak ada buku sungguhan yang hilang") +
          " FROM loan_requests l JOIN book_copies c ON c.id=l.copy_id JOIN books b ON b.id=l.book_id" +
          " WHERE l.id=" + mapping + ";",
        "INSERT OR IGNORE INTO book_loss_compensations(loan_id,amount_idr,status,created_at)" +
          " SELECT " + mapping + ",150000,'open'," + incidentAt + " WHERE " + mapping + " IS NOT NULL;"
      );
    }
    if (s.kind.startsWith("damage-")) {
      const incidentAt = (t.returned ?? NOW) - ms(0.12 * DAY);
      sql.push(
        "INSERT OR IGNORE INTO book_damage_cases(loan_id,book_id,old_copy_id,old_copy_code," +
          "amount_idr,notes,reported_at,reported_by) SELECT l.id,l.book_id,l.copy_id,c.copy_code," +
          damageCharge + "," + q("SIMULASI LOKAL – buku contoh rusak") + "," + incidentAt +
          ",(SELECT id FROM users WHERE email=" + q(STAFF) + ")" +
          " FROM loan_requests l JOIN book_copies c ON c.id=l.copy_id WHERE l.id=" + mapping + ";"
      );
    }
    if (s.kind === "damage-claim" || s.kind === "damage-paid" || s.kind === "loss-paid") {
      const amount = s.kind === "loss-paid" ? 150000 : damageCharge;
      const verified = s.kind !== "damage-claim";
      sql.push("INSERT INTO fine_payment_claims(loan_id,user_id,claimed_idr,reference,submitted_at,status," +
        "reviewed_by,reviewed_at,review_note) SELECT l.id,l.user_id," + amount + "," +
        q("TEST-LOCAL-" + s.key.toUpperCase()) + "," + (NOW - ms(.1*DAY)) + "," +
        q(verified ? "verified":"submitted") + "," +
        (verified ? "(SELECT id FROM users WHERE email=" + q(STAFF) + ")," + (NOW-ms(.09*DAY)) : "NULL,NULL") +
        "," + q(verified ? "SIMULASI SAJA: bukan dana merchant sungguhan" : "Menunggu verifikasi (TEST)") +
        " FROM loan_requests l WHERE l.id=" + mapping + ";");
    }
    if (s.kind === "loss-paid") {
      sql.push(
        "UPDATE book_copies SET retired_at=" + t.returned +
          " WHERE id=(SELECT copy_id FROM loan_requests WHERE id=" + mapping + ") AND retired_at IS NULL;",
        "UPDATE book_loss_compensations SET status='paid',resolved_at=" + t.returned +
          ",resolved_by=(SELECT id FROM users WHERE email=" + q(STAFF) + ")" +
          " WHERE loan_id=" + mapping + " AND status='open';",
        "UPDATE book_loss_cases SET status='replaced',resolved_at=" + t.returned +
          " WHERE loan_id=" + mapping + " AND status='reported';",
        "UPDATE loan_requests SET status='returned',returned_at=" + t.returned +
          ",fine_idr=0 WHERE id=" + mapping + " AND status='active';"
      );
    }
    if (s.kind === "loss-original") {
      sql.push(
        "INSERT OR IGNORE INTO book_copies(book_id,copy_number,copy_code) SELECT b.id," +
          "COALESCE((SELECT MAX(copy_number) FROM book_copies WHERE book_id=b.id),0)+1," +
          "printf('LSB-%06d-%04d',b.id," +
          "COALESCE((SELECT MAX(copy_number) FROM book_copies WHERE book_id=b.id),0)+1)" +
          " FROM books b WHERE b.isbn=" + q(isbn) +
          " AND EXISTS(SELECT 1 FROM local_loan_test_scenarios WHERE scenario=" +
            q(s.key) + " AND run_id=" + q(RUN_ID) + ");",
        "UPDATE book_copies SET retired_at=" + t.returned +
          " WHERE id=(SELECT copy_id FROM loan_requests WHERE id=" + mapping + ");",
        "UPDATE book_loss_cases SET status='replaced',resolved_at=" + t.returned +
          ",replacement_copy_id=(SELECT id FROM book_copies WHERE book_id=book_loss_cases.book_id" +
            " AND retired_at IS NULL ORDER BY copy_number DESC LIMIT 1)," +
          "replacement_copy_code=(SELECT copy_code FROM book_copies WHERE book_id=book_loss_cases.book_id" +
            " AND retired_at IS NULL ORDER BY copy_number DESC LIMIT 1)," +
          "replacement_isbn=" + q(isbn) + ",replacement_store=" + q("Gramedia (TEST)") +
          ",purchase_receipt_number=" + q("TEST-NOTA-BUKAN-ASLI") +
          ",original_verified_by=(SELECT id FROM users WHERE email=" + q(STAFF) + ")" +
          " WHERE loan_id=" + mapping + " AND status='reported';",
        "UPDATE book_loss_compensations SET status='waived',resolved_at=" + t.returned +
          ",resolved_by=(SELECT id FROM users WHERE email=" + q(STAFF) + ")" +
          " WHERE loan_id=" + mapping + " AND status='open';",
        "UPDATE loan_requests SET status='returned',returned_at=" + t.returned +
          ",fine_idr=0 WHERE id=" + mapping + " AND status='active';",
        "UPDATE books SET stock=stock+1 WHERE isbn=" + q(isbn) +
          " AND EXISTS(SELECT 1 FROM local_loan_test_scenarios WHERE scenario=" +
          q(s.key) + " AND run_id=" + q(RUN_ID) + ");"
      );
    }
    if (s.kind === "damage-paid") {
      sql.push(
        "UPDATE book_copies SET retired_at=" + t.returned +
          " WHERE id=(SELECT copy_id FROM loan_requests WHERE id=" + mapping + ");",
        "UPDATE book_damage_cases SET status='settled',settled_at=" + t.returned +
          ",settled_by=(SELECT id FROM users WHERE email=" + q(STAFF) + ")" +
          " WHERE loan_id=" + mapping + " AND status='reported';",
        "UPDATE loan_requests SET status='returned',returned_at=" + t.returned +
          ",fine_idr=0 WHERE id=" + mapping + " AND status='active';"
      );
    }
    sql.push("INSERT OR IGNORE INTO user_notifications(user_id,loan_id,kind,title,body,created_at)" +
      " SELECT l.user_id,l.id,'local-demo-scenario'," + q("TESTCASE / " + s.label) +
      "," + q("Data ini hanya simulasi D1 lokal, bukan transaksi asli.") + "," + NOW +
      " FROM loan_requests l WHERE l.id=" + mapping + ";");
  }
  sql.push("SELECT s.scenario,u.email AS tester,b.title,l.status,l.approved_at,l.due_at," +
    "l.fine_idr FROM local_loan_test_scenarios s " +
    "JOIN loan_requests l ON l.id=s.loan_id JOIN users u ON u.id=l.user_id " +
    "JOIN books b ON b.id=l.book_id ORDER BY u.email,s.scenario;");
  return sql.join("\n") + "\n";
}
if (require.main === module) {
  try {
    const args = process.argv.slice(2);
    if (args.length < 2 || args[0] !== "--output" || !path.isAbsolute(args[1])) {
      throw Error("Usage: node scripts/build-local-loan-testcases.cjs --output <absolute-temp-file> [--quiet]");
    }
    fs.writeFileSync(args[1], generate(), {flag:"w",mode:0o600});
    if (!args.includes("--quiet")) {
      console.log("Akun TEST A-F dan Admin TEST memakai password sementara ini:");
      console.log(TEST_PASSWORD);
      console.log("Catat password sekarang. Seed berikutnya akan mereset HANYA akun tester .invalid.");
      console.log("Email: " + Object.values(groups).join(", ") + ", " + STAFF);
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode=1;
  }
}
module.exports = {scenarios,groups,STAFF,isbn13,generate};
