'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/filesystem/filesystem/src/index.ts
 */

import type { IFileSystemAdapter, Stat } from '@self/types/filesystem';

export function encode_text(text: string): Uint8Array {
   return new Uint8Array(new TextEncoder().encode(text).buffer);
}

export function decode_text(buffer: Uint8Array): string {
   return new TextDecoder().decode(buffer);
}

export class FileSystem implements IFileSystemAdapter {
   protected adapter: IFileSystemAdapter;

   constructor(adapter: IFileSystemAdapter) {
      this.adapter = adapter;
   }

   async readdir(path: string): Promise<string[]> {
      return this.adapter.readdir(path);
   }

   async rmdir(path: string): Promise<boolean> {
      return this.adapter.rmdir(path);
   }

   async mkdir(
      path: string,
      options?: { recursive?: boolean }
   ): Promise<boolean> {
      return this.adapter.mkdir(path, options);
   }

   async read(path: string): Promise<Uint8Array> {
      return this.adapter.read(path);
   }

   async write(path: string, buffer: Uint8Array): Promise<boolean> {
      return this.adapter.write(path, buffer);
   }

   async rename(old_path: string, new_path: string): Promise<boolean> {
      return this.adapter.rename(old_path, new_path);
   }

   async chmod(path: string, mode: string | number): Promise<boolean> {
      return this.adapter.chmod(path, mode);
   }

   async stat(path: string): Promise<Stat> {
      return this.adapter.stat(path);
   }

   async exists(path: string): Promise<boolean> {
      return this.adapter.exists(path);
   }

   async read_text(path: string): Promise<string> {
      const buffer = await this.read(path);

      return decode_text(buffer);
   }

   async write_text(
      path: string,
      text: string,
      use_huffman?: boolean
   ): Promise<boolean> {
      return this.write(path, encode_text(text), use_huffman);
   }

   async read_json<T = any>(path: string): Promise<T> {
      const text = await this.read_text(path);

      return JSON.parse(text);
   }

   async write_json(
      path: string,
      data: any,
      use_huffman?: boolean
   ): Promise<boolean> {
      return this.write_text(path, JSON.stringify(data), use_huffman);
   }
}