import { z } from 'zod';
import { FAILURE_MODES } from '../models/Endpoint.js';
import { EVENT_STATUSES } from '../models/WebhookEvent.js';

/*
 * API-level validation with Zod. The Mongoose schema validates again at the
 * database level (defence in depth): Zod gives friendly, field-level errors
 * for clients; Mongoose guarantees nothing invalid is ever stored.
 */

const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters') // bcrypt ignores bytes beyond 72
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/[0-9]/, 'Password must contain a number');

const name = z.string().trim().min(2, 'Name must be at least 2 characters').max(60, 'Name is too long');

// ---------- auth ----------
export const registerSchema = z.object({
  name,
  email: z.email('Enter a valid email address').trim().toLowerCase(),
  password,
});

export const loginSchema = z.object({
  email: z.email('Enter a valid email address').trim().toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export const updateProfileSchema = z.object({ name });

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: password,
});

// ---------- endpoints ----------
const simulation = z.object({
  failureMode: z.enum(FAILURE_MODES),
  failureRate: z.number().min(0).max(1).optional(),
});

export const createEndpointSchema = z.object({
  name: z.string().trim().min(2, 'Endpoint name must be at least 2 characters').max(60),
  description: z.string().trim().max(280, 'Description is too long').optional().default(''),
  generateSecret: z.boolean().optional().default(false),
  simulation: simulation.optional(),
});

export const updateEndpointSchema = z
  .object({
    name: z.string().trim().min(2).max(60).optional(),
    description: z.string().trim().max(280).optional(),
    isActive: z.boolean().optional(),
    simulation: simulation.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'Nothing to update' });

export const endpointIdParam = z.object({
  id: z.string().regex(/^ep_[a-z0-9]{16}$/, 'Invalid endpoint id'),
});

// ---------- events ----------
export const eventIdParam = z.object({
  id: z.string().regex(/^evt_[a-z0-9]{16}$/, 'Invalid event id'),
});

// "?status=&q=" from a form should mean "no filter", not "invalid value".
const dropEmptyStrings = (query) =>
  Object.fromEntries(Object.entries(query ?? {}).filter(([, value]) => value !== ''));

export const listEventsSchema = z.preprocess(dropEmptyStrings, z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: z.enum(EVENT_STATUSES).optional(),
    endpoint: z.string().regex(/^ep_[a-z0-9]{16}$/, 'Invalid endpoint id').optional(),
    eventType: z.string().trim().max(120).optional(),
    q: z.string().trim().max(64).optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    sort: z.enum(['newest', 'oldest']).default('newest'),
  })
  .refine((value) => !value.from || !value.to || value.from <= value.to, {
    message: '"from" date must be before "to" date',
    path: ['from'],
  }));

export const statsQuerySchema = z.object({
  range: z.enum(['24h', '7d', '30d']).default('7d'),
});
