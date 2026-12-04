import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** Writes the census export to the cache and opens the share sheet (email, WhatsApp…). */
export async function shareCensusExport(text: string, fileName: string): Promise<void> {
  const file = new File(Paths.cache, fileName);
  if (file.exists) file.delete();
  await file.write(text);
  await Sharing.shareAsync(file.uri, { mimeType: 'text/plain', dialogTitle: 'Exportación del censo' });
}
