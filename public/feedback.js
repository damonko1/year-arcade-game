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
const feedbackStatus = document.querySelector('[role="status"]');
const template = note.value.trim();
note.addEventListener("input", () => {
  feedbackStatus.textContent = "";
});
document.querySelector("#feedback").onsubmit = async (event) => {
  event.preventDefault();
  const text = note.value;
  if (!text.trim() || text.trim() === template) {
    note.focus();
    feedbackStatus.textContent =
      "Add a description of the issue before copying.";
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
    if (text !== note.value) return;
    feedbackStatus.textContent =
      "Copied. Paste your note into an email to support.";
  } catch {
    if (text !== note.value) return;
    note.focus();
    note.select();
    feedbackStatus.textContent =
      "Select Copy, then paste your note into an email to support.";
  }
};
