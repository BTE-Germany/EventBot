const { Prisma } = require("@prisma/client");
const { isPlotMode } = require("./mode.js");

const FILTERS = isPlotMode()
  ? {
      all: Prisma.empty,
      // Rejected builds stay listed: the plot team checks them again after the improvement
      unfinished: Prisma.sql`AND status IS DISTINCT FROM 'APPROVED'`,
      judged: Prisma.sql`AND status IS NOT NULL`,
    }
  : {
      all: Prisma.empty,
      unfinished: Prisma.sql`AND cardinality(judges) < 2`,
      judged: Prisma.sql`AND cardinality(judges) > 0`,
    };

// Short status for build lists, e.g. "1/2 Judges" or "Verbesserung gefordert"
function statusText(build) {
  if (!isPlotMode()) return `${build.judge_count}/2 Judges`;
  if (build.status === "APPROVED") return `angenommen, ${build.base_points} Pkt`;
  if (build.status === "REJECTED") return "Verbesserung gefordert";
  return "offen";
}

// Autocomplete for build ID options. Filters in SQL so it isn't limited to the latest N builds.
async function respondWithBuilds(interaction, prisma, { filter = "all", order = "DESC" } = {}) {
  const search = `%${interaction.options.getFocused() ?? ""}%`;
  const orderBy = order === "ASC" ? Prisma.sql`ORDER BY id ASC` : Prisma.sql`ORDER BY id DESC`;
  const builds = await prisma.$queryRaw`
    SELECT id, cardinality(judges)::int AS judge_count, status, base_points, location FROM "Build"
    WHERE id::text LIKE ${search} ${FILTERS[filter]}
    ${orderBy}
    LIMIT 25`;

  return interaction.respond(
    builds.map((b) => ({
      name: `#${b.id} (${statusText(b)}) - ${(b.location || "").slice(0, 45)}`,
      value: b.id,
    }))
  );
}

module.exports = { FILTERS, statusText, respondWithBuilds };
