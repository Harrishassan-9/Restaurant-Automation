import { z } from "zod";
import { CITIES, type CityName } from "./auth";

/** Branch form, shared by the server actions and the live checks in the dialog. */
export const branchSchema = z.object({
  name: z.string().trim().min(2, "Give the branch a name").max(80, "Keep it under 80 characters"),
  address: z.string().trim().max(200, "Keep it under 200 characters"),
  city: z.enum(CITIES.map((c) => c.value) as [CityName, ...CityName[]], { error: "Choose a city" }),
  googleMapsUrl: z
    .string()
    .trim()
    .refine((v) => !v || /^https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|(www\.)?google\.[a-z.]+\/maps)/.test(v), "Paste a link from Google Maps (Share → Copy link)"),
  googleReviewUrl: z
    .string()
    .trim()
    .refine((v) => !v || /^https:\/\/(g\.page\/r\/|search\.google\.com\/local\/writereview|maps\.app\.goo\.gl\/|(www\.)?google\.[a-z.]+\/)/.test(v), "Paste the review link from your Google Business Profile")
    .optional(),
});

export type BranchInput = z.input<typeof branchSchema>;
