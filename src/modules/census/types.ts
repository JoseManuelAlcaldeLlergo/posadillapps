/** Values stored in the census tables. Spanish labels live in `labels.ts`. */

export const SHEEP_SEXES = ['female', 'male', 'unknown'] as const;
export type SheepSex = (typeof SHEEP_SEXES)[number];

/**
 * `pending_review`: active animal missing from the last reading; the user
 * decides whether it is still on the farm or must be removed.
 */
export const SHEEP_STATUSES = ['active', 'pending_review', 'removed'] as const;
export type SheepStatus = (typeof SHEEP_STATUSES)[number];

export const REGISTRATION_ORIGINS = ['import', 'birth', 'purchase'] as const;
export type RegistrationOrigin = (typeof REGISTRATION_ORIGINS)[number];

export const REMOVAL_CAUSES = ['death', 'sale', 'slaughter', 'missing'] as const;
export type RemovalCause = (typeof REMOVAL_CAUSES)[number];
