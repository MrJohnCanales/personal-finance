import { z } from 'zod'

export const emailSchema = z.object({
  email: z.email('Enter a valid email address.').trim(),
})
export const loginSchema = emailSchema.extend({
  password: z
    .string()
    .min(1, 'Enter your password.')
    .max(256, 'Use at most 256 characters.'),
})
export const passwordSchema = z
  .object({
    password: z
      .string()
      .min(12, 'Use at least 12 characters.')
      .max(72, 'Use at most 72 characters.')
      .refine(
        (value) => new TextEncoder().encode(value).length <= 72,
        'Use at most 72 UTF-8 bytes.',
      ),
    confirmPassword: z.string(),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords must match.',
  })
