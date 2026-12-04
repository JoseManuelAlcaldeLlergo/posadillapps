import { getDocumentAsync } from 'expo-document-picker';
import { File } from 'expo-file-system';

import { decodeMicrochipBytes } from './microchips';

/** A reader file is a few KB; anything far bigger is not one. */
const MAX_FILE_BYTES = 5 * 1024 * 1024;

export type PickedMicrochipFile = { name: string; text: string };

/** Error reading the chosen file. `message` is shown to the user (Spanish). */
export class MicrochipFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MicrochipFileError';
  }
}

/**
 * Opens the system picker for the reader's .txt file. Null if cancelled.
 * Uses the document picker because it returns the file's display name (with
 * the reading date); `File.pickFileAsync` only knows the URI, which for many
 * providers ends in an id such as `msf:20`.
 */
export async function pickMicrochipFile(): Promise<PickedMicrochipFile | null> {
  // Drive and other providers do not always label .txt files as text;
  // the content is validated afterwards.
  const picked = await getDocumentAsync({
    type: ['text/plain', 'application/octet-stream', '*/*'],
    copyToCacheDirectory: true,
  });
  if (picked.canceled) return null;
  const asset = picked.assets[0];
  if (asset.size !== undefined && asset.size > MAX_FILE_BYTES) {
    throw new MicrochipFileError('El fichero es demasiado grande para ser una lectura de microchips.');
  }
  try {
    const bytes = new Uint8Array(await new File(asset.uri).arrayBuffer());
    return { name: asset.name, text: decodeMicrochipBytes(bytes) };
  } catch {
    throw new MicrochipFileError('No se pudo leer el fichero. Comprueba que sigue en el móvil e inténtalo de nuevo.');
  }
}
