import { default as path } from 'node:path';

import * as swc from '@swc/core/index';

export const SWC_PARSER_OPTIONS: swc.ParseOptions = {
   syntax: 'typescript',
   tsx: false,
   decorators: true,
   dynamicImport: true,
};

export function map_dist_to_src(resolved_path: string): string {
   const dist_segment = path.sep + 'dist' + path.sep;

   if (resolved_path.indexOf(dist_segment) > -1) {
      const src_path = resolved_path.replace(dist_segment, path.sep + 'src' + path.sep);

      if (
         src_path.endsWith('.js')
         || src_path.endsWith('.d.ts')
      ) {
         return src_path.replace(/\.(js|d\.ts)$/, '.ts');
      }

      return src_path;
   }

   return resolved_path;
}