require("dotenv").config();
const { isJudge, denyJudge } = require("../utils/permissions.js");
const { refreshBuildingPanel } = require("../utils/buildingPanel.js");
const { TYPES, logActivity } = require("../utils/activity.js");
const { respondWithBuilds } = require("../utils/autocomplete.js");
const { recalculateUserPoints, formatScore } = require("../utils/points.js");
const { STATUS } = require("../utils/mode.js");

const REJECT = 0;

async function teamPoints(prisma) {
  const { _sum } = await prisma.build.aggregate({
    where: { status: STATUS.APPROVED },
    _sum: { base_points: true },
  });
  return _sum.base_points || 0;
}

// Tells the builder what to improve; DMs can be closed, so this is best effort
async function notifyBuilder(client, build, note) {
  try {
    const user = await client.users.fetch(build.builder_id.toString());
    await user.send(
      `🔧 Dein Build **#${build.id}** (${build.location}) braucht noch eine Verbesserung.` +
        (note ? `\n💬 Anmerkung des Plotteams: ${note}` : "") +
        `\nWenn du fertig bist, klicke unter deinem Build auf „Verbesserung melden“.`
    );
    return true;
  } catch {
    return false;
  }
}

// Plot mode: the plot team accepts a build with 1–3 points or asks for improvements
module.exports = {
  modes: ["plot"],
  command: {
    name: "review",
    description: "Prüfe ein Build: annehmen (1–3 Punkte) oder Verbesserung fordern.",
    // Hidden for everyone except admins; grant the plot team role access under
    // Server Settings > Integrations > Bot
    default_member_permissions: "0",
    options: [
      {
        name: "id",
        description: "Die ID des zu prüfenden Builds.",
        type: 4,
        autocomplete: true,
        required: true,
      },
      {
        name: "ergebnis",
        description: "Ja (1, 2 oder 3 Punkte) oder Nein (Verbesserung gefordert)",
        type: 4,
        choices: [
          { name: "Ja – 1 Punkt", value: 1 },
          { name: "Ja – 2 Punkte", value: 2 },
          { name: "Ja – 3 Punkte", value: 3 },
          { name: "Nein – Verbesserung gefordert", value: REJECT },
        ],
        required: true,
      },
      {
        name: "anmerkung",
        description: "Anmerkung für den Builder (z. B. was verbessert werden soll)",
        type: 3,
        max_length: 1000,
        required: false,
      },
    ],
  },
  autocomplete: async (client, interaction, prisma) => {
    return respondWithBuilds(interaction, prisma, { filter: "unfinished", order: "ASC" });
  },
  run: async (client, interaction, prisma) => {
    if (!isJudge(interaction)) return denyJudge(interaction);

    const buildId = interaction.options.getInteger("id");
    const result = interaction.options.getInteger("ergebnis");
    const note = interaction.options.getString("anmerkung")?.trim() || null;
    const judgeId = interaction.user.id;
    const approved = result !== REJECT;

    await interaction.deferReply({ ephemeral: true });
    const fail = (content) => interaction.editReply({ content });

    const build = await prisma.build.findUnique({ where: { id: buildId } });
    if (!build) {
      return fail("Build nicht gefunden.");
    }
    if (build.builder_id.toString() === judgeId) {
      return fail("Du kannst dein eigenes Build nicht prüfen.");
    }
    if (!approved && !note) {
      return fail("Bitte gib bei „Nein“ eine Anmerkung an, damit der Builder weiß, was er verbessern soll.");
    }

    const previousStatus = build.status;
    const previousPoints = build.base_points;
    const verdict = approved ? STATUS.APPROVED : STATUS.REJECTED;
    const points = approved ? result : 0;
    const existingDetails = Array.isArray(build.judge_details) ? build.judge_details : [];

    // Only apply if nobody else reviewed in the meantime
    const { count } = await prisma.build.updateMany({
      where: { id: buildId, status: previousStatus },
      data: {
        status: verdict,
        base_points: points,
        A: 0,
        B: 0,
        judges: [judgeId],
        review_note: note,
        judge_details: [
          ...existingDetails,
          {
            judge_id: judgeId,
            judge_name: interaction.user.username,
            verdict,
            points,
            note,
            timestamp: new Date().toISOString(),
          },
        ],
      },
    });
    if (count === 0) {
      return fail("Dieses Build wurde gerade von jemand anderem geprüft. Bitte versuche es erneut.");
    }

    const pointChange = await recalculateUserPoints(prisma, build.builder_id);
    const { build: updated } = await refreshBuildingPanel(client, prisma, buildId);
    const total = await teamPoints(prisma);

    const wasApproved = previousStatus === STATUS.APPROVED;
    await logActivity(prisma, {
      type: wasApproved ? TYPES.CORRECTED : TYPES.JUDGED,
      buildId,
      userId: build.builder_id,
      actor: interaction.user.username,
      points: pointChange.delta || null,
      details:
        (approved ? `Angenommen (${points} Pkt)` : "Verbesserung gefordert") +
        (wasApproved ? ` · vorher ${formatScore(previousPoints)} Pkt` : "") +
        (note ? ` · ${note}` : ""),
    });

    let content;
    if (approved) {
      content = `✅ Build **#${buildId}** angenommen: **${points} ${points === 1 ? "Punkt" : "Punkte"}**.`;
    } else {
      const notified = await notifyBuilder(client, updated, note);
      content =
        `🔧 Build **#${buildId}**: Verbesserung gefordert.` +
        (notified ? " Der Builder wurde per DM benachrichtigt." : " *Der Builder konnte nicht per DM benachrichtigt werden, die Anmerkung steht aber am Build.*");
    }
    content += `\n🏆 Punkte des Teams gesamt: **${formatScore(total)}**`;

    const components = updated.judge_msg
      ? [
          {
            type: 1,
            components: [
              {
                type: 2,
                label: "Zum Build",
                style: 5,
                url: `https://discord.com/channels/${process.env.GUILD_ID}/${process.env.JUDGE_CHANNEL}/${updated.judge_msg}`,
              },
            ],
          },
        ]
      : [];
    await interaction.editReply({ content, components });

    console.log(
      new Date().toLocaleString(),
      `[REVIEW] ${interaction.user.username} (${judgeId}) hat Build #${buildId} geprüft: ${verdict}` +
        (approved ? ` (${points} Pkt)` : "") +
        ` -> Team gesamt: ${total} Pkt.`
    );
  },
};
