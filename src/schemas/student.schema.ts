import { z } from 'zod';

export const studentFormSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Student name must be at least 2 characters.')
    .max(100, 'Student name must be 100 characters or fewer.'),
  guardianName: z
    .string()
    .trim()
    .max(100, 'Guardian name must be 100 characters or fewer.')
    .optional()
    .or(z.literal('')),
  notes: z
    .string()
    .trim()
    .max(300, 'Notes must be 300 characters or fewer.')
    .optional()
    .or(z.literal('')),
});

export type StudentFormValues = z.infer<typeof studentFormSchema>;
