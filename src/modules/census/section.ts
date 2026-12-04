import type { BackupParticipant } from '@/core/backup/types';
import type { HomeEntry } from '@/core/settingsEntries';

import { censusBackup } from './backup';

/**
 * The census tab. It is not a record module of the Documentación tab, so it
 * is not in `registry.ts`; the app layout uses this entry for header colors.
 */
export const censusSection = {
  id: 'census',
  title: 'Censo',
  description: 'Censo del ganado ovino',
  category: 'livestock',
  icon: 'sheep',
  route: '/census',
  backup: censusBackup,
} as const satisfies HomeEntry & BackupParticipant;
