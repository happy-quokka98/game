import { useEffect } from "react";
import { Board, Brand, Clues, ConnBar, Photo, Qr, Reveal, Timer, joinUrl, useLive, useStoredIp } from "./common.jsx";
import "./screen.css";

export default function Screen() {
  const [d, down] = useLive("/events");
  const [ip] = useStoredIp();
  useEffect(() => { document.title = "კვალი — დიდი ეკრანი"; }, []);
  if (!d) return <ConnBar down={down} />;

  const url = joinUrl(ip && d.ips.includes(ip) ? ip : d.ips[0] || location.hostname, d.port);
  const on = d.r > 0, answered = d.board.filter(t => t.answered).length;
  return (
    <div className="p-screen">
      <div className="wrap">
        <header>
          <Brand><div><b>კვალი</b><small>ისტორიული დეტექტივი</small></div></Brand>
          {on && <div className="mini"><Qr url={url} /><div><b>შემოდი თამაშში</b><span className="mute">{url}</span></div></div>}
        </header>

        {!on ? (
          <section id="lobby">
            <Qr url={url} />
            <div>
              <h1>დაასკანერე და შემოდი</h1>
              <div className="mute" style={{ fontSize: 20 }}>ან გახსენი ტელეფონში:</div>
              <div className="url">{url}</div>
              <ol>{d.board.map(t => <li key={t.id}>{t.name}</li>)}</ol>
            </div>
          </section>
        ) : (
          <main>
            <div>
              <div className="qhead"><span className="serif">კითხვა {d.r}</span><span className="chip">{d.cat}</span><span className="state">{d.reveal ? "" : `უპასუხა ${answered}/${d.board.length}`}</span></div>
              <Timer left={d.clues.length && !d.reveal ? d.left : null} total={d.total} paused={d.paused} stamp={d} />
              <Photo img={d.img} k={d.clues.length} reveal={d.reveal} />
              <Clues r={d.r} clues={d.clues} auto />
              <Reveal reveal={d.reveal} big />
            </div>
            <aside className="panel"><h2>ცხრილი</h2><Board board={d.board} showAnswered={!d.reveal} /></aside>
          </main>
        )}
      </div>
      <ConnBar down={down} />
    </div>
  );
}
