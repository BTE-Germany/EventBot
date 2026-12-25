const { buildState } = require("./mode.js");

const PAGE_SIZE = 10;
const MEDALS = [":first_place:", ":second_place:", ":third_place:"];

// Users shown on leaderboards: not banned, at least one point, best first
async function getRankedUsers(prisma) {
  const users = await prisma.user.findMany({
    where: { banned: false, points: { gt: 0 } },
  });
  return users.sort((a, b) => b.points - a.points);
}

function formatRanking(users, page) {
  const start = page * PAGE_SIZE;
  return users
    .slice(start, start + PAGE_SIZE)
    .map((user, i) => {
      const rank = start + i;
      const prefix = MEDALS[rank] || `${rank + 1}.`;
      return `${prefix} \`${user.minecraft_id}\`  |  ${user.points} Punkte`;
    })
    .join("\n");
}

function pageButton(page) {
  return {
    type: 1,
    components: [
      {
        type: 2,
        style: 3,
        label: "Nächste Seite",
        custom_id: `leader-${page}`,
        emoji: { name: "➡" },
      },
    ],
  };
}

// Plot mode: the team's summed points and how many builds are in which state
async function getPlotSummary(prisma) {
  const builds = await prisma.build.findMany({
    select: { status: true, base_points: true, judges: true },
  });
  const count = (state) => builds.filter((b) => buildState(b) === state).length;
  const points = builds
    .filter((b) => buildState(b) === "done")
    .reduce((sum, b) => sum + (b.base_points || 0), 0);
  return {
    points,
    total: builds.length,
    approved: count("done"),
    rejected: count("rejected"),
    open: count("open"),
  };
}

function formatPlotSummary(summary) {
  return (
    `🏆 **Gesamtpunkte des Teams: ${summary.points}**\n\n` +
    `✅ Angenommen: **${summary.approved}**\n` +
    `🔧 Verbesserung gefordert: **${summary.rejected}**\n` +
    `⏳ Wartet auf Prüfung: **${summary.open}**\n` +
    `📦 Builds gesamt: **${summary.total}**`
  );
}

module.exports = {
  PAGE_SIZE,
  getPlotSummary,
  formatPlotSummary,
  getRankedUsers,
  formatRanking,
  pageButton,
};
