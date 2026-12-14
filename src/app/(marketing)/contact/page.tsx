import type { Metadata } from "next";
import { ContactShell } from "./contact-shell";

export const metadata: Metadata = { title: "Contact us", description: "Talk to the Regulars team about bringing loyalty to your restaurant." };

export default function ContactPage() {
  return (
    <ContactShell
      kind="sales"
      eyebrow="Company"
      title="Contact us"
      description="Thinking about Regulars for your café or restaurant? Tell us a little about it and we'll get back to you the same day."
    />
  );
}
