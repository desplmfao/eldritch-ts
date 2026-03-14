'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/emitter/wasm/encoder.ts
 */

import type {
   FunctionBody,
   ImportDefinition,
   MemoryConfig,
   ExportDefinition,
   GlobalDefinition,
   WasmSignature,
   TableDefinition,
   DataSegment
} from '@eldritch-engine/type-utils/montenegro/emitter';

import {
   Opcodes,
   unpack_typed_ref,
   type WasmInstruction
} from '@eldritch-engine/type-utils/montenegro/wasm';

import { BinaryWriter } from '@self/emitter/wasm/binary_writer';
import { ModuleBuilder, SectionId } from '@self/emitter/wasm/module_builder';

export interface WasmModuleDefinition {
   functions: FunctionBody[];
   imports: ImportDefinition[];
   exports: ExportDefinition[];
   globals: GlobalDefinition[];
   types: WasmSignature[];
   tables?: TableDefinition[];
   data_segments: DataSegment[];
   declared_functions: number[];
   memory_config?: MemoryConfig;
   start_function_index?: number;
}

export class WasmEncoder {
   encode(module_def: WasmModuleDefinition): Uint8Array {
      const mb = new ModuleBuilder();

      mb.write_section(SectionId.Type, this.z_$encode_type_section(module_def));
      mb.write_section(SectionId.Import, this.z_$encode_import_section(module_def));
      mb.write_section(SectionId.Function, this.z_$encode_function_section(module_def));
      mb.write_section(SectionId.Table, this.z_$encode_table_section(module_def));
      mb.write_section(SectionId.Memory, this.z_$encode_memory_section(module_def));
      mb.write_section(SectionId.Global, this.z_$encode_global_section(module_def));
      mb.write_section(SectionId.Export, this.z_$encode_export_section(module_def));
      mb.write_section(SectionId.Start, this.z_$encode_start_section(module_def));
      mb.write_section(SectionId.Element, this.z_$encode_element_section(module_def));
      mb.write_section(SectionId.Code, this.z_$encode_code_section(module_def));
      mb.write_section(SectionId.Data, this.z_$encode_data_section(module_def));

      return mb.get_buffer();
   }

   z_$write_type(w: BinaryWriter, type: number): void {
      const unpacked = unpack_typed_ref(type);

      if (unpacked) {
         w.write_byte(unpacked.kind);
         w.write_sleb128(unpacked.index);
      } else {
         w.write_byte(type);
      }
   }

   z_$encode_type_section(def: WasmModuleDefinition): Uint8Array {
      return ModuleBuilder.create_vector(
         def.types.map((sig) => {
            const w = new BinaryWriter();

            w.write_byte(0x60); // func
            w.write_uleb128(sig.params.length);

            for (const p of sig.params) {
               this.z_$write_type(w, p);
            }

            w.write_uleb128(sig.return_type ? 1 : 0);

            if (sig.return_type) {
               this.z_$write_type(w, sig.return_type);
            }

            return w.buffer;
         })
      );
   }

   z_$encode_import_section(def: WasmModuleDefinition): Uint8Array {
      return ModuleBuilder.create_vector(
         def.imports.map((imp) => {
            const w = new BinaryWriter();

            const mod_bytes = new TextEncoder().encode(imp.module);
            const field_bytes = new TextEncoder().encode(imp.field);

            w.write_uleb128(mod_bytes.length);
            w.write_bytes(mod_bytes);
            w.write_uleb128(field_bytes.length);
            w.write_bytes(field_bytes);

            w.write_byte(0x00); // func import
            w.write_uleb128(imp.type_index);

            return w.buffer;
         })
      );
   }

   z_$encode_function_section(def: WasmModuleDefinition): Uint8Array {
      const w = new BinaryWriter();

      w.write_uleb128(def.functions.length);

      for (const f of def.functions) {
         w.write_uleb128(f.type_index);
      }

      return w.buffer;
   }

   z_$encode_table_section(def: WasmModuleDefinition): Uint8Array {
      if (
         !def.tables
         || def.tables.length === 0
      ) {
         return new Uint8Array(0);
      }

      return ModuleBuilder.create_vector(
         def.tables
            .map((t) => {
               const w = new BinaryWriter();

               this.z_$write_type(w, t.type);

               const has_max = t.max != null;

               w.write_byte(has_max ? 0x01 : 0x00);
               w.write_uleb128(t.min);

               if (has_max) {
                  w.write_uleb128(t.max!);
               }

               return w.buffer;
            })
      );
   }

   z_$encode_memory_section(def: WasmModuleDefinition): Uint8Array {
      if (!def.memory_config) {
         return new Uint8Array(0);
      }

      const w = new BinaryWriter();
      w.write_uleb128(1); // vector length

      let flags = 0;

      if (def.memory_config.max_pages != null) {
         flags |= 0x01;
      }

      if (def.memory_config.shared) {
         flags |= 0x03; // 0x01 | 0x02
      }

      w.write_byte(flags);
      w.write_uleb128(def.memory_config.min_pages);

      if (def.memory_config.max_pages != null) {
         w.write_uleb128(def.memory_config.max_pages);
      }

      return w.buffer;
   }

   z_$encode_global_section(def: WasmModuleDefinition): Uint8Array {
      if (def.globals.length === 0) {
         return new Uint8Array(0);
      }

      return ModuleBuilder.create_vector(
         def.globals.map((g) => {
            const w = new BinaryWriter();

            w.write_byte(g.type);
            w.write_byte(g.mutable ? 0x01 : 0x00);

            for (const inst of g.init_instructions) {
               this.z_$encode_instruction(w, inst);
            }

            return w.buffer;
         })
      );
   }

   z_$encode_export_section(def: WasmModuleDefinition): Uint8Array {
      const func_import_offset = def.imports.length;
      const exports_vector: Uint8Array[] = [];

      for (const exp of def.exports) {
         const w = new BinaryWriter();
         const name_bytes = new TextEncoder().encode(exp.name);

         w.write_uleb128(name_bytes.length);
         w.write_bytes(name_bytes);

         let kind_byte = 0x00;
         let index = exp.index;

         switch (exp.kind) {
            case 'func': {
               kind_byte = 0x00;

               index += func_import_offset;

               break;
            }

            case 'memory': {
               kind_byte = 0x02;

               break;
            }

            case 'table': {
               kind_byte = 0x01;

               break;
            }

            case 'global': {
               kind_byte = 0x03;

               break;
            }
         }

         w.write_byte(kind_byte);
         w.write_uleb128(index);

         exports_vector.push(w.buffer);
      }

      return ModuleBuilder.create_vector(exports_vector);
   }

   z_$encode_start_section(def: WasmModuleDefinition): Uint8Array {
      if (def.start_function_index == null) {
         return new Uint8Array(0);
      }

      const w = new BinaryWriter();
      const func_import_offset = def.imports.length;

      w.write_uleb128(def.start_function_index + func_import_offset);

      return w.buffer;
   }

   z_$encode_element_section(def: WasmModuleDefinition): Uint8Array {
      const has_table = def.tables
         && def.tables.length > 0;

      if (has_table) {
         const total_funcs = def.imports.length + def.functions.length;

         const w = new BinaryWriter();
         w.write_byte(0x00);
         w.write_byte(Opcodes.i32_const);
         w.write_sleb128(0);
         w.write_byte(Opcodes.end);
         w.write_uleb128(total_funcs);

         for (let i = 0; i < total_funcs; i++) {
            w.write_uleb128(i);
         }

         return ModuleBuilder.create_vector([w.buffer]);
      }

      if (def.declared_functions.length === 0) {
         return new Uint8Array(0);
      }

      const func_import_offset = def.imports.length;

      const w = new BinaryWriter();
      w.write_byte(0x03); // flag: declarative
      w.write_byte(0x00); // elemkind: func

      w.write_uleb128(def.declared_functions.length);

      for (const idx of def.declared_functions) {
         w.write_uleb128(idx + func_import_offset);
      }

      const segments = [w.buffer];

      return ModuleBuilder.create_vector(segments);
   }

   z_$encode_code_section(def: WasmModuleDefinition): Uint8Array {
      return ModuleBuilder.create_vector(
         def.functions.map((f) => {
            const bw = new BinaryWriter();

            bw.write_uleb128(f.locals.length);

            for (const group of f.locals) {
               bw.write_uleb128(group.count);
               this.z_$write_type(bw, group.type);
            }

            for (const inst of f.instructions) {
               this.z_$encode_instruction(bw, inst);
            }

            bw.write_byte(Opcodes.end);

            const fw = new BinaryWriter();
            fw.write_uleb128(bw.length);
            fw.write_bytes(bw.buffer);

            return fw.buffer;
         })
      );
   }

   z_$encode_data_section(def: WasmModuleDefinition): Uint8Array {
      if (def.data_segments.length === 0) {
         return new Uint8Array(0);
      }

      return ModuleBuilder.create_vector(
         def.data_segments.map((seg) => {
            const w = new BinaryWriter();

            if (seg.passive) {
               w.write_byte(0x01);
            } else {
               w.write_byte(0x00);
               w.write_byte(Opcodes.i32_const);
               w.write_sleb128(seg.offset ?? 0);
               w.write_byte(Opcodes.end);
            }

            w.write_uleb128(seg.data.length);
            w.write_bytes(seg.data);

            return w.buffer;
         })
      );
   }

   z_$encode_instruction(
      w: BinaryWriter,
      //
      inst: WasmInstruction
   ): void {
      const op = inst.opcode;

      if (op > 0xFF) {
         w.write_byte(op >> 8);
         w.write_uleb128(op & 0xFF);
      } else {
         w.write_byte(op);
      }

      this.z_$encode_immediates(w, inst);
   }

   z_$encode_immediates(
      w: BinaryWriter,
      //
      inst: WasmInstruction
   ): void {
      const op = inst.opcode;
      const imm = inst.immediates;

      switch (op) {
         case Opcodes.i32_const: {
            w.write_sleb128(imm[0] as number);
            break;
         }

         case Opcodes.i64_const: {
            const val = BigInt.asIntN(64, imm[0] as bigint);

            let v = val;
            let more = true;

            while (more) {
               let byte = Number(v & 0x7Fn);

               v >>= 7n;

               if (
                  (
                     v === 0n
                     && (byte & 0x40) === 0
                  )
                  || (
                     v === -1n
                     && (byte & 0x40) !== 0
                  )
               ) {
                  more = false;
               } else {
                  byte |= 0x80;
               }

               w.write_byte(byte);
            }

            break;
         }

         case Opcodes.f32_const: {
            w.write_f32(imm[0] as number);

            break;
         }

         case Opcodes.f64_const: {
            w.write_f64(imm[0] as number);

            break;
         }

         case Opcodes.v128_const: {
            const bytes = imm[0] as number[]; // or Uint8Array

            w.write_bytes(bytes);

            break;
         }

         case Opcodes.i8x16_shuffle: {
            const lanes = imm[0] as number[];

            for (const lane of lanes) {
               w.write_byte(lane);
            }

            break;
         }

         case Opcodes.br_table: {
            const targets = imm[0] as number[];
            const default_target = imm[1] as number;

            w.write_uleb128(targets.length);

            for (const t of targets) {
               w.write_uleb128(t);
            }

            w.write_uleb128(default_target);

            break;
         }

         case Opcodes.call_indirect: {
            w.write_uleb128(imm[0] as number); // type idx
            w.write_uleb128(imm[1] as number); // table idx

            break;
         }

         case Opcodes.memory_size:
         case Opcodes.memory_grow: {
            w.write_byte(imm[0] as number); // mem idx

            break;
         }

         case Opcodes.memory_init: {
            w.write_uleb128(imm[0] as number); // segment idx
            w.write_byte(imm[1] as number); // mem idx

            break;
         }

         case Opcodes.data_drop: {
            w.write_uleb128(imm[0] as number); // segment idx

            break;
         }

         case Opcodes.memory_copy: {
            w.write_byte(imm[0] as number); // dst
            w.write_byte(imm[1] as number); // src

            break;
         }

         case Opcodes.memory_fill: {
            w.write_byte(imm[0] as number); // mem idx
            break;
         }

         case Opcodes.table_init: {
            w.write_uleb128(imm[0] as number); // elem idx
            w.write_uleb128(imm[1] as number); // table idx

            break;
         }

         case Opcodes.elem_drop: {
            w.write_uleb128(imm[0] as number);

            break;
         }

         case Opcodes.table_copy: {
            w.write_uleb128(imm[0] as number); // dst
            w.write_uleb128(imm[1] as number); // src

            break;
         }

         case Opcodes.block:
         case Opcodes.loop:
         case Opcodes.if: {
            const type = imm[0] as number;

            w.write_byte(type);

            break;
         }

         case Opcodes.ref_func:
         case Opcodes.call_ref:
         case Opcodes.return_call_ref: {
            w.write_uleb128(imm[0] as number);

            break;
         }

         case Opcodes.i32_load:
         case Opcodes.i64_load:
         case Opcodes.f32_load:
         case Opcodes.f64_load:
         case Opcodes.i32_load8_s:
         case Opcodes.i32_load8_u:
         case Opcodes.i32_load16_s:
         case Opcodes.i32_load16_u:
         case Opcodes.i64_load8_s:
         case Opcodes.i64_load8_u:
         case Opcodes.i64_load16_s:
         case Opcodes.i64_load16_u:
         case Opcodes.i64_load32_s:
         case Opcodes.i64_load32_u:
         case Opcodes.i32_store:
         case Opcodes.i64_store:
         case Opcodes.f32_store:
         case Opcodes.f64_store:
         case Opcodes.i32_store8:
         case Opcodes.i32_store16:
         case Opcodes.i64_store8:
         case Opcodes.i64_store16:
         case Opcodes.i64_store32:
         case Opcodes.v128_load:
         case Opcodes.v128_store:
         case Opcodes.v128_load8_splat:
         case Opcodes.v128_load16_splat:
         case Opcodes.v128_load32_splat:
         case Opcodes.v128_load64_splat:
         case Opcodes.v128_load32_zero:
         case Opcodes.v128_load64_zero:
         case Opcodes.i32_atomic_load:
         case Opcodes.i64_atomic_load:
         case Opcodes.i32_atomic_load8_u:
         case Opcodes.i32_atomic_load16_u:
         case Opcodes.i64_atomic_load8_u:
         case Opcodes.i64_atomic_load16_u:
         case Opcodes.i64_atomic_load32_u:
         case Opcodes.i32_atomic_store:
         case Opcodes.i64_atomic_store:
         case Opcodes.i32_atomic_store8:
         case Opcodes.i32_atomic_store16:
         case Opcodes.i64_atomic_store8:
         case Opcodes.i64_atomic_store16:
         case Opcodes.i64_atomic_store32:
         case Opcodes.i32_atomic_rmw_add:
         case Opcodes.i64_atomic_rmw_add:
         case Opcodes.i32_atomic_rmw8_add_u:
         case Opcodes.i32_atomic_rmw16_add_u:
         case Opcodes.i64_atomic_rmw8_add_u:
         case Opcodes.i64_atomic_rmw16_add_u:
         case Opcodes.i64_atomic_rmw32_add_u:
         case Opcodes.i32_atomic_rmw_sub:
         case Opcodes.i64_atomic_rmw_sub:
         case Opcodes.i32_atomic_rmw8_sub_u:
         case Opcodes.i32_atomic_rmw16_sub_u:
         case Opcodes.i64_atomic_rmw8_sub_u:
         case Opcodes.i64_atomic_rmw16_sub_u:
         case Opcodes.i64_atomic_rmw32_sub_u:
         case Opcodes.i32_atomic_rmw_and:
         case Opcodes.i64_atomic_rmw_and:
         case Opcodes.i32_atomic_rmw8_and_u:
         case Opcodes.i32_atomic_rmw16_and_u:
         case Opcodes.i64_atomic_rmw8_and_u:
         case Opcodes.i64_atomic_rmw16_and_u:
         case Opcodes.i64_atomic_rmw32_and_u:
         case Opcodes.i32_atomic_rmw_or:
         case Opcodes.i64_atomic_rmw_or:
         case Opcodes.i32_atomic_rmw8_or_u:
         case Opcodes.i32_atomic_rmw16_or_u:
         case Opcodes.i64_atomic_rmw8_or_u:
         case Opcodes.i64_atomic_rmw16_or_u:
         case Opcodes.i64_atomic_rmw32_or_u:
         case Opcodes.i32_atomic_rmw_xor:
         case Opcodes.i64_atomic_rmw_xor:
         case Opcodes.i32_atomic_rmw8_xor_u:
         case Opcodes.i32_atomic_rmw16_xor_u:
         case Opcodes.i64_atomic_rmw8_xor_u:
         case Opcodes.i64_atomic_rmw16_xor_u:
         case Opcodes.i64_atomic_rmw32_xor_u:
         case Opcodes.i32_atomic_rmw_xchg:
         case Opcodes.i64_atomic_rmw_xchg:
         case Opcodes.i32_atomic_rmw8_xchg_u:
         case Opcodes.i32_atomic_rmw16_xchg_u:
         case Opcodes.i64_atomic_rmw8_xchg_u:
         case Opcodes.i64_atomic_rmw16_xchg_u:
         case Opcodes.i64_atomic_rmw32_xchg_u:
         case Opcodes.i32_atomic_rmw_cmpxchg:
         case Opcodes.i64_atomic_rmw_cmpxchg:
         case Opcodes.i32_atomic_rmw8_cmpxchg_u:
         case Opcodes.i32_atomic_rmw16_cmpxchg_u:
         case Opcodes.i64_atomic_rmw8_cmpxchg_u:
         case Opcodes.i64_atomic_rmw16_cmpxchg_u:
         case Opcodes.i64_atomic_rmw32_cmpxchg_u:
         case Opcodes.memory_atomic_notify:
         case Opcodes.memory_atomic_wait32:
         case Opcodes.memory_atomic_wait64:
         case Opcodes.v128_load8_lane: // memarg + lane
         case Opcodes.v128_load16_lane:
         case Opcodes.v128_load32_lane:
         case Opcodes.v128_load64_lane:
         case Opcodes.v128_store8_lane:
         case Opcodes.v128_store16_lane:
         case Opcodes.v128_store32_lane:
         case Opcodes.v128_store64_lane:
         case Opcodes.v128_load_8x8_s:
         case Opcodes.v128_load_8x8_u:
         case Opcodes.v128_load_16x4_s:
         case Opcodes.v128_load_16x4_u:
         case Opcodes.v128_load_32x2_s:
         case Opcodes.v128_load_32x2_u: {
            w.write_uleb128(imm[0] as number); // align
            w.write_uleb128(imm[1] as number); // offset

            if (imm.length > 2) {
               w.write_byte(imm[2] as number); // lane index
            }

            break;
         }

         case Opcodes.i8x16_extract_lane_s:
         case Opcodes.i8x16_extract_lane_u:
         case Opcodes.i8x16_replace_lane:
         case Opcodes.i16x8_extract_lane_s:
         case Opcodes.i16x8_extract_lane_u:
         case Opcodes.i16x8_replace_lane:
         case Opcodes.i32x4_extract_lane:
         case Opcodes.i32x4_replace_lane:
         case Opcodes.i64x2_extract_lane:
         case Opcodes.i64x2_replace_lane:
         case Opcodes.f32x4_extract_lane:
         case Opcodes.f32x4_replace_lane:
         case Opcodes.f64x2_extract_lane:
         case Opcodes.f64x2_replace_lane: {
            w.write_byte(imm[0] as number);

            break;
         }

         default: {
            if (imm.length > 0) {
               for (const i of imm) {
                  if (typeof i === 'number') {
                     w.write_uleb128(i);
                  }
               }
            }
         }
      }
   }
}