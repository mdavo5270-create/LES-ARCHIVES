export async function register() {
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.NEXT_PHASE !== "phase-production-build"
  ) {
    const [{ startTelegramPoller }, { startAutoJobs }] = await Promise.all([
      import("./lib/telegram-poller"),
      import("./lib/auto-jobs"),
    ]);
    startTelegramPoller();
    startAutoJobs();
  }
}
