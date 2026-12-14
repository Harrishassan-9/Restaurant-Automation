import type { Metadata } from "next";
import { ContactShell } from "../contact/contact-shell";

export const metadata: Metadata = { title: "Customer service", description: "Get help with stamping, rewards, billing or your account." };

export default function SupportPage() {
  return (
    <ContactShell
      kind="support"
      eyebrow="Customer support"
      title="Customer service"
      description="Something not working, or a question about billing? Send us the details and we'll sort it out, usually within two hours."
    />
  );
}
