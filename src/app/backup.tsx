import BackupScreen from '@/core/backup/BackupScreen';
import { farmBackupParticipant } from '@/core/farm';
import { censusSection } from '@/modules/census';
import { modules } from '@/modules/registry';

/** Farm settings first: module records may use them. The census is independent of the modules. */
const participants = [farmBackupParticipant, ...modules, censusSection];

export default function BackupRoute() {
  return <BackupScreen modules={participants} />;
}
