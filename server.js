// კვალი — ისტორიული დეტექტივი. Node.js-ის ჩაშენებული მოდულებით, დამატებითი პაკეტების გარეშე.
const http = require("http"), fs = require("fs"), path = require("path"), os = require("os"), crypto = require("crypto");
const { exec } = require("child_process");

const ROOT = __dirname, PUB = path.join(ROOT, "dist"), DATA = path.join(ROOT, "data.json");
const BANK = JSON.parse(fs.readFileSync(path.join(ROOT, "questions.json"), "utf8")).sets;
let PORT = +process.env.PORT || 3000;
const CLUE_TIME = (+process.env.CLUE_SEC || 60) * 1000;   // მოსაფიქრებელი დრო თითო მინიშნებაზე (წამი)
const RANDOM_TIMES = [60, 30, 20, 10];   // რენდომ კრებულის დრო მინიშნებაზე (წამი): 1 წთ, 30, 20, 10
const RANDOM_MIX = { easy: 8, medium: 8, hard: 8, georgia: 1, science: 1, religion: 1, movies: 1, music: 1, photo: 1 };   // რენდომში მხოლოდ ეს კრებულები და კითხვების რაოდენობა
const SECOND_CHANCE = 0.5;     // ქულა მეორე ცდით სწორ პასუხზე
const HOST_KEY = process.env.HOST_KEY || "";   // ონლაინ: წამყვანის პაროლი, /host?key=... ერთხელ შეყვანისთვის

// ---------- state ----------
const fresh = () => ({ gid: crypto.randomBytes(4).toString("hex"), r: 0, set: null, qi: null, k: 0, open: false, reveal: false, until: 0, paused: 0, used: [], rnd: null, teams: {}, given: {} });
let S = fresh();
try { S = { ...fresh(), ...JSON.parse(fs.readFileSync(DATA, "utf8")) }; } catch {}
// random pack: easy/medium/hard tiers in equal parts + RANDOM_MIX questions per allowed set, never repeating asked ones
const shuf = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function drawRandom() {
  const keys = [];
  for (const b of BANK) {
    const n = RANDOM_MIX[b.id]; if (!n) continue;
    const all = b.items.map((_, i) => b.id + ":" + i), fresh = all.filter(k => !S.used.includes(k));
    keys.push(...shuf(fresh.length >= n ? fresh : all).slice(0, n));   // shortcut: pack exhausted -> repeats allowed
  }
  S.rnd = shuf(keys);
}
function syncRandom() {
  if (!S.rnd) drawRandom();
  const items = S.rnd.map(k => { const [id, i] = k.split(":"), b = BANK.find(x => x.id === id); return { ...b.items[+i], from: b.name }; });
  const at = BANK.findIndex(b => b.id === "random"), pack = { id: "random", name: "🎲 რენდომ", t: RANDOM_TIMES, items };
  if (at < 0) BANK.unshift(pack); else BANK[at] = pack;
}
let saveT;
const save = () => { clearTimeout(saveT); saveT = setTimeout(() => fs.writeFile(DATA, JSON.stringify(S), () => {}), 200); };

syncRandom();
// broadcast once more when the countdown hits zero so every screen locks
let tickT;
function armTimer() { clearTimeout(tickT); if (S.until) tickT = setTimeout(expire, Math.max(0, S.until - Date.now()) + 50); }
// time's up: open the next clue by itself; after the last one, answers simply close
function expire() {
  const x = q();
  if (S.r && x && S.open && !S.reveal && !S.paused && S.k > 0 && S.k < x.k.length && Date.now() >= S.until) { S.k++; S.until = Date.now() + clueMs(); armTimer(); }
  broadcast();
}
const timeLeft = () => S.paused || Math.max(0, S.until - Date.now());
const canAnswer = () => S.r && S.open && S.k > 0 && timeLeft() > 0 && !S.reveal;
const clueMs = () => ((BANK.find(b => b.id === S.set) || {}).t || [])[S.k - 1] * 1000 || CLUE_TIME;
const q = () => (BANK.find(b => b.id === S.set) || { items: [] }).items[S.qi];
const pts = id => Object.entries(S.given).reduce((s, [k, v]) => s + (k.endsWith("|" + id) ? v : 0), 0);
const board = () => Object.entries(S.teams).map(([id, t]) => ({ id, name: t.name, pts: pts(id), answered: !!t.ans[S.r] }))
  .sort((a, b) => b.pts - a.pts || a.name.localeCompare(b.name));

function ips() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces()))
    for (const a of list || []) if (a.family === "IPv4" && !a.internal) out.push({ name, ip: a.address });
  const rank = ip => ip.startsWith("192.168.") ? 0 : ip.startsWith("10.") ? 1 : ip.startsWith("172.") ? 2 : 3;
  return out.sort((a, b) => rank(a.ip) - rank(b.ip) || /virtual|vethernet|wsl|vmware|vbox/i.test(a.name) - /virtual|vethernet|wsl|vmware|vbox/i.test(b.name));
}

const isRemote = u => /^https?:\/\//i.test(u);
const proxyUrl = (u, extra = "") => !u ? "" : isRemote(u) ? `/api/img?v=${S.gid}&r=${S.r}${extra}` : u;
const isAudio = u => /\.(mp3|m4a|aac|ogg|wav)(\?|$)/i.test(u);
const clueUrl = (ic, i, extra = "") => isRemote(ic) ? proxyUrl(ic, extra + "&c=" + i + (isAudio(ic) ? "&a=1" : "")) : ic;
const imgCache = new Map();
function loadImg(url) {
  if (imgCache.has(url)) return imgCache.get(url);
  if (imgCache.size > 60) imgCache.delete(imgCache.keys().next().value);
  const p = fetch(url, { headers: { "User-Agent": "KvaliTriviaGame/1.0 (https://github.com/kvali)" }, signal: AbortSignal.timeout(12000) })
    .then(async r => {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return { type: r.headers.get("content-type") || "image/jpeg", buf: Buffer.from(await r.arrayBuffer()) };
    })
    .catch(e => { imgCache.delete(url); throw e; });
  imgCache.set(url, p);
  return p;
}

function pub() {
  const x = q();
  const clues = S.r && x ? x.k.slice(0, S.k).map(([ic, t], i) => [clueUrl(ic, i), t]) : [];
  return {
    r: S.r, open: S.open, left: timeLeft(), paused: !!S.paused, total: clueMs(), accepting: !!canAnswer(), cat: S.r && x ? x.c : "",
    clues, img: S.r && x && (S.k || S.reveal) ? proxyUrl(x.img) : "",
    reveal: S.reveal && x ? { a: x.a, w: x.w } : null, board: board(), port: PORT, ips: ips().map(i => i.ip),
  };
}
function hostView() {
  const x = q();
  const current = x ? {
    ...x,
    img: proxyUrl(x.img, "&host=1"),
    k: x.k.map(([ic, t], i) => [clueUrl(ic, i, "&host=1"), t]),
  } : null;
  return {
    ...pub(), set: S.set, qi: S.qi, k: S.k, used: S.used, current,
    sets: BANK.map(b => ({ id: b.id, name: b.name, items: b.items.map(i => (i.from ? i.a + " · " + i.from : i.a) + (i.img ? " 📷" : "")) })),
    ips: ips(),
    rows: Object.entries(S.teams).sort((a, b) => a[1].at - b[1].at).map(([id, t]) => ({
      id, name: t.name, total: pts(id), ans: t.ans[S.r] || null, given: S.given[S.r + "|" + id] ?? null,
    })),
  };
}
function teamView(id) {
  const t = S.teams[id];
  return { ...pub(), me: t ? { id, name: t.name, ans: t.ans[S.r] || null, given: S.given[S.r + "|" + id] ?? null, pts: pts(id) } : null };
}

// ---------- live updates (server-sent events) ----------
const clients = new Set();
function push(c) { c.res.write("data: " + JSON.stringify(c.kind === "host" ? hostView() : c.kind === "team" ? teamView(c.id) : pub()) + "\n\n"); }
function broadcast() { save(); for (const c of clients) push(c); }
setInterval(() => { for (const c of clients) c.res.write(": ping\n\n"); }, 20000);

// ---------- helpers ----------
// a reverse proxy may connect from loopback, so a forwarded request never counts as local
const isLocal = req => !req.headers["x-forwarded-for"] && ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress);
const sha = s => crypto.createHash("sha256").update(String(s)).digest();
const keyOk = k => !!HOST_KEY && crypto.timingSafeEqual(sha(k), sha(HOST_KEY));
const cookieKey = req => decodeURIComponent((String(req.headers.cookie || "").match(/(?:^|;\s*)hk=([^;]*)/) || [])[1] || "");
const isHost = req => HOST_KEY ? keyOk(cookieKey(req)) : isLocal(req);
const send = (res, code, obj) => { res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }); res.end(JSON.stringify(obj)); };
const norm = s => String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const teamByToken = tok => Object.entries(S.teams).find(([, t]) => t.token === tok);
function body(req) {
  return new Promise(ok => { let d = ""; req.on("data", c => { d += c; if (d.length > 1e4) req.destroy(); }); req.on("end", () => { try { ok(JSON.parse(d || "{}")); } catch { ok({}); } }); });
}
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".ico": "image/x-icon" };
function file(res, name) {
  const p = path.join(PUB, name);
  if (!p.startsWith(PUB)) return send(res, 404, {});
  fs.readFile(p, (e, d) => { if (e) return send(res, 404, { error: "not found" }); res.writeHead(200, { "Content-Type": TYPES[path.extname(p)] || "application/octet-stream", "Cache-Control": name.startsWith("assets/") ? "public, max-age=31536000, immutable" : "no-cache" }); res.end(d); });
}

// ---------- host actions (only from this computer) ----------
const HOST = {
  show({ set, qi }) {
    const b = BANK.find(x => x.id === set); if (!b || !b.items[qi]) return "კითხვა ვერ მოიძებნა";
    Object.assign(S, { r: S.r + 1, set, qi: +qi, k: 0, open: true, reveal: false, until: 0, paused: 0 });
    for (const k of [set + ":" + qi, set === "random" && S.rnd[qi]]) if (k && !S.used.includes(k)) S.used.push(k);
    const it = b.items[qi];
    if (isRemote(it.img)) loadImg(it.img).catch(() => {});
    for (const [ic] of it.k) if (isRemote(ic)) loadImg(ic).catch(() => {});
  },
  clue() { const x = q(); if (!x || S.k >= x.k.length) return "მინიშნებები აღარ არის"; S.k++; S.paused = 0; S.until = Date.now() + clueMs(); armTimer(); },
  time({ sec }) {
    const v = Number(sec); if (!S.r || !S.k || S.reveal || !Number.isFinite(v) || Math.abs(v) > 600) return "დროს ვერ შევცვლი";
    if (S.paused) S.paused += v * 1000; else { S.until = Math.max(Date.now(), S.until) + v * 1000; armTimer(); }
  },
  pause() { const l = timeLeft(); if (S.paused || !l) return "ტაიმერი არ მუშაობს"; S.paused = l; S.until = 0; clearTimeout(tickT); },
  resume() { if (!S.paused) return "პაუზა არ არის"; S.until = Date.now() + S.paused; S.paused = 0; armTimer(); },
  verdict({ id, ok }) {
    const t = S.teams[id], a = t && t.ans[S.r]; if (!a) return "პასუხი ვერ მოიძებნა";
    const last = a[a.length - 1]; last.verdict = !!ok;
    S.given[S.r + "|" + id] = ok ? (a.length === 1 ? Math.max(0, 5 - last.clue) : SECOND_CHANCE) : 0;
  },
  shuffle() { Object.assign(S, { r: S.r + 1, set: null, qi: null, k: 0, open: false, reveal: false, until: 0, paused: 0 }); clearTimeout(tickT); S.rnd = null; syncRandom(); },
  open({ open }) { S.open = !!open; },
  reveal() { if (!q()) return "კითხვა არ არის"; S.reveal = true; S.open = false; S.until = 0; S.paused = 0; clearTimeout(tickT); },
  score({ id, pts }) {
    if (!S.teams[id] || !S.r) return "გუნდი ვერ მოიძებნა";
    const v = Number(pts); if (!Number.isFinite(v) || v < -10 || v > 20 || Math.round(v * 2) !== v * 2) return "ქულა უნდა იყოს -10-დან 20-მდე, 0.5-ის ბიჯით";
    S.given[S.r + "|" + id] = v;
    const a = S.teams[id].ans[S.r]; if (a) a[a.length - 1].verdict = v > 0; // the team sees right/wrong
  },
  remove({ id }) { delete S.teams[id]; for (const k of Object.keys(S.given)) if (k.endsWith("|" + id)) delete S.given[k]; },
  reset({ teams }) { const keep = teams ? {} : S.teams; S = { ...fresh(), teams: keep }; syncRandom(); },
};
function setName(id, name) {
  name = String(name || "").replace(/\s+/g, " ").trim();
  if (name.length < 2 || name.length > 24) return { error: "სახელი უნდა იყოს 2-დან 24 სიმბოლომდე" };
  if (Object.entries(S.teams).some(([i, t]) => i !== id && norm(t.name) === norm(name))) return { error: "ეს სახელი უკვე დაკავებულია" };
  if (S.teams[id]) S.teams[id].name = name;
  return { name };
}

// ---------- server ----------
const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://x"), p = u.pathname;
  try {
    if (req.method === "GET") {
      if (p === "/" || p === "/play" || p === "/screen") return file(res, "index.html");
      if (p === "/host") {
        const raw = u.searchParams.get("key");
        // a pasted base64 key (Render's generated HOST_KEY) arrives with its "+" turned into spaces
        const k = raw != null && !keyOk(raw) ? raw.replace(/ /g, "+") : raw;
        if (k != null && keyOk(k)) {
          const secure = req.headers["x-forwarded-proto"] === "https" ? "; Secure" : "";
          res.writeHead(302, { Location: "/host", "Set-Cookie": `hk=${encodeURIComponent(k)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000${secure}` });
          return res.end();
        }
        return isHost(req) ? file(res, "index.html") : send(res, 403, { error: HOST_KEY ? "გახსენი /host?key=შენი_პაროლი" : "წამყვანის პანელი მხოლოდ სერვერის კომპიუტერიდან იხსნება" });
      }
      if (p === "/api/img") {
        const x = q();
        if (!S.r || !x || +u.searchParams.get("r") !== S.r) return send(res, 404, {});
        const host = isHost(req), ci = u.searchParams.get("c");
        if (!host && !(S.k || S.reveal)) return send(res, 403, {});
        if (ci != null && !host && (+ci < 0 || +ci >= S.k)) return send(res, 403, {});
        const src = ci != null ? (x.k[+ci] || [])[0] : x.img;
        if (!isRemote(src)) return send(res, 404, {});
        try {
          const { type, buf } = await loadImg(src);
          const h = { "Content-Type": u.searchParams.get("a") ? (/\.mp3(\?|$)/i.test(src) ? "audio/mpeg" : "audio/mp4") : type, "Cache-Control": "private, max-age=3600", "Accept-Ranges": "bytes" };
          const m = /^bytes=(\d*)-(\d*)/.exec(req.headers.range || ""); // Safari won't play audio without range replies
          if (m && (m[1] || m[2])) {
            const a = m[1] ? +m[1] : Math.max(0, buf.length - +m[2]), b = m[1] && m[2] ? Math.min(+m[2], buf.length - 1) : buf.length - 1;
            if (a > b) { res.writeHead(416, { "Content-Range": "bytes */" + buf.length }); return res.end(); }
            res.writeHead(206, { ...h, "Content-Range": `bytes ${a}-${b}/${buf.length}`, "Content-Length": b - a + 1 });
            return res.end(buf.subarray(a, b + 1));
          }
          res.writeHead(200, { ...h, "Content-Length": buf.length });
          return res.end(buf);
        } catch { return send(res, 502, {}); }
      }
      if (p === "/events") {
        const kind = u.searchParams.get("as");
        let c = { res, kind: "pub" };
        if (kind === "host") { if (!isHost(req)) return send(res, 403, {}); c.kind = "host"; }
        if (kind === "team") { const t = teamByToken(u.searchParams.get("token")); c = { res, kind: "team", id: t ? t[0] : null }; }
        res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store", Connection: "keep-alive", "X-Accel-Buffering": "no" });
        clients.add(c); push(c); req.on("close", () => clients.delete(c)); return;
      }
      return file(res, p.slice(1));
    }
    if (req.method === "POST") {
      const b = await body(req);
      if (p === "/api/join") {
        const prev = b.token && teamByToken(b.token);
        if (prev) { const r = setName(prev[0], b.name); if (r.error) return send(res, 400, r); broadcast(); return send(res, 200, { id: prev[0], token: b.token }); }
        const id = crypto.randomBytes(5).toString("hex"), token = crypto.randomBytes(16).toString("hex");
        const r = setName(null, b.name);
        if (r.error) return send(res, 400, r);
        S.teams[id] = { name: r.name, token, at: Date.now(), ans: {} };
        broadcast(); return send(res, 200, { id, token });
      }
      if (p === "/api/answer") {
        const t = teamByToken(b.token); if (!t) return send(res, 401, { error: "გუნდი ვერ მოიძებნა, შედი თავიდან" });
        const text = String(b.text || "").trim().slice(0, 80);
        if (!text) return send(res, 400, { error: "პასუხი ცარიელია" });
        if (!canAnswer()) return send(res, 409, { error: timeLeft() || !S.k ? "პასუხების მიღება ახლა დახურულია" : "დრო ამოიწურა" });
        const a = t[1].ans[S.r] || [];
        const second = a.length === 1 && a[0].verdict === false;
        if (a.length && !second) return send(res, 409, { error: a.length === 2 || a[0].verdict ? "ამ კითხვაზე ცდები ამოიწურა" : "პასუხი უკვე გაგზავნილია, დაელოდე წამყვანს" });
        a.push({ text, clue: S.k, at: Date.now(), verdict: null, match: (q().al || []).some(x => norm(text).includes(norm(x))) });
        t[1].ans[S.r] = a;
        broadcast(); return send(res, 200, { ok: true });
      }
      const m = p.match(/^\/api\/host\/(\w+)$/);
      if (m && HOST[m[1]]) {
        if (!isHost(req)) return send(res, 403, { error: "მხოლოდ წამყვანს შეუძლია" });
        const err = HOST[m[1]](b);
        if (typeof err === "string") return send(res, 400, { error: err });
        broadcast(); return send(res, 200, { ok: true });
      }
    }
    send(res, 404, { error: "not found" });
  } catch (e) { console.error(e); send(res, 500, { error: "server error" }); }
});

if (!fs.existsSync(path.join(PUB, "index.html"))) console.warn("\n  გვერდები აწყობილი არ არის. გაუშვი: npm install && npm run build\n");
armTimer();
function start() {
  server.once("error", e => { if (e.code === "EADDRINUSE" && !process.env.PORT && PORT < 3010) { PORT++; start(); } else { console.error(e.code === "EADDRINUSE" ? "  პორტი " + PORT + " დაკავებულია — ალბათ კვალი უკვე ჩართულია." : e.message); process.exit(1); } });
  server.listen(PORT, "0.0.0.0", () => {
    const ip = (ips()[0] || {}).ip || "localhost";
    console.log("\n  კვალი ჩაირთო!\n");
    console.log("  წამყვანის პანელი:  http://localhost:" + PORT + "/host");
    console.log("  დიდი ეკრანი:        http://localhost:" + PORT + "/screen");
    console.log("  მოთამაშეები:        http://" + ip + ":" + PORT + "   (ან დაასკანერონ QR)\n");
    console.log("  გასათიშად დააჭირე Ctrl+C\n");
    if (!process.env.NO_OPEN && !HOST_KEY) {
      const url = "http://localhost:" + PORT + "/host";
      exec(process.platform === "win32" ? `start "" "${url}"` : process.platform === "darwin" ? `open "${url}"` : `xdg-open "${url}"`);
    }
  });
}
start();
