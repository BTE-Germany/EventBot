const { refreshBuildingPanel } = require("../utils/buildingPanel.js");
const { STATUS, isPlotMode } = require("../utils/mode.js");
const { TYPES, logActivity } = require("../utils/activity.js");

// Editing the panel does not notify anyone, so ping with a reply to it
async function pingPlotTeam(client, build) {
  if (!process.env.JUDGE_CHANNEL || !build.judge_msg) return;
  try {
    const channel = await client.channels.fetch(process.env.JUDGE_CHANNEL);
    const panel = await channel.messages.fetch(build.judge_msg.toString());
    await panel.reply(`<@&${process.env.PING_ROLE}> 🔁 Build **#${build.id}** wurde verbessert und wartet auf erneute Prüfung (\`/review\`).`);
  } catch (err) {
    console.error(`Plotteam konnte für Build #${build.id} nicht gepingt werden:`, err.message);
  }
}

module.exports = {
  modal: {
    name: "info_",
  },
  run: async (client, interaction, prisma) => {
    const buildId = parseInt(interaction.customId.split("_")[1]);
    const build = await prisma.build.findUnique({ where: { id: buildId } });

    if (!build || build.builder_id.toString() !== interaction.user.id) {
      return interaction.reply({
        content: "Dieser Build existiert nicht mehr oder gehört dir nicht.",
        ephemeral: true,
      });
    }

    await interaction.deferReply({ ephemeral: true });

    const text = interaction.fields.getTextInputValue("extra_info").trim();

    // Plot mode: a rejected build goes back to the plot team once the builder reports the improvement
    if (isPlotMode() && build.status === STATUS.REJECTED) {
      const { count } = await prisma.build.updateMany({
        where: { id: buildId, status: STATUS.REJECTED },
        data: { status: null, review_note: null, extra_info: text || build.extra_info },
      });
      const { build: updated } = await refreshBuildingPanel(client, prisma, buildId);
      if (count > 0) {
        await logActivity(prisma, {
          type: TYPES.IMPROVED,
          buildId,
          userId: build.builder_id,
          actor: interaction.user.username,
          details: text || null,
        });
        await pingPlotTeam(client, updated);
      }
      return interaction.editReply({
        content: "🔁 Verbesserung gemeldet. Das Plotteam prüft deinen Build erneut.",
      });
    }

    // Stored on the build so the panel keeps it when it is redrawn
    await prisma.build.update({
      where: { id: buildId },
      data: { extra_info: text || null },
    });
    await refreshBuildingPanel(client, prisma, buildId);

    await interaction.editReply({
      content: isPlotMode()
        ? "Anmerkung gespeichert. Das Plotteam kann sie jetzt sehen."
        : "Zusätzliche Informationen gespeichert. Die Judges können sie jetzt sehen.",
    });
  },
};
