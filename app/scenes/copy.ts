import type { CopyId } from '../utils/scene/types';

/**
 * On-screen copy, kept in Spanish because it is what viewers read (the product
 * language rule). The layout names a `CopyId`; the text never lives in a layout
 * file, so retitling a scene is one line here.
 */
export interface SceneCopy {
  readonly heading: string;
  readonly subheading: string | null;
}

export const COPY: Readonly<Record<CopyId, SceneCopy>> = {
  starting: { heading: '', subheading: null },
  countdown: { heading: 'El Stream empieza en:', subheading: null },
  'be-right-back': { heading: 'Volveré pronto', subheading: null },
  goodbye: {
    heading: 'El Stream ha finalizado:',
    subheading: '¡Muchas gracias a todos!',
  },
  none: { heading: '', subheading: null },
};
