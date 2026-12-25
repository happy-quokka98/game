import { useEffect, useState } from "react";
import { Brand, ConfirmButton, ConnBar, Qr, Timer, Clip, isAudio, isImg, joinUrl, online, post, useLive, useStoredIp } from "./common.jsx";
import "./host.css";

const small = { minHeight: 36, padding: "4px 12px" };
const worth = a => a.length === 1 ? Math.max(0, 5 - a[0].clue) : 0.5;

export default function Host() {
  const [d, down] = useLive("/events?as=host");
  const [msg, setMsg] = useState("");
  useEffect(() => { document.title = "კვალი — წამყვანი"; }, []);
  if (!d) return <ConnBar down={down} />;

  const act = async (name, data) => { setMsg(""); const r = await post("/api/host/" + name, data); if (r.error) setMsg(r.error); return r; };
  return (
    <div className="p-host">
      <div className="wrap">
        <header>
          <Brand><div><b>კვალი</b><small>წამყვანის პანელი</small></div></Brand>
          <span className="tag">{online ? "დაცულია პაროლით" : "მხოლოდ შენს კომპიუტერზე იხსნება"}</span>
          <nav><a className="gold" href="/screen" target="_blank" rel="noopener" style={{ borderRadius: 12, padding: "10px 16px", fontWeight: 600, color: "#2b1a12" }}>დიდი ეკრანის გახსნა ↗</a><a href="/view" target="_blank" rel="noopener">მხოლოდ კითხვის ეკრანი ↗</a></nav>
        </header>

        <main>
          <div className="col">
            <Question d={d} act={act} msg={msg} />
            <Answers d={d} act={act} />
          </div>
          <div className="col">
            <Scores d={d} />
            <JoinQr d={d} />
                        <section className="panel">
              <h2>თამაშის გასუფთავება</h2>
              <div className="row">
                <ConfirmButton label="ქულების განულება" armed="დარწმუნებული ხარ? კიდევ ერთხელ" onConfirm={() => act("reset", { teams: false })} />
                <ConfirmButton label="ყველაფრის წაშლა" armed="დარწმუნებული ხარ? კიდევ ერთხელ" onConfirm={() => act("reset", { teams: true })} />
              </div>
              <div className="mute" style={{ marginTop: 8 }}>„ქულების განულება“ გუნდებს ტოვებს. „ყველაფრის წაშლა“ გუნდებსაც შლის.</div>
            </section>
          </div>
        </main>
      </div>
      <ConnBar down={down} />
    </div>
  );
}

function Question({ d, act, msg }) {
  const [pick, setPick] = useState(null), [qi, setQi] = useState(0);
  const set = d.sets.find(s => s.id === (pick || d.set)) || d.sets[0];
  const c = d.current, live = d.r && c;

  async function show() {
    const r = await act("show", { set: set.id, qi });
    if (!r.error && qi + 1 < set.items.length) setQi(qi + 1);
  }

  return (
    <section className="panel">
      <h2>კითხვა</h2>
      <div className="row">
        <select className="field" aria-label="კრებული" value={set.id} onChange={e => { setPick(e.target.value); setQi(0); }}>
          {d.sets.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select className="field" aria-label="კითხვა" style={{ flex: "2 1 260px" }} value={qi} onChange={e => setQi(+e.target.value)}>
          {set.items.map((a, i) => <option key={i} value={i}>{d.used.includes(set.id + ":" + i) ? "✓ " : ""}{i + 1}. {a}</option>)}
        </select>
        <button className="gold" onClick={show}>კითხვის გამოჩენა</button>
        {set.id === "random" && <ConfirmButton label="🎲 ახალი არჩევა" armed="დარწმუნებული ხარ?" onConfirm={() => { setQi(0); act("shuffle"); }} />}
      </div>

      {live ? (
        <div className="cur">
          <div><div className="meta">კითხვა {d.r} · {c.c}</div><div className="a">{c.a}</div></div>
          <div className="meta">{d.k}/4 მინიშნება<br />{d.open ? "პასუხები ღიაა" : "პასუხები დახურულია"}</div>
          {c.img && <img className="ph" src={c.img} alt="" style={{ gridColumn: "1/-1", maxHeight: 160 }} />}
          <ol>{c.k.map((k, i) => <li key={i} className={i < d.k ? "on" : ""}><i>{i + 1}</i><span>{isAudio(k[0]) ? <Clip src={k[0]} /> : isImg(k[0]) ? <img className="ph" src={k[0]} alt="" /> : k[0]} {k[1]}</span></li>)}</ol>
        </div>
      ) : <div className="empty">აირჩიე კითხვა და დააჭირე „კითხვის გამოჩენას“. მოთამაშეები ჯერ მხოლოდ კატეგორიას დაინახავენ.</div>}

      <Timer left={d.r && d.k && !d.reveal ? d.left : null} total={d.total} paused={d.paused} stamp={d} style={{ marginTop: 14 }}>
        <span className="mute">მოსაფიქრებელი დრო · ამოწურვისას შემდეგი მინიშნება თავისით ჩნდება</span>
        <span style={{ marginInlineStart: "auto", display: "flex", gap: 6 }}>
          <button style={small} disabled={!(d.r && d.k && !d.reveal)} onClick={() => act("time", { sec: 30 })}>+30 წმ</button>
          <button style={small} disabled={!d.left || d.reveal} onClick={() => act(d.paused ? "resume" : "pause")}>{d.paused ? "გაგრძელება" : "პაუზა"}</button>
        </span>
      </Timer>

      <div className="acts">
        <button className="ok" disabled={!(live && d.k < 4)} onClick={() => act("clue")}>{d.k < 4 ? `მინიშნება ${d.k + 1} (${4 - d.k} ქულა)` : "ყველა მინიშნება ღიაა"}</button>
        <button disabled={!d.r} onClick={() => act("open", { open: !d.open })}>{d.open ? "პასუხების დახურვა" : "პასუხების გახსნა"}</button>
        <button disabled={!live || d.reveal} onClick={() => act("reveal")}>პასუხის გამოჩენა</button>
        <ConfirmButton className="gold" disabled={!d.r || d.over} label="🏁 თამაშის დასრულება" armed="დარწმუნებული ხარ?" onConfirm={() => act("finish")} />
      </div>
      <div className="msg" aria-live="polite">{msg}</div>
    </section>
  );
}

// live standings: bar against the leader, correct answers, points won on the current question
function Scores({ d }) {
  const row = Object.fromEntries(d.rows.map(r => [r.id, r])), top = Math.max(1, ...d.board.map(t => t.pts));
  return (
    <section className="panel">
      <h2>ცხრილი</h2>
      <ol className="scores">
        {d.board.length ? d.board.map((t, i) => {
          const r = row[t.id] || {};
          return (
            <li key={t.id} className={i < 3 && t.pts > 0 ? "lead" : ""}>
              <span className="m">{(t.pts > 0 && ["🥇", "🥈", "🥉"][i]) || i + 1}</span>
              <span className="n">{t.name}<small>სწორი: {r.right || 0}{d.open && t.answered ? " · უპასუხა" : ""}</small></span>
              {r.given != null && <span className={"d" + (r.given > 0 ? " up" : "")}>{r.given > 0 ? "+" : ""}{r.given}</span>}
              <b>{t.pts}</b>
              <i style={{ width: 100 * Math.max(0, t.pts) / top + "%" }} />
            </li>
          );
        }) : <li className="mute">ჯერ გუნდები არ შემოსულან.</li>}
      </ol>
    </section>
  );
}

function Answers({ d, act }) {
  const n = d.rows.filter(r => r.ans).length;
  const waiting = d.rows.some(r => r.ans && r.ans[r.ans.length - 1].verdict === null);
  return (
    <section className="panel">
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 6 }}>
        <h2 style={{ margin: 0 }}>პასუხები</h2>
        <span className="mute">{d.r ? `უპასუხა ${n} / ${d.rows.length}` + (waiting ? " · ელოდება შეფასებას" : "") : `${d.rows.length} გუნდი`}</span>
      </div>
      <div className="answers">
        {d.rows.length ? d.rows.map(r => <Answer key={r.id} r={r} round={d.r} act={act} />)
          : <div className="mute">გუნდები ჯერ არ შემოსულან. აჩვენე QR კოდი მოთამაშეებს.</div>}
      </div>
    </section>
  );
}

// one card per team; cards keep their join order, so buttons never move under the host's finger
function Answer({ r, round, act }) {
  const a = r.ans || [], last = a[a.length - 1];
  const sug = !last ? "" : last.verdict === true ? worth(a) : last.verdict === false ? 0 : last.match ? worth(a) : "";
  const value = r.given ?? sug;
  const state = !last ? "" : last.verdict === null ? " wait" : last.verdict ? " yes-c" : " no-c";
  // the input is uncontrolled and keyed by the server's value, so live updates don't wipe what the host is typing
  function score(e) {
    e.preventDefault();
    const v = e.currentTarget.elements.pts.value; if (v === "") return;
    document.activeElement?.blur();
    act("score", { id: r.id, pts: +v });
  }
  return (
    <article className={"answer" + state}>
      <header>
        <b>{r.name}</b>
        <span className="tot">{r.total} ქულა</span>
        <ConfirmButton className="rm" title="გუნდის წაშლა" label="✕" armed="წავშალო?" onConfirm={() => act("remove", { id: r.id })} />
      </header>
      {a.length ? a.map((x, i) => (
        <div key={i} className={"try" + (x.verdict === false ? " no" : "")}>
          <span className="x">{x.text}</span>{x.match && <span className="match">ემთხვევა</span>}
          <small>{i ? "მე-2 ცდა · " : ""}მინიშნება {x.clue}{x.verdict === true ? " ✅" : x.verdict === false ? " ❌" : ""}</small>
        </div>
      )) : <div className="mute">ჯერ არ უპასუხია</div>}
      {r.out && <div className="mute">🚫 გვერდი დატოვა <button onClick={() => act("allow", { id: r.id })}>ნების დართვა</button></div>}
      {last && last.verdict === null && <div className="vd">
        <button className="yes" onClick={() => act("verdict", { id: r.id, ok: true })}>✓ სწორია</button>
        <button className="nope" onClick={() => act("verdict", { id: r.id, ok: false })}>✗ არა</button>
      </div>}
      {a.length === 1 && last.verdict === false && <div className="mute">მეორე შანსი (0.5)</div>}
      {round > 0 && (
        <form className="pt" onSubmit={score}>
          <span className="mute" title="ქულა ამ კითხვაზე">ქულა</span>
          <input key={round + "|" + value} name="pts" type="number" inputMode="decimal" step="0.5" min="-10" max="20" defaultValue={value} aria-label="ქულა" />
          <button className="ok">{r.given != null ? "შეცვლა" : "ჩაწერა"}</button>
          {r.given != null && <span className="done">✓</span>}
        </form>
      )}
    </article>
  );
}

function JoinQr({ d }) {
  const [stored, setStored] = useStoredIp();
  const ip = d.ips.some(i => i.ip === stored) ? stored : d.ips[0]?.ip || "localhost";
  const url = joinUrl(ip, d.port);
  return (
    <section className="panel qrbox">
      <h2 style={{ margin: 0 }}>მოთამაშეების შესასვლელი</h2>
      <Qr url={url} />
      <div className="url">{url}</div>
      {!online && <>
        <select className="field" aria-label="ქსელი" value={ip} onChange={e => setStored(e.target.value)}>
          {d.ips.length ? d.ips.map(i => <option key={i.ip} value={i.ip}>{i.ip} · {i.name}</option>) : <option>ქსელი ვერ მოიძებნა</option>}
        </select>
        <div className="mute">ტელეფონები ამ კომპიუტერის Wi-Fi ქსელში უნდა იყვნენ. თუ QR არ იხსნება, სცადე სხვა მისამართი ზემოთ.</div>
      </>}
    </section>
  );
}
