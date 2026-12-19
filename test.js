// run: npm test
const test = require("node:test"), assert = require("node:assert/strict"), { isMatch } = require("./match.js");
const Q = require("./questions.json").sets;
const al = ["ვახტანგ გორგასალი", "გორგასალი", "ვახტანგი"];

test("exact, case and punctuation", () => { assert.ok(isMatch("  გორგასალი! ", al)); assert.ok(isMatch("Vakhtang", ["vakhtang"])); });
test("typos are tolerated by length", () => { assert.ok(isMatch("გორგასლი", al)); assert.ok(isMatch("ვახტანგ გორგასალ", al)); assert.ok(!isMatch("ნინო", ["ნინა"])); });
test("filler words are ignored, other extra words are not", () => {
  assert.ok(isMatch("ეს არის გორგასალი", ["გორგასალი"]));
  assert.ok(!isMatch("ნინო გიორგი", ["ნინო"]));
});
test("listing many names does not win", () => {
  assert.ok(!isMatch("ნინო გიორგი ვახტანგი დავითი თამარი", ["ნინო"]));
  assert.ok(!isMatch("ნინო გიორგი ვახტანგი", ["ვახტანგი"]));
});
test("numbers are exact", () => { assert.ok(isMatch("1918", ["1918"])); assert.ok(!isMatch("1917", ["1918"])); assert.ok(!isMatch("19180", ["1918"])); });
test("empty and junk", () => { assert.ok(!isMatch("", al)); assert.ok(!isMatch("???", al)); assert.ok(!isMatch("x", [])); });

test("every question is well formed and has a typeable answer", () => {
  for (const s of Q) for (const i of s.items) {
    assert.equal(i.k.length, 4, s.id + ":" + i.a);
    assert.ok(i.k.every(k => k[0] && k[1]), s.id + ":" + i.a);
    assert.ok(i.al.length && i.al.every(a => isMatch(a, i.al)), "alias list broken: " + s.id + ":" + i.a);
  }
});
test("music: clue 4 is the audio, clues 1-3 are text", () => {
  for (const i of Q.find(s => s.id === "music").items) { assert.match(i.k[3][0], /^https?:.*\.(m4a|mp3)/); assert.ok(!/^https?:/.test(i.k[0][0] + i.k[1][0] + i.k[2][0])); }
});
test("an alias never belongs to two questions of one set (exact clash)", () => {
  const key = a => require("./match.js").norm(a);
  for (const s of Q) { if (s.id === "photo") continue; const owner = new Map();
    for (const i of s.items) for (const a of i.al) { const k = key(a); if (owner.has(k) && owner.get(k) !== i) assert.fail(`${s.id}: alias "${a}" is on "${i.a}" and "${owner.get(k).a}"`); owner.set(k, i); } }
});
test("typo fix does not turn a rival's answer into this one", () => {
  assert.ok(isMatch("სპარტაკ", ["სპარტაკ"], ["სპარტა"]));
  assert.ok(!isMatch("სპარტა", ["სპარტაკ"], ["სპარტა"]));
  assert.ok(isMatch("გორგასლი", ["გორგასალი"], ["სპარტა"]));
});
