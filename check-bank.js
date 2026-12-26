import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { bank, practiceBank, friendBank } from "./trivia.js";

const sets = new Set(), events = new Set(), texts = new Set();
const years = new Set(), topics = {}, decades = {}, index = new Map();
const archiveDates = new Map();
const verbose = process.argv.includes("--verbose");
let similar = 0;
const current = new Date().getUTCFullYear();
function unique(collection, value) {
  assert.match(value, /^[a-z0-9]+(-[a-z0-9]+)*$/);
  assert(!collection.has(value), "Duplicate ID " + value);
  collection.add(value);
}
function check(directory, questions) {
  const start = sets.size;
  for (const file of readdirSync(directory).sort()) {
    assert.match(file, /^\d{3}\.json$/);
    const batch = JSON.parse(readFileSync(directory + "/" + file));
    assert(Array.isArray(batch) && batch.length);
    for (const { id, year, clues } of batch) {
      unique(sets, id);
      assert(Number.isInteger(year) && year >= 1800 && year <= current, id);
      years.add(year);
      const decade = year - year % 10;
      decades[decade] = (decades[decade] || 0) + 1;
      assert(Array.isArray(clues) && clues.length === 3, id);
      assert.deepEqual(questions[sets.size - start - 1], { id, year, clues: clues.map(c => c.text) });
      assert(new Set(clues.map(c => c.topic)).size >= 2, id);
      // Editorial ratings travel with the event and stay out of the runtime export.
      let previous = 0;
      for (const { event, text, topic, url, note, accessibility } of clues) {
        assert(typeof accessibility === "number" && Number.isInteger(accessibility * 2) &&
          accessibility >= 1 && accessibility <= 9, `${id} / ${event} needs an accessibility rating from 1 to 9 in half steps`);
        assert(accessibility > previous, `${id} / ${event} must be easier to date than the preceding clue`);
        previous = accessibility;
        unique(events, event);
        for (const field of [text, topic, url, note]) {
          assert(typeof field === "string" && field.trim() && field === field.trim(), event);
        }
        assert.match(topic, /^[a-z]+$/);
        topics[topic] = (topics[topic] || 0) + 1;
        assert(/^https?:$/.test(new URL(url).protocol) && !/\s/.test(url), event);
        assert(!/[<>\r\n]|https?:|\b(?:18|19|20)\d\d\b/i.test(text), event);
        assert(!text.includes(String(year)) && !text.includes(String(year).slice(-2).padStart(3,"’")), event);
        assert.equal(text.split("(").length, text.split(")").length, event);
        assert.equal(text.split("“").length, text.split("”").length, event);
        assert(!text.includes("'" + String(year).slice(-2)), event);

        // The same archive entry can be described without using the same words.
        if (url.startsWith("https://www.history.com/a-year-in-history/")) {
          assert.equal(new URL(url).pathname.split("/").pop(), String(year), event);
          const date = note.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* (\d{1,2})\b/);
          if (date) {
            const key = [year, date[1], Number(date[2])].join("-");
            const previous = archiveDates.get(key) ?? [];
            for (const other of previous) console.warn("Check shared archive date", key, event, other);
            previous.push(event);
            archiveDates.set(key, previous);
          }
        }
        if (text.length >= 100) console.warn("Long clue", event);
        const normalized = text.toLowerCase().match(/[\p{L}\d]+/gu)?.join(" ");
        assert(normalized && !texts.has(normalized), event);
        texts.add(normalized);
        const words = new Set(normalized.split(" ").filter(w => w.length > 2));
        const matches = new Map();
        const entry = { event, words, year };
        for (const word of words) {
          if (!index.has(word)) index.set(word, []);
          const bucket = index.get(word);
          for (const other of bucket) matches.set(other, (matches.get(other) || 0) + 1);
          bucket.push(entry);
        }
        for (const [other, count] of matches) {
          if (2 * count >= 0.8 * (words.size + other.words.size)) {
            similar++;
            if (verbose || year === other.year)
              console.warn("Check similar clues", event, other.event);
          }
        }
      }
    }
  }
  assert.equal(sets.size - start, questions.length);
  console.log(directory, questions.length, "sets");
}
// Share all duplicate and similarity indexes across modes.
check("bank", bank);
check("bank-practice", practiceBank);
check("bank-friend", friendBank);
if (similar) console.warn(similar, "similar pairs. Use node check-bank.js --verbose to include cross-year matches.");
console.log({ sets: sets.size, clues: events.size, years: years.size, decades, topics });
