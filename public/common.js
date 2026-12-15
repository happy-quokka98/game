// საერთო ფუნქციები სამივე გვერდისთვის
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const LOGO = `<svg width="46" height="46" viewBox="0 0 64 64" aria-hidden="true"><circle cx="26" cy="26" r="17" fill="#f4e7c9" fill-opacity=".16" stroke="#e9b44c" stroke-width="6"/><path d="M38 38l17 17" stroke="#e9b44c" stroke-width="9" stroke-linecap="round"/><ellipse cx="21" cy="29" rx="3.2" ry="5" fill="#f4e7c9"/><ellipse cx="30" cy="22" rx="3.2" ry="5" fill="#f4e7c9" opacity=".7"/></svg>`;
for (const el of document.querySelectorAll("[data-logo]")) el.insertAdjacentHTML("afterbegin", LOGO);

// clue cards: patch in place so already-open cards don't re-animate
function renderClues(box, r, clues) {
  if (box.dataset.r !== String(r)) {
    box.dataset.r = r;
    box.innerHTML = [0, 1, 2, 3].map(i => `<div class="clue shut"><b>?</b><span>${4 - i} ქულა</span></div>`).join("");
  }
  clues.forEach((c, i) => {
    const el = box.children[i];
    if (!el || el.classList.contains("open")) return;
    el.className = "clue open";
    el.innerHTML = `<div class="k"><span>მინიშნება ${i + 1}</span><span>${4 - i} ქულა</span></div><div class="ic">${esc(c[0])}</div><div class="t">${esc(c[1])}</div>`;
  });
}

function renderBoard(ol, board, meId, showAnswered) {
  ol.innerHTML = board.length ? board.map((t, i) =>
    `<li class="${t.id === meId ? "me" : ""}"><span class="r">${i + 1}</span>${showAnswered && t.answered ? '<span class="dot" title="უპასუხა"></span>' : ""}<span class="n">${esc(t.name)}</span><span class="p">${t.pts}</span></li>`).join("")
    : `<li class="mute">ჯერ გუნდები არ შემოსულან.</li>`;
}

// live connection; EventSource reconnects by itself
function live(url, onData) {
  const bar = document.createElement("div");
  bar.className = "conn hidden"; bar.textContent = "კავშირი გაწყდა, ვცდილობ ხელახლა დაკავშირებას…";
  document.body.append(bar);
  const es = new EventSource(url);
  es.onmessage = e => { bar.classList.add("hidden"); onData(JSON.parse(e.data)); };
  es.onerror = () => bar.classList.remove("hidden");
  return es;
}

async function post(url, data) {
  try {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data || {}) });
    const j = await r.json().catch(() => ({}));
    return r.ok ? j : { error: j.error || "შეცდომა" };
  } catch { return { error: "სერვერთან კავშირი ვერ დამყარდა" }; }
}

// countdown: the server sends ms left, so clocks on phones don't need to match
const timers = new Map();
function countdown(el, left, total, paused) {
  clearInterval(timers.get(el));
  const end = Date.now() + (left || 0);
  const draw = () => {
    const ms = Math.max(0, end - Date.now()), s = Math.ceil(ms / 1000);
    el.classList.toggle("hidden", left == null);
    el.classList.toggle("low", ms > 0 && s <= 10);
    el.classList.toggle("over", ms === 0);
    el.classList.toggle("paused", !!paused);
    el.querySelector(".t").textContent = ms ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}${paused ? " · პაუზა" : ""}` : "დრო ამოიწურა";
    el.querySelector("i").style.width = (100 * ms / total) + "%";
    if (!ms) clearInterval(timers.get(el));
  };
  draw(); if (left && !paused) timers.set(el, setInterval(draw, 250));
}
