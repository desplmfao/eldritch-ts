'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/scripts/diff.ts
 */

/**
 * the script expects a markdown based diff format.
 * 
 * structure rules:
 * 1. fenced code blocks must start with ```typescript or ```ts.
 * 2. file paths are defined by comments (e.g., // path/to/file.ts).
 * 3. a path comment is "sticky"; it applies to all subsequent snippets until a new path comment appears or the block ends.
 * 4. multiple snippets can exist within a single code block.
 * 5. each snippet must follow the delimiter sequence:
 *    - `<<<<` (start original)
 *    - `====` (start replacement)
 *    - `>>>>` (end snippet)
 * 6. text between `>>>>` and the next `<<<<` is ignored (useful for internal comments).
 * 
 * @example
 * # multi snippet example
 * 
 * ```ts
 * // src/engine/core.ts
 * <<<<
 * const version = '1.0';
 * ====
 * const version = '1.1';
 * >>>>
 * 
 * // we can also update other files in the same block
 * // src/engine/config.ts
 * <<<<
 * export const debug = false;
 * ====
 * export const debug = true;
 * >>>>
 * 
 * <<<<
 * export const port = 3000;
 * ====
 * export const port = 8080;
 * >>>>
 * ```
 */

import { default as fs } from 'node:fs/promises';
import { default as path } from 'node:path';
import { default as readline } from 'node:readline/promises';

import { Logger } from '../src/shared/packages/logger/logger-core/src/logger';

import { get_runtime_args } from '@eldritch-engine/utils/std/cli';
import { apply_code_transformations_fast, type CodeTransformation } from '@eldritch-engine/utils/std/string';

const logger = new Logger({ log_level: 1, have_time: false, use_prefix: false }).get_namespaced_logger('');

enum PatchStatus {
   Ready,
   Ambiguous,
   NotFound,
   FileMissing,
   Forbidden
}

enum BlockParseState {
   Header,
   Original,
   Replacement
}

interface DiffSnippet {
   id: number;
   target_file: string;
   original_code: string;
   new_code: string;
   raw_block: string;
}

interface ResolvedPatch {
   snippet: DiffSnippet;
   status: PatchStatus;
   matches: number[];
}

function is_forbidden_path(target_path: string): boolean {
   const forbidden_segments = ['.git', '__generated__', 'vendor'];

   const normalized = path.normalize(target_path);
   const segments = normalized.split(path.sep);

   return segments.some(segment => forbidden_segments.includes(segment));
}

function parse_diff_content(content: string): DiffSnippet[] {
   const snippets: DiffSnippet[] = [];
   const lines = content.split(/\r?\n/);

   let inside_ts_block = false;
   let current_file: string | null = null;
   let snippet_counter = 1;

   let state: BlockParseState = BlockParseState.Header;
   let original_buffer: string[] = [];
   let replacement_buffer: string[] = [];
   let snippet_buffer: string[] = [];

   const file_path_regex = /^\/\/\s*(src\/.*\.ts)$/;

   for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();

      if (
         trimmed.startsWith('```typescript')
         || trimmed.startsWith('```ts')
      ) {
         inside_ts_block = true;

         continue;
      }

      if (
         trimmed.startsWith('```')
         && inside_ts_block
      ) {
         state = BlockParseState.Header;
         inside_ts_block = false;
         current_file = null;

         continue;
      }

      if (!inside_ts_block) {
         continue;
      }

      const file_match = trimmed.match(file_path_regex);

      if (file_match) {
         current_file = file_match[1].trim();

         continue;
      }

      if (trimmed === '<<<<') {
         state = BlockParseState.Original;
         original_buffer = [];
         snippet_buffer = [line];

         continue;
      }

      if (trimmed === '====') {
         state = BlockParseState.Replacement;
         replacement_buffer = [];
         snippet_buffer.push(line);

         continue;
      }

      if (trimmed === '>>>>') {
         snippet_buffer.push(line);

         if (current_file) {
            snippets.push({
               id: snippet_counter++,
               target_file: current_file,
               original_code: original_buffer.join('\n'),
               new_code: replacement_buffer.join('\n'),
               raw_block: snippet_buffer.join('\n')
            });
         }

         state = BlockParseState.Header;

         continue;
      }

      switch (state) {
         case BlockParseState.Original: {
            original_buffer.push(line);
            snippet_buffer.push(line);

            break;
         }

         case BlockParseState.Replacement: {
            replacement_buffer.push(line);
            snippet_buffer.push(line);

            break;
         }
      }
   }

   return snippets;
}

async function resolve_patches(snippets: DiffSnippet[]): Promise<ResolvedPatch[]> {
   const results: ResolvedPatch[] = [];

   for (const snippet of snippets) {
      const file_path = path.resolve(process.cwd(), snippet.target_file);

      if (is_forbidden_path(snippet.target_file)) {
         results.push({
            status: PatchStatus.Forbidden,
            snippet,
            matches: []
         });

         continue;
      }

      try {
         await fs.access(file_path);
      } catch {
         results.push({
            status: PatchStatus.FileMissing,
            snippet,
            matches: []
         });

         continue;
      }

      const file_content = await fs.readFile(file_path, 'utf-8');

      const matches: number[] = [];
      let pos = 0;

      if (snippet.original_code.length === 0) {
         results.push({
            status: PatchStatus.NotFound,
            snippet,
            matches: []
         });

         continue;
      }

      while (true) {
         const idx = file_content.indexOf(snippet.original_code, pos);

         if (idx === -1) {
            break;
         }

         matches.push(idx);

         pos = idx + snippet.original_code.length;
      }

      let status: PatchStatus = PatchStatus.NotFound;

      if (matches.length === 1) {
         status = PatchStatus.Ready;
      } else if (matches.length > 1) {
         status = PatchStatus.Ambiguous;
      }

      results.push({
         status,
         snippet,
         matches
      });
   }

   return results;
}

function render_preview(original: string, replacement: string) {
   const og_lines = original.split('\n');
   const new_lines = replacement.split('\n');

   logger.info('   %red%<<<<%r%');
   og_lines.forEach(l => logger.info(`   %red%${l}%r%`));
   logger.info('   %green%====%r%');
   new_lines.forEach(l => logger.info(`   %green%${l}%r%`));
   logger.info('   %green%>>>>%r%');
   logger.info('');
}

function clear_screen() {
   // \x1B[2J (clear screen) \x1B[3J (clear scrollback) \x1B[H (move cursor home)
   process.stdout.write('\x1B[2J\x1B[3J\x1B[H');
}

async function main() {
   const args = get_runtime_args();
   const diff_file_path = args.get_positional(0);

   if (!diff_file_path) {
      logger.error('usage: bun run scripts/diff.ts <diff_file>');

      process.exit(1);
   }

   let diff_content = '';

   try {
      diff_content = await fs.readFile(diff_file_path, 'utf-8');
   } catch (e) {
      logger.error(`could not read file '${diff_file_path}': ${(e as Error).message}`);

      process.exit(1);
   }

   const snippets = parse_diff_content(diff_content);
   const patches = await resolve_patches(snippets);

   const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
   });

   const expanded_ids = new Set<number>();
   let loop_running = true;
   let patches_to_apply: ResolvedPatch[] = [];

   const ready_count = patches.filter((p) => p.status === PatchStatus.Ready).length;
   const ambiguous_count = patches.filter((p) => p.status === PatchStatus.Ambiguous).length;
   const error_count = patches.filter((p) => p.status !== PatchStatus.Ready && p.status !== PatchStatus.Ambiguous).length;

   while (loop_running) {
      clear_screen();

      logger.info(`%bold%DIFF PATCHER%r% | loaded: %bold%${diff_file_path}%r%`);
      logger.info(`Found: %green%${ready_count} Ready%r%, %yellow%${ambiguous_count} Ambiguous%r%, %red%${error_count} Errors%r%\n`);
      logger.info('--------------------------------------------------');

      for (const p of patches) {
         let icon = '';
         let color = '';
         let info = '';

         switch (p.status) {
            case PatchStatus.Ready: {
               icon = '[READY]';
               color = '%green%';
               info = `(index ${p.matches[0]})`;

               break;
            }

            case PatchStatus.Ambiguous: {
               icon = '[AMBIGUOUS]';
               color = '%yellow%';
               info = `(%bold%${p.matches.length}%r% matches - will replace all)`;

               break;
            }

            case PatchStatus.NotFound: {
               icon = '[NOT FOUND]';
               color = '%red%';

               break;
            }

            case PatchStatus.FileMissing: {
               icon = '[MISSING]';
               color = '%magenta%';

               break;
            }

            case PatchStatus.Forbidden: {
               icon = '[FORBIDDEN]';
               color = '%red%%bold%';

               break;
            }
         }

         const is_expanded = expanded_ids.has(p.snippet.id);
         const expand_indicator = is_expanded ? '[-]' : '[+]';

         logger.info(`${color}${icon}%r% #${p.snippet.id} ${expand_indicator} %bold%${p.snippet.target_file}%r% ${info}`);

         if (is_expanded) {
            if (p.status === PatchStatus.NotFound) {
               logger.info(`   search text: "${p.snippet.original_code.replace(/\n/g, '\\n').substring(0, 60)}..."`);
            } else {
               render_preview(p.snippet.original_code, p.snippet.new_code);
            }
         }
      }

      logger.info('--------------------------------------------------');

      const answer = await rl.question(
         '\ncommands: (t)oggle <id>, (e)xpand all, (c)ollapse, (y)apply ready, (all)apply ambiguous, (q)uit\n> '
      );

      const input = answer.trim().toLowerCase();
      const parts = input.split(' ');
      const cmd = parts[0];

      switch (cmd) {
         case 'q':
         case 'quit':
         case 'exit': {
            loop_running = false;
            process.exit(0);
         }

         case 'e':
         case 'expand': {
            patches.forEach(p => expanded_ids.add(p.snippet.id));

            break;
         }

         case 'c':
         case 'collapse': {
            expanded_ids.clear();

            break;
         }

         case 't':
         case 'toggle': {
            const id = parseInt(parts[1]);

            if (!Number.isNaN(id)) {
               if (expanded_ids.has(id)) {
                  expanded_ids.delete(id);
               } else {
                  expanded_ids.add(id);
               }
            }

            break;
         }

         case 'y':
         case 'apply': {
            if (
               ready_count === 0
               && ambiguous_count === 0
            ) {
               break;
            }

            patches_to_apply = patches.filter((p) => p.status === PatchStatus.Ready);
            loop_running = false;

            break;
         }

         case 'all':
         case 'force': {
            if (
               ready_count === 0
               && ambiguous_count === 0
            ) {
               break;
            }

            patches_to_apply = patches.filter((p) => p.status === PatchStatus.Ready || p.status === PatchStatus.Ambiguous);
            loop_running = false;

            break;
         }

         default: {
            const id = parseInt(cmd);

            if (!Number.isNaN(id)) {
               if (expanded_ids.has(id)) {
                  expanded_ids.delete(id);
               } else {
                  expanded_ids.add(id);
               }
            }

            break;
         }
      }
   }

   rl.close();

   if (patches_to_apply.length === 0) {
      logger.info('no patches selected for application');

      return;
   }

   const transformations_by_file = new Map<string, CodeTransformation[]>();

   for (const p of patches_to_apply) {
      for (const start_idx of p.matches) {
         if (!transformations_by_file.has(p.snippet.target_file)) {
            transformations_by_file.set(p.snippet.target_file, []);
         }

         const end_idx = start_idx + p.snippet.original_code.length;

         transformations_by_file
            .get(p.snippet.target_file)!
            .push({
               start: start_idx,
               end: end_idx,
               text: p.snippet.new_code
            });
      }
   }

   logger.info('\napplying changes...');

   for (const [file_rel, ops] of transformations_by_file) {
      const file_path = path.resolve(process.cwd(), file_rel);

      if (is_forbidden_path(file_rel)) {
         logger.error(`diff attempted to write to forbidden path '${file_rel}'`);

         continue;
      }

      const original_content = await fs.readFile(file_path, 'utf-8');

      ops.sort((a, b) => b.start - a.start);

      let has_collision = false;

      for (let i = 0; i < ops.length - 1; i++) {
         if (ops[i].start < ops[i + 1].end) {
            logger.error(`collision detected in '${file_rel}'! overlapping patches. skipping file`);

            has_collision = true;

            break;
         }
      }

      if (has_collision) {
         continue;
      }

      const new_content = apply_code_transformations_fast(original_content, ops);

      await fs.writeFile(file_path, new_content);

      logger.success(`${file_rel} (%bold%${ops.length}%r% modifications)`);
   }

   logger.info('\n%green%done%r%');
}

main();