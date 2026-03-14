'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/type-utils/src/montenegro/wasm.ts
 */

// some of these aren't correct, i didn't bother to actually check every single thing against docs

/**
 * represents webassembly value types
 *
 * these bytes represent types in the binary format for locals, globals, and stack values
 *
 * @see {@link https://webassembly.github.io/spec/core/binary/types.html#value-types|Wasm Binary Value Types}
 */
export enum Valtype {
   /** 32-bit integer */
   i32 = 0x7f,
   /** 64-bit integer */
   i64 = 0x7e,
   /** 32-bit floating point */
   f32 = 0x7d,
   /** 64-bit floating point */
   f64 = 0x7c,
   /** 128-bit vector (simd) */
   v128 = 0x7b,

   // -------------------------------------------------------------------------

   /** reference to an exception (wasm 3.0 / eh proposal) */
   exnref = 0x69,
   /** reference to a gc array (wasm 3.0 / gc proposal) */
   arrayref = 0x6a,
   /** reference to a gc struct (wasm 3.0 / gc proposal) */
   structref = 0x6b,
   /** reference to an unboxed 31-bit integer (wasm 3.0 / gc proposal) */
   i31ref = 0x6c,
   /** reference to any object that can be compared for equality (wasm 3.0 / gc proposal) */
   eqref = 0x6d,
   /** reference to any internal wasm object (wasm 3.0 / gc proposal) */
   anyref = 0x6e,
   /** reference to a host-side object (reference types proposal) */
   externref = 0x6f,
   /** reference to a function (reference types proposal) */
   funcref = 0x70,

   // -------------------------------------------------------------------------

   /** the null reference, subtype of all internal references (wasm 3.0 / gc proposal) */
   nullref = 0x71,
   /** the null extern reference (wasm 3.0 / gc proposal) */
   nullexternref = 0x72,
   /** the null function reference (wasm 3.0 / gc proposal) */
   nullfuncref = 0x73,
   /** the null exception reference (wasm 3.0 / eh proposal) */
   nullexnref = 0x74,
   /** a nullable typed reference (wasm 3.0 / gc proposal) */
   ref_null = 0x63,
   /** a non-nullable typed reference (wasm 3.0 / gc proposal)*/
   ref = 0x64
}

/**
 * packs a heap type index into a Valtype number for the compiler
 */
export function pack_typed_ref(
   kind: Valtype.ref | Valtype.ref_null,
   index: number
): number {
   return kind | (index << 8);
}

/**
 * unpacks a potential typed reference into its components
 */
export function unpack_typed_ref(
   packed: number
): {
   kind: Valtype;
   index: number;
} | undefined {
   const kind = packed & 0xFF;

   if (
      kind === Valtype.ref
      || kind === Valtype.ref_null
   ) {
      return {
         kind,
         index: packed >> 8
      };
   }

   return;
}

/**
 * checks if a wasm type (primitive or packed reference) represents a function pointer
 */
export function is_funcref_type(type: number): boolean {
   if (
      type === Valtype.funcref
      || type === Valtype.nullfuncref
   ) {
      return true;
   }

   const unpacked = unpack_typed_ref(type);

   return !!unpacked
      && (
         unpacked.kind === Valtype.ref
         || unpacked.kind === Valtype.ref_null
      );
}

/**
 * represents the signature of a block (block, loop, if)
 *
 * 0x40 represents no result, a Valtype represents a single result,
 * and a positive integer represents a type index for multi-value results
 */
export type BlockType =
   | Valtype
   | 0x40 // void
   | number;

/**
 * webassembly instruction opcodes
 *
 * @see {@link https://webassembly.github.io/spec/core/binary/instructions.html|Wasm Binary Encoding}
 * @see {@link https://webassembly.github.io/spec/core/appendix/index-instructions.html|Instruction Index}
 */
export enum Opcodes {
   /** [t*1] -> [t*2] | traps and terminates execution */
   unreachable = 0x00,
   /** [ ] -> [ ] | no operation */
   nop = 0x01,
   /** [ ] -> [t*] | starts a sequence of instructions with a result type */
   block = 0x02,
   /** [ ] -> [t*] | starts a block that can be branched to (restart) */
   loop = 0x03,
   /** [i32] -> [t*] | starts a conditional block */
   if = 0x04,
   /** [ ] -> [ ] | marks the alternative branch for an 'if' */
   else = 0x05,
   /** [ ] -> [ ] | marks the end of a block, loop, if, or function */
   end = 0x0b,
   /** [t*] -> [ ] | branch to a label index */
   br = 0x0c,
   /** [t*, i32] -> [t*] | branch to a label index if the top i32 is non-zero */
   br_if = 0x0d,
   /** [t*, i32] -> [t*] | jump table branch based on an i32 index */
   br_table = 0x0e,
   /** [t*] -> [ ] | returns from the current function */
   return = 0x0f,
   /** [t*] -> [t*] | calls a function by index */
   call = 0x10,
   /** [t*, i32] -> [t*] | calls a function from a table by index */
   call_indirect = 0x11,

   // -------------------------------------------------------------------------

   /** [t*] -> [ ] | tail call version of 'call'. clears current stack frame (wasm 3.0) */
   return_call = 0x12,
   /** [t*, i32] -> [ ] | tail call version of 'call_indirect' (wasm 3.0) */
   return_call_indirect = 0x13,
   /** [t*, funcref] -> [t*] | calls a function through a reference (wasm 3.0) */
   call_ref = 0x14,
   /** [t*, funcref] -> [ ] | tail call version of 'call_ref' (wasm 3.0) */
   return_call_ref = 0x15,
   /** */
   ref_func = 0xd2,

   // -------------------------------------------------------------------------

   /** [t] -> [ ] | removes the top value from the stack */
   drop = 0x1a,
   /** [t, t, i32] -> [t] | selects one of two values based on i32 condition */
   select = 0x1b,
   /** [t, t, i32] -> [t] | [t*, t*, i32] -> [t*] | select version that takes an explicit type */
   select_t = 0x1c,

   // -------------------------------------------------------------------------

   /** [ ] -> [t] | gets value of local variable */
   local_get = 0x20,
   /** [t] -> [ ] | sets value of local variable */
   local_set = 0x21,
   /** [t] -> [t] | sets local and keeps value on stack */
   local_tee = 0x22,
   /** [ ] -> [t] | gets value of global variable */
   global_get = 0x23,
   /** [t] -> [ ] | sets value of global variable */
   global_set = 0x24,
   /** [i32] -> [ref] | gets an element from a table */
   table_get = 0x25,
   /** [i32, ref] -> [ ] | sets an element in a table */
   table_set = 0x26,
   /** [i32, i32, i32] -> [ ] | copies elements from a passive element segment to a table */
   table_init = 0xfc0c,
   /** [ ] -> [ ] | prevents further use of a passive element segment */
   elem_drop = 0xfc0d,
   /** [i32, i32, i32] -> [ ] | copies elements from one table region to another */
   table_copy = 0xfc0e,
   /** [ref, i32] -> [i32] | grows table by a delta and fills with a value. returns old size or -1 */
   table_grow = 0xfc0f,
   /** [ ] -> [i32] | returns the current number of elements in a table */
   table_size = 0xfc10,
   /** [i32, ref, i32] -> [ ] | fills a table region with a specific value */
   table_fill = 0xfc11,

   // -------------------------------------------------------------------------

   /** [ ] -> [i32] | returns current memory size in pages (each page is 64KiB) */
   memory_size = 0x3f,
   /** [i32] -> [i32] | increases memory size by a delta in pages. returns previous size or -1 */
   memory_grow = 0x40,
   /** [i32, i32, i32] -> [ ] | copies data from a passive data segment to memory */
   memory_init = 0xfc08,
   /** [ ] -> [ ] | prevents further use of a passive data segment */
   data_drop = 0xfc09,
   /** [i32, i32, i32] -> [ ] | copies data from one memory region to another */
   memory_copy = 0xfc0a,
   /** [i32, i32, i32] -> [ ] | fills a memory region with a specific byte value */
   memory_fill = 0xfc0b,

   // -------------------------------------------------------------------------

   /** [ ] -> [i32] | pushes a constant 32-bit integer to the stack */
   i32_const = 0x41,
   /** [i32] -> [i32] | loads 4 bytes from memory as i32 */
   i32_load = 0x28,
   /** [i32] -> [i32] | loads 1 byte and sign-extends to i32 */
   i32_load8_s = 0x2c,
   /** [i32] -> [i32] | loads 1 byte and zero-fills to i32 */
   i32_load8_u = 0x2d,
   /** [i32] -> [i32] | loads 2 bytes and sign-extends to i32 */
   i32_load16_s = 0x2e,
   /** [i32] -> [i32] | loads 2 bytes and zero-fills to i32 */
   i32_load16_u = 0x2f,
   /** [i32, i32] -> [ ] | stores 4 bytes into memory */
   i32_store = 0x36,
   /** [i32, i32] -> [ ] | stores 1 byte into memory */
   i32_store8 = 0x3a,
   /** [i32, i32] -> [ ] | stores 2 bytes into memory */
   i32_store16 = 0x3b,
   /** [i32] -> [i32] | returns 1 if i32 is zero, else 0 */
   i32_eqz = 0x45,
   /** [i32, i32] -> [i32] | integer equality */
   i32_eq = 0x46,
   /** [i32, i32] -> [i32] | integer inequality */
   i32_ne = 0x47,
   /** [i32, i32] -> [i32] | signed less-than */
   i32_lt_s = 0x48,
   /** [i32, i32] -> [i32] | unsigned less-than */
   i32_lt_u = 0x49,
   /** [i32, i32] -> [i32] | signed greater-than */
   i32_gt_s = 0x4a,
   /** [i32, i32] -> [i32] | unsigned greater-than */
   i32_gt_u = 0x4b,
   /** [i32, i32] -> [i32] | signed less-than-or-equal */
   i32_le_s = 0x4c,
   /** [i32, i32] -> [i32] | unsigned less-than-or-equal */
   i32_le_u = 0x4d,
   /** [i32, i32] -> [i32] | signed greater-than-or-equal */
   i32_ge_s = 0x4e,
   /** [i32, i32] -> [i32] | unsigned greater-than-or-equal */
   i32_ge_u = 0x4f,
   /** [i32] -> [i32] | count leading zeros */
   i32_clz = 0x67,
   /** [i32] -> [i32] | count trailing zeros */
   i32_ctz = 0x68,
   /** [i32] -> [i32] | count population (set bits) */
   i32_popcnt = 0x69,
   /** [i32, i32] -> [i32] | integer addition */
   i32_add = 0x6a,
   /** [i32, i32] -> [i32] | integer subtraction */
   i32_sub = 0x6b,
   /** [i32, i32] -> [i32] | integer multiplication */
   i32_mul = 0x6c,
   /** [i32, i32] -> [i32] | signed division */
   i32_div_s = 0x6d,
   /** [i32, i32] -> [i32] | unsigned division */
   i32_div_u = 0x6e,
   /** [i32, i32] -> [i32] | signed remainder */
   i32_rem_s = 0x6f,
   /** [i32, i32] -> [i32] | unsigned remainder */
   i32_rem_u = 0x70,
   /** [i32, i32] -> [i32] | bitwise and */
   i32_and = 0x71,
   /** [i32, i32] -> [i32] | bitwise or */
   i32_or = 0x72,
   /** [i32, i32] -> [i32] | bitwise xor */
   i32_xor = 0x73,
   /** [i32, i32] -> [i32] | shift left */
   i32_shl = 0x74,
   /** [i32, i32] -> [i32] | arithmetic shift right (preserves sign) */
   i32_shr_s = 0x75,
   /** [i32, i32] -> [i32] | logical shift right (zero-fill) */
   i32_shr_u = 0x76,
   /** [i32, i32] -> [i32] | rotate left */
   i32_rotl = 0x77,
   /** [i32, i32] -> [i32] | rotate right */
   i32_rotr = 0x78,
   /** [i64] -> [i32] | truncates i64 to i32 */
   i32_wrap_i64 = 0xa7,
   /** [f32] -> [i32] | signed truncation of float to int */
   i32_trunc_f32_s = 0xa8,
   /** [f32] -> [i32] | unsigned truncation of float to int */
   i32_trunc_f32_u = 0xa9,
   /** [f64] -> [i32] | signed truncation of float to int */
   i32_trunc_f64_s = 0xaa,
   /** [f64] -> [i32] | unsigned truncation of float to int */
   i32_trunc_f64_u = 0xab,
   /** [f32] -> [i32] | raw bit reinterpretation */
   i32_reinterpret_f32 = 0xbc,
   /** [i32] -> [i32] | atomic load 4 bytes */
   i32_atomic_load = 0xfe10,
   /** [i32] -> [i32] | atomic load 1 byte and zero-fill */
   i32_atomic_load8_u = 0xfe12,
   /** [i32] -> [i32] | atomic load 2 bytes and zero-fill */
   i32_atomic_load16_u = 0xfe13,
   /** [i32, i32] -> [ ] | atomic store 4 bytes */
   i32_atomic_store = 0xfe17,
   /** [i32, i32] -> [ ] | atomic store 1 byte */
   i32_atomic_store8 = 0xfe19,
   /** [i32, i32] -> [ ] | atomic store 2 bytes */
   i32_atomic_store16 = 0xfe1a,
   /** [i32, i32] -> [i32] | atomic read-modify-write add */
   i32_atomic_rmw_add = 0xfe1e,
   /** [i32, i32] -> [i32] | atomic rmw add 8-bit */
   i32_atomic_rmw8_add_u = 0xfe20,
   /** [i32, i32] -> [i32] | atomic rmw add 16-bit */
   i32_atomic_rmw16_add_u = 0xfe21,
   /** [i32, i32] -> [i32] | atomic rmw sub */
   i32_atomic_rmw_sub = 0xfe25,
   /** [i32, i32] -> [i32] | atomic rmw sub 8-bit */
   i32_atomic_rmw8_sub_u = 0xfe27,
   /** [i32, i32] -> [i32] | atomic rmw sub 16-bit */
   i32_atomic_rmw16_sub_u = 0xfe28,
   /** [i32, i32] -> [i32] | atomic rmw and */
   i32_atomic_rmw_and = 0xfe2c,
   /** [i32, i32] -> [i32] | atomic rmw and 8-bit */
   i32_atomic_rmw8_and_u = 0xfe2e,
   /** [i32, i32] -> [i32] | atomic rmw and 16-bit */
   i32_atomic_rmw16_and_u = 0xfe2f,
   /** [i32, i32] -> [i32] | atomic rmw or */
   i32_atomic_rmw_or = 0xfe33,
   /** [i32, i32] -> [i32] | atomic rmw or 8-bit */
   i32_atomic_rmw8_or_u = 0xfe35,
   /** [i32, i32] -> [i32] | atomic rmw or 16-bit */
   i32_atomic_rmw16_or_u = 0xfe36,
   /** [i32, i32] -> [i32] | atomic rmw xor */
   i32_atomic_rmw_xor = 0xfe3a,
   /** [i32, i32] -> [i32] | atomic rmw xor 8-bit */
   i32_atomic_rmw8_xor_u = 0xfe3c,
   /** [i32, i32] -> [i32] | atomic rmw xor 16-bit */
   i32_atomic_rmw16_xor_u = 0xfe3d,
   /** [i32, i32] -> [i32] | atomic rmw exchange */
   i32_atomic_rmw_xchg = 0xfe41,
   /** [i32, i32] -> [i32] | atomic rmw xchg 8-bit */
   i32_atomic_rmw8_xchg_u = 0xfe43,
   /** [i32, i32] -> [i32] | atomic rmw xchg 16-bit */
   i32_atomic_rmw16_xchg_u = 0xfe44,
   /** [i32, i32, i32] -> [i32] | atomic compare-and-swap */
   i32_atomic_rmw_cmpxchg = 0xfe48,
   /** [i32, i32, i32] -> [i32] | atomic cmpxchg 8-bit */
   i32_atomic_rmw8_cmpxchg_u = 0xfe4a,
   /** [i32, i32, i32] -> [i32] | atomic cmpxchg 16-bit */
   i32_atomic_rmw16_cmpxchg_u = 0xfe4b,
   /** [i32] -> [v128] | fills all lanes with an i32 value */
   i32x4_splat = 0xfd11,
   /** [v128] -> [i32] | extracts a lane as an i32 */
   i32x4_extract_lane = 0xfd1b,
   /** [v128, i32] -> [v128] | replaces a lane with an i32 */
   i32x4_replace_lane = 0xfd1c,
   /** [v128, v128] -> [v128] | vector equality */
   i32x4_eq = 0xfd37,
   /** [v128, v128] -> [v128] | vector inequality */
   i32x4_ne = 0xfd38,
   /** [v128, v128] -> [v128] | signed less-than */
   i32x4_lt_s = 0xfd39,
   /** [v128, v128] -> [v128] | unsigned less-than */
   i32x4_lt_u = 0xfd3a,
   /** [v128, v128] -> [v128] | signed greater-than */
   i32x4_gt_s = 0xfd3b,
   /** [v128, v128] -> [v128] | unsigned greater-than */
   i32x4_gt_u = 0xfd3c,
   /** [v128, v128] -> [v128] | signed less-than-or-equal */
   i32x4_le_s = 0xfd3d,
   /** [v128, v128] -> [v128] | unsigned less-than-or-equal */
   i32x4_le_u = 0xfd3e,
   /** [v128, v128] -> [v128] | signed greater-than-or-equal */
   i32x4_ge_s = 0xfd3f,
   /** [v128, v128] -> [v128] | unsigned greater-than-or-equal */
   i32x4_ge_u = 0xfd40,
   /** [v128] -> [v128] | lane-wise absolute value */
   i32x4_abs = 0xfda0,
   /** [v128] -> [v128] | lane-wise negation */
   i32x4_neg = 0xfda1,
   /** [v128] -> [i32] | returns 1 if all lanes are non-zero */
   i32x4_all_true = 0xfda3,
   /** [v128] -> [i32] | extracts high bit of each lane as a mask */
   i32x4_bitmask = 0xfda4,
   /** [v128] -> [v128] | widens low i16 lanes to signed i32 */
   i32x4_extend_low_i16x8_s = 0xfda7,
   /** [v128] -> [v128] | widens high i16 lanes to signed i32 */
   i32x4_extend_high_i16x8_s = 0xfda8,
   /** [v128] -> [v128] | widens low i16 lanes to unsigned i32 */
   i32x4_extend_low_i16x8_u = 0xfda9,
   /** [v128] -> [v128] | widens high i16 lanes to unsigned i32 */
   i32x4_extend_high_i16x8_u = 0xfdaa,
   /** [v128, i32] -> [v128] | lane-wise shift left */
   i32x4_shl = 0xfdab,
   /** [v128, i32] -> [v128] | lane-wise arithmetic shift right */
   i32x4_shr_s = 0xfdac,
   /** [v128, i32] -> [v128] | lane-wise logical shift right */
   i32x4_shr_u = 0xfdad,
   /** [v128, v128] -> [v128] | lane-wise addition */
   i32x4_add = 0xfdae,
   /** [v128, v128] -> [v128] | lane-wise subtraction */
   i32x4_sub = 0xfdb1,
   /** [v128, v128] -> [v128] | lane-wise multiplication */
   i32x4_mul = 0xfdb5,
   /** [v128, v128] -> [v128] | lane-wise signed minimum */
   i32x4_min_s = 0xfdb6,
   /** [v128, v128] -> [v128] | lane-wise unsigned minimum */
   i32x4_min_u = 0xfdb7,
   /** [v128, v128] -> [v128] | lane-wise signed maximum */
   i32x4_max_s = 0xfdb8,
   /** [v128, v128] -> [v128] | lane-wise unsigned maximum */
   i32x4_max_u = 0xfdb9,
   /** [v128, v128] -> [v128] | dot product of i16x8 to i32x4 */
   i32x4_dot_i16x8_s = 0xfdba,
   /** [v128, v128] -> [v128] | signed widening multiplication (low) */
   i32x4_extmul_low_i16x8_s = 0xfdbc,
   /** [v128, v128] -> [v128] | signed widening multiplication (high) */
   i32x4_extmul_high_i16x8_s = 0xfdbd,
   /** [v128, v128] -> [v128] | unsigned widening multiplication (low) */
   i32x4_extmul_low_i16x8_u = 0xfdbe,
   /** [v128, v128] -> [v128] | unsigned widening multiplication (high) */
   i32x4_extmul_high_i16x8_u = 0xfdbf,
   /** [v128] -> [v128] | saturating float truncation to signed int */
   i32x4_trunc_sat_f32x4_s = 0xfdf8,
   /** [v128] -> [v128] | saturating float truncation to unsigned int */
   i32x4_trunc_sat_f32x4_u = 0xfdf9,
   /** [v128] -> [v128] | saturating truncation from f64 (low lanes) */
   i32x4_trunc_sat_f64x2_s_zero = 0xfdfc,
   /** [v128] -> [v128] | saturating truncation from f64 (low lanes) */
   i32x4_trunc_sat_f64x2_u_zero = 0xfdfd,
   /** [v128] -> [v128] | pairwise addition (signed) */
   i32x4_extadd_pairwise_i16x8_s = 0xfd7e,
   /** [v128] -> [v128] | pairwise addition (unsigned) */
   i32x4_extadd_pairwise_i16x8_u = 0xfd7f,

   // -------------------------------------------------------------------------

   /** [ ] -> [i64] | pushes a constant 64-bit integer to the stack */
   i64_const = 0x42,
   /** [i32] -> [i64] | loads 8 bytes from memory as i64 */
   i64_load = 0x29,
   /** [i32] -> [i64] | 8-bit sign-extended load to i64 */
   i64_load8_s = 0x30,
   /** [i32] -> [i64] | 8-bit zero-extended load to i64 */
   i64_load8_u = 0x31,
   /** [i32] -> [i64] | 16-bit sign-extended load to i64 */
   i64_load16_s = 0x32,
   /** [i32] -> [i64] | 16-bit zero-extended load to i64 */
   i64_load16_u = 0x33,
   /** [i32] -> [i64] | 32-bit sign-extended load to i64 */
   i64_load32_s = 0x34,
   /** [i32] -> [i64] | 32-bit zero-extended load to i64 */
   i64_load32_u = 0x35,
   /** [i32, i64] -> [ ] | stores 8 bytes into memory */
   i64_store = 0x37,
   /** [i32, i64] -> [ ] | stores the least significant 8 bits into memory */
   i64_store8 = 0x3c,
   /** [i32, i64] -> [ ] | stores the least significant 16 bits into memory */
   i64_store16 = 0x3d,
   /** [i32, i64] -> [ ] | stores the least significant 32 bits into memory */
   i64_store32 = 0x3e,
   /** [i64] -> [i32] | returns 1 if i64 is zero, else 0 */
   i64_eqz = 0x50,
   /** [i64, i64] -> [i32] | integer equality */
   i64_eq = 0x51,
   /** [i64, i64] -> [i32] | integer inequality */
   i64_ne = 0x52,
   /** [i64, i64] -> [i32] | signed less-than */
   i64_lt_s = 0x53,
   /** [i64, i64] -> [i32] | unsigned less-than */
   i64_lt_u = 0x54,
   /** [i64, i64] -> [i32] | signed greater-than */
   i64_gt_s = 0x55,
   /** [i64, i64] -> [i32] | unsigned greater-than */
   i64_gt_u = 0x56,
   /** [i64, i64] -> [i32] | signed less-than-or-equal */
   i64_le_s = 0x57,
   /** [i64, i64] -> [i32] | unsigned less-than-or-equal */
   i64_le_u = 0x58,
   /** [i64, i64] -> [i32] | signed greater-than-or-equal */
   i64_ge_s = 0x59,
   /** [i64, i64] -> [i32] | unsigned greater-than-or-equal */
   i64_ge_u = 0x5a,
   /** [i64] -> [i64] | count leading zeros */
   i64_clz = 0x79,
   /** [i64] -> [i64] | count trailing zeros */
   i64_ctz = 0x7a,
   /** [i64] -> [i64] | count population (set bits) */
   i64_popcnt = 0x7b,
   /** [i64, i64] -> [i64] | integer addition */
   i64_add = 0x7c,
   /** [i64, i64] -> [i64] | integer subtraction */
   i64_sub = 0x7d,
   /** [i64, i64] -> [i64] | integer multiplication */
   i64_mul = 0x7e,
   /** [i64, i64] -> [i64] | signed division */
   i64_div_s = 0x7f,
   /** [i64, i64] -> [i64] | unsigned division */
   i64_div_u = 0x80,
   /** [i64, i64] -> [i64] | signed remainder */
   i64_rem_s = 0x81,
   /** [i64, i64] -> [i64] | unsigned remainder */
   i64_rem_u = 0x82,
   /** [i64, i64] -> [i64] | bitwise and */
   i64_and = 0x83,
   /** [i64, i64] -> [i64] | bitwise or */
   i64_or = 0x84,
   /** [i64, i64] -> [i64] | bitwise xor */
   i64_xor = 0x85,
   /** [i64, i64] -> [i64] | shift left */
   i64_shl = 0x86,
   /** [i64, i64] -> [i64] | arithmetic shift right (preserves sign) */
   i64_shr_s = 0x87,
   /** [i64, i64] -> [i64] | logical shift right (zero-fill) */
   i64_shr_u = 0x88,
   /** [i64, i64] -> [i64] | rotate left */
   i64_rotl = 0x89,
   /** [i64, i64] -> [i64] | rotate right */
   i64_rotr = 0x8a,
   /** [i32] -> [i64] | extends signed i32 to i64 */
   i64_extend_i32_s = 0xac,
   /** [i32] -> [i64] | extends unsigned i32 to i64 */
   i64_extend_i32_u = 0xad,
   /** [f32] -> [i64] | signed truncation of float to i64 */
   i64_trunc_f32_s = 0xae,
   /** [f32] -> [i64] | unsigned truncation of float to i64 */
   i64_trunc_f32_u = 0xaf,
   /** [f64] -> [i64] | signed truncation of float to i64 */
   i64_trunc_f64_s = 0xb0,
   /** [f64] -> [i64] | unsigned truncation of float to i64 */
   i64_trunc_f64_u = 0xb1,
   /** [f64] -> [i64] | raw bit reinterpretation */
   i64_reinterpret_f64 = 0xbd,
   /** [i32] -> [i64] | atomic load 8 bytes */
   i64_atomic_load = 0xfe11,
   /** [i32] -> [i64] | atomic load 1 byte and zero-extend */
   i64_atomic_load8_u = 0xfe14,
   /** [i32] -> [i64] | atomic load 2 bytes and zero-extend */
   i64_atomic_load16_u = 0xfe15,
   /** [i32] -> [i64] | atomic load 4 bytes and zero-extend */
   i64_atomic_load32_u = 0xfe16,
   /** [i32, i64] -> [ ] | atomic store 8 bytes */
   i64_atomic_store = 0xfe18,
   /** [i32, i64] -> [ ] | atomic store 1 byte */
   i64_atomic_store8 = 0xfe1b,
   /** [i32, i64] -> [ ] | atomic store 2 bytes */
   i64_atomic_store16 = 0xfe1c,
   /** [i32, i64] -> [ ] | atomic store 4 bytes */
   i64_atomic_store32 = 0xfe1d,
   /** [i32, i64] -> [i64] | atomic rmw add 64-bit */
   i64_atomic_rmw_add = 0xfe1f,
   /** [i32, i64] -> [i64] | atomic rmw add 8-bit */
   i64_atomic_rmw8_add_u = 0xfe22,
   /** [i32, i64] -> [i64] | atomic rmw add 16-bit */
   i64_atomic_rmw16_add_u = 0xfe23,
   /** [i32, i64] -> [i64] | atomic rmw add 32-bit */
   i64_atomic_rmw32_add_u = 0xfe24,
   /** [i32, i64] -> [i64] | atomic rmw sub 64-bit */
   i64_atomic_rmw_sub = 0xfe26,
   /** [i32, i64] -> [i64] | atomic rmw sub 8-bit */
   i64_atomic_rmw8_sub_u = 0xfe29,
   /** [i32, i64] -> [i64] | atomic rmw sub 16-bit */
   i64_atomic_rmw16_sub_u = 0xfe2a,
   /** [i32, i64] -> [i64] | atomic rmw sub 32-bit */
   i64_atomic_rmw32_sub_u = 0xfe2b,
   /** [i32, i64] -> [i64] | atomic rmw and 64-bit */
   i64_atomic_rmw_and = 0xfe2d,
   /** [i32, i64] -> [i64] | atomic rmw and 8-bit */
   i64_atomic_rmw8_and_u = 0xfe30,
   /** [i32, i64] -> [i64] | atomic rmw and 16-bit */
   i64_atomic_rmw16_and_u = 0xfe31,
   /** [i32, i64] -> [i64] | atomic rmw and 32-bit */
   i64_atomic_rmw32_and_u = 0xfe32,
   /** [i32, i64] -> [i64] | atomic rmw or 64-bit */
   i64_atomic_rmw_or = 0xfe34,
   /** [i32, i64] -> [i64] | atomic rmw or 8-bit */
   i64_atomic_rmw8_or_u = 0xfe37,
   /** [i32, i64] -> [i64] | atomic rmw or 16-bit */
   i64_atomic_rmw16_or_u = 0xfe38,
   /** [i32, i64] -> [i64] | atomic rmw or 32-bit */
   i64_atomic_rmw32_or_u = 0xfe39,
   /** [i32, i64] -> [i64] | atomic rmw xor 64-bit */
   i64_atomic_rmw_xor = 0xfe3b,
   /** [i32, i64] -> [i64] | atomic rmw xor 8-bit */
   i64_atomic_rmw8_xor_u = 0xfe3e,
   /** [i32, i64] -> [i64] | atomic rmw xor 16-bit */
   i64_atomic_rmw16_xor_u = 0xfe3f,
   /** [i32, i64] -> [i64] | atomic rmw xor 32-bit */
   i64_atomic_rmw32_xor_u = 0xfe40,
   /** [i32, i64] -> [i64] | atomic rmw exchange 64-bit */
   i64_atomic_rmw_xchg = 0xfe42,
   /** [i32, i64] -> [i64] | atomic rmw xchg 8-bit */
   i64_atomic_rmw8_xchg_u = 0xfe45,
   /** [i32, i64] -> [i64] | atomic rmw xchg 16-bit */
   i64_atomic_rmw16_xchg_u = 0xfe46,
   /** [i32, i64] -> [i64] | atomic rmw xchg 32-bit */
   i64_atomic_rmw32_xchg_u = 0xfe47,
   /** [i32, i64, i64] -> [i64] | atomic compare-and-swap 64-bit */
   i64_atomic_rmw_cmpxchg = 0xfe49,
   /** [i32, i64, i64] -> [i64] | atomic cmpxchg 8-bit */
   i64_atomic_rmw8_cmpxchg_u = 0xfe4c,
   /** [i32, i64, i64] -> [i64] | atomic cmpxchg 16-bit */
   i64_atomic_rmw16_cmpxchg_u = 0xfe4d,
   /** [i32, i64, i64] -> [i64] | atomic cmpxchg 32-bit */
   i64_atomic_rmw32_cmpxchg_u = 0xfe4e,
   /** [i64] -> [v128] | fills both lanes with an i64 value */
   i64x2_splat = 0xfd12,
   /** [v128] -> [i64] | extracts a lane as an i64 */
   i64x2_extract_lane = 0xfd1d,
   /** [v128, i64] -> [v128] | replaces a lane with an i64 value */
   i64x2_replace_lane = 0xfd1e,
   /** [v128] -> [v128] | lane-wise absolute value */
   i64x2_abs = 0xfdc0,
   /** [v128] -> [v128] | lane-wise negation */
   i64x2_neg = 0xfdc1,
   /** [v128] -> [i32] | returns 1 if all lanes are non-zero, else 0 */
   i64x2_all_true = 0xfdc3,
   /** [v128] -> [i32] | extracts high bit of each lane as a mask */
   i64x2_bitmask = 0xfdc4,
   /** [v128] -> [v128] | widens low i32 lanes to signed i64 */
   i64x2_extend_low_i32x4_s = 0xfdc7,
   /** [v128] -> [v128] | widens high i32 lanes to signed i64 */
   i64x2_extend_high_i32x4_s = 0xfdc8,
   /** [v128] -> [v128] | widens low i32 lanes to unsigned i64 */
   i64x2_extend_low_i32x4_u = 0xfdc9,
   /** [v128] -> [v128] | widens high i32 lanes to unsigned i64 */
   i64x2_extend_high_i32x4_u = 0xfdca,
   /** [v128, i32] -> [v128] | lane-wise shift left */
   i64x2_shl = 0xfdcb,
   /** [v128, i32] -> [v128] | lane-wise arithmetic shift right */
   i64x2_shr_s = 0xfdcc,
   /** [v128, i32] -> [v128] | lane-wise logical shift right */
   i64x2_shr_u = 0xfdcd,
   /** [v128, v128] -> [v128] | lane-wise addition */
   i64x2_add = 0xfdce,
   /** [v128, v128] -> [v128] | lane-wise subtraction */
   i64x2_sub = 0xfdd1,
   /** [v128, v128] -> [v128] | lane-wise multiplication (low 32-bits) */
   i64x2_mul = 0xfdd5,
   /** [v128, v128] -> [v128] | widening multiplication of low i32 lanes (signed) */
   i64x2_extmul_low_i32x4_s = 0xfddc,
   /** [v128, v128] -> [v128] | widening multiplication of high i32 lanes (signed) */
   i64x2_extmul_high_i32x4_s = 0xfddd,
   /** [v128, v128] -> [v128] | widening multiplication of low i32 lanes (unsigned) */
   i64x2_extmul_low_i32x4_u = 0xfdde,
   /** [v128, v128] -> [v128] | widening multiplication of high i32 lanes (unsigned) */
   i64x2_extmul_high_i32x4_u = 0xfddf,

   // -------------------------------------------------------------------------

   /** [ ] -> [f32] | pushes a constant 32-bit float to the stack */
   f32_const = 0x43,
   /** [i32] -> [f32] | loads 4 bytes from memory as f32 */
   f32_load = 0x2a,
   /** [i32, f32] -> [ ] | stores 4 bytes into memory */
   f32_store = 0x38,
   /** [f32, f32] -> [i32] | floating-point equality */
   f32_eq = 0x5b,
   /** [f32, f32] -> [i32] | floating-point inequality */
   f32_ne = 0x5c,
   /** [f32, f32] -> [i32] | floating-point less-than */
   f32_lt = 0x5d,
   /** [f32, f32] -> [i32] | floating-point greater-than */
   f32_gt = 0x5e,
   /** [f32, f32] -> [i32] | floating-point less-than-or-equal */
   f32_le = 0x5f,
   /** [f32, f32] -> [i32] | floating-point greater-than-or-equal */
   f32_ge = 0x60,
   /** [f32] -> [f32] | absolute value */
   f32_abs = 0x8b,
   /** [f32] -> [f32] | negation */
   f32_neg = 0x8c,
   /** [f32] -> [f32] | ceiling (round up) */
   f32_ceil = 0x8d,
   /** [f32] -> [f32] | floor (round down) */
   f32_floor = 0x8e,
   /** [f32] -> [f32] | truncation (round toward zero) */
   f32_trunc = 0x8f,
   /** [f32] -> [f32] | rounding to nearest integer */
   f32_nearest = 0x90,
   /** [f32] -> [f32] | square root */
   f32_sqrt = 0x91,
   /** [f32, f32] -> [f32] | addition */
   f32_add = 0x92,
   /** [f32, f32] -> [f32] | subtraction */
   f32_sub = 0x93,
   /** [f32, f32] -> [f32] | multiplication */
   f32_mul = 0x94,
   /** [f32, f32] -> [f32] | division */
   f32_div = 0x95,
   /** [f32, f32] -> [f32] | minimum (propagates NaNs) */
   f32_min = 0x96,
   /** [f32, f32] -> [f32] | maximum (propagates NaNs) */
   f32_max = 0x97,
   /** [f32, f32] -> [f32] | returns value with magnitude of first and sign of second */
   f32_copysign = 0x98, // 0xa6
   /** [i32] -> [f32] | signed integer to float */
   f32_convert_i32_s = 0xb2,
   /** [i32] -> [f32] | unsigned integer to float */
   f32_convert_i32_u = 0xb3,
   /** [i64] -> [f32] | signed 64-bit integer to float */
   f32_convert_i64_s = 0xb4,
   /** [i64] -> [f32] | unsigned 64-bit integer to float */
   f32_convert_i64_u = 0xb5,
   /** [f64] -> [f32] | double-to-single precision demotion */
   f32_demote_f64 = 0xb6,
   /** [i32] -> [f32] | raw bit reinterpretation */
   f32_reinterpret_i32 = 0xbe,
   /** [f32] -> [v128] | fills all 4 lanes with an f32 value */
   f32x4_splat = 0xfd13,
   /** [v128] -> [f32] | extracts a lane as an f32 */
   f32x4_extract_lane = 0xfd1f,
   /** [v128, f32] -> [v128] | replaces a lane with an f32 value */
   f32x4_replace_lane = 0xfd20,
   /** [v128, v128] -> [v128] | lane-wise equality mask */
   f32x4_eq = 0xfd41,
   /** [v128, v128] -> [v128] | lane-wise inequality mask */
   f32x4_ne = 0xfd42,
   /** [v128, v128] -> [v128] | lane-wise less-than mask */
   f32x4_lt = 0xfd43,
   /** [v128, v128] -> [v128] | lane-wise greater-than mask */
   f32x4_gt = 0xfd44,
   /** [v128, v128] -> [v128] | lane-wise less-than-or-equal mask */
   f32x4_le = 0xfd45,
   /** [v128, v128] -> [v128] | lane-wise greater-than-or-equal mask */
   f32x4_ge = 0xfd46,
   /** [v128] -> [v128] | lane-wise ceiling */
   f32x4_ceil = 0xfd67,
   /** [v128] -> [v128] | lane-wise floor */
   f32x4_floor = 0xfd68,
   /** [v128] -> [v128] | lane-wise truncation */
   f32x4_trunc = 0xfd69,
   /** [v128] -> [v128] | lane-wise rounding to nearest */
   f32x4_nearest = 0xfd6a,
   /** [v128] -> [v128] | lane-wise absolute value */
   f32x4_abs = 0xfde0,
   /** [v128] -> [v128] | lane-wise negation */
   f32x4_neg = 0xfde1,
   /** [v128] -> [v128] | lane-wise square root */
   f32x4_sqrt = 0xfde3,
   /** [v128, v128] -> [v128] | lane-wise addition */
   f32x4_add = 0xfde4,
   /** [v128, v128] -> [v128] | lane-wise subtraction */
   f32x4_sub = 0xfde5,
   /** [v128, v128] -> [v128] | lane-wise multiplication */
   f32x4_mul = 0xfde6,
   /** [v128, v128] -> [v128] | lane-wise division */
   f32x4_div = 0xfde7,
   /** [v128, v128] -> [v128] | lane-wise minimum */
   f32x4_min = 0xfde8,
   /** [v128, v128] -> [v128] | lane-wise maximum */
   f32x4_max = 0xfde9,
   /** [v128, v128] -> [v128] | lane-wise pseudo-minimum (faster for non-NaNs) */
   f32x4_pmin = 0xfdea,
   /** [v128, v128] -> [v128] | lane-wise pseudo-maximum (faster for non-NaNs) */
   f32x4_pmax = 0xfdeb,
   /** [v128] -> [v128] | lane-wise conversion of signed i32 to f32 */
   f32x4_convert_i32x4_s = 0xfdfa,
   /** [v128] -> [v128] | lane-wise conversion of unsigned i32 to f32 */
   f32x4_convert_i32x4_u = 0xfdfb,
   /** [v128] -> [v128] | demote high f64 lanes to low f32 lanes (zeroing high) */
   f32x4_demote_f64x2_zero = 0xfd5e,

   // -------------------------------------------------------------------------

   /** [ ] -> [f64] | pushes a constant 64-bit float to the stack */
   f64_const = 0x44,
   /** [i32] -> [f64] | loads 8 bytes from memory as f64 */
   f64_load = 0x2b,
   /** [i32, f64] -> [ ] | stores 8 bytes into memory */
   f64_store = 0x39,
   /** [f64, f64] -> [i32] | floating-point equality */
   f64_eq = 0x61,
   /** [f64, f64] -> [i32] | floating-point inequality */
   f64_ne = 0x62,
   /** [f64, f64] -> [i32] | floating-point less-than */
   f64_lt = 0x63,
   /** [f64, f64] -> [i32] | floating-point greater-than */
   f64_gt = 0x64,
   /** [f64, f64] -> [i32] | floating-point less-than-or-equal */
   f64_le = 0x65,
   /** [f64, f64] -> [i32] | floating-point greater-than-or-equal */
   f64_ge = 0x66,
   /** [f64] -> [f64] | absolute value */
   f64_abs = 0x99,
   /** [f64] -> [f64] | negation */
   f64_neg = 0x9a,
   /** [f64] -> [f64] | ceiling (round up) */
   f64_ceil = 0x9b,
   /** [f64] -> [f64] | floor (round down) */
   f64_floor = 0x9c,
   /** [f64] -> [f64] | truncation (round toward zero) */
   f64_trunc = 0x9d,
   /** [f64] -> [f64] | rounding to nearest integer */
   f64_nearest = 0x9e,
   /** [f64] -> [f64] | square root */
   f64_sqrt = 0x9f,
   /** [f64, f64] -> [f64] | addition */
   f64_add = 0xa0,
   /** [f64, f64] -> [f64] | subtraction */
   f64_sub = 0xa1,
   /** [f64, f64] -> [f64] | multiplication */
   f64_mul = 0xa2,
   /** [f64, f64] -> [f64] | division */
   f64_div = 0xa3,
   /** [f64, f64] -> [f64] | minimum (propagates NaNs) */
   f64_min = 0xa4,
   /** [f64, f64] -> [f64] | maximum (propagates NaNs) */
   f64_max = 0xa5,
   /** [f64, f64] -> [f64] | returns value with magnitude of first and sign of second */
   f64_copysign = 0xa6,
   /** [i32] -> [f64] | signed 32-bit integer to double */
   f64_convert_i32_s = 0xb7,
   /** [i32] -> [f64] | unsigned 32-bit integer to double */
   f64_convert_i32_u = 0xb8,
   /** [i64] -> [f64] | signed 64-bit integer to double */
   f64_convert_i64_s = 0xb9,
   /** [i64] -> [f64] | unsigned 64-bit integer to double */
   f64_convert_i64_u = 0xba,
   /** [f32] -> [f64] | promote single to double precision */
   f64_promote_f32 = 0xbb,
   /** [i64] -> [f64] | raw bit reinterpretation */
   f64_reinterpret_i64 = 0xbf,
   /** [f64] -> [v128] | fills both lanes with an f64 value */
   f64x2_splat = 0xfd14,
   /** [v128] -> [f64] | extracts a lane as an f64 */
   f64x2_extract_lane = 0xfd21,
   /** [v128, f64] -> [v128] | replaces a lane with an f64 value */
   f64x2_replace_lane = 0xfd22,
   /** [v128, v128] -> [v128] | lane-wise equality mask */
   f64x2_eq = 0xfd47,
   /** [v128, v128] -> [v128] | lane-wise inequality mask */
   f64x2_ne = 0xfd48,
   /** [v128, v128] -> [v128] | lane-wise less-than mask */
   f64x2_lt = 0xfd49,
   /** [v128, v128] -> [v128] | lane-wise greater-than mask */
   f64x2_gt = 0xfd4a,
   /** [v128, v128] -> [v128] | lane-wise less-than-or-equal mask */
   f64x2_le = 0xfd4b,
   /** [v128, v128] -> [v128] | lane-wise greater-than-or-equal mask */
   f64x2_ge = 0xfd4c,
   /** [v128] -> [v128] | lane-wise ceiling */
   f64x2_ceil = 0xfd74,
   /** [v128] -> [v128] | lane-wise floor */
   f64x2_floor = 0xfd75,
   /** [v128] -> [v128] | lane-wise truncation */
   f64x2_trunc = 0xfd7a,
   /** [v128] -> [v128] | lane-wise rounding to nearest */
   f64x2_nearest = 0xfd94,
   /** [v128] -> [v128] | lane-wise absolute value */
   f64x2_abs = 0xfdec,
   /** [v128] -> [v128] | lane-wise negation */
   f64x2_neg = 0xfded,
   /** [v128] -> [v128] | lane-wise square root */
   f64x2_sqrt = 0xfdef,
   /** [v128, v128] -> [v128] | lane-wise addition */
   f64x2_add = 0xfdf0,
   /** [v128, v128] -> [v128] | lane-wise subtraction */
   f64x2_sub = 0xfdf1,
   /** [v128, v128] -> [v128] | lane-wise multiplication */
   f64x2_mul = 0xfdf2,
   /** [v128, v128] -> [v128] | lane-wise division */
   f64x2_div = 0xfdf3,
   /** [v128, v128] -> [v128] | lane-wise minimum */
   f64x2_min = 0xfdf4,
   /** [v128, v128] -> [v128] | lane-wise maximum */
   f64x2_max = 0xfdf5,
   /** [v128, v128] -> [v128] | lane-wise pseudo-minimum */
   f64x2_pmin = 0xfdf6,
   /** [v128, v128] -> [v128] | lane-wise pseudo-maximum */
   f64x2_pmax = 0xfdf7,
   /** [v128] -> [v128] | convert low i32x4 signed lanes to f64x2 */
   f64x2_convert_low_i32x4_s = 0xfdfe,
   /** [v128] -> [v128] | convert low i32x4 unsigned lanes to f64x2 */
   f64x2_convert_low_i32x4_u = 0xfdff,
   /** [v128] -> [v128] | promote low f32x4 lanes to f64x2 */
   f64x2_promote_low_f32x4 = 0xfd5e,

   // -------------------------------------------------------------------------

   /** [i32] -> [v128] | loads 16 bytes from memory as a vector */
   v128_load = 0xfd00,
   /** [i32] -> [v128] | loads 8 bytes and sign-extends to 8x16-bit lanes */
   v128_load_8x8_s = 0xfd01,
   /** [i32] -> [v128] | loads 8 bytes and zero-extends to 8x16-bit lanes */
   v128_load_8x8_u = 0xfd02,
   /** [i32] -> [v128] | loads 8 bytes and sign-extends to 4x32-bit lanes */
   v128_load_16x4_s = 0xfd03,
   /** [i32] -> [v128] | loads 8 bytes and zero-extends to 4x32-bit lanes */
   v128_load_16x4_u = 0xfd04,
   /** [i32] -> [v128] | loads 8 bytes and sign-extends to 2x64-bit lanes */
   v128_load_32x2_s = 0xfd05,
   /** [i32] -> [v128] | loads 8 bytes and zero-extends to 2x64-bit lanes */
   v128_load_32x2_u = 0xfd06,
   /** [i32] -> [v128] | loads 1 byte and splats it into all lanes */
   v128_load8_splat = 0xfd07,
   /** [i32] -> [v128] | loads 2 bytes and splats it into all lanes */
   v128_load16_splat = 0xfd08,
   /** [i32] -> [v128] | loads 4 bytes and splats it into all lanes */
   v128_load32_splat = 0xfd09,
   /** [i32] -> [v128] | loads 8 bytes and splats it into all lanes */
   v128_load64_splat = 0xfd0a,
   /** [i32, v128] -> [ ] | stores 16 bytes into memory */
   v128_store = 0xfd0b,
   /** [ ] -> [v128] | pushes a constant 128-bit vector */
   v128_const = 0xfd0c,
   /** [v128] -> [v128] | bitwise not */
   v128_not = 0xfd4d,
   /** [v128, v128] -> [v128] | bitwise and */
   v128_and = 0xfd4e,
   /** [v128, v128] -> [v128] | bitwise and-not (v1 & ~v2) */
   v128_andnot = 0xfd4f,
   /** [v128, v128] -> [v128] | bitwise or */
   v128_or = 0xfd50,
   /** [v128, v128] -> [v128] | bitwise xor */
   v128_xor = 0xfd51,
   /** [v128, v128, v128] -> [v128] | bitwise select (v1 if mask, else v2) */
   v128_bitselect = 0xfd52,
   /** [v128] -> [i32] | returns 1 if any bit in the vector is set, else 0 */
   v128_any_true = 0xfd53,
   /** [i32, v128] -> [v128] | loads a single 8-bit lane into an existing vector */
   v128_load8_lane = 0xfd54,
   /** [i32, v128] -> [v128] | loads a single 16-bit lane into an existing vector */
   v128_load16_lane = 0xfd55,
   /** [i32, v128] -> [v128] | loads a single 32-bit lane into an existing vector */
   v128_load32_lane = 0xfd56,
   /** [i32, v128] -> [v128] | loads a single 64-bit lane into an existing vector */
   v128_load64_lane = 0xfd57,
   /** [i32, v128] -> [ ] | stores a single 8-bit lane to memory */
   v128_store8_lane = 0xfd58,
   /** [i32, v128] -> [ ] | stores a single 16-bit lane to memory */
   v128_store16_lane = 0xfd59,
   /** [i32, v128] -> [ ] | stores a single 32-bit lane to memory */
   v128_store32_lane = 0xfd5a,
   /** [i32, v128] -> [ ] | stores a single 64-bit lane to memory */
   v128_store64_lane = 0xfd5b,
   /** [i32] -> [v128] | loads 32-bits into lane 0, sets others to 0 */
   v128_load32_zero = 0xfd5c,
   /** [i32] -> [v128] | loads 64-bits into lane 0, sets others to 0 */
   v128_load64_zero = 0xfd5d,

   // -------------------------------------------------------------------------

   /** [v128, v128] -> [v128] | selects lanes from two vectors using 16 immediate bytes */
   i8x16_shuffle = 0xfd0d,
   /** [v128, v128] -> [v128] | selects lanes from the first vector using indices in the second vector */
   i8x16_swizzle = 0xfd0e,
   /** [i32] -> [v128] | fills all 16 lanes with an i32 value */
   i8x16_splat = 0xfd0f,
   /** [v128] -> [i32] | extracts a lane as a signed i32 */
   i8x16_extract_lane_s = 0xfd15,
   /** [v128] -> [i32] | extracts a lane as an unsigned i32 */
   i8x16_extract_lane_u = 0xfd16,
   /** [v128, i32] -> [v128] | replaces a lane with an i32 value */
   i8x16_replace_lane = 0xfd17,
   /** [v128, v128] -> [v128] | lane-wise equality mask */
   i8x16_eq = 0xfd23,
   /** [v128, v128] -> [v128] | lane-wise inequality mask */
   i8x16_ne = 0xfd24,
   /** [v128, v128] -> [v128] | lane-wise signed less-than mask */
   i8x16_lt_s = 0xfd25,
   /** [v128, v128] -> [v128] | lane-wise unsigned less-than mask */
   i8x16_lt_u = 0xfd26,
   /** [v128, v128] -> [v128] | lane-wise signed greater-than mask */
   i8x16_gt_s = 0xfd27,
   /** [v128, v128] -> [v128] | lane-wise unsigned greater-than mask */
   i8x16_gt_u = 0xfd28,
   /** [v128, v128] -> [v128] | lane-wise signed less-than-or-equal mask */
   i8x16_le_s = 0xfd29,
   /** [v128, v128] -> [v128] | lane-wise unsigned less-than-or-equal mask */
   i8x16_le_u = 0xfd2a,
   /** [v128, v128] -> [v128] | lane-wise signed greater-than-or-equal mask */
   i8x16_ge_s = 0xfd2b,
   /** [v128, v128] -> [v128] | lane-wise unsigned greater-than-or-equal mask */
   i8x16_ge_u = 0xfd2c,
   /** [v128] -> [v128] | lane-wise absolute value */
   i8x16_abs = 0xfd60,
   /** [v128] -> [v128] | lane-wise negation */
   i8x16_neg = 0xfd61,
   /** [v128] -> [v128] | count population (set bits) per lane */
   i8x16_popcnt = 0xfd62,
   /** [v128] -> [i32] | returns 1 if all lanes are non-zero, else 0 */
   i8x16_all_true = 0xfd63,
   /** [v128] -> [i32] | extracts high bit of each lane as a mask */
   i8x16_bitmask = 0xfd64,
   /** [v128, v128] -> [v128] | narrow i16x8 to i8x16 (signed saturation) */
   i8x16_narrow_i16x8_s = 0xfd65,
   /** [v128, v128] -> [v128] | narrow i16x8 to i8x16 (unsigned saturation) */
   i8x16_narrow_i16x8_u = 0xfd66,
   /** [v128, i32] -> [v128] | lane-wise shift left */
   i8x16_shl = 0xfd6b,
   /** [v128, i32] -> [v128] | lane-wise arithmetic shift right */
   i8x16_shr_s = 0xfd6c,
   /** [v128, i32] -> [v128] | lane-wise logical shift right */
   i8x16_shr_u = 0xfd6d,
   /** [v128, v128] -> [v128] | lane-wise addition */
   i8x16_add = 0xfd6e,
   /** [v128, v128] -> [v128] | lane-wise saturating addition (signed) */
   i8x16_add_sat_s = 0xfd6f,
   /** [v128, v128] -> [v128] | lane-wise saturating addition (unsigned) */
   i8x16_add_sat_u = 0xfd70,
   /** [v128, v128] -> [v128] | lane-wise subtraction */
   i8x16_sub = 0xfd71,
   /** [v128, v128] -> [v128] | lane-wise saturating subtraction (signed) */
   i8x16_sub_sat_s = 0xfd72,
   /** [v128, v128] -> [v128] | lane-wise saturating subtraction (unsigned) */
   i8x16_sub_sat_u = 0xfd73,
   /** [v128, v128] -> [v128] | lane-wise signed minimum */
   i8x16_min_s = 0xfd76,
   /** [v128, v128] -> [v128] | lane-wise unsigned minimum */
   i8x16_min_u = 0xfd77,
   /** [v128, v128] -> [v128] | lane-wise signed maximum */
   i8x16_max_s = 0xfd78,
   /** [v128, v128] -> [v128] | lane-wise unsigned maximum */
   i8x16_max_u = 0xfd79,
   /** [v128, v128] -> [v128] | lane-wise averaging (unsigned) */
   i8x16_avgr_u = 0xfd7b,

   // -------------------------------------------------------------------------

   /** [i32] -> [v128] | fills all 8 lanes with an i32 value */
   i16x8_splat = 0xfd10,
   /** [v128] -> [i32] | extracts a lane as a signed i32 */
   i16x8_extract_lane_s = 0xfd18,
   /** [v128] -> [i32] | extracts a lane as an unsigned i32 */
   i16x8_extract_lane_u = 0xfd19,
   /** [v128, i32] -> [v128] | replaces a lane with an i32 value */
   i16x8_replace_lane = 0xfd1a,
   /** [v128, v128] -> [v128] | lane-wise equality mask */
   i16x8_eq = 0xfd2d,
   /** [v128, v128] -> [v128] | lane-wise inequality mask */
   i16x8_ne = 0xfd2e,
   /** [v128, v128] -> [v128] | lane-wise signed less-than mask */
   i16x8_lt_s = 0xfd2f,
   /** [v128, v128] -> [v128] | lane-wise unsigned less-than mask */
   i16x8_lt_u = 0xfd30,
   /** [v128, v128] -> [v128] | lane-wise signed greater-than mask */
   i16x8_gt_s = 0xfd31,
   /** [v128, v128] -> [v128] | lane-wise unsigned greater-than mask */
   i16x8_gt_u = 0xfd32,
   /** [v128, v128] -> [v128] | lane-wise signed less-than-or-equal mask */
   i16x8_le_s = 0xfd33,
   /** [v128, v128] -> [v128] | lane-wise unsigned less-than-or-equal mask */
   i16x8_le_u = 0xfd34,
   /** [v128, v128] -> [v128] | lane-wise signed greater-than-or-equal mask */
   i16x8_ge_s = 0xfd35,
   /** [v128, v128] -> [v128] | lane-wise unsigned greater-than-or-equal mask */
   i16x8_ge_u = 0xfd36,
   /** [v128] -> [v128] | lane-wise absolute value */
   i16x8_abs = 0xfd80,
   /** [v128] -> [v128] | lane-wise negation */
   i16x8_neg = 0xfd81,
   /** [v128, v128] -> [v128] | saturating rounding multiplication (Q15 format) */
   i16x8_q15mulr_sat_s = 0xfd82,
   /** [v128] -> [i32] | returns 1 if all lanes are non-zero, else 0 */
   i16x8_all_true = 0xfd83,
   /** [v128] -> [i32] | extracts high bit of each lane as a mask */
   i16x8_bitmask = 0xfd84,
   /** [v128, v128] -> [v128] | narrow two i32x4 to i16x8 (signed saturation) */
   i16x8_narrow_i32x4_s = 0xfd85,
   /** [v128, v128] -> [v128] | narrow two i32x4 to i16x8 (unsigned saturation) */
   i16x8_narrow_i32x4_u = 0xfd86,
   /** [v128] -> [v128] | extend low i8x16 lanes to signed i16x8 */
   i16x8_extend_low_i8x16_s = 0xfd87,
   /** [v128] -> [v128] | extend high i8x16 lanes to signed i16x8 */
   i16x8_extend_high_i8x16_s = 0xfd88,
   /** [v128] -> [v128] | extend low i8x16 lanes to unsigned i16x8 */
   i16x8_extend_low_i8x16_u = 0xfd89,
   /** [v128] -> [v128] | extend high i8x16 lanes to unsigned i16x8 */
   i16x8_extend_high_i8x16_u = 0xfd8a,
   /** [v128, i32] -> [v128] | lane-wise shift left */
   i16x8_shl = 0xfd8b,
   /** [v128, i32] -> [v128] | lane-wise arithmetic shift right */
   i16x8_shr_s = 0xfd8c,
   /** [v128, i32] -> [v128] | lane-wise logical shift right */
   i16x8_shr_u = 0xfd8d,
   /** [v128, v128] -> [v128] | lane-wise addition */
   i16x8_add = 0xfd8e,
   /** [v128, v128] -> [v128] | lane-wise saturating addition (signed) */
   i16x8_add_sat_s = 0xfd8f,
   /** [v128, v128] -> [v128] | lane-wise saturating addition (unsigned) */
   i16x8_add_sat_u = 0xfd90,
   /** [v128, v128] -> [v128] | lane-wise subtraction */
   i16x8_sub = 0xfd91,
   /** [v128, v128] -> [v128] | lane-wise saturating subtraction (signed) */
   i16x8_sub_sat_s = 0xfd92,
   /** [v128, v128] -> [v128] | lane-wise saturating subtraction (unsigned) */
   i16x8_sub_sat_u = 0xfd93,
   /** [v128, v128] -> [v128] | lane-wise multiplication */
   i16x8_mul = 0xfd95,
   /** [v128, v128] -> [v128] | lane-wise signed minimum */
   i16x8_min_s = 0xfd96,
   /** [v128, v128] -> [v128] | lane-wise unsigned minimum */
   i16x8_min_u = 0xfd97,
   /** [v128, v128] -> [v128] | lane-wise signed maximum */
   i16x8_max_s = 0xfd98,
   /** [v128, v128] -> [v128] | lane-wise unsigned maximum */
   i16x8_max_u = 0xfd99,
   /** [v128, v128] -> [v128] | lane-wise averaging (unsigned) */
   i16x8_avgr_u = 0xfd9b,
   /** [v128, v128] -> [v128] | widening multiplication of low i8x16 lanes (signed) */
   i16x8_extmul_low_i8x16_s = 0xfd9c,
   /** [v128, v128] -> [v128] | widening multiplication of high i8x16 lanes (signed) */
   i16x8_extmul_high_i8x16_s = 0xfd9d,
   /** [v128, v128] -> [v128] | widening multiplication of low i8x16 lanes (unsigned) */
   i16x8_extmul_low_i8x16_u = 0xfd9e,
   /** [v128, v128] -> [v128] | widening multiplication of high i8x16 lanes (unsigned) */
   i16x8_extmul_high_i8x16_u = 0xfd9f,
   /** [v128] -> [v128] | pairwise addition of adjacent i8x16 lanes (signed) */
   i16x8_extadd_pairwise_i8x16_s = 0xfd7c,
   /** [v128] -> [v128] | pairwise addition of adjacent i8x16 lanes (unsigned) */
   i16x8_extadd_pairwise_i8x16_u = 0xfd7d,

   // -------------------------------------------------------------------------

   /** [t*] -> [structref] | allocates a new struct. pops field values from stack (immediate: typeidx) */
   struct_new = 0xfb00,
   /** [ ] -> [structref] | allocates a struct with default values (0/null) (immediate: typeidx) */
   struct_new_default = 0xfb01,
   /** [structref] -> [t] | reads a field from a struct (immediate: typeidx, fieldidx) */
   struct_get = 0xfb02,
   /** [structref] -> [i32] | reads and sign-extends an i8/i16 field (immediate: typeidx, fieldidx) */
   struct_get_s = 0xfb03,
   /** [structref] -> [i32] | reads and zero-extends an i8/i16 field (immediate: typeidx, fieldidx) */
   struct_get_u = 0xfb04,
   /** [structref, t] -> [ ] | Writes a value to a struct field (immediate: typeidx, fieldidx) */
   struct_set = 0xfb05,

   /** [i32, t] -> [arrayref] | allocates an array. pops length and initial value (immediate: typeidx) */
   array_new = 0xfb06,
   /** [i32] -> [arrayref] | allocates an array with default values (immediate: typeidx) */
   array_new_default = 0xfb07,
   /** [t*] -> [arrayref] | allocates an array from a fixed number of stack values (immediate: typeidx, size) */
   array_new_fixed = 0xfb08,
   /** [i32, i32] -> [arrayref] | allocates an array from a data segment (immediate: typeidx, dataidx) */
   array_new_data = 0xfb09,
   /** [i32, i32] -> [arrayref] | allocates an array from an element segment (immediate: typeidx, elemidx) */
   array_new_elem = 0xfb0a,
   /** [arrayref, i32] -> [t] | reads an element from an array (immediate: typeidx) */
   array_get = 0xfb0b,
   /** [arrayref, i32] -> [i32] | reads and sign-extends an i8/i16 element (immediate: typeidx) */
   array_get_s = 0xfb0c,
   /** [arrayref, i32] -> [i32] | reads and zero-extends an i8/i16 element (immediate: typeidx) */
   array_get_u = 0xfb0d,
   /** [arrayref, i32, t] -> [ ] | writes an element to an array (immediate: typeidx) */
   array_set = 0xfb0e,
   /** [arrayref] -> [i32] | returns the length of an array */
   array_len = 0xfb0f,
   /** [arrayref, i32, t, i32] -> [ ] | fills an array range with a value (immediate: typeidx) */
   array_fill = 0xfb10,
   /** [arrayref, i32, arrayref, i32, i32] -> [ ] | copies elements between arrays (immediate: typeidx, typeidx) */
   array_copy = 0xfb11,
   /** [arrayref, i32, i32, i32] -> [ ] | initializes an array range from a data segment (immediate: typeidx, dataidx) */
   array_init_data = 0xfb12,
   /** [arrayref, i32, i32, i32] -> [ ] | initializes an array range from an element segment (immediate: typeidx, elemidx) */
   array_init_elem = 0xfb13,

   /** [ref] -> [i32] | checks if a reference is non-null and of a specific type (immediate: heaptype) */
   ref_test = 0xfb14,
   /** [ref] -> [ref] | casts a reference to a type. Traps if invalid/null (immediate: heaptype) */
   ref_cast = 0xfb16,

   /** [ref] -> [ref] (if match) or [ref] -> [ref] (if no match) | branch if reference matches type (immediate: label, cast_flags, type, type) */
   br_on_cast = 0xfb18,
   /** [ref] -> [ref] (if no match) or [ref] -> [ref] (if match) | branch if reference does NOT match type (immediate: label, cast_flags, type, type) */
   br_on_cast_fail = 0xfb19,

   /** [anyref] -> [externref] | Converts anyref to externref */
   any_convert_extern = 0xfb1a,
   /** [externref] -> [anyref] | Converts externref to anyref */
   extern_convert_any = 0xfb1b,

   /** [i32] -> [i31ref] | creates a 31-bit unboxed integer reference */
   ref_i31 = 0xfb1c,
   /** [i31ref] -> [i32] | extracts value (sign-extended) */
   i31_get_s = 0xfb1d,
   /** [i31ref] -> [i32] | extracts value (zero-extended) */
   i31_get_u = 0xfb1e,

   /** [t*] -> [ ] | Throws an exception defined by the tag (immediate: tagidx) */
   throw = 0x08,
   /** [ ] -> [t*] | Finalized eh block. defines a table of catch clauses for exceptions (immediate: blocktype, vector<catch_clause>) */
   try_table = 0x1f,
   /** [exnref] -> [ ] | rethrows an exception reference caught by catch_ref */
   throw_ref = 0x0a,

   // -------------------------------------------------------------------------

   /** [i32 addr, i32 count] -> [i32 count_woken] | wakes up threads waiting on a specific address (wasm 3.0 / threads proposal) */
   memory_atomic_notify = 0xfe00,
   /** [i32 addr, i32 expected, i64 timeout] -> [i32 result] | waits on address if value matches (returns 0=ok, 1=not-equal, 2=timed-out) (wasm 3.0 / threads proposal) */
   memory_atomic_wait32 = 0xfe01,
   /** [i32 addr, i64 expected, i64 timeout] -> [i32 result] | waits on address if value matches (returns 0=ok, 1=not-equal, 2=timed-out) (wasm 3.0 / threads proposal) */
   memory_atomic_wait64 = 0xfe02,

   /** [ ] -> [nullref] | pushes a null reference of a specific type (immediate: heaptype) */
   ref_null = 0xd0,
   /** [ref] -> [i32] | returns 1 if reference is null, else 0 */
   ref_is_null = 0xd1,
   /** [ref, ref] -> [i32] | returns 1 if references are identical */
   ref_eq = 0xd3,
   /** [ref] -> [ref] | traps if null, else returns non-null reference */
   ref_as_non_null = 0xd4,
   /** [ref] -> [ ] | branch to label if null (immediate: labelidx) */
   br_on_null = 0xd5,
   /** [ref] -> [ ] | branch to label if not null (immediate: labelidx) */
   br_on_non_null = 0xd6,
}

/**
 * defines the immediate values (arguments) for specific WebAssembly instructions
 */
export interface KnownImmediates {
   [Opcodes.block]: [BlockType];
   [Opcodes.loop]: [BlockType];
   [Opcodes.if]: [BlockType];
   [Opcodes.br]: [label_idx: number];
   [Opcodes.br_if]: [label_idx: number];
   [Opcodes.br_table]: [labels: number[], default_label: number];
   [Opcodes.call]: [func_idx: number];
   [Opcodes.call_indirect]: [type_idx: number, table_idx: number];
   [Opcodes.return_call]: [func_idx: number];
   [Opcodes.return_call_indirect]: [type_idx: number, table_idx: number];
   [Opcodes.call_ref]: [type_idx: number];
   [Opcodes.return_call_ref]: [type_idx: number];
   [Opcodes.ref_func]: [func_idx: number];

   // -------------------------------------------------------------------------

   [Opcodes.local_get]: [local_idx: number];
   [Opcodes.local_set]: [local_idx: number];
   [Opcodes.local_tee]: [local_idx: number];
   [Opcodes.global_get]: [global_idx: number];
   [Opcodes.global_set]: [global_idx: number];
   [Opcodes.table_get]: [table_idx: number];
   [Opcodes.table_set]: [table_idx: number];
   [Opcodes.table_copy]: [dst: number, src: number];
   [Opcodes.table_init]: [elem_idx: number, table_idx: number];
   [Opcodes.table_grow]: [table_idx: number];
   [Opcodes.table_size]: [table_idx: number];
   [Opcodes.table_fill]: [table_idx: number];
   [Opcodes.elem_drop]: [elem_idx: number];

   // -------------------------------------------------------------------------

   [Opcodes.memory_size]: [mem_idx: number];
   [Opcodes.memory_grow]: [mem_idx: number];
   [Opcodes.memory_init]: [data_idx: number, mem_idx: number];
   [Opcodes.data_drop]: [data_idx: number];
   [Opcodes.memory_copy]: [dst_mem: number, src_mem: number];
   [Opcodes.memory_fill]: [mem_idx: number];

   // -------------------------------------------------------------------------

   [Opcodes.i32_const]: [value: number];
   [Opcodes.i32_load]: [align: number, offset: number];
   [Opcodes.i32_load8_s]: [align: number, offset: number];
   [Opcodes.i32_load8_u]: [align: number, offset: number];
   [Opcodes.i32_load16_s]: [align: number, offset: number];
   [Opcodes.i32_load16_u]: [align: number, offset: number];
   [Opcodes.i32_store]: [align: number, offset: number];
   [Opcodes.i32_store8]: [align: number, offset: number];
   [Opcodes.i32_store16]: [align: number, offset: number];
   [Opcodes.i32_atomic_load]: [align: number, offset: number];
   [Opcodes.i32_atomic_store]: [align: number, offset: number];
   [Opcodes.i32_atomic_rmw_add]: [align: number, offset: number];
   [Opcodes.i32_atomic_rmw_sub]: [align: number, offset: number];
   [Opcodes.i32_atomic_rmw_and]: [align: number, offset: number];
   [Opcodes.i32_atomic_rmw_or]: [align: number, offset: number];
   [Opcodes.i32_atomic_rmw_xor]: [align: number, offset: number];
   [Opcodes.i32_atomic_rmw_xchg]: [align: number, offset: number];
   [Opcodes.i32_atomic_rmw_cmpxchg]: [align: number, offset: number];
   [Opcodes.i32x4_extract_lane]: [lane: number];
   [Opcodes.i32x4_replace_lane]: [lane: number];

   // -------------------------------------------------------------------------

   [Opcodes.i64_const]: [value: bigint];
   [Opcodes.i64_load]: [align: number, offset: number];
   [Opcodes.i64_load8_s]: [align: number, offset: number];
   [Opcodes.i64_load8_u]: [align: number, offset: number];
   [Opcodes.i64_load16_s]: [align: number, offset: number];
   [Opcodes.i64_load16_u]: [align: number, offset: number];
   [Opcodes.i64_load32_s]: [align: number, offset: number];
   [Opcodes.i64_load32_u]: [align: number, offset: number];
   [Opcodes.i64_store]: [align: number, offset: number];
   [Opcodes.i64_store8]: [align: number, offset: number];
   [Opcodes.i64_store16]: [align: number, offset: number];
   [Opcodes.i64_store32]: [align: number, offset: number];
   [Opcodes.i64_atomic_load]: [align: number, offset: number];
   [Opcodes.i64_atomic_store]: [align: number, offset: number];
   [Opcodes.i64_atomic_rmw_add]: [align: number, offset: number];
   [Opcodes.i64_atomic_rmw_sub]: [align: number, offset: number];
   [Opcodes.i64_atomic_rmw_and]: [align: number, offset: number];
   [Opcodes.i64_atomic_rmw_or]: [align: number, offset: number];
   [Opcodes.i64_atomic_rmw_xor]: [align: number, offset: number];
   [Opcodes.i64_atomic_rmw_xchg]: [align: number, offset: number];
   [Opcodes.i64_atomic_rmw_cmpxchg]: [align: number, offset: number];
   [Opcodes.i64x2_extract_lane]: [lane: number];
   [Opcodes.i64x2_replace_lane]: [lane: number];

   // -------------------------------------------------------------------------

   [Opcodes.f32_const]: [value: number];
   [Opcodes.f32_load]: [align: number, offset: number];
   [Opcodes.f32_store]: [align: number, offset: number];
   [Opcodes.f32x4_extract_lane]: [lane: number];
   [Opcodes.f32x4_replace_lane]: [lane: number];

   // -------------------------------------------------------------------------

   [Opcodes.f64_const]: [value: number];
   [Opcodes.f64_load]: [align: number, offset: number];
   [Opcodes.f64_store]: [align: number, offset: number];
   [Opcodes.f64x2_extract_lane]: [lane: number];
   [Opcodes.f64x2_replace_lane]: [lane: number];

   // -------------------------------------------------------------------------

   [Opcodes.v128_const]: [bytes: number[] | Uint8Array];
   [Opcodes.v128_load]: [align: number, offset: number];
   [Opcodes.v128_store]: [align: number, offset: number];
   [Opcodes.v128_load8_splat]: [align: number, offset: number];
   [Opcodes.v128_load16_splat]: [align: number, offset: number];
   [Opcodes.v128_load32_splat]: [align: number, offset: number];
   [Opcodes.v128_load64_splat]: [align: number, offset: number];
   [Opcodes.v128_load32_zero]: [align: number, offset: number];
   [Opcodes.v128_load64_zero]: [align: number, offset: number];
   [Opcodes.v128_load8_lane]: [align: number, offset: number, lane: number];
   [Opcodes.v128_load16_lane]: [align: number, offset: number, lane: number];
   [Opcodes.v128_load32_lane]: [align: number, offset: number, lane: number];
   [Opcodes.v128_load64_lane]: [align: number, offset: number, lane: number];
   [Opcodes.v128_store8_lane]: [align: number, offset: number, lane: number];
   [Opcodes.v128_store16_lane]: [align: number, offset: number, lane: number];
   [Opcodes.v128_store32_lane]: [align: number, offset: number, lane: number];
   [Opcodes.v128_store64_lane]: [align: number, offset: number, lane: number];
   [Opcodes.v128_load_8x8_s]: [align: number, offset: number];
   [Opcodes.v128_load_8x8_u]: [align: number, offset: number];
   [Opcodes.v128_load_16x4_s]: [align: number, offset: number];
   [Opcodes.v128_load_16x4_u]: [align: number, offset: number];
   [Opcodes.v128_load_32x2_s]: [align: number, offset: number];
   [Opcodes.v128_load_32x2_u]: [align: number, offset: number];

   // -------------------------------------------------------------------------

   [Opcodes.i8x16_shuffle]: [lanes: number[]];
   [Opcodes.i8x16_extract_lane_s]: [lane: number];
   [Opcodes.i8x16_extract_lane_u]: [lane: number];
   [Opcodes.i8x16_replace_lane]: [lane: number];

   // -------------------------------------------------------------------------

   [Opcodes.i16x8_extract_lane_s]: [lane: number];
   [Opcodes.i16x8_extract_lane_u]: [lane: number];
   [Opcodes.i16x8_replace_lane]: [lane: number];

   // -------------------------------------------------------------------------

   [Opcodes.struct_new]: [type_idx: number];
   [Opcodes.struct_new_default]: [type_idx: number];
   [Opcodes.struct_get]: [type_idx: number, field_idx: number];
   [Opcodes.struct_get_s]: [type_idx: number, field_idx: number];
   [Opcodes.struct_get_u]: [type_idx: number, field_idx: number];
   [Opcodes.struct_set]: [type_idx: number, field_idx: number];
   [Opcodes.array_new]: [type_idx: number];
   [Opcodes.array_new_default]: [type_idx: number];
   [Opcodes.array_new_fixed]: [type_idx: number, length: number];
   [Opcodes.array_new_data]: [type_idx: number, data_idx: number];
   [Opcodes.array_new_elem]: [type_idx: number, elem_idx: number];
   [Opcodes.array_get]: [type_idx: number];
   [Opcodes.array_get_s]: [type_idx: number];
   [Opcodes.array_get_u]: [type_idx: number];
   [Opcodes.array_set]: [type_idx: number];
   [Opcodes.array_len]: [];
   [Opcodes.array_fill]: [type_idx: number];
   [Opcodes.array_copy]: [dst_type_idx: number, src_type_idx: number];
   [Opcodes.array_init_data]: [type_idx: number, data_idx: number];
   [Opcodes.array_init_elem]: [type_idx: number, elem_idx: number];
   [Opcodes.ref_test]: [heap_type: number];
   [Opcodes.ref_cast]: [heap_type: number];
   [Opcodes.br_on_cast]: [label_idx: number, src_heap_type: number, dst_heap_type: number];
   [Opcodes.br_on_cast_fail]: [label_idx: number, src_heap_type: number, dst_heap_type: number];

   // -------------------------------------------------------------------------

   [Opcodes.memory_atomic_notify]: [align: number, offset: number];
   [Opcodes.memory_atomic_wait32]: [align: number, offset: number];
   [Opcodes.memory_atomic_wait64]: [align: number, offset: number];

   // -------------------------------------------------------------------------

   [Opcodes.ref_null]: [heap_type: number];
   [Opcodes.ref_is_null]: [];
   [Opcodes.ref_eq]: [];
   [Opcodes.ref_as_non_null]: [];
   [Opcodes.br_on_null]: [label_idx: number];
   [Opcodes.br_on_non_null]: [label_idx: number];
}

/**
 * maps an opcode to its specific array of immediate values
 */
export type InstructionImmediates = {
   [K in Opcodes]: K extends keyof KnownImmediates ? KnownImmediates[K] : [];
};

/**
 * describes metadata that can be attached to an instruction for buildtime optimizations and tracking
 */
export type WasmInstructionMetadata =
   | { kind: 'func_idx_ref'; }
   | { kind: 'opt_hint', value: string; };

/**
 * represents a single webassembly instruction
 *
 * @template T the specific opcode of the instruction
 */
export interface WasmInstruction<T extends Opcodes = Opcodes> {
   /** the instruction opcode byte(s) */
   opcode: T;
   /** the immediate arguments for this specific instruction */
   immediates: InstructionImmediates[T];
   /** typesafe metadata for buildtime tools */
   metadata?: WasmInstructionMetadata;
}