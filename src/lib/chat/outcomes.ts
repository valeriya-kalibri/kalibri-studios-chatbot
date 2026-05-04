export const LEAD_STATUSES = [
    "new",
    "contacted",
    "closed",
    "lost",
] as const;

export type LeadStatus = (typeof LEAD_STATUSES)[number];

export function isLeadStatus(x: unknown): x is LeadStatus {
    return typeof x === "string" && (LEAD_STATUSES as readonly string[]).includes(x);
}

export const LEAD_STATUS_LABEL: Record<LeadStatus, string> = {
    new: "New",
    contacted: "Contacted",
    closed: "Closed",
    lost: "Lost",
};

export const ACTION_OUTCOMES = [
    "booking_link_sent",
    "callback_requested",
    "info_only",
] as const;

export type ActionOutcome = (typeof ACTION_OUTCOMES)[number];

export function isActionOutcome(x: unknown): x is ActionOutcome {
    return typeof x === "string" && (ACTION_OUTCOMES as readonly string[]).includes(x);
}

export const ACTION_OUTCOME_LABEL: Record<ActionOutcome, string> = {
    booking_link_sent: "Booking link sent",
    callback_requested: "Callback requested",
    info_only: "Info only",
};