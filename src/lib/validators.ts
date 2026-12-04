import { z } from 'zod'
import { normalizeGhPhone } from './format'

export const phoneSchema = z.string().trim().refine((v) => normalizeGhPhone(v) !== null, 'Enter a valid Ghana number, e.g. 024 123 4567 or +233241234567')

export const signupSchema = z.object({
  full_name: z.string().trim().min(2, 'Enter your full name').max(100),
  email: z.string().trim().email('Enter a valid email address'),
  phone: phoneSchema,
  password: z.string().min(8, 'Use at least 8 characters').regex(/[A-Za-z]/, 'Include a letter').regex(/\d/, 'Include a number'),
  confirm: z.string(),
  // tenant
  preferred_location: z.string().optional(), preferred_type: z.string().optional(),
  budget_min: z.coerce.number().min(0).optional().or(z.literal('')), budget_max: z.coerce.number().min(0).optional().or(z.literal('')), bedrooms: z.coerce.number().min(0).max(20).optional().or(z.literal('')),
  // landlord
  ownership_status: z.string().optional(), location: z.string().optional(),
}).refine((d) => d.password === d.confirm, { path: ['confirm'], message: 'Passwords do not match' })

export const loginSchema = z.object({ email: z.string().trim().email('Enter a valid email'), password: z.string().min(1, 'Enter your password') })
export const contactSchema = z.object({ name: z.string().trim().min(2).max(100), email: z.string().trim().email(), subject: z.string().max(150).optional(), message: z.string().trim().min(10, 'Please write at least 10 characters').max(2000) })

export const propertySchema = z.object({
  title: z.string().trim().min(5, 'Title needs at least 5 characters').max(120),
  property_type: z.string().min(1, 'Choose a property type'),
  description: z.string().trim().min(20, 'Describe the property in at least 20 characters').max(4000),
  region: z.string().min(1, 'Choose a region'), city: z.string().trim().min(2, 'Enter the city or town'),
  district: z.string().trim().optional(), neighbourhood: z.string().trim().optional(), address: z.string().trim().min(3, 'Enter the address or a clear description of where it is'),
  latitude: z.coerce.number().min(-90).max(90).optional().or(z.literal('')), longitude: z.coerce.number().min(-180).max(180).optional().or(z.literal('')),
  bedrooms: z.coerce.number().int().min(0).max(30), bathrooms: z.coerce.number().int().min(0).max(30), toilets: z.coerce.number().int().min(0).max(30),
  kitchen: z.enum(['none', 'private', 'shared']), furnished: z.enum(['unfurnished', 'semi_furnished', 'furnished']),
  parking: z.boolean(), water: z.boolean(), electricity: z.boolean(), security: z.boolean(), facilities: z.array(z.string()),
  monthly_rent_cedi: z.coerce.number().positive('Enter the rent amount in GHS'),
  rent_period: z.enum(['month', 'year', 'week']).default('month'),
  advance_months: z.coerce.number().int().min(0).max(36),
  agency_fee_cedi: z.coerce.number().min(0), utilities_note: z.string().max(300).optional(), available_from: z.string().optional(),
})
export type PropertyForm = z.infer<typeof propertySchema>
