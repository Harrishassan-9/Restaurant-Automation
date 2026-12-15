import { z } from "zod";

export const TAX_AUTHORITIES = [
  { value: "none", label: "Not registered" },
  { value: "pra", label: "Punjab Revenue Authority (PRA)" },
  { value: "srb", label: "Sindh Revenue Board (SRB)" },
  { value: "kpra", label: "Khyber Pakhtunkhwa Revenue Authority (KPRA)" },
  { value: "bra", label: "Balochistan Revenue Authority (BRA)" },
  { value: "ict", label: "Islamabad (ICT, FBR-administered)" },
  { value: "fbr", label: "Federal Board of Revenue (FBR)" },
] as const;
export type TaxAuthority = (typeof TAX_AUTHORITIES)[number]["value"];

/** "16" or "16.5" (percent) → basis points, or a zod issue. */
const percent = (max: number, label: string) =>
  z
    .string()
    .trim()
    .transform((v, ctx) => {
      if (!v) return 0;
      if (!/^\d{1,2}(\.\d{1,2})?$/.test(v) || Number(v) > max) {
        ctx.addIssue({ code: "custom", message: `${label}: enter a percentage between 0 and ${max}` });
        return z.NEVER;
      }
      return Math.round(Number(v) * 100);
    });

export const taxSettingsSchema = z
  .object({
    orderingEnabled: z.boolean(),
    taxAuthority: z.enum(TAX_AUTHORITIES.map((t) => t.value) as [TaxAuthority, ...TaxAuthority[]]),
    ntn: z.string().trim().max(20).regex(/^[0-9A-Za-z-]*$/, "Use letters, digits and dashes only"),
    strn: z.string().trim().max(20).regex(/^[0-9A-Za-z-]*$/, "Use letters, digits and dashes only"),
    cashRate: percent(30, "Cash rate"),
    cardRate: percent(30, "Card rate"),
    serviceCharge: percent(25, "Service charge"),
    invoicePrefix: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{1,8}$/, "1–8 letters or digits, e.g. INV"),
  })
  .superRefine((v, ctx) => {
    if (v.taxAuthority !== "none" && v.ntn.length < 5) ctx.addIssue({ code: "custom", path: ["ntn"], message: "Enter your NTN to print tax invoices" });
  });
export type TaxSettingsInput = z.input<typeof taxSettingsSchema>;

export const rewardSettingsSchema = z.object({
  birthdayEnabled: z.boolean(),
  birthdayTitle: z.string().trim().min(2, "Name the birthday reward").max(60, "Keep it under 60 characters"),
  birthdayValidityDays: z.number().int().min(3).max(60),
  referralEnabled: z.boolean(),
  referralTitle: z.string().trim().min(2, "Name the referral reward").max(60, "Keep it under 60 characters"),
  referralValidityDays: z.number().int().min(7).max(90),
});
export type RewardSettingsInput = z.input<typeof rewardSettingsSchema>;
