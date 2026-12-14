import { z } from "zod";
import { normalizePkMobile } from "@/lib/phone";

export const CITIES = [
  { value: "Islamabad", province: "islamabad" },
  { value: "Rawalpindi", province: "punjab" },
  { value: "Lahore", province: "punjab" },
  { value: "Karachi", province: "sindh" },
  { value: "Faisalabad", province: "punjab" },
  { value: "Multan", province: "punjab" },
  { value: "Peshawar", province: "khyber_pakhtunkhwa" },
  { value: "Quetta", province: "balochistan" },
  { value: "Sialkot", province: "punjab" },
  { value: "Gujranwala", province: "punjab" },
  { value: "Hyderabad", province: "sindh" },
  { value: "Abbottabad", province: "khyber_pakhtunkhwa" },
] as const;

export type CityName = (typeof CITIES)[number]["value"];

export const provinceForCity = (city: string) => CITIES.find((c) => c.value === city)?.province ?? null;

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Enter your work email")
  .pipe(z.email("Enter a valid email address"));

export const otpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6,10}$/, "Enter the code from your email");

export const restaurantDetailsSchema = z.object({
  restaurantName: z
    .string()
    .trim()
    .min(2, "Restaurant name is too short")
    .max(80, "Keep it under 80 characters"),
  city: z.enum(CITIES.map((c) => c.value) as [CityName, ...CityName[]], { error: "Choose your city" }),
});

export const registerSchema = restaurantDetailsSchema.extend({
  fullName: z.string().trim().min(2, "Enter your full name").max(120),
  email: emailSchema,
  phone: z
    .string()
    .trim()
    .transform((v, ctx) => {
      if (!v) return null;
      const e164 = normalizePkMobile(v);
      if (!e164) {
        ctx.addIssue({ code: "custom", message: "Enter a Pakistani mobile number, e.g. 0300 1234567" });
        return z.NEVER;
      }
      return e164;
    }),
});

export type RegisterInput = z.input<typeof registerSchema>;
