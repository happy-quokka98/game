// runs the real server with 10 teams; part of npm test
const test = require("node:test"), assert = require("node:assert/strict");
const { spawn } = require("node:child_process"), fs = require("fs"), os = require("os"), path = require("path");

test("10 teams play; a team that left the page cannot answer that question", { timeout: 30000 }, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kvali-")), PORT = 3900 + Math.floor(Math.random() * 90), url = "http://127.0.0.1:" + PORT;
  const srv = spawn(process.execPath, ["server.js"], { cwd: __dirname, env: { ...process.env, PORT, HOST_KEY: "k", AUTO: "0", NO_CHECK: "1", NO_OPEN: "1", DATA_FILE: path.join(dir, "data.json"), CACHE_DIR: dir } });
  const stop = new AbortController();
  t.after(() => { stop.abort(); srv.kill(); });
  await new Promise(ok => srv.stdout.once("data", ok));
  const post = async (p, body, cookie) => { const r = await fetch(url + p, { method: "POST", headers: cookie ? { Cookie: "hk=k" } : {}, body: JSON.stringify(body) }); return { status: r.status, ...(await r.json()) }; };
  const host = (a, b = {}) => post("/api/host/" + a, b, true);
  const teams = await Promise.all(Array.from({ length: 10 }, (_, i) => post("/api/join", { name: "გუნდი " + i })));
  const last = [];
  await Promise.all(teams.map(async (tm, i) => {   // live connections, like 10 open phones
    const reader = (await fetch(url + "/events?as=team&token=" + tm.token, { signal: stop.signal })).body.getReader();
    let buf = "";
    const read = async () => { const { value, done } = await reader.read(); if (done) return; buf += Buffer.from(value).toString("latin1"); const msgs = buf.split("\n\n"); buf = msgs.pop(); for (const m of msgs) if (m.startsWith("data: ")) last[i] = JSON.parse(Buffer.from(m.slice(6), "latin1")); read().catch(() => {}); };
    read().catch(() => {});
  }));
  await host("show", { set: "easy", qi: 0 });
  await post("/api/away", { token: teams[1].token, r: 1 });   // before the first clue: not counted
  await host("clue");
  await post("/api/away", { token: teams[0].token, r: 1 });
  const res = await Promise.all(teams.map(tm => post("/api/answer", { token: tm.token, text: "პასუხი" })));
  assert.deepEqual(res.map(r => r.status), [409, ...Array(9).fill(200)]);
  await new Promise(ok => setTimeout(ok, 500));
  assert.equal(last.length, 10);
  assert.equal(last[0].me.out, true);
  assert.equal(last[1].me.out, false);
  await host("show", { set: "easy", qi: 1 }); await host("clue");
  await post("/api/away", { token: teams[0].token, r: 1 });   // late report for the old question
  assert.equal((await post("/api/answer", { token: teams[0].token, text: "პასუხი" })).status, 200);
});
