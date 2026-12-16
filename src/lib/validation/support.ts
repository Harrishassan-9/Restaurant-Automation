/** Topics for "Contact support" inside the restaurant app (shared by the form and the server action). */
export const SUPPORT_TOPICS = ["Billing and plan", "QR codes and tables", "Menu and ordering", "Loyalty card and rewards", "Team and branches", "Something else"] as const;
export type SupportTopic = (typeof SUPPORT_TOPICS)[number];
