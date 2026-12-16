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
export const isAudio = s => /[?&]a=1(&|$)|\.(mp3|m4a|aac|ogg|wav)$/i.test(s);
export const isImg = s => /^(https?:|\/)|\.(png|jpe?g|webp|gif|svg)$/i.test(s);

// open cards keep their key, so they don't re-animate on every update
export function Clues({ r, clues, auto }) {
  return (
    <div className="clues" id="clues">
      {[0, 1, 2, 3].map(i => clues[i]
        ? <div key={r + "o" + i} className="clue open"><div className="k"><span>მინიშნება {i + 1}</span><span>{4 - i} ქულა</span></div>{isAudio(clues[i][0]) ? <audio className="au" controls autoPlay={auto} preload="auto" src={clues[i][0]} /> : isImg(clues[i][0]) ? <img className="ph" src={clues[i][0]} alt="ფოტო მინიშნება" /> : <div className="ic">{clues[i][0]}</div>}<div className="t">{clues[i][1]}</div></div>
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
