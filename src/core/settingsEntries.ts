import type { Href } from 'expo-router';

import type { Category, IconName } from './ui/categories';

/** An entry of the app: a module or one of the app's own screens. */
export type HomeEntry = {
  id: string;
  title: string;
  description?: string;
  category: Category;
  icon: IconName;
  route: Href;
};

/**
 * The app's own screens outside the tabs, reached from the Explotación tab
 * or from a module. Used to give their headers the Configuración color.
 */
export const settingsEntries: HomeEntry[] = [
  {
    id: 'farm-settings',
    title: 'Explotación',
    description: 'Datos de la explotación y unidades productivas',
    category: 'settings',
    icon: 'barn',
    route: '/farm-settings',
  },
  {
    id: 'backup',
    title: 'Copia de seguridad',
    description: 'Guardar o restaurar todos los datos',
    category: 'settings',
    icon: 'backup-restore',
    route: '/backup',
  },
];
