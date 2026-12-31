if (Number(process.versions.node.split(".")[0]) < 24) {
  console.error(
    "RecallBuzzer requires Node 24 or later for SQLite and the test runner. " +
      "Found " +
      process.version +
      ". With nvm, run nvm install and nvm use.",
  );
  process.exitCode = 1;
}
