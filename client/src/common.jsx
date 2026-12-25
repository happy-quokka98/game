// საერთო ნაწილები სამივე გვერდისთვის
import { useEffect, useMemo, useRef, useState } from "react";
import qrcode from "qrcode-generator";

export function Brand({ children }) {
  return (
    <div className="brand">
      <svg width="46" height="46" viewBox="0 0 64 64" aria-hidden="true"><circle cx="26" cy="26" r="17" fill="#f4e7c9" fillOpacity=".16" stroke="#e9b44c" strokeWidth="6" /><path d="M38 38l17 17" stroke="#e9b44c" strokeWidth="9" strokeLinecap="round" /><ellipse cx="21" cy="29" rx="3.2" ry="5" fill="#f4e7c9" /><ellipse cx="30" cy="22" rx="3.2" ry="5" fill="#f4e7c9" opacity=".7" /></svg>
      {children}
    </div>
  );
}

// live connection; EventSource reconnects by itself
export function useLive(url) {
  const [data, setData] = useState(null), [down, setDown] = useState(false);
  useEffect(() => {
    const es = new EventSource(url);
    es.onmessage = e => { setDown(false); setData(JSON.parse(e.data)); };
    es.onerror = () => setDown(true);
    return () => es.close();
  }, [url]);
  return [data, down];
}

export const ConnBar = ({ down }) => down ? <div className="conn">კავშირი გაწყდა, ვცდილობ ხელახლა დაკავშირებას…</div> : null;

export async function post(url, data) {
  try {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data || {}) });
    const j = await r.json().catch(() => ({}));
    return r.ok ? j : { error: j.error || "შეცდომა" };
  } catch { return { error: "სერვერთან კავშირი ვერ დამყარდა" }; }
}

// sound + vibration. Browsers allow sound only after a first tap, so the audio context wakes on the first gesture.
let ctx, active = false, muted = false;
try { muted = localStorage.getItem("kvali-mute") === "1"; } catch {}
const wake = () => { try { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); ctx.resume?.(); } catch {} };
addEventListener("pointerdown", wake); addEventListener("keydown", wake);
const CUES = {   // [frequencies, wave, vibration]
  clue: [[660, 880], "sine", 80], tick: [[1000], "square", 25], buzz: [[160, 120], "sawtooth", [300]],
  good: [[523, 659, 784], "triangle", [60, 40, 60]], bad: [[220, 165], "square", 250],
  reveal: [[440, 554, 659], "triangle", 120], fanfare: [[523, 659, 784, 1047, 1319], "triangle", [100, 50, 100, 50, 300]],
};
export function cue(name) {
  if (!active || muted) return;
  const [fs, wave, vib] = CUES[name];
  try { navigator.vibrate?.(vib); } catch {}
  if (!ctx || ctx.state !== "running") return;
  fs.forEach((f, i) => {
    const t = ctx.currentTime + i * (name === "tick" ? 0 : .13), o = ctx.createOscillator(), g = ctx.createGain();
    o.type = wave; o.frequency.value = f; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.18, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + (name === "tick" ? .06 : .3));
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + .35);
  });
}
// plays a cue when something changes in the live update: new clue, answer revealed, verdict on my answer, game over
export function useCues(d) {
  active = true;
  const prev = useRef(null);
  useEffect(() => {
    const ans = d.me && d.me.ans || [], last = ans[ans.length - 1];
    const cur = { r: d.r, k: d.clues.length, rev: !!d.reveal, over: !!d.over, v: last ? last.verdict : null, n: ans.length };
    const o = prev.current; prev.current = cur;
    if (!o) return;
    if (cur.over && !o.over) cue("fanfare");
    else if (cur.r === o.r && !cur.over) {
      if (typeof cur.v === "boolean" && (cur.v !== o.v || cur.n !== o.n)) cue(cur.v ? "good" : "bad");
      else if (cur.rev && !o.rev) cue("reveal");
      else if (cur.k > o.k) cue("clue");
    }
  }, [d]);
}
export function SndButton() {
  const [m, setM] = useState(muted);
  return <button className="ghost" aria-label="ხმა" onClick={() => { muted = !muted; setM(muted); wake(); try { localStorage.setItem("kvali-mute", muted ? "1" : "0"); } catch {} }} style={{ position: "fixed", left: 12, bottom: 56, zIndex: 8, fontSize: 14, minHeight: 36 }}>{m ? "🔇 ხმა გამორთულია" : "🔊 ხმა"}</button>;
}

// final screen: podium for the top three, then everyone else
export function Final({ board, meId, big }) {
  const medal = ["🥇", "🥈", "🥉"], mine = board.findIndex(t => t.id === meId);
  return (
    <div className={"final panel" + (big ? " big" : "")}>
      <div className="serif ttl">🏁 თამაში დასრულდა</div>
      {mine >= 0 && <div className="mine">შენი ადგილი: <b>{mine + 1}</b> · {board[mine].pts} ქულა</div>}
      <ol>{board.map((t, i) => <li key={t.id} className={(i < 3 ? "top " : "") + (t.id === meId ? "me" : "")}><span className="m">{medal[i] || i + 1}</span><span className="n">{t.name}</span><span className="p">{t.pts}</span></li>)}</ol>
    </div>
  );
}

// countdown: the server sends ms left, so clocks on phones don't need to match.
// stamp = the update object; a new one restarts the count from its `left`.
export function Timer({ left, total, paused, stamp, children, style }) {
  const at = useRef({});
  if (at.current.stamp !== stamp) at.current = { stamp, end: Date.now() + (left || 0) };
  const [, tick] = useState(0);
  useEffect(() => {
    if (!left || paused) return;
    const t = setInterval(() => { tick(x => x + 1); if (Date.now() >= at.current.end) clearInterval(t); }, 250);
    return () => clearInterval(t);
  }, [stamp, left, paused]);
  const ms = paused ? left || 0 : Math.max(0, at.current.end - Date.now()), s = Math.ceil(ms / 1000);
  const seen = useRef();
  useEffect(() => {
    if (left == null || paused) return;
    if (s <= 5 && s > 0 && seen.current !== s) cue("tick");
    if (s === 0 && seen.current > 0) cue("buzz");
    seen.current = s;
  });
  const cls = ["timer", left == null && "hidden", ms > 0 && s <= 10 && "low", ms === 0 && "over", paused && "paused"].filter(Boolean).join(" ");
  return (
    <div className={cls} style={style} id="timer">
      <span>⏱️</span>
      <span className="t">{ms ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}${paused ? " · პაუზა" : ""}` : "დრო ამოიწურა"}</span>
      {children}
      <i style={{ width: (100 * ms / total) + "%" }} />
    </div>
  );
}

// a clue's icon slot may hold a picture path or URL instead of an emoji
export const isVideo = s => /[?&]v=1(&|$)|\.(webm|ogv|mp4)$/i.test(s);
export const isAudio = s => /[?&]a=1(&|$)|\.(mp3|m4a|aac|ogg|wav)$/i.test(s);
// previews are 30s long; the game plays only the first 10
export function Clip({ src, auto }) {
  const stop = e => { if (e.target.currentTime >= 10) { e.target.pause(); e.target.currentTime = 0; } };
  return <audio className="au" controls autoPlay={auto} preload="auto" src={src + "#t=0,10"} onTimeUpdate={stop} />;
}
// short silent clip: loops, no sound, starts by itself where the browser allows it
export const Vid = ({ src, auto }) => <video className="vid" src={src} controls loop muted playsInline autoPlay={auto} preload="auto" />;
// auto mode status line for the lobby / header (empty when auto mode is off)
export function autoText(d) {
  const a = d.auto; if (!a || !a.on) return "";
  if (a.phase === "lobby") return `ავტომატური თამაში იწყება, როცა ${a.need} გუნდი შეიკრიბება · ახლა ${a.have}/${a.need}`;
  if (a.phase === "starting") return "ყველა შეიკრიბა! თამაში რამდენიმე წამში იწყება…";
  if (a.phase === "done") return "თამაში დასრულდა! ახალი თამაში მალე დაიწყება.";
  return `კითხვა ${a.n}/${a.of} · 30 წამი თითო მინიშნებაზე`;
}
export const qLabel = d => d.auto && d.auto.on && (d.auto.phase === "q" || d.auto.phase === "rev") ? `კითხვა ${d.auto.n}/${d.auto.of}` : `კითხვა ${d.r}`;
// browsers only allow fullscreen after a user gesture, so on a computer the first click/key opens it
export function useFullscreen() {
  const [fs, setFs] = useState(!!document.fullscreenElement);
  useEffect(() => {
    const desktop = matchMedia("(hover:hover) and (pointer:fine)").matches;
    const enter = () => { if (desktop && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {}); };
    const sync = () => setFs(!!document.fullscreenElement);
    const once = () => { enter(); off(); };
    const off = () => { removeEventListener("pointerdown", once); removeEventListener("keydown", once); };
    addEventListener("pointerdown", once); addEventListener("keydown", once); document.addEventListener("fullscreenchange", sync);
    return () => { off(); document.removeEventListener("fullscreenchange", sync); };
  }, []);
  return fs;
}
export function FsButton({ fs }) {
  return fs ? null : <button className="ghost" onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})} style={{ position: "fixed", left: 12, bottom: 12, zIndex: 8, fontSize: 14, minHeight: 36 }}>⛶ სრული ეკრანი</button>;
}
export const isImg = s => /^(https?:|\/)|\.(png|jpe?g|webp|gif|svg)$/i.test(s);

// open cards keep their key, so they don't re-animate on every update
export function Clues({ r, clues, auto }) {
  return (
    <div className="clues" id="clues">
      {[0, 1, 2, 3].map(i => clues[i]
        ? <div key={r + "o" + i} className="clue open"><div className="k"><span>მინიშნება {i + 1}</span><span>{4 - i} ქულა</span></div>{isAudio(clues[i][0]) ? <Clip src={clues[i][0]} auto={auto} /> : isVideo(clues[i][0]) ? <Vid src={clues[i][0]} auto /> : isImg(clues[i][0]) ? <img className="ph" src={clues[i][0]} alt="ფოტო მინიშნება" /> : clues[i][0] ? <div className="ic">{clues[i][0]}</div> : null}<div className="t">{clues[i][1]}</div></div>
        : <div key={r + "s" + i} className="clue shut"><b>?</b><span>{4 - i} ქულა</span></div>)}
    </div>
  );
}

export function Board({ board, meId, showAnswered }) {
  return (
    <ol className="board">
      {board.length ? board.map((t, i) => (
        <li key={t.id} className={t.id === meId ? "me" : ""}>
          <span className="r">{i + 1}</span>
          {showAnswered && t.answered && <span className="dot" title="უპასუხა" />}
          <span className="n">{t.name}</span><span className="p">{t.pts}</span>
        </li>
      )) : <li className="mute">ჯერ გუნდები არ შემოსულან.</li>}
    </ol>
  );
}

// blurred photo mode: the picture sharpens with every clue and is clear once the answer is revealed
const BLUR = [0, 28, 18, 10, 4];
export function Photo({ img, k, reveal }) {
  if (!img) return null;
  return <div className="photo"><img src={img} alt="ბუნდოვანი ფოტო" style={{ filter: `blur(${reveal ? 0 : BLUR[k] ?? 0}px)` }} /></div>;
}

export function Reveal({ reveal, big }) {
  if (!reveal) return null;
  const H = big ? "h2" : "h3";
  return <div className="rev" id="rev"><div className="l">სწორი პასუხი</div><H>{reveal.a}</H><p>{reveal.w}</p></div>;
}

export function Qr({ url }) {
  const svg = useMemo(() => { const q = qrcode(0, "M"); q.addData(url); q.make(); return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); }, [url]);
  return <div className="qr" dangerouslySetInnerHTML={{ __html: svg }} />;
}

// online the join link is this site; on a LAN it's the computer's Wi-Fi address
export const online = !["localhost", "127.0.0.1"].includes(location.hostname);
export const joinUrl = (ip, port) => online ? location.origin + "/" : `http://${ip}:${port}/`;

// the host's choice of network address, shared with the big screen through localStorage
export function useStoredIp() {
  const read = () => { try { return localStorage.getItem("kvali-ip"); } catch { return null; } };
  const [ip, setIp] = useState(read);
  useEffect(() => {
    const f = e => { if (e.key === "kvali-ip") setIp(e.newValue); };
    addEventListener("storage", f); return () => removeEventListener("storage", f);
  }, []);
  return [ip, v => { try { localStorage.setItem("kvali-ip", v); } catch {} setIp(v); }];
}

// a button that needs a second click within 4 seconds
export function ConfirmButton({ label, armed: armedLabel, onConfirm, ...rest }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 4000); return () => clearTimeout(t); }, [armed]);
  return <button {...rest} onClick={() => { if (!armed) return setArmed(true); setArmed(false); onConfirm(); }}>{armed ? armedLabel : label}</button>;
}
