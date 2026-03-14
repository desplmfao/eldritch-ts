'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/builder/builder-core-ifdef/src/rules.ts
 */

import { PLUGIN_NAME } from '@self/constants';
import type { IfdefFilterRule } from '@self/types';

export function parse_single_ifdef_rule(
   rule_string: string
): IfdefFilterRule | null {
   const match = rule_string.match(/^([^:]+):([^=]+)=(.*)$/);

   if (!match) {
      console.warn(`[${PLUGIN_NAME}] invalid ifdef filter rule format: '${rule_string}'. expected 'pattern:key=value'`);

      return null;
   }

   const pattern_str = match[1]?.trim()!;
   const key = match[2]?.trim()!;
   const val_str = match[3]?.trim()!;

   let value: unknown = val_str;

   if (val_str === 'true') {
      value = true;
   } else if (val_str === 'false') {
      value = false;
   } else if (
      val_str !== ''
      && !Number.isNaN(Number(val_str))
   ) {
      value = Number(val_str);
   }

   let regex: RegExp;

   if (
      pattern_str.startsWith('/')
      && pattern_str.endsWith('/')
   ) {
      try {
         regex = new RegExp(pattern_str.slice(1, -1));
      } catch (e) {
         console.warn(`[${PLUGIN_NAME}] invalid regex pattern '${pattern_str}' in rule '${rule_string}'. treating as literal`);

         const escaped_pattern = pattern_str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

         regex = new RegExp(`^${escaped_pattern}$`);
      }
   } else {
      if (
         pattern_str === '*'
         || pattern_str === '.*'
      ) {
         regex = /.*/;
      } else {
         const escaped_pattern = pattern_str.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
         const glob_to_regex = escaped_pattern.replace(/\*/g, '.*');

         regex = new RegExp(`^${glob_to_regex}$`);
      }
   }

   return {
      pattern: regex,
      key,
      value,
      original_pattern: pattern_str
   };
}

/**
 * parses a filter string
 */
export function parse_ifdef_filter_rules(
   rules_string?: string
): IfdefFilterRule[] {
   const rules: IfdefFilterRule[] = [];

   if (
      rules_string
      && rules_string.trim() !== ''
   ) {
      const parts = rules_string.split(',');

      for (const part of parts) {
         const rule = parse_single_ifdef_rule(part.trim());

         if (rule) {
            rules.push(rule);
         }
      }
   }

   return rules;
}

/**
 * merges base variables with granular package overrides
 */
export function get_merged_variables(
   package_name: string | undefined,
   base_vars: Record<string, unknown>,
   rules: IfdefFilterRule[]
): Record<string, unknown> {
   const merged = {
      ...base_vars
   };

   if (!package_name) {
      return merged;
   }

   for (const rule of rules) {
      if (rule.pattern.test(package_name)) {
         merged[rule.key] = rule.value;
      }
   }

   return merged;
}

/**
 * resolves the value of a specific variable for a specific package name
 * 
 * iterates through rules to find a pattern match for the package; if none match, 
 * falls back to the value in base_vars
 */
export function resolve_variable_for_package(
   package_name: string,
   key: string,
   base_vars: Record<string, unknown>,
   rules: IfdefFilterRule[]
): unknown {
   let value = base_vars[key];

   for (const rule of rules) {
      if (
         rule.key === key
         && rule.pattern.test(package_name)
      ) {
         value = rule.value;
      }
   }

   return value;
}