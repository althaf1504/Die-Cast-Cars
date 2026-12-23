import { z } from "zod";
import { STATES } from "./india";

export const Phone = z.string().transform((v) => v.replace(/[\s()-]/g, "").replace(/^(\+?91|0)(?=\d{10}$)/, ""))
  .pipe(z.string().regex(/^[6-9]\d{9}$/, "Enter a 10-digit Indian mobile number")).transform((v) => `+91${v}`);

export const Address = z.object({
  name: z.string().trim().min(2, "Enter your full name").max(120),
  phone: Phone,
  address_line1: z.string().trim().min(3, "Enter your house number and street").max(200),
  address_line2: z.string().trim().max(200),
  city: z.string().trim().min(1, "Enter your city").max(100),
  state: z.enum(STATES, "Choose your state"),
  postal_code: z.string().trim().regex(/^[1-9]\d{5}$/, "Enter a 6-digit PIN code"),
});
