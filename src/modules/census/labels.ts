import type { RegistrationOrigin, RemovalCause, SheepSex, SheepStatus } from './types';

export const SEX_LABELS: Record<SheepSex, string> = {
  female: 'Hembra',
  male: 'Macho',
  unknown: 'Desconocido',
};

export const STATUS_LABELS: Record<SheepStatus, string> = {
  active: 'Activa',
  pending_review: 'Pendiente de revisar',
  removed: 'Baja',
};

export const ORIGIN_LABELS: Record<RegistrationOrigin, string> = {
  import: 'Importación',
  birth: 'Nacimiento',
  purchase: 'Compra',
};

export const REMOVAL_CAUSE_LABELS: Record<RemovalCause, string> = {
  death: 'Muerte',
  sale: 'Venta',
  slaughter: 'Sacrificio',
  missing: 'Desaparecida',
};
