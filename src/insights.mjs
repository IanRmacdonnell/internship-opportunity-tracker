const DAY_MS = 24 * 60 * 60 * 1000;

function startOfDay(value) {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split("-").map(Number);
    return new Date(year, month - 1, day);
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function opportunityHealth(opportunity, now = new Date()) {
  const today = startOfDay(now);
  const deadline = startOfDay(opportunity.deadline);
  const posted = startOfDay(opportunity.postedDate);
  const isComplete = ["Applied", "Interviewing", "Offer", "Closed"].includes(opportunity.status);
  const daysToDeadline = deadline && today ? Math.ceil((deadline - today) / DAY_MS) : null;
  const daysSincePosted = posted && today ? Math.floor((today - posted) / DAY_MS) : null;

  if (!isComplete && daysToDeadline !== null && daysToDeadline < 0) {
    return { label: "Deadline passed", tone: "danger", daysToDeadline, daysSincePosted };
  }
  if (!isComplete && daysToDeadline !== null && daysToDeadline <= 3) {
    return { label: daysToDeadline === 0 ? "Due today" : `Due in ${daysToDeadline}d`, tone: "danger", daysToDeadline, daysSincePosted };
  }
  if (!isComplete && daysToDeadline !== null && daysToDeadline <= 7) {
    return { label: `Due in ${daysToDeadline}d`, tone: "warning", daysToDeadline, daysSincePosted };
  }
  if (!isComplete && daysSincePosted !== null && daysSincePosted >= 21) {
    return { label: "Listing may be stale", tone: "warning", daysToDeadline, daysSincePosted };
  }
  return { label: "On track", tone: "healthy", daysToDeadline, daysSincePosted };
}

export function funnelMetrics(opportunities) {
  const total = opportunities.length;
  const applied = opportunities.filter((item) => ["Applied", "Interviewing", "Offer"].includes(item.status)).length;
  const interviewing = opportunities.filter((item) => ["Interviewing", "Offer"].includes(item.status)).length;
  const offers = opportunities.filter((item) => item.status === "Offer").length;

  return {
    total,
    applied,
    interviewing,
    offers,
    applicationRate: total ? Math.round((applied / total) * 100) : 0,
    interviewRate: applied ? Math.round((interviewing / applied) * 100) : 0,
    offerRate: interviewing ? Math.round((offers / interviewing) * 100) : 0,
  };
}
