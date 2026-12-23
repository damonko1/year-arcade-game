import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { bank } from "./trivia.js";

const sets = new Set(), events = new Set(), texts = new Set();
const years = new Set(), topics = {}, decades = {}, index = new Map();
const current = new Date().getUTCFullYear();
function unique(collection, value) {
  assert.match(value, /^[a-z0-9]+(-[a-z0-9]+)*$/);
  assert(!collection.has(value), "Duplicate ID " + value);
  collection.add(value);
}
for (const file of readdirSync("bank").sort()) {
  assert.match(file, /^\d{3}\.json$/);
  const batch = JSON.parse(readFileSync("bank/" + file));
  assert(Array.isArray(batch) && batch.length);
  for (const { id, year, clues } of batch) {
    unique(sets, id);
    assert(Number.isInteger(year) && year >= 1800 && year <= current, id);
    years.add(year);
    const decade = year - year % 10;
    decades[decade] = (decades[decade] || 0) + 1;
    assert(Array.isArray(clues) && clues.length === 3, id);
    assert.deepEqual(bank[sets.size - 1], { year, clues: clues.map(c => c.text) });
    assert(new Set(clues.map(c => c.topic)).size >= 2, id);
    for (const { event, text, topic, url, note } of clues) {
      unique(events, event);
      for (const field of [text, topic, url, note]) {
        assert(typeof field === "string" && field.trim() && field === field.trim(), event);
      }
      assert.match(topic, /^[a-z]+$/);
      topics[topic] = (topics[topic] || 0) + 1;
      assert(/^https?:$/.test(new URL(url).protocol) && !/\s/.test(url), event);
      assert(!/[<>\r\n]|https?:|\b(?:18|19|20)\d\d\b/i.test(text), event);
      assert(!text.includes(String(year)) && !text.includes(String(year).slice(-2).padStart(3,"’")), event);
      if (text.length >= 100) console.warn("Long clue", event);
      const normalized = text.toLowerCase().match(/[\p{L}\d]+/gu)?.join(" ");
      assert(normalized && !texts.has(normalized), event);
      texts.add(normalized);
      const words = new Set(normalized.split(" ").filter(w => w.length > 2));
      const matches = new Map();
      const entry = { event, words };
      for (const word of words) {
        if (!index.has(word)) index.set(word, []);
        const bucket = index.get(word);
        for (const other of bucket) matches.set(other, (matches.get(other) || 0) + 1);
        bucket.push(entry);
      }
      for (const [other, count] of matches) {
        if (2 * count >= 0.8 * (words.size + other.words.size))
          console.warn("Check similar clues", event, other.event);
      }
    }
  }
}
assert.equal(sets.size, bank.length);
console.log({ sets: sets.size, clues: events.size, years: years.size, decades, topics });
