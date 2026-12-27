const { isImage } = require("../utils/storage.js");
const { createSubmission } = require("../utils/submission.js");

// /submit for plot mode: coordinates, screenshots and an optional note, no reference required
module.exports = {
  modes: ["plot"],
  command: {
    name: "submit",
    description: "Reiche einen Build beim Plotteam ein.",
    options: [
      {
        name: "koordinaten",
        description: "Koordinaten des Builds (z. B. 52.5163, 13.3777)",
        type: 3,
        required: true,
      },
      {
        name: "bild1",
        description: "1. Screenshot deines Builds",
        type: 11,
        required: true,
      },
      {
        name: "anmerkung",
        description: "Optionale Anmerkung für das Plotteam",
        type: 3,
        max_length: 1000,
        required: false,
      },
      {
        name: "bild2",
        description: "2. Screenshot deines Builds (optional)",
        type: 11,
        required: false,
      },
      {
        name: "bild3",
        description: "3. Screenshot deines Builds (optional)",
        type: 11,
        required: false,
      },
    ],
  },
  run: async (client, interaction, prisma) => {
    const dbUser = await prisma.user.findUnique({
      where: { id: BigInt(interaction.user.id) },
    });
    if (!dbUser) {
      return interaction.reply({
        content: "Du bist noch nicht registriert! Bitte registriere dich zuerst mit `/register`.",
        ephemeral: true,
      });
    }
    if (dbUser.banned) {
      return interaction.reply({ content: "Du bist vom Event ausgeschlossen.", ephemeral: true });
    }

    const attachments = ["bild1", "bild2", "bild3"]
      .map((name) => interaction.options.getAttachment(name))
      .filter(Boolean);
    if (!attachments.every(isImage)) {
      return interaction.reply({
        content: "❌ Bitte lade nur Bilder (PNG, JPG, GIF, WEBP) hoch.",
        ephemeral: true,
      });
    }

    await interaction.deferReply({ ephemeral: true });

    const { build } = await createSubmission({
      client,
      prisma,
      dbUser,
      location: interaction.options.getString("koordinaten").trim(),
      extraInfo: interaction.options.getString("anmerkung")?.trim(),
      attachments,
    });

    await interaction.editReply({
      content: `✅ Dein Build **#${build.id}** wurde eingereicht und wartet auf das Plotteam.`,
    });
  },
};
