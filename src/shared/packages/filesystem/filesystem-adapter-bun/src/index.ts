'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/filesystem/filesystem-adapter-bun/src/index.ts
 */

import { default as path } from 'node:path';
import { default as fs } from 'node:fs/promises';

import type { IFileSystemAdapter, Stat } from '@eldritch-engine/filesystem/types/filesystem';

/** node/bun filesystem implementation */
export class BunFileSystem implements IFileSystemAdapter {
   z_$base_dir: string;

   constructor(
      base_dir?: string
   ) {
      this.z_$base_dir = base_dir ? path.resolve(base_dir) : path.resolve(process.cwd(), 'assets');
   }

   async readdir(
      dir_path: string
   ): Promise<string[]> {
      return await fs.readdir(this.z_$resolve_path(dir_path));
   }

   async rmdir(
      dir_path: string
   ): Promise<boolean> {
      await fs.rmdir(this.z_$resolve_path(dir_path));

      return true;
   }

   async mkdir(
      dir_path: string,
      options?: {
         recursive?: boolean;
      }
   ): Promise<boolean> {
      await fs.mkdir(this.z_$resolve_path(dir_path), options);

      return true;
   }

   async write(
      file_path: string,
      buffer: Uint8Array
   ): Promise<boolean> {
      await fs.writeFile(this.z_$resolve_path(file_path), buffer);

      return true;
   }

   async read(
      file_path: string
   ): Promise<Uint8Array> {
      const buffer = await fs.readFile(this.z_$resolve_path(file_path));

      return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
   }

   async rename(
      old_path: string,
      new_path: string
   ): Promise<boolean> {
      await fs.rename(this.z_$resolve_path(old_path), this.z_$resolve_path(new_path));

      return true;
   }

   async chmod(
      file_path: string,
      mode: string | number
   ): Promise<boolean> {
      await fs.chmod(this.z_$resolve_path(file_path), mode);

      return true;
   }

   async exists(
      file_path: string
   ): Promise<boolean> {
      try {
         await fs.access(this.z_$resolve_path(file_path));

         return true;
      } catch (e) {
         return false;
      }
   }

   async stat(
      file_path: string
   ): Promise<Stat> {
      const stats = await fs.stat(this.z_$resolve_path(file_path));

      return {
         size: stats.size,
         mode: stats.mode,
         modify_time: stats.mtimeMs,
         change_time: stats.ctimeMs,
         create_time: stats.birthtimeMs
      };
   }

   z_$resolve_path(
      file_path: string
   ): string {
      const resolved = path.resolve(`${this.z_$base_dir}/${file_path}`);

      if (!resolved.startsWith(this.z_$base_dir)) {
         throw new Error(`access outside base directory is forbidden: ${resolved}`);
      }

      return resolved;
   }
}