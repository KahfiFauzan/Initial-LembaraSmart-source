/** Prepare the local-only OTP secret without printing it or touching existing values. */
const {randomBytes} = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const file = path.resolve(process.cwd(), ".dev.vars");
const existing = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
const found = existing.match(/^\s*PASSWORD_RESET_SECRET\s*=\s*(.*)$/m);
if (found) {
  const value = found[1].trim().replace(/^["']|["']$/g, "");
  if (value.length < 32) {
    console.error("PASSWORD_RESET_SECRET sudah ada, tetapi terlalu pendek. Perbaiki secara manual di .dev.vars (minimal 32 karakter).");
    process.exitCode = 1;
  } else {
    console.log("Secret lokal sudah ada. Tidak ada file yang diubah.");
  }
} else {
  const secret = randomBytes(48).toString("hex");
  const separator = existing && !existing.endsWith("\n") ? "\n" : "";
  fs.appendFileSync(file, separator + "PASSWORD_RESET_SECRET=" + secret + "\n", {mode: 0o600});
  console.log("Secret OTP lokal ditambahkan ke .dev.vars (tidak ditampilkan dan tidak dikirim ke GitHub).");
}
