import { z } from "zod";

export const WINDOW_OPTIONS = [30, 60, 90, 120, 180] as const;
export const VALIDITY_OPTIONS = [14, 30, 60, 90] as const;
export const REWARD_SUGGESTIONS = ["Free brownie", "Free chai", "Free appetizer", "Free dessert", "Free main course"] as const;

export const programSchema = z.object({
  rewardTitle: z.string().trim().min(2, "Name the reward, e.g. Free brownie").max(60, "Keep it under 60 characters"),
  rewardDescription: z.string().trim().max(200).optional().default(""),
  visitsRequired: z.number().int().min(2, "At least 2 visits").max(20, "At most 20 visits"),
  windowDays: z.number().int().min(7).max(180),
  minSpendRupees: z.number({ error: "Enter an amount in rupees" }).int("Whole rupees only").min(0).max(1_000_000),
  rewardValidityDays: z.number().int().min(7).max(90),
});

export type ProgramInput = z.input<typeof programSchema>;
