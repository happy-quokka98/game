// answer checking: the whole answer (minus filler words like "ეს არის") must equal an alias, with small typo tolerance.
// No substring matching, so listing many names in one answer can't win.
const norm = s => String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const FILLER = new Set(["ეს", "არის", "ალბათ", "იქნება", "ხომ", "the", "is", "it", "its", "this", "a", "an"]);
const core = s => String(s || "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w && !FILLER.has(w)).join("");

function lev(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
const typos = a => /^\d+$/.test(a) ? 0 : a.length <= 4 ? 0 : a.length <= 11 ? 1 : 2;   // allowed edits by alias length

// rivals: aliases of the other questions in the same pack; a typo-fix never turns a different known answer into this one
function isMatch(text, aliases, rivals = []) {
  const t = core(text) || norm(text);
  if (!t) return false;
  const key = a => core(a) || norm(a);
  if (aliases.some(al => key(al) === t)) return true;
  if (rivals.some(r => key(r) === t)) return false;
  return aliases.some(al => { const a = key(al), tol = typos(a); return a && tol && lev(t, a, tol) <= tol; });
}
module.exports = { norm, isMatch };
