// display only, looks like a player's phone: shows the current question, never joins and cannot answer
import { useEffect } from "react";
import { Brand, Clues, ConnBar, Final, FsButton, Photo, Reveal, SndButton, Timer, autoText, qLabel, useCues, useFullscreen, useLive } from "./common.jsx";
import "./play.css";

export default function View() {
  const [d, down] = useLive("/events");
  const fs = useFullscreen();
  useCues(d || { r: 0, clues: [], board: [] });
  useEffect(() => { document.title = "კვალი — კითხვა"; }, []);
  if (!d) return <ConnBar down={down} />;
  return (
    <div className="p-play p-view">
      <div className="wrap">
        <Brand><div><b>კვალი</b><small>ისტორიული დეტექტივი</small></div></Brand>
        {d.over ? <Final board={d.board} /> : d.r > 0 ? (
          <div style={{ display: "grid", gap: 12 }}>
            <div className="qhead"><span className="serif">{qLabel(d)}</span><span className="chip">{d.cat}</span></div>
            <Timer left={d.clues.length && !d.reveal ? d.left : null} total={d.total} paused={d.paused} stamp={d}><span className="mute">მოსაფიქრებელი დრო</span></Timer>
            <div className="body">
              <Photo img={d.img} k={d.clues.length} reveal={d.reveal} />
              {!d.reveal && <Clues r={d.r} clues={d.clues} auto />}
              <Reveal reveal={d.reveal} />
            </div>
          </div>
        ) : <div className="panel idle"><div className="serif">ველოდებით წამყვანს</div><div className="mute">{autoText(d) || "კითხვა მალე გამოჩნდება ამ ეკრანზე."}</div></div>}
      </div>
      <FsButton fs={fs} /><SndButton /><ConnBar down={down} />
    </div>
  );
}
