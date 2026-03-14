'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/type-utils/src/guerrero/markers.ts
 */

import type { OmitGuerreroBrand, IView } from '@self/guerrero/index';

import type {
   IGuerreroArray,
   IGuerreroFixedArray,
   IGuerreroMap,
   IGuerreroSet,
   IGuerreroSparseSet
} from '@self/guerrero/interfaces';

export type GuerreroBlobType<T> =
   T extends u8 ? Uint8Array
   : T extends u16 ? Uint16Array
   : T extends u32 ? Uint32Array
   : T extends u64 ? BigUint64Array
   : T extends i8 ? Int8Array
   : T extends i16 ? Int16Array
   : T extends i32 ? Int32Array
   : T extends i64 ? BigInt64Array
   : T extends f32 ? Float32Array
   : T extends f64 ? Float64Array
   : Uint8Array;

export type GuerreroTypedArrayToPrimitive<A> =
   A extends Uint8Array ? u8
   : A extends Uint16Array ? u16
   : A extends Uint32Array ? u32
   : A extends BigUint64Array ? u64
   : A extends Int8Array ? i8
   : A extends Int16Array ? i16
   : A extends Int32Array ? i32
   : A extends BigInt64Array ? i64
   : A extends Float32Array ? f32
   : A extends Float64Array ? f64
   : u8;

export type GuerreroBlobValue<T> = T extends u64 | i64
   ? bigint
   : number;

/**
 * the public-facing interface for a guerrero-managed binary blob view
 */
export interface IGuerreroBlob<T extends valid_numeric = u8> extends IView, Iterable<GuerreroBlobValue<T>> {
   /** access the underlying native TypedArray */
   readonly bytes: GuerreroBlobType<T>;

   /** the number of elements in the blob */
   length: number;

   /** retrieves the numeric value at the specified index */
   get(index: number): GuerreroBlobValue<T> | undefined;

   /** sets the numeric value at the specified index */
   set(index: number, value: GuerreroBlobValue<T>): void;

   /**
    * replaces the blob content with data from a provided array/buffer
    *
    * if sizes mismatch, the blob is resized to match the source
    */
   set(array: ArrayLike<number> | ArrayBufferLike | GuerreroBlobType<T>, offset?: number): void;

   /** zeroes out all elements in the blob without freeing the underlying memory */
   clear(): void;

   /** fills the blob with a static value */
   fill(value: GuerreroBlobValue<T>, start?: number, end?: number): this;

   /** returns a new typed array view of a portion of this blob */
   subarray(begin?: number, end?: number): GuerreroBlobType<T>;

   /** releases the heap memory used by this blob */
   free(): void;

   /** performs a deep copy of data from a native array, buffer, or another view */
   z_$copy_from(source: this | GuerreroBlobType<T> | ArrayLike<number> | ArrayBufferLike): void;

   [Symbol.iterator](): IterableIterator<GuerreroBlobValue<T>>;
   [n: number]: t<T> | undefined;
}

/**
 * recursively unwraps guerrero branded types into their corresponding native javascript types
 *
 * @template T the guerrero type to unwrap
 */
export type t<T> = [T] extends [infer U]
   ? OmitGuerreroBrand<U>
   : never;

/** boolean type stored as a single byte (0 or 1) */
export type bool = boolean & { z_$guerrero: true; z_$kind: 'bool'; };

/** 8-bit unsigned integer type */
export type u8 = number & { z_$guerrero: true; z_$kind: 'u8'; };
/** 16-bit unsigned integer type */
export type u16 = number & { z_$guerrero: true; z_$kind: 'u16'; };
/** 32-bit unsigned integer type */
export type u32 = number & { z_$guerrero: true; z_$kind: 'u32'; };
/** 64-bit unsigned integer type */
export type u64 = bigint & { z_$guerrero: true; z_$kind: 'u64'; };

/** 8-bit signed integer type */
export type i8 = number & { z_$guerrero: true; z_$kind: 'i8'; };
/** 16-bit signed integer type */
export type i16 = number & { z_$guerrero: true; z_$kind: 'i16'; };
/** 32-bit signed integer type */
export type i32 = number & { z_$guerrero: true; z_$kind: 'i32'; };
/** 64-bit signed integer type */
export type i64 = bigint & { z_$guerrero: true; z_$kind: 'i64'; };

/**
 * 32-bit floating point number type
 *
 * the native typescript number type is a f64, f32 will have precision loss compared to typescript numbers
 */
export type f32 = number & { z_$guerrero: true; z_$kind: 'f32'; };

/** 64-bit floating point number type */
export type f64 = number & { z_$guerrero: true; z_$kind: 'f64'; };

/** represents a dynamically allocated, utf-8 encoded string */
export type str = string & { z_$guerrero: true; z_$kind: 'str'; };

/**
 * represents a fixed length inline string buffer
 *
 * if the input string exceeds the provided length, it is truncated
 *
 * shorter strings are padded
 * 
 * @template L - the fixed size in bytes - not character length
 */
export type char<L extends number> = string & { z_$guerrero: true; z_$kind: 'char'; z_$len: L; };

/** @internal */
export type valid_numeric = (u8 | u16 | u32 | u64) | (i8 | i16 | i32 | i64) | (f32 | f64);
/** @internal */
export type valid_prim = valid_numeric | bool;

/** 
 * represents a dynamically allocated raw binary buffer, viewed as a specific TypedArray wrapper
 */
export type blob<T extends valid_numeric = u8> = IGuerreroBlob<T> & { z_$guerrero: true; z_$kind: 'blob'; z_$phantom?: T; };

/**
 * fixed size array type
 */
export type fixed_arr<T, L extends number> = IGuerreroFixedArray<T, L> & { z_$guerrero: true; z_$kind: 'fixed_arr'; z_$phantom?: T; };

/**
 * dynamic size array
 */
export type arr<T> = IGuerreroArray<T> & { z_$guerrero: true; z_$kind: 'arr'; z_$phantom?: T; };

/**
 * a specialized dynamic array where the outer index maps 1:1 to an abstract registry's type_id
 *
 * this allows the inner array to be monomorphic and contiguous without type headers
 */
export type abstract_indexed_arr<T> = IGuerreroArray<T> & { z_$guerrero: true; z_$kind: 'abstract_indexed_arr'; z_$phantom?: T; };

/**
 * dynamic size map
 *
 * @template K - the key type
 * @template V - the value type
 */
export type map<K, V> = IGuerreroMap<K, V> & { z_$guerrero: true; z_$kind: 'map'; z_$phantom?: [K, V]; };

/**
 * dynamic size set
 *
 * @template V - the element type for the set
 */
export type set<V> = IGuerreroSet<V> & { z_$guerrero: true; z_$kind: 'set'; z_$phantom?: V; };

/** sparse set data structure */
export type sparseset = IGuerreroSparseSet & { z_$guerrero: true; z_$kind: 'sparseset'; };

/** represents a weak reference to another guerrero type  */
export type ref<T> = T extends any
   ? (
      OmitGuerreroBrand<T> & {
         z_$guerrero: true;
         z_$kind: 'ref';
         z_$phantom?: T;
      }
   ) | undefined
   : never;