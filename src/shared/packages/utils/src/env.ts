'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/utils/src/env.ts
 */

/**
 * attempts to retrieve a variable from either import.meta.env or process.env
 *
 * @param key - key used on the environment variables
 *
 * @returns the string value or undefined if not found
 */
function get(key: string): string | undefined {
   if (
      typeof import.meta !== 'undefined'
      && import.meta.env
   ) {
      const val = import.meta.env[key];

      if (val != null) {
         return val;
      }
   }

   if (typeof process !== 'undefined') {
      return process.env[key];
   }

   return;
};

/**
 * checks whether the `key` is `true` or `1` in the env
 *
 * @param key - key used for the environment variable check
 *
 * @returns - boolean
 */
function is_true(key: string): boolean {
   const v = get(key);

   return v === 'true'
      || v === '1';
};

/**
 * checks whether the `key` is explicitly `false` or `0` in the env
 *
 * @param key - key used for the environment variable check
 *
 * @returns - boolean
 */
function is_false(key: string): boolean {
   const v = get(key);

   return v === 'false'
      || v === '0';
}

const IS_DEBUG = is_true('DEBUG');
const IS_VERBOSE = is_true('VERBOSE');

const IS_PRODUCTION = (
   (get('NODE_ENV') === 'production')
   || is_true('IS_PRODUCTION')
);

const IS_DEBUG_TLSF_DEBUGGER_ENABLED = (
   is_true('TLSF_DEBUGGER')
   || is_true('IS_DEBUG_TLSF_DEBUGGER_ENABLED')
);

export const ENV = {
   /** indicates if the environment is running in/building for production mode */
   IS_PRODUCTION: IS_PRODUCTION,

   /** indicates if the environment is compiled with montenegro */
   IS_MONTENEGRO: is_true('IS_MONTENEGRO'),

   /** controls verbosity of logs during runtime execution */
   VERBOSE_RUNTIME: (
      IS_VERBOSE
      || is_true('VERBOSE_RUNTIME')
      || is_true('VERBOSE_RT')
   ),

   /** controls verbosity of logs during the build process */
   VERBOSE_BUILDTIME: (
      IS_VERBOSE
      || is_true('VERBOSE_BUILDTIME')
      || is_true('VERBOSE_BT')
   ),


   /** the target platform for the build */
   RUNTIME_PLATFORM_SUPPORT: (get('PLATFORM_SUPPORT') || get('RUNTIME_PLATFORM_SUPPORT')) ?? 'browser',
   /** the type of build artifact */
   RUNTIME_BUILD_TYPE: (get('BUILD_TYPE') || get('RUNTIME_BUILD_TYPE')) ?? 'client',


   /** controls whether full debug metadata (names, descriptions) is included in guerrero schemas at runtime (enabled if debugging or tlsf debugger is active) */
   RUNTIME_GUERRERO_DEBUG_SCHEMA: (
      IS_DEBUG
      || is_true('GUERRERO_DEBUG')
      || is_true('GUERRERO_DEBUG_SCHEMA')
      || is_true('RUNTIME_GUERRERO_DEBUG_SCHEMA')
      || IS_DEBUG_TLSF_DEBUGGER_ENABLED
   ),

   /** enables statistical tracking for the tlsf memory allocator (has overhead) */
   RUNTIME_GUERRERO_DEBUG_TLSF_STATS_ENABLED: (
      is_true('RUNTIME_GUERRERO_DEBUG_TLSF_STATS_ENABLED')
   ),

   /** enables thread-safe atomic locking for the tlsf memory allocator (has overhead) */
   RUNTIME_GUERRERO_ALLOCATOR_ATOMIC: (
      is_true('GUERRERO_ALLOCATOR_ATOMIC')
      || is_true('RUNTIME_GUERRERO_ALLOCATOR_ATOMIC')
   ),

   /** enables proxy wrappers on guerrero structs to catch unrewritten bracket access (severe performance penalty) */
   RUNTIME_GUERRERO_CHECK_UNREWRITTEN_ACCESS: (
      is_true('RUNTIME_GUERRERO_CHECK_UNREWRITTEN_ACCESS')
   ),

   /** allows the build to proceed even if guerrero schema validation fails (unsafe) */
   BUILDTIME_GUERRERO_IGNORE_TYPE_ERRORS: (
      is_true('BUILDTIME_GUERRERO_IGNORE_TYPE_ERRORS')
   ),

   /** enforces strict usage checks for guerrero methods at build time */
   BUILDTIME_GUERRERO_STRICT_VALIDATION: (
      is_true('BUILDTIME_GUERRERO_STRICT_VALIDATION')
   ),


   /** placeholder for future ecs editor integration features (not implemented) */
   RUNTIME_IS_ECS_EDITOR_ENABLED: (
      is_true('RUNTIME_IS_ECS_EDITOR_ENABLED')
   ),


   /** forces the build system to compile packages sequentially rather than in parallel (clean stdout) */
   BUILDTIME_SEQUENTIAL: is_true('BUILDTIME_SEQUENTIAL'),


   /** enables the binary schema generation and class transformation pipeline */
   BUILDTIME_IS_GUERRERO_ENABLED: (
      !is_false('BUILDTIME_IS_GUERRERO_ENABLED')
   ),

   /** enables the log filtering transformation pass to remove logs at compile time */
   BUILDTIME_IS_LOGGER_FILTER_ENABLED: (
      !is_false('BUILDTIME_IS_LOGGER_FILTER_ENABLED')
   ),

   /** enables the automatic injection of contextual logger namespaces during the build process */
   BUILDTIME_IS_LOGGER_NAMESPACE_ENABLED: (
      !is_false('BUILDTIME_IS_LOGGER_NAMESPACE_ENABLED')
   ),

   /** enables the type driven dependency injection static analysis and codegen pass */
   BUILDTIME_IS_TDDI_ENABLED: (
      !is_false('BUILDTIME_IS_TDDI_ENABLED')
   ),


   /** appends `sourceURL` to jit compiled code to enable better stack traces and debugging in supported runtimes */
   BUILDTIME_ADD_SOURCE_URL_TO_JIT: is_true('BUILDTIME_ADD_SOURCE_URL_TO_JIT'),


   /** enables various internal checks and logging */
   IS_DEBUG_ENABLED: (
      IS_DEBUG
      || is_true('IS_DEBUG_ENABLED')
   ),

   /** enables debugging tools for the tlsf allocator */
   IS_DEBUG_TLSF_DEBUGGER_ENABLED: IS_DEBUG_TLSF_DEBUGGER_ENABLED,

   /** enables runtime safety checks (like bounds checking, or validation) */
   IS_SAFETY_ENABLED: (
      is_true('IS_SAFETY_ENABLED')
   ),


   /** defines the rules for namespace based log suppression and build time stripping */
   LOGGER_FILTERS: (
      get('LOG_FILTERS')
      || get('LOGGER_FILTERS')
   ),

   /** defines per package variable overrides for ifdef directives */
   IFDEF_FILTERS: (
      get('IFDEF_FILTERS')
   ),


   /** for the logger, explicitly forces color output in stdout, even if the terminal doesn't support it, turn off for better file logging */
   FORCE_COLOR: is_true('FORCE_COLOR'),


   /** */
   TEST_MANUAL_RUN: is_true('TEST_MANUAL_RUN'),

   /** defers reporting of test failures until the end of the entire test run */
   TEST_DEFERRED_ERRORS: is_true('TEST_DEFERRED_ERRORS'),

   /** outputs test results in a machine readable json format for external reporters */
   TEST_JSON: is_true('TEST_JSON'),
} as const;