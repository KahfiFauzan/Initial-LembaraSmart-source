/**
 * Generate an isolated LOCAL-only cleanup for the [TEST] loan scenario seed.
 * It never connects to Cloudflare; the wrapper executes it with --local only.
 * The SQL rejects cleanup if tester accounts have been used on real records.
 */
const fs = require("node:fs");
const path = require("node:path");
const {scenarios,groups,STAFF,isbn13} = require("./build-local-loan-testcases.cjs");

const quote = value => "'" + String(value).replaceAll("'", "''") + "'";
const emails = [STAFF,...Object.values(groups)];
const isbnValues = scenarios.map((_,i)=>isbn13(i+1));
const emailList = emails.map(quote).join(",");
const isbnList = isbnValues.map(quote).join(",");
const testUserIds =
  "SELECT id FROM users WHERE email IN (" + emailList + ")";
const testBooks =
  "SELECT id FROM books WHERE isbn IN (" + isbnList + ")" +
  " AND author=" + quote("LembaraSmart • DATA UJI") +
  " AND title LIKE '[TEST] %'";
const fixtureLoans = "SELECT loan_id FROM local_loan_test_scenarios";
const testLoans = "SELECT id FROM loan_requests WHERE book_id IN (" + testBooks + ")";

function sql() {
  const guards = [
    "(SELECT COUNT(*) FROM local_loan_test_scenarios) NOT IN (0," + scenarios.length + ")",
    // No scenario mapping may point to a real book/borrower.
    "EXISTS(SELECT 1 FROM local_loan_test_scenarios s " +
      "LEFT JOIN loan_requests l ON l.id=s.loan_id " +
      "LEFT JOIN books b ON b.id=l.book_id " +
      "LEFT JOIN users u ON u.id=l.user_id " +
      "WHERE l.id IS NULL OR l.book_id NOT IN (" + testBooks + ")" +
      " OR u.email NOT IN (" + emailList + "))",
    // A real borrower must never have created a new, non-fixture loan on a test book.
    "EXISTS(SELECT 1 FROM loan_requests l WHERE l.book_id IN (" + testBooks +
      ") AND l.id NOT IN (" + fixtureLoans + "))",
    "EXISTS(SELECT 1 FROM favorites f WHERE f.book_id IN (" + testBooks +
      ") AND f.user_id NOT IN (" + testUserIds + "))",
    "EXISTS(SELECT 1 FROM favorites f WHERE f.user_id IN (" + testUserIds +
      ") AND f.book_id NOT IN (" + testBooks + "))",
    // A fixture login must never have made a real-book loan.
    "EXISTS(SELECT 1 FROM loan_requests l WHERE l.user_id IN (" + testUserIds + ")" +
      " AND l.id NOT IN (" + testLoans + "))",
    // A test Admin must not have approved/handled real loan requests.
    "EXISTS(SELECT 1 FROM loan_requests l WHERE l.approved_by IN (" +
      testUserIds + ") AND l.id NOT IN (" + testLoans + "))",
    // Never delete a test login that's actually become an Owner.
    "EXISTS(SELECT 1 FROM owner_accounts WHERE user_id IN (" + testUserIds + "))",
    "EXISTS(SELECT 1 FROM owner_role_audit " +
      "WHERE actor_id IN (" + testUserIds + ") OR target_id IN (" + testUserIds + "))",
    // Don't discard real workflow or staff review records.
    "EXISTS(SELECT 1 FROM book_change_requests c WHERE " +
      "(c.proposed_by IN (" + testUserIds + ") OR c.reviewed_by IN (" + testUserIds + "))" +
      " AND (c.loan_id IS NULL OR c.loan_id NOT IN (" + testLoans + "))" +
      " AND (c.book_id IS NULL OR c.book_id NOT IN (" + testBooks + ")))",
    "EXISTS(SELECT 1 FROM fine_payment_claims c WHERE c.reviewed_by IN (" +
      testUserIds + ") AND c.loan_id NOT IN (" + testLoans + "))",
    "EXISTS(SELECT 1 FROM book_damage_cases c WHERE " +
      "(c.reported_by IN (" + testUserIds + ") OR c.settled_by IN (" + testUserIds + "))" +
      " AND c.loan_id NOT IN (" + testLoans + "))",
    "EXISTS(SELECT 1 FROM book_loss_cases c WHERE " +
      "(c.reported_by IN (" + testUserIds + ") OR c.original_verified_by IN (" + testUserIds + "))" +
      " AND c.loan_id NOT IN (" + testLoans + "))",
    "EXISTS(SELECT 1 FROM book_loss_compensations c WHERE c.resolved_by IN (" +
      testUserIds + ") AND c.loan_id NOT IN (" + testLoans + "))",
    "EXISTS(SELECT 1 FROM admin_invitations WHERE invited_by IN (" + testUserIds +
      ") OR accepted_by IN (" + testUserIds + "))",
    "EXISTS(SELECT 1 FROM owner_invitations WHERE invited_by IN (" + testUserIds +
      ") OR accepted_by IN (" + testUserIds + "))",
    "EXISTS(SELECT 1 FROM library_payment_settings WHERE uploaded_by IN (" +
      testUserIds + "))",
    "EXISTS(SELECT 1 FROM admin_invitations WHERE invited_email IN (" + emailList + "))",
    "EXISTS(SELECT 1 FROM owner_invitations WHERE invited_email IN (" + emailList + "))",
    "EXISTS(SELECT 1 FROM users WHERE email IN (" + emailList +
      ") AND display_name NOT LIKE 'TEST / %')" 
  ];
  const statement = (table, predicate) => "DELETE FROM " + table + " WHERE " + predicate + ";";
  const forLoan = "loan_id IN (" + testLoans + ")";
  const lines = [
    "-- Generated cleanup for LOCAL D1 ONLY. Do not use --remote.",
    "-- Remove only 25 namespaced TEST scenario books and their related rows.",
    "-- Fails BEFORE deleting if tester accounts have touched real records.",
    "-- Requires initial seed table local_loan_test_scenarios to exist.",
    // A failed CHECK stops wrangler execution before the first deletion.
    "CREATE TABLE IF NOT EXISTS local_loan_cleanup_guard(ok INTEGER NOT NULL CHECK(ok=0));",
    "INSERT INTO local_loan_cleanup_guard(ok) SELECT CASE WHEN " +
      guards.join(" OR ") + " THEN 1 ELSE 0 END;",
    statement("book_change_requests",forLoan + " OR book_id IN (" + testBooks + ")"),
    statement("fine_payment_claims",forLoan),
    statement("book_loss_compensations",forLoan),
    statement("book_loss_cases",forLoan),
    statement("book_damage_cases",forLoan),
    statement("loan_reminder_steps",forLoan),
    statement("loan_reminders",forLoan),
    statement("loan_checkout_emails",forLoan),
    statement("user_notifications",forLoan),
    // The fixture map has an FK to loan_requests with ON DELETE RESTRICT.
    // Subsequent DELETEs continue selecting by test ISBN (not now-empty mapping).
    statement("local_loan_test_scenarios","loan_id IN (" + testLoans + ")"),
    statement("loan_requests","id IN (" + testLoans + ")"),
    statement("favorites","book_id IN (" + testBooks + ") OR user_id IN (" + testUserIds + ")"),
    statement("book_copies","book_id IN (" + testBooks + ")"),
    statement("books","id IN (" + testBooks + ")"),
    statement("pending_registrations","email IN (" + emailList + ")"),
    // Users cascade their own sessions, email OTPs and saved favorites.
    statement("users","id IN (" + testUserIds + ")"),
    "DROP TABLE IF EXISTS local_loan_cleanup_guard;",
    "SELECT 'testcases_removed' AS status," +
      "(SELECT COUNT(*) FROM local_loan_test_scenarios) AS remaining_scenarios," +
      "(SELECT COUNT(*) FROM books WHERE isbn IN (" + isbnList + ")" +
      " AND author=" + quote("LembaraSmart • DATA UJI") + ") AS remaining_test_books," +
      "(SELECT COUNT(*) FROM users WHERE email IN (" + emailList + ")) AS remaining_test_accounts;"
  ];
  return lines.join("\n") + "\n";
}

if (require.main === module) {
  try {
    const args = process.argv.slice(2);
    if (args.length !== 2 || args[0] !== "--output" || !path.isAbsolute(args[1])) {
      throw Error("Usage: node scripts/build-local-loan-testcases-cleanup.cjs --output <absolute-temp-file>");
    }
    fs.writeFileSync(args[1],sql(),{mode:0o600,flag:"w"});
    console.log("SQL cleanup HANYA untuk fixtures [TEST] lokal disiapkan.");
  } catch (error) {
    console.error(error.message);
    process.exitCode=1;
  }
}
module.exports={sql,emails,isbnValues};
