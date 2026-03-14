'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/type-utils/src/montenegro/context.ts
 */

import type * as swc from '@swc/core/index';

import type { IBuildTimeRegistry } from '@self/builder/registry';
import type { ITypeResolver } from '@self/builder/resolver';

import type { IMontenegroEmitter } from '@self/montenegro/emitter';
import type { IMontenegroVisitor } from '@self/montenegro/visitor';
import type { IMontenegroMiddleware } from '@self/montenegro/middleware';
import type { IMontenegroOptimizer } from '@self/montenegro/optimizer';
import type { IDiagnosticManager } from '@self/montenegro/diagnostics';

import type { Scope, LocalSymbol } from '@self/montenegro/symbols';
import { Valtype } from '@self/montenegro/wasm';

import type { Diagnostic, SourceCode } from '@self/miette/protocol';

export enum WriteContext {
   /** */
   Default,
   /** */
   Constructor
}

export interface FunctionSignature {
   /** */
   name: string;
   /** */
   index: number;
   /** */
   type_index: number;
   /** */
   params: Valtype[];
   /** */
   return_type?: Valtype;

   /** */
   is_import: boolean;
   /** */
   force_inline?: boolean;
   /** if true, this is a template that cannot be emitted without specialization */
   is_template?: boolean;

   /** the raw type parameter declaration node */
   type_params?: swc.TsTypeParameterDeclaration;
   /** the raw function node for monomorphization */
   generic_ast?: swc.FunctionDeclaration | swc.ClassMethod | swc.PrivateMethod;
   /** mapping for current specialization: type token -> concrete type string */
   type_parameter_mapping?: Map<string, string>;
}

export interface ControlFrame {
   /** */
   kind: 'breakable' | 'continuable' | 'transparent';
   /** */
   is_loop_instruction: boolean;
}

export interface GlobalSymbol {
   /** */
   name: string;
   /** */
   wasm_type: Valtype;
   /** */
   index: number;
   /** */
   mutable: boolean;
}

export interface IMontenegroContext {
   readonly registry: IBuildTimeRegistry;
   readonly resolver: ITypeResolver;

   readonly emitter: IMontenegroEmitter;
   readonly optimizer: IMontenegroOptimizer;
   readonly middlewares: IMontenegroMiddleware[];

   file_path: string;
   source_code: string;
   ast_start_offset: number;

   file_source_contents: Map<string, string>;

   visitor?: IMontenegroVisitor;

   function_registry: Map<string, FunctionSignature>;
   global_registry: Map<string, GlobalSymbol>;
   diagnostics: IDiagnosticManager;
   protected_globals: Set<string>;

   class_templates: Map<string, swc.ClassDeclaration>;
   specialized_classes: Set<string>;

   type_stack: Valtype[];
   control_stack: ControlFrame[];
   virtual_stack: LocalSymbol[];

   pending_specializations: { node: swc.FunctionDeclaration; file_path: string; }[];
   pending_class_specializations: { node: swc.ClassDeclaration; file_path: string; name: string; }[];

   type_alias_map: Map<string, { original_name: string; file_path: string; }>;
   reverse_type_alias_map: Map<string, string>;
   signature_type_map: Map<string, number>;

   builtin_map: Map<string, string>;
   builtin_file_paths: Set<string>;

   init_function_name?: string;

   import_count: number;
   global_count: number;
   local_count: number;
   local_index_counter: number;
   is_discovery_pass: boolean;
   current_scope: Scope;

   active_class_context?: string;
   active_member_context?: string;
   write_context: WriteContext;

   reset_scope(): void;
   push_scope(): void;
   pop_scope(): void;

   spill_all(): void;
   spill_until(target?: LocalSymbol): void;

   resolve_wasm_type(ts_type: string, node: swc.Node): Valtype | undefined;
   ensure_class_specialization(class_name: string, type_args: string[]): string;

   raise(diagnostic: Diagnostic): void;

   push_control_frame(
      kind: ControlFrame['kind'],
      is_loop_instruction: boolean
   ): void;

   pop_control_frame(): void;
   resolve_break_depth(): number;
   resolve_continue_depth(): number;

   is_protected(name: string): boolean;

   get_signature_key(
      params: (Valtype | number)[],
      return_type?: Valtype | number
   ): string;

   register_signature(
      params: (Valtype | number)[],
      return_type?: Valtype | number
   ): number;

   register_import(
      name: string,
      params: (Valtype | number)[],
      return_type?: Valtype | number
   ): FunctionSignature;

   register_local(
      name: string,
      params: (Valtype | number)[],
      return_type?: Valtype | number
   ): FunctionSignature;

   finalize_indices(): void;

   resolve_local_symbol(name: string): LocalSymbol;
   resolve_global_symbol(name: string): GlobalSymbol | undefined;

   try_resolve_external_import(name: string): boolean;

   z_$save_temps_to_locals(count: number): number[];
   z_$split_type_args(args_str: string): string[];
   z_$get_active_named_source(): SourceCode;
   get_source_for_file(path: string): SourceCode | undefined;
}