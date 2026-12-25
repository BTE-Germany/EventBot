require("dotenv").config();

// EVENT_MODE=plot: one build team submits plots, the plot team accepts them with
// 1–3 points or asks for improvements. Anything else is the classic judging event.
const PLOT_MODE = (process.env.EVENT_MODE || "").trim().toLowerCase() === "plot";

const STATUS = {
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
};

function isPlotMode() {
  return PLOT_MODE;
}

// "done" builds count towards the points in both modes.
// Classic: open (0/2) -> review (1/2) -> done. Plot: open -> done or rejected (-> open after improving).
function buildState(build) {
  if (PLOT_MODE) {
    if (build.status === STATUS.APPROVED) return "done";
    if (build.status === STATUS.REJECTED) return "rejected";
    return "open";
  }
  const judgeCount = build.judges ? build.judges.length : 0;
  if (judgeCount >= 2) return "done";
  if (judgeCount === 1) return "review";
  return "open";
}

function isCounted(build) {
  return buildState(build) === "done";
}

// Highest score a single build can get
const MAX_BUILD_POINTS = PLOT_MODE ? 3 : 18;

module.exports = {
  STATUS,
  isPlotMode,
  buildState,
  isCounted,
  MAX_BUILD_POINTS,
};
