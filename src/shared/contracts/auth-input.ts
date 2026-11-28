import { z } from "zod";
import {
  maximumPasswordLength,
  minimumPasswordLength,
} from "./password-policy";

export const accountEmail = z
  .string()
  .trim()
  .max(254)
  .pipe(z.email())
  .transform((value) => value.toLowerCase());
const password = z
  .string()
  .min(1)
  .max(maximumPasswordLength * 2)
  .refine(
    (value) =>
      value.isWellFormed() &&
      Array.from(value).length <= maximumPasswordLength &&
      new TextEncoder().encode(value).byteLength <= maximumPasswordLength * 4,
    `Use valid text with at most ${maximumPasswordLength} characters.`,
  );

export const loginInput = z.strictObject({ email: accountEmail, password });
export const newPassword = password.refine(
  (value) => Array.from(value).length >= minimumPasswordLength,
  {
    message: `Use at least ${minimumPasswordLength} characters.`,
  },
);
const resetToken = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const signupInput = loginInput.extend({
  name: z.string().trim().min(1).max(100),
  password: newPassword,
});
export const forgotPasswordInput = z.strictObject({ email: accountEmail });
export const checkPasswordResetInput = z.strictObject({ token: resetToken });
export const resetPasswordInput = checkPasswordResetInput.extend({
  newPassword,
});

export type LoginInput = z.infer<typeof loginInput>;
export type SignupInput = z.infer<typeof signupInput>;
