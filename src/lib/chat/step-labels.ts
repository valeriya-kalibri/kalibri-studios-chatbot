export const STEP_LABELS: Record<string, string> = {
    load_client_config:    "Client config loaded",
    classify_intent:       "Intent classified",
    rag_search:            "Knowledge base searched",
    inject_booking_context: "Booking context set",
    collect_contact_info:  "Contact info collected",
    generate_response:     "Response generated",
    log_to_supabase:       "Session logged",
};

export function getStepLabel(step: string): string {
    return STEP_LABELS[step] ?? step.replace(/_/g, " ");
}