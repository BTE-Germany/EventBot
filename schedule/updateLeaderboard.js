const {
  PAGE_SIZE,
  getRankedUsers,
  formatRanking,
  pageButton,
  getPlotSummary,
  formatPlotSummary,
} = require("../utils/leaderboard.js");
const { isPlotMode } = require("../utils/mode.js");

// Plot mode has one team, so the message shows its summed points; members are listed by contribution
async function plotEmbed(prisma, users) {
  const summary = await getPlotSummary(prisma);
  return {
    title: process.env.EVENT_NAME ? `${process.env.EVENT_NAME} – Punktestand` : "Punktestand",
    description: formatPlotSummary(summary),
    color: 13697024,
    fields: users.length
      ? [{ name: "Beiträge", value: formatRanking(users, 0) }]
      : [],
    footer: { text: "Registrierung via /register, Einreichen via /submit" },
    thumbnail: process.env.EVENT_IMG ? { url: process.env.EVENT_IMG } : undefined,
  };
}

module.exports = {
  time: 300000,
  run: async (client, prisma) => {
    if (!process.env.LEADERBOARD_CHANNEL || !process.env.LEADERBOARD_MESSAGE) {
      return;
    }

    console.log(new Date().toLocaleString(), "Leaderboard wird aktualisiert...");
    const users = await getRankedUsers(prisma);
    const channel = await client.channels.fetch(process.env.LEADERBOARD_CHANNEL);
    const message = await channel.messages.fetch(process.env.LEADERBOARD_MESSAGE);

    if (isPlotMode()) {
      await message.edit({
        content: null,
        embeds: [await plotEmbed(prisma, users)],
        components: users.length > PAGE_SIZE ? [pageButton(1)] : [],
      });
      return;
    }

    const [buildCount, userCount] = await Promise.all([
      prisma.build.count(),
      prisma.user.count({ where: { banned: false } }),
    ]);
    const points = users.reduce((sum, user) => sum + user.points, 0);
    await message.edit({
      content: null,
      embeds: [
        {
          title: "Leaderboard",
          description: formatRanking(users, 0) || "Noch keine Punkte vergeben.",
          color: 13697024,
          fields: [
            {
              name: "Statistik",
              value: `Builds gesamt: \`${buildCount}\`\nRegistrierte Builder: \`${userCount}\`\nPunkte gesamt: \`${points}\``,
            },
          ],
          footer: {
            text: "Starte noch heute und kämpfe dich an die Spitze! Registrierung via /register",
          },
          thumbnail: process.env.EVENT_IMG ? { url: process.env.EVENT_IMG } : undefined,
        },
      ],
      components: users.length > PAGE_SIZE ? [pageButton(1)] : [],
    });
  },
};
