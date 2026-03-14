'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/type-utils/src/montenegro/plugin.ts
 */

import type * as swc from '@swc/core/index';
import type { Valtype, WasmInstruction } from '@self/montenegro/wasm';

export interface OnLoadOptions {
   filter: RegExp;
   namespace?: string;
}

export interface OnLoadArgs {
   path: string;
   namespace: string;
   suffix: string;
   pluginData: unknown;
   with: Record<string, string>;
}

export interface OnLoadResult {
   contents?: string | Uint8Array;
   loader?: string;
   resolveDir?: string;
   errors?: unknown[];
   warnings?: unknown[];
   watchFiles?: string[];
   pluginData?: unknown;
}

export interface OnResolveOptions {
   filter: RegExp;
   namespace?: string;
}

export interface OnResolveArgs {
   path: string;
   importer: string;
   namespace: string;
   resolveDir: string;
   kind: string;
   pluginData: unknown;
}

export interface OnResolveResult {
   path?: string;
   external?: boolean;
   namespace?: string;
   suffix?: string;
   pluginData?: unknown;
   errors?: unknown[];
   warnings?: unknown[];
   watchFiles?: string[];
   watchDirs?: string[];
}

export interface OnTransformOptions {
   filter: RegExp;
   namespace?: string;
}

export interface OnTransformArgs {
   path: string;
   code: string;
}

export interface TransformResult {
   code: string;
   map?: unknown;
}

/**
 * a context that mimics esbuild's PluginBuild to support existing plugins, while adding specific hooks for the compilation pipeline
 */
export interface MontenegroPluginContext {
   initialOptions: unknown;

   /**
    * registers an esbuild-compatible load hook.
    * 
    * this is the primary way to support `unplugin` and other esbuild plugins that perform source transformation
    */
   onLoad(
      options: OnLoadOptions,
      callback: (args: OnLoadArgs) => Promise<OnLoadResult | null | undefined> | OnLoadResult | null | undefined
   ): void;

   /**
    * registers an esbuild-compatible resolve hook
    * 
    * included for compatibility, though single file compilation typically resolves imports via the BuildTimeRegistry
    */
   onResolve(
      options: OnResolveOptions,
      callback: (args: OnResolveArgs) => Promise<OnResolveResult | null | undefined> | OnResolveResult | null | undefined
   ): void;

   /**
    * registers a transformation hook that can modify the source code
    * 
    * transforms are executed in a pipeline: the output of one transform is passed as the input to the next
    */
   onTransform(
      options: OnTransformOptions,
      callback: (args: OnTransformArgs) => Promise<TransformResult | string | null | undefined> | TransformResult | string | null | undefined
   ): void;

   on_visit_module(callback: (module: swc.Module) => void): void;
   on_emit_instruction(callback: (instr: WasmInstruction) => void): void;
   on_emit_function_start(callback: (name: string, params: Valtype[], ret?: Valtype) => void): void;
   on_emit_function_end(callback: (name: string) => void): void;
}

export interface MontenegroPlugin {
   name: string;
   setup: (build: MontenegroPluginContext) => void | Promise<void>;
}