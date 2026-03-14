'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/utils/src/std/cli.ts
 */

/** represents the result of a parsed argument array */
export interface ParsedArgs {
   /** map of flag names to their values (boolean for presence, string for data) */
   flags: Map<string, string | boolean | (string | boolean)[]>;
   /** ordered list of arguments that were not associated with any flags */
   positionals: string[];
   /** the original raw array passed to the parser */
   raw: string[];
}

/** options for the argument parser */
export interface ArgParserOptions {
   /** if true, multiple short flags can be combined (e.g., -abc) */
   allow_short_grouping?: boolean;
   /** if true, flags repeated multiple times are collected into an array */
   collect_multiples?: boolean;
   /** if true, values starting with --no- are treated as false booleans */
   handle_negation?: boolean;
}

export class ArgParser {
   z_$options: ArgParserOptions;

   constructor(options: ArgParserOptions = {}) {
      this.z_$options = {
         allow_short_grouping: true,
         collect_multiples: true,
         handle_negation: true,
         ...options
      };
   }

   parse(argv: string[]): ParsedArgs {
      const flags = new Map<string, string | boolean | (string | boolean)[]>();
      const positionals: string[] = [];
      const len = argv.length;

      for (let i = 0; i < len; i++) {
         const arg = argv[i]!;

         if (arg.startsWith('--')) {
            const content = arg.slice(2);

            if (content.length === 0) {
               positionals.push(arg);

               continue;
            }

            if (content.includes('=')) {
               const [key, ...val_parts] = content.split('=');
               const val = val_parts.join('=');

               this.z_$set_flag(flags, key!, val);
            } else {
               let key = content;
               let value: string | boolean = true;

               if (
                  this.z_$options.handle_negation
                  && key.startsWith('no-')
               ) {
                  key = key.slice(3);
                  value = false;
               } else {
                  const next = argv[i + 1];

                  if (
                     next != null
                     && !next.startsWith('-')
                  ) {
                     value = next;

                     i++;
                  }
               }

               this.z_$set_flag(flags, key, value);
            }

            continue;
         }

         if (
            arg.startsWith('-')
            && arg.length > 1
         ) {
            const content = arg.slice(1);

            if (
               this.z_$options.allow_short_grouping
               && content.length > 1
            ) {
               for (const char of content) {
                  this.z_$set_flag(flags, char, true);
               }
            } else {
               const key = content;
               const next = argv[i + 1];

               if (
                  next != null
                  && !next.startsWith('-')
               ) {
                  this.z_$set_flag(flags, key, next);

                  i++;
               } else {
                  this.z_$set_flag(flags, key, true);
               }
            }

            continue;
         }

         positionals.push(arg);
      }

      return {
         flags,
         positionals,
         raw: argv
      };
   }

   z_$set_flag(
      map: Map<string, string | boolean | (string | boolean)[]>,
      key: string,
      value: string | boolean
   ): void {
      if (!this.z_$options.collect_multiples) {
         map.set(key, value);

         return;
      }

      const existing = map.get(key);

      if (existing == null) {
         map.set(key, value);
      } else if (Array.isArray(existing)) {
         existing.push(value);
      } else {
         map.set(key, [existing, value]);
      }
   }
}

export class ArgAccessor {
   parsed: ParsedArgs;

   constructor(parsed: ParsedArgs) {
      this.parsed = parsed;
   }

   get result(): ParsedArgs {
      return this.parsed;
   }

   get_string(key: string): string | undefined {
      const val = this.parsed.flags.get(key);

      if (typeof val === 'string') {
         return val;
      }

      if (Array.isArray(val)) {
         const last = val[val.length - 1];

         return typeof last === 'string'
            ? last
            : undefined;
      }

      return;
   }

   get_bool(key: string): boolean {
      const val = this.parsed.flags.get(key);

      if (typeof val === 'boolean') {
         return val;
      }

      if (val == null) {
         return false;
      }

      return true;
   }

   get_list(key: string): string[] {
      const val = this.parsed.flags.get(key);

      if (val == null) {
         return [];
      }

      if (Array.isArray(val)) {
         return val.filter(v => typeof v === 'string') as string[];
      }

      return typeof val === 'string'
         ? [val]
         : [];
   }

   get_positional(index: number): string | undefined {
      return this.parsed.positionals[index];
   }
}

export function get_runtime_args(options?: ArgParserOptions): ArgAccessor {
   let raw_argv: string[] = [];

   // TODO: adapters?
   if (
      typeof globalThis !== 'undefined'
      && 'process' in globalThis
   ) {
      raw_argv = process.argv.slice(2);
   } else {
      console.warn('get_runtime_args called in a process environment. returning empty arguments');
   }

   return new ArgAccessor(new ArgParser(options).parse(raw_argv));
}