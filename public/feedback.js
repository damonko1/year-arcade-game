const note = document.querySelector("#note");
const ref = location.hash.slice(1);
const email = document.querySelector('a[href^="mailto:"]');
let subject = "RecallBuzzer beta feedback";
if (/^(daily|practice|friend)\/[a-z0-9-]{1,40}\/[1-5]$/.test(ref)) {
  const [mode, id, round] = ref.split("/");
  subject =
    "RecallBuzzer clue report · " + mode + " · " + id + " · round " + round;
  note.value =
    "RecallBuzzer · " +
    mode +
    " · " +
    id +
    " · round " +
    round +
    "\nClue number and issue\n";
}
// Keep the typed report out of URLs. The player decides whether to send it.
email.href += "?subject=" + encodeURIComponent(subject);
document.querySelector("#feedback").onsubmit = async (event) => {
  event.preventDefault();
  const status = document.querySelector('[role="status"]');
  try {
    await navigator.clipboard.writeText(note.value);
    status.textContent = "Copied. Paste your note into an email to support.";
  } catch {
    note.focus();
    note.select();
    status.textContent =
      "Select Copy, then paste your note into an email to support.";
  }
};
