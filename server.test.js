// runs the real server with 20 teams; part of npm test
const test = require("node:test"), assert = require("node:assert/strict");
const { spawn } = require("node:child_process"), fs = require("fs"), os = require("os"), path = require("path");

test("20 teams play; a team that left the page cannot answer that question", { timeout: 30000 }, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kvali-")), PORT = 3900 + Math.floor(Math.random() * 90), url = "http://127.0.0.1:" + PORT;
  const srv = spawn(process.execPath, ["server.js"], { cwd: __dirname, env: { ...process.env, PORT, HOST_KEY: "k", AUTO: "0", NO_CHECK: "1", NO_OPEN: "1", DATA_FILE: path.join(dir, "data.json"), CACHE_DIR: dir } });
  const stop = new AbortController();
  t.after(() => { stop.abort(); srv.kill(); });
  await new Promise(ok => srv.stdout.once("data", ok));
  const post = async (p, body, cookie) => { const r = await fetch(url + p, { method: "POST", headers: cookie ? { Cookie: "hk=k" } : {}, body: JSON.stringify(body) }); return { status: r.status, ...(await r.json()) }; };
  const host = (a, b = {}) => post("/api/host/" + a, b, true);
  const teams = await Promise.all(Array.from({ length: 20 }, (_, i) => post("/api/join", { name: "გუნდი " + i })));
  const last = [];
  await Promise.all(teams.map(async (tm, i) => {   // live connections, like 20 open phones
    const reader = (await fetch(url + "/events?as=team&token=" + tm.token, { signal: stop.signal })).body.getReader();
    let buf = "";
    const read = async () => { const { value, done } = await reader.read(); if (done) return; buf += Buffer.from(value).toString("latin1"); const msgs = buf.split("\n\n"); buf = msgs.pop(); for (const m of msgs) if (m.startsWith("data: ")) last[i] = JSON.parse(Buffer.from(m.slice(6), "latin1")); read().catch(() => {}); };
    read().catch(() => {});
  }));
  const bank = require("./questions.json").sets, ev = (await fetch(url + "/events?as=host", { headers: { Cookie: "hk=k" }, signal: stop.signal })).body.getReader();
  let first = ""; const dec = new TextDecoder(); while (!first.includes("\n\n")) first += dec.decode((await ev.read()).value, { stream: true });
  const groups = JSON.parse(first.slice(6, first.indexOf("\n\n"))).sets.find(x => x.id === "random").items.map(n => n.split(" · ").pop().replace(/ (📷|⚠️)/gu, ""));
  const mix = { easy: 10, medium: 5, science: 2, georgia: 2, painting: 3, tech: 5, hard: 3 };
  assert.deepEqual(groups, Object.entries(mix).flatMap(([id, n]) => Array(n).fill(bank.find(x => x.id === id).name)), "random pack: groups in order");
  await host("show", { set: "easy", qi: 0 });
  await post("/api/away", { token: teams[1].token, r: 1 });   // before the first clue: not counted
  await host("clue");
  await post("/api/away", { token: teams[0].token, r: 1 });
  const res = await Promise.all(teams.map(tm => post("/api/answer", { token: tm.token, text: "პასუხი" })));
  assert.deepEqual(res.map(r => r.status), [409, ...Array(19).fill(200)]);
  await new Promise(ok => setTimeout(ok, 500));
  assert.equal(last.length, 20);
  assert.equal(last[0].me.out, true);
  assert.equal(last[1].me.out, false);
  await host("allow", { id: teams[0].id });
  assert.equal((await post("/api/answer", { token: teams[0].token, text: "პასუხი" })).status, 200);
  await host("show", { set: "easy", qi: 1 }); await host("clue");
  await post("/api/away", { token: teams[0].token, r: 1 });   // late report for the old question
  assert.equal((await post("/api/answer", { token: teams[0].token, text: "პასუხი" })).status, 200);
});

test("state saved before questions.json changed does not crash the server", { timeout: 20000 }, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kvali-")), PORT = 3990 + Math.floor(Math.random() * 9), data = path.join(dir, "data.json");
  fs.writeFileSync(data, JSON.stringify({ r: 0, rnd: ["easy:9999"], used: ["easy:9999"], teams: {}, given: {} }));
  const srv = spawn(process.execPath, ["server.js"], { cwd: __dirname, env: { ...process.env, PORT, HOST_KEY: "k", NO_CHECK: "1", NO_OPEN: "1", DATA_FILE: data, CACHE_DIR: dir } });
  const stop = new AbortController();
  t.after(() => { stop.abort(); srv.kill(); });
  await new Promise((ok, no) => { srv.stdout.once("data", ok); srv.once("exit", c => no(new Error("server exited " + c))); });
  const r = await fetch("http://127.0.0.1:" + PORT + "/events?as=host", { headers: { Cookie: "hk=k" }, signal: stop.signal });
  assert.equal(r.status, 200);
  assert.match(new TextDecoder().decode((await r.body.getReader().read()).value), /^data: /);
});
