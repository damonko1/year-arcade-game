const note = document.querySelector("#note");
const ref = location.hash.slice(1);
if (/^(daily|practice|friend)\/[a-z0-9-]{1,40}\/[1-5]$/.test(ref)) {
  const [mode, id, round] = ref.split("/");
  note.value =
    "RecallBuzzer · " +
    mode +
    " · " +
    id +
    " · round " +
    round +
    "\nClue number and issue\n";
}
document.querySelector("#feedback").onsubmit = async (event) => {
  event.preventDefault();
  const status = document.querySelector('[role="status"]');
  try {
    await navigator.clipboard.writeText(note.value);
    status.textContent = "Copied. Paste your note into an email to support.";
  } catch {
    note.focus();
    note.select();
    status.textContent = "Select Copy, then paste your note into an email to support.";
  }
};
