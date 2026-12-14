/** Rules for a password a person picks (temporary ones are generated and long). */
export const MIN_PASSWORD = 10;

/** Guesses tried first in any spraying attack, plus local favourites. */
const COMMON = new Set([
  "1234567890", "12345678910", "0123456789", "qwertyuiop", "password1", "password123", "passw0rd123",
  "katasandi", "katasandi1", "katasandi123", "rahasia123", "bismillah", "bismillah1", "bismillah123",
  "indonesia", "indonesia1", "indonesia123", "jakarta123", "rumahsakit", "rumahsakit1", "rumahsakit123",
  "beruang123", "beruang1234", "perawat123", "dokter123", "admin12345", "admin123456", "welcome123",
  "iloveyou123", "sayang123", "merdeka45", "11111111111", "aaaaaaaaaa", "abcdefghij", "abc1234567",
]);

/** A reason in Indonesian when the password is weak, otherwise null. */
export function passwordProblem(password: string, username?: string | null) {
  if (password.length < MIN_PASSWORD) return `Kata sandi minimal ${MIN_PASSWORD} karakter.`;
  if (password.length > 128) return "Kata sandi maksimal 128 karakter.";
  const lower = password.toLowerCase();
  if (COMMON.has(lower) || /^(.)\1+$/.test(password)) return "Kata sandi ini terlalu umum. Pilih yang lain.";
  if (username && lower.includes(username.toLowerCase())) return "Kata sandi tidak boleh memuat username.";
  return null;
}
