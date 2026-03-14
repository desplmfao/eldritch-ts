'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-meitte/src/handler/theme.ts
 */

import { Severity } from '@eldritch-engine/type-utils/miette/protocol';
import { ENV } from '@eldritch-engine/utils/env';

export interface MietteTheme {
   readonly styles: ThemeStyles;
   readonly characters: ThemeCharacters;
}

export interface ThemeStyles {
   readonly error: string;
   readonly warning: string;
   readonly advice: string;
   readonly help: string;
   readonly link: string;
   readonly line_number: string;
   readonly highlights: string[];
}

export interface ThemeCharacters {
   readonly hbar: string;
   readonly vbar: string;
   readonly xbar: string;
   readonly vbar_break: string;
   readonly uarrow: string;
   readonly rarrow: string;
   readonly ltop: string;
   readonly mtop: string;
   readonly rtop: string;
   readonly lbot: string;
   readonly mbot: string;
   readonly rbot: string;
   readonly lbox: string;
   readonly rbox: string;
   readonly lcross: string;
   readonly rcross: string;
   readonly underbar: string;
   readonly underline: string;
   readonly error: string;
   readonly warning: string;
   readonly advice: string;
}

export const ANSI_STYLES: ThemeStyles = {
   error: 'red',
   warning: 'yellow',
   advice: 'cyan',
   help: 'cyan',
   link: 'cyan',
   line_number: 'dim',
   highlights: ['magenta', 'yellow', 'green', 'blue', 'red']
};

export const NO_STYLES: ThemeStyles = {
   error: 'r',
   warning: 'r',
   advice: 'r',
   help: 'r',
   link: 'r',
   line_number: 'r',
   highlights: ['r']
};

export const UNICODE_CHARACTERS: ThemeCharacters = {
   hbar: '─',
   vbar: '│',
   xbar: '┼',
   vbar_break: '·',
   uarrow: '▲',
   rarrow: '▶',
   ltop: '╭',
   mtop: '┬',
   rtop: '╮',
   lbot: '╰',
   mbot: '┴',
   rbot: '╯',
   lbox: '[',
   rbox: ']',
   lcross: '├',
   rcross: '┤',
   underbar: '┬',
   underline: '─',
   error: 'x',
   warning: '!',
   advice: '>'
};

export const ASCII_CHARACTERS: ThemeCharacters = {
   hbar: '-',
   vbar: '|',
   xbar: '+',
   vbar_break: ':',
   uarrow: '^',
   rarrow: '>',
   ltop: ',',
   mtop: 'v',
   rtop: '.',
   lbot: '`',
   mbot: '^',
   rbot: '\'',
   lbox: '[',
   rbox: ']',
   lcross: '|',
   rcross: '|',
   underbar: '|',
   underline: '^',
   error: 'x',
   warning: '!',
   advice: '>'
};

export function get_default_theme(): MietteTheme {
   const use_unicode = ENV.FORCE_COLOR !== false;
   const use_color = ENV.FORCE_COLOR !== false;

   return {
      styles: use_color ? ANSI_STYLES : NO_STYLES,
      characters: use_unicode ? UNICODE_CHARACTERS : ASCII_CHARACTERS
   };
}

export function get_severity_style(
   severity: Severity,
   styles: ThemeStyles
): string {
   switch (severity) {
      case Severity.Advice: {
         return styles.advice;
      }

      case Severity.Info: {
         return styles.advice;
      }

      case Severity.Warning: {
         return styles.warning;
      }

      case Severity.Error: {
         return styles.error;
      }

      default: {
         return styles.error;
      }
   }
}