'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/type-utils/src/montenegro/emitter.ts
 */

import {
   Opcodes,
   Valtype,
   type WasmInstruction,
   type InstructionImmediates,
   type WasmInstructionMetadata
} from '@self/montenegro/wasm';

export interface MemoryConfig {
   /** */
   min_pages: number;
   /** */
   max_pages?: number;
   /** */
   shared: boolean;
}

export interface TableDefinition {
   /** */
   type: Valtype;
   /** */
   min: number;
   /** */
   max?: number;
}

export interface LocalGroup {
   /** */
   count: number;
   /** */
   type: Valtype;
}

export interface FunctionBody {
   /** */
   name: string;
   /** */
   params: Valtype[];
   /** */
   return_type?: Valtype;
   /** index in the wasm type section */
   type_index: number;
   /** */
   locals: LocalGroup[];
   /** */
   instructions: WasmInstruction[];
   /** */
   force_inline: boolean;
   /** indicates if the function is 'cold' and should be placed at the end of the module */
   is_cold: boolean;
}

export interface ImportDefinition {
   /** */
   module: string;
   /** */
   field: string;
   /** index in the wasm type section */
   type_index: number;
   /** */
   params: Valtype[];
   /** */
   return_type?: Valtype;
}

export interface ExportDefinition {
   /** */
   name: string;
   /** */
   kind: 'func' | 'memory' | 'table' | 'global';
   /** */
   index: number;
}

export interface GlobalDefinition {
   /** */
   type: Valtype;
   /** */
   mutable: boolean;
   /** */
   init_instructions: WasmInstruction[];
}

export interface WasmSignature {
   /** */
   params: Valtype[];
   /** */
   return_type?: Valtype;
}

/** 
 * represents a data segment for initializing linear memory
 */
export interface DataSegment {
   /** memory offset where data starts (only for active segments) */
   offset?: number;
   /** the raw bytes to store */
   data: Uint8Array;
   /** if true, segment is passive and loaded via memory.init */
   passive: boolean;
}

export interface IMontenegroEmitter {
   functions: FunctionBody[];
   imports: ImportDefinition[];
   exports: ExportDefinition[];
   globals: GlobalDefinition[];
   tables: TableDefinition[];
   data_segments: DataSegment[];
   signatures: WasmSignature[];
   signature_map: Map<string, number>;

   declared_functions: Set<number>;
   start_function_index?: number;

   current_function?: FunctionBody;

   memory_config?: MemoryConfig;
   is_memory64: boolean;

   /** initializes a new function context */
   start_function(
      name: string,
      type_index: number,
      params: Valtype[],
      return_type?: Valtype,
      force_inline?: boolean,
      is_cold?: boolean
   ): void;

   add_import(
      module: string,
      field: string,
      type_index: number,
      params: Valtype[],
      return_type?: Valtype
   ): void;

   /** adds a unique signature to the type section and returns its index */
   register_signature(
      params: Valtype[],
      return_type?: Valtype
   ): number;

   /**
    * adds an explicit export to the module
    */
   add_export(
      name: string,
      kind: ExportDefinition['kind'],
      index: number
   ): void;

   add_local(
      type: Valtype
   ): void;

   add_global(
      type: Valtype,
      mutable: boolean,
      init_value: number | bigint | boolean
   ): void;

   /**
    * sets the start function index
    */
   set_start_function(index: number): void;

   /**
    * adds a data segment to the module
    */
   add_data_segment(offset: number, data: Uint8Array, passive?: boolean): void;

   /**
    * defines the linear memory for the module
    * 
    * @param min_pages initial number of 64kb pages
    * @param max_pages maximum number of 64kb pages (optional, unless shared is true)
    * @param shared if true, memory is created as 'shared' (requires max_pages)
    */
   define_memory(
      min_pages: number,
      max_pages?: number,
      shared?: boolean
   ): void;

   /**
    * defines a table for the module
    * 
    * @param min minimum size
    * @param max maximum size
    * @param type element type (usually funcref)
    */
   define_table(
      min: number,
      max?: number,
      type?: Valtype
   ): void;

   /** emits a raw opcode with its required immediates */
   emit_op<T extends Opcodes>(
      opcode: T,
      ...immediates: InstructionImmediates[T]
   ): void;

   /** 
    * emits a raw opcode with its required immediates and type-safe metadata.
    */
   emit_op_ext<T extends Opcodes>(
      opcode: T,
      immediates: InstructionImmediates[T],
      metadata: WasmInstructionMetadata
   ): void;

   /** resets the emitter state */
   reset(): void;

   /** encodes the current functions into wasm bytecode */
   get_bytecode(): Uint8Array;

   emit_add(type: Valtype): void;
   emit_sub(type: Valtype): void;
   emit_mul(type: Valtype): void;
   emit_div(type: Valtype, signed?: boolean): void;
   emit_rem(type: Valtype, signed?: boolean): void;

   emit_and(type: Valtype): void;
   emit_or(type: Valtype): void;
   emit_xor(type: Valtype): void;
   emit_shl(type: Valtype): void;
   emit_shr_s(type: Valtype): void;
   emit_shr_u(type: Valtype): void;

   emit_vec_add(lane_type: Valtype): void;
   emit_vec_sub(lane_type: Valtype): void;
   emit_vec_mul(lane_type: Valtype): void;
   emit_vec_div(lane_type: Valtype): void;

   emit_atomic_load(type: Valtype, align: number, offset: number): void;
   emit_atomic_store(type: Valtype, align: number, offset: number): void;
   emit_atomic_rmw_add(type: Valtype, align: number, offset: number): void;
   emit_atomic_rmw_sub(type: Valtype, align: number, offset: number): void;
   emit_atomic_rmw_xchg(type: Valtype, align: number, offset: number): void;
   emit_atomic_rmw_cmpxchg(type: Valtype, align: number, offset: number): void;

   emit_eq(type: Valtype): void;
   emit_ne(type: Valtype): void;
   emit_lt(type: Valtype, signed?: boolean): void;
   emit_gt(type: Valtype, signed?: boolean): void;
   emit_le(type: Valtype, signed?: boolean): void;
   emit_ge(type: Valtype, signed?: boolean): void;

   emit_const(value: number | bigint | boolean, type: Valtype): void;
   emit_load(type: Valtype, align: number, offset: number): void;
   emit_load_n(type: Valtype, size_bytes: number, align: number, offset: number, signed?: boolean): void;
   emit_store(type: Valtype, align: number, offset: number): void;
   emit_store_n(type: Valtype, size_bytes: number, align: number, offset: number): void;

   emit_ref_func(func_index: number): void;
}