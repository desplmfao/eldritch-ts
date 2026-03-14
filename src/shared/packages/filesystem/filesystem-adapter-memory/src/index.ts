'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/filesystem/filesystem-adapter-memory/src/index.ts
 */

import {
   type IFileSystemAdapter,
   type Stat,
   type FileMetadata,
   type FolderMetadata,
   type ObjectRaw,
   type ObjectId,
   type Metadata,
   MetadataType
} from '@eldritch-engine/filesystem/types/filesystem';

export class FileSystemError extends Error {
   constructor(message: string) {
      super(message);

      this.name = 'FileSystemError';
   }
}

export class FileNotFoundError extends FileSystemError {
   constructor(path: string) {
      super(`file not found: ${path}`);

      this.name = 'FileNotFoundError';
   }
}

export class DirectoryNotEmptyError extends FileSystemError {
   constructor(path: string) {
      super(`directory not empty: ${path}`);

      this.name = 'DirectoryNotEmptyError';
   }
}

export const CHUNK_SIZE = 128 * 1024;
export const PREFIX = 'fs';

export const DIR_PREFIX = `${PREFIX}:${MetadataType.Folder}:`;
export const FILE_PREFIX = `${PREFIX}:${MetadataType.File}:`;
export const CHUNK_PREFIX = `${PREFIX}:${MetadataType.Data}:`;

export function get_dir_key(path: string): string {
   if (!path.startsWith('/')) {
      path = `/${path}`;
   }

   return DIR_PREFIX + path;
}

export function get_file_key(path: string): string {
   if (!path.startsWith('/')) path = `/${path}`;
   return FILE_PREFIX + path;
}

export function get_chunk_key(chunk_id: ObjectId): string {
   return `${CHUNK_PREFIX}${chunk_id}`;
}

export function split_path(
   path: string
): {
   parent: string;
   name: string
} {
   if (!path.startsWith('/')) path = `/${path}`;

   const segments = path
      .split('/')
      .filter((seg) => seg.length > 0);

   const name = segments.pop() || '';
   const parent = `/${segments.join('/')}`;

   return {
      parent: parent === '//'
         ? '/'
         : parent,
      name
   };
}

export function create_stat(size: number = 0): Stat {
   const now = Date.now();

   return {
      size,
      mode: 0,
      create_time: now,
      change_time: now,
      modify_time: now
   };
}

export class MemoryFileSystem implements IFileSystemAdapter {
   z_$metadata_store = new Map<string, any>();
   z_$data_store = new Map<string, Uint8Array>();
   z_$next_object_id = 1;

   constructor() {
      this.z_$init_root();
   }

   async readdir(path: string): Promise<string[]> {
      const folder = await this.z_$get_folder<FolderMetadata>(path);

      return folder.entries
         .map((entry) => entry.name);
   }

   async rmdir(path: string): Promise<boolean> {
      const folder = await this.z_$get_folder<FolderMetadata>(path);

      if (folder.entries.length > 0) {
         throw new DirectoryNotEmptyError(path);
      }

      this.z_$metadata_store.delete(get_dir_key(path));

      const { parent, name } = split_path(path);

      if (parent) {
         const parent_folder = await this.z_$get_folder<FolderMetadata>(parent);

         parent_folder.entries = parent_folder.entries
            .filter((entry) => entry.name !== name);

         this.z_$metadata_store.set(get_dir_key(parent), parent_folder);
      }

      return true;
   }

   async mkdir(
      path: string,
      options?: {
         recursive?: boolean
      }
   ): Promise<boolean> {
      const segments = path
         .split('/')
         .filter((seg) => seg.length > 0);

      if (options?.recursive) {
         let current = '/';

         for (const seg of segments) {
            const new_path = current === '/'
               ? `/${seg}`
               : `${current}/${seg}`;

            if (!this.z_$metadata_store.has(get_dir_key(new_path))) {
               const folder: FolderMetadata = {
                  type: MetadataType.Folder,
                  entries: [],
                  stat: create_stat(0),
                  size: 0
               };

               this.z_$metadata_store.set(get_dir_key(new_path), folder);

               const { parent, name } = split_path(new_path);

               if (parent) {
                  try {
                     const parent_folder = await this.z_$get_folder<FolderMetadata>(parent);

                     if (!parent_folder.entries.some(e => e.name === name)) {
                        parent_folder.entries.push({
                           name,
                           type: MetadataType.Folder,
                           object_id: await this.z_$generate_object_id()
                        });
                     }
                  } catch (e) {
                     // ignore
                  }
               }
            }
            current = new_path;
         }
      } else {
         const { parent, name } = split_path(path);

         await this.z_$get_folder(parent);

         if (this.z_$metadata_store.has(get_dir_key(path))) {
            return false;
         }

         const folder: FolderMetadata = {
            type: MetadataType.Folder,
            entries: [],
            stat: create_stat(0),
            size: 0
         };

         this.z_$metadata_store.set(get_dir_key(path), folder);

         const parent_folder = await this.z_$get_folder<FolderMetadata>(parent);

         parent_folder.entries.push({
            name,
            type: MetadataType.Folder,
            object_id: await this.z_$generate_object_id()
         });
      }

      return true;
   }

   async read(path: string): Promise<Uint8Array> {
      const file_record = this.z_$metadata_store.get(get_file_key(path)) as ObjectRaw<FileMetadata> | undefined;

      if (!file_record) {
         throw new FileNotFoundError(path);
      }

      const file_metadata = file_record.metadata;
      const total_size = file_metadata.size;

      const combined = new Uint8Array(total_size);
      let offset = 0;

      for (const chunk_id of file_metadata.chunks) {
         const chunk = this.z_$data_store.get(get_chunk_key(chunk_id));

         if (!chunk) {
            throw new Error(`missing chunk data for chunk id ${chunk_id}`);
         }

         combined.set(chunk, offset);

         offset += chunk.length;
      }

      return combined;
   }

   async write(
      path: string,
      buffer: Uint8Array
   ): Promise<boolean> {
      const { parent, name } = split_path(path);

      let file_id: ObjectId;

      if (parent) {
         const parent_folder = await this.z_$get_folder<FolderMetadata>(parent);
         const existing_entry = parent_folder.entries
            .find((entry) => entry.name === name
               && entry.type === MetadataType.File
            );

         if (existing_entry) {
            file_id = existing_entry.object_id;
         } else {
            file_id = await this.z_$generate_object_id();

            parent_folder.entries.push({
               name,
               type: MetadataType.File,
               object_id: file_id
            });
         }
      } else {
         file_id = await this.z_$generate_object_id();
      }

      const old_record = this.z_$metadata_store.get(get_file_key(path)) as ObjectRaw<FileMetadata> | undefined;

      if (old_record?.metadata?.chunks) {
         for (const old_chunk_id of old_record.metadata.chunks) {
            this.z_$data_store.delete(get_chunk_key(old_chunk_id));
         }
      }

      const raw_size = buffer.byteLength;
      const buf = buffer;
      const total_size = buf.byteLength;
      const chunk_ids: ObjectId[] = [];

      for (let offset = 0; offset < total_size; offset += CHUNK_SIZE) {
         const chunk = buf.slice(offset, Math.min(offset + CHUNK_SIZE, total_size));
         const chunk_id = await this.z_$generate_object_id();

         chunk_ids.push(chunk_id);

         this.z_$data_store.set(get_chunk_key(chunk_id), chunk);
      }

      const file_metadata: FileMetadata = {
         type: MetadataType.File,
         stat: create_stat(raw_size),
         chunks: chunk_ids,
         size: raw_size
      };

      this.z_$metadata_store.set(
         get_file_key(path),
         {
            metadata: file_metadata
         }
      );

      return true;
   }

   async rename(
      old_path: string,
      new_path: string
   ): Promise<boolean> {
      if (await this.exists(new_path)) {
         throw new FileSystemError(`cannot rename: destination ${new_path} already exists`);
      }

      const file_source_key = get_file_key(old_path);
      const file_dest_key = get_file_key(new_path);

      if (this.z_$metadata_store.has(file_source_key)) {
         const record = this.z_$metadata_store.get(file_source_key);

         this.z_$metadata_store.set(file_dest_key, record);
         this.z_$metadata_store.delete(file_source_key);

         await this.z_$update_parent_entries(old_path, new_path, MetadataType.File);

         return true;
      }

      const dir_source_key = get_dir_key(old_path);
      const dir_dest_key = get_dir_key(new_path);

      if (this.z_$metadata_store.has(dir_source_key)) {
         const record = this.z_$metadata_store.get(dir_source_key);

         this.z_$metadata_store.set(dir_dest_key, record);
         this.z_$metadata_store.delete(dir_source_key);

         for (const key of this.z_$metadata_store.keys()) {
            let actual_path = '';
            let prefix = '';

            if (key.startsWith(DIR_PREFIX)) {
               actual_path = key.substring(DIR_PREFIX.length);
               prefix = DIR_PREFIX;
            } else if (key.startsWith(FILE_PREFIX)) {
               actual_path = key.substring(FILE_PREFIX.length);
               prefix = FILE_PREFIX;
            } else {
               continue;
            }

            if (actual_path.startsWith(old_path + '/')) {
               const suffix = actual_path.substring(old_path.length);
               const new_key_path = new_path + suffix;
               const new_key = prefix + new_key_path;

               const val = this.z_$metadata_store.get(key);
               this.z_$metadata_store.set(new_key, val);
               this.z_$metadata_store.delete(key);
            }
         }

         await this.z_$update_parent_entries(old_path, new_path, MetadataType.Folder);

         return true;
      }

      throw new FileSystemError(`source path ${old_path} does not exist`);
   }

   async z_$update_parent_entries(
      old_path: string,
      new_path: string,
      type: MetadataType
   ) {
      const old_info = split_path(old_path);
      const new_info = split_path(new_path);

      if (old_info.parent) {
         try {
            const parent = await this.z_$get_folder<FolderMetadata>(old_info.parent);

            parent.entries = parent.entries.filter(e => e.name !== old_info.name);
         } catch (e) { }
      }

      if (new_info.parent) {
         try {
            const parent = await this.z_$get_folder<FolderMetadata>(new_info.parent);

            parent.entries.push({
               name: new_info.name,
               type: type as MetadataType.File,
               object_id: await this.z_$generate_object_id()
            });
         } catch (e) { }
      }
   }

   async chmod(
      path: string,
      mode: string | number
   ): Promise<boolean> {
      const numeric_mode = typeof mode === 'number'
         ? mode
         : Number.parseInt(mode, 10);

      try {
         const folder = await this.z_$get_folder<FolderMetadata>(path);

         folder.stat.mode = numeric_mode;

         return true;
      } catch (e) {
         try {
            const record = this.z_$metadata_store.get(get_file_key(path)) as ObjectRaw<FileMetadata>;

            if (record) {
               record.metadata.stat.mode = numeric_mode;

               return true;
            }
         } catch (e2) {

         }
      }

      throw new FileNotFoundError(path);
   }

   async stat(path: string): Promise<Stat> {
      try {
         const folder = await this.z_$get_folder<FolderMetadata>(path);

         return folder.stat;
      } catch (e) {
         const record = this.z_$metadata_store.get(get_file_key(path)) as ObjectRaw<FileMetadata>;

         if (record) {
            return record.metadata.stat;
         }
      }

      throw new FileNotFoundError(path);
   }

   async exists(path: string): Promise<boolean> {
      return this.z_$metadata_store.has(get_file_key(path))
         || this.z_$metadata_store.has(get_dir_key(path));
   }

   z_$init_root(): void {
      const root_key = get_dir_key('/');

      if (!this.z_$metadata_store.has(root_key)) {
         const root: FolderMetadata = {
            type: MetadataType.Folder,
            entries: [],
            stat: create_stat(0),
            size: 0
         };

         this.z_$metadata_store.set(root_key, root);
      }
   }

   async z_$get_folder<T extends Metadata>(path: string): Promise<T> {
      const folder = this.z_$metadata_store.get(get_dir_key(path));

      if (
         !folder
         || folder.type !== MetadataType.Folder
      ) {
         throw new FileNotFoundError(path);
      }

      return folder as T;
   }

   async z_$generate_object_id(): Promise<number> {
      return this.z_$next_object_id++;
   }
}