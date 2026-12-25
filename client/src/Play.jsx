import { useEffect, useState } from "react";
import { Board, Brand, Clues, Final, FsButton, SndButton, useCues, useFullscreen, autoText, qLabel, ConnBar, Photo, Reveal, Timer, post, useLive } from "./common.jsx";
import "./play.css";

let saved = null;
try { saved = localStorage.getItem("kvali-token"); } catch {}

export default function Play() {
  const [token, setToken] = useState(saved);
  const [d, down] = useLive("/events?as=team&token=" + encodeURIComponent(token || ""));
  const fs = useFullscreen();
  useEffect(() => { document.title = "კვალი — მოთამაშე"; }, []);
  // keep the phone from auto-locking: a locked screen counts as leaving the page
  useEffect(() => {
    const lock = () => { if (document.visibilityState === "visible") navigator.wakeLock?.request("screen").catch(() => {}); };
    lock(); document.addEventListener("visibilitychange", lock);
    return () => document.removeEventListener("visibilitychange", lock);
  }, []);
  return <div className="p-play"><div className="wrap">{d?.me ? <Game d={d} token={token} /> : <Join token={token} onJoin={setToken} />}</div><FsButton fs={fs} /><SndButton /><ConnBar down={down} /></div>;
}

function Join({ token, onJoin }) {
  const [name, setName] = useState(""), [err, setErr] = useState("");
  async function submit(e) {
    e.preventDefault(); setErr("");
    const r = await post("/api/join", { name, token });
    if (r.error) return setErr(r.error);
    try { localStorage.setItem("kvali-token", r.token); } catch {}
    onJoin(r.token);
  }
  return (
    <section id="join">
      <Brand><div><b>კვალი</b><small>ისტორიული დეტექტივი</small></div></Brand>
      <div className="hero">
        <span className="serif">შემოუერთდი თამაშს</span>
        <span>ჩაწერე გუნდის სახელი. წამყვანი ამ სახელით დაინახავს შენს პასუხებს.</span>
        <span>კითხვის დროს გვერდს ნუ დატოვებ: თუ ფანჯარას დახურავ ან შეცვლი, იმ კითხვაზე პასუხს ვეღარ გაგზავნი.</span>
      </div>
      <form onSubmit={submit}>
        <input className="field" value={name} onChange={e => setName(e.target.value)} maxLength={24} placeholder="გუნდის სახელი" autoComplete="off" autoCapitalize="words" required />
        <button className="ok">შესვლა</button>
      </form>
      <div className="err" aria-live="polite">{err}</div>
    </section>
  );
}

function status(d, a, last, second, on) {
  if (!on || d.reveal && !a.length) return ["", ""];
  if (last && last.verdict === null) return [`გაგზავნილია: „${last.text}“. წამყვანი ამოწმებს…`, "sent"];
  if (last && last.verdict === true) return [`✅ სწორია! „${last.text}“ · +${d.me.given ?? (a.length === 1 ? Math.max(0, 5 - last.clue) : 0.5)} ქულა`, "good"];
  if (second) return [`❌ „${a[0].text}“ არასწორია (0 ქულა). გაქვს მეორე შანსი 0.5 ქულით.${d.accepting ? "" : " დაელოდე შემდეგ მინიშნებას."}`, "second"];
  if (a.length === 2) return [`❌ „${last.text}“ არასწორია · 0 ქულა. ამ კითხვაზე ცდები ამოიწურა.`, "bad"];
  if (!d.clues.length) return ["დაელოდე პირველ მინიშნებას…", ""];
  if (d.accepting) return [`ახლა სწორი პასუხი ${5 - d.clues.length} ქულა ღირს.${d.clues.length < 4 ? " დრო რომ ამოიწურება, შემდეგი მინიშნება თავისით გამოჩნდება." : ""}`, ""];
  return [d.reveal ? "" : d.open && d.clues.length < 4 ? "შემდეგი მინიშნება მალე გამოჩნდება…" : "პასუხების მიღება დახურულია.", ""];
}

function Game({ d, token }) {
  const [guess, setGuess] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  useCues(d);
  const on = d.r > 0, wide = matchMedia("(min-width:900px)").matches;
  // a = this team's attempts on the current question: [first, second?], verdict null = host still checking
  const a = d.me.ans || [], last = a[a.length - 1];
  const second = a.length === 1 && last.verdict === false;
  // leaving while a clue is on screen forfeits the question
  const live = on && d.clues.length > 0 && !d.reveal && !d.over;
  const [gone, setGone] = useState(0);
  useEffect(() => {
    if (!live) return;
    const leave = () => {
      if (document.visibilityState !== "hidden") return;
      setGone(d.r);
      navigator.sendBeacon("/api/away", JSON.stringify({ token, r: d.r }));   // still delivered while the page is closing
    };
    leave(); document.addEventListener("visibilitychange", leave);
    return () => document.removeEventListener("visibilitychange", leave);
  }, [live, d.r, token]);
  // the beacon is lost if the phone was offline: send it again once updates come back
  useEffect(() => { if (!d.r) setGone(0); else if (live && gone === d.r && !d.me.out) post("/api/away", { token, r: gone }); }, [d]);
  const out = d.me.out || (on && gone === d.r);
  const canAns = on && d.accepting && !out && (!a.length || second);
  useEffect(() => { if (canAns) setGuess(""); }, [canAns]);
  let [msg, cls] = status(d, a, last, second, on);
  if (out && !d.reveal && !d.over && (!a.length || second)) [msg, cls] = ["🚫 გვერდი დატოვე, ამ კითხვაზე პასუხს ვეღარ გაგზავნი.", "bad"];

  async function submit(e) {
    e.preventDefault(); setErr("");
    const text = guess.trim(); if (!text) return;
    setBusy(true);
    const r = await post("/api/answer", { token, text });
    setBusy(false);
    if (r.error) setErr(r.error);
  }

  return (
    <section id="game">
      <div className="top">
        <Brand><div className="me"><span>{d.me.name}</span><small>შენი გუნდი</small></div></Brand>
        <div className="score"><span>{d.me.pts}</span><small>ქულა</small></div>
      </div>

      <div className="gcols"><div className="gmain">
      {d.over ? <Final board={d.board} meId={d.me.id} /> : on ? (
        <div style={{ display: "grid", gap: 12 }}>
          <div className="qhead"><span className="serif">{qLabel(d)}</span><span className="chip">{d.cat}</span></div>
          <Timer left={d.clues.length && !d.reveal ? d.left : null} total={d.total} paused={d.paused} stamp={d}><span className="mute">მოსაფიქრებელი დრო</span></Timer>
          <Photo img={d.img} k={d.clues.length} reveal={d.reveal} />
              <Clues r={d.r} clues={d.clues} />
          <Reveal reveal={d.reveal} />
        </div>
      ) : (
        <div className="panel idle"><div className="serif">ველოდებით წამყვანს</div><div className="mute">{autoText(d) || "კითხვა მალე გამოჩნდება ამ ეკრანზე."}</div></div>
      )}

      </div>
      <div className="gside">
      {(msg || canAns || err) && <div id="ansbox">
        {msg && <div className={"status " + cls} aria-live="polite">{msg}</div>}
        {canAns && (
          <form id="ans" onSubmit={submit}>
            <input className="field" value={guess} onChange={e => setGuess(e.target.value)} maxLength={80} placeholder={second ? "მეორე ცდა (0.5 ქულა)" : "ვინ ან რა არის?"} autoComplete="off" />
            <button className="ok" disabled={busy}>გაგზავნა</button>
          </form>
        )}
        <div className="err" aria-live="polite">{err}</div>
      </div>}

      <details className="panel" open={wide}><summary>ცხრილი</summary><Board board={d.board} meId={d.me.id} /></details>
      </div></div>
    </section>
  );
}
