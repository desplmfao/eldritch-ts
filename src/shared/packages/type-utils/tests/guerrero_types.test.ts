'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/type-utils/tests/guerrero_types.test.ts
 */

import { describe, it } from '@eldritch-engine/test/index';

import type {
   t,
   //
   u8,
   u16,
   u32,
   u64,
   //
   i8,
   i16,
   i32,
   i64,
   //
   f32, f64,
   //
   bool,
   //
   str,
   char,
   blob,
   ref,
   //
   fixed_arr,
   arr,
   abstract_indexed_arr,
   //
   map,
   set,
   sparseset,
   IGuerreroBlob
} from '@self/guerrero/markers';

import type {
   IGuerreroArray,
   IGuerreroFixedArray,
   IGuerreroMap,
   IGuerreroSet,
   IGuerreroSparseSet
} from '@self/guerrero/interfaces';

import type { FixedIndices } from '@self/index';

type IsEqual<T, U> =
   (<G>() => G extends T ? 1 : 2) extends
   (<G>() => G extends U ? 1 : 2) ? true : false;

function assert_type<T, U>(
   expected?: IsEqual<T, U> extends true ? true : never
) { }

describe('guerrero type unwrapping (t<T>)', () => {
   describe('primitives', () => {
      it('should unwrap unsigned integers', () => {
         assert_type<t<u8>, number>(true);
         assert_type<t<u16>, number>(true);
         assert_type<t<u32>, number>(true);
         assert_type<t<u64>, bigint>(true);
      });

      it('should unwrap signed integers', () => {
         assert_type<t<i8>, number>(true);
         assert_type<t<i16>, number>(true);
         assert_type<t<i32>, number>(true);
         assert_type<t<i64>, bigint>(true);
      });

      it('should unwrap floats', () => {
         assert_type<t<f32>, number>(true);
         assert_type<t<f64>, number>(true);
      });

      it('should unwrap booleans', () => {
         assert_type<t<bool>, boolean>(true);
      });

      it('should unwrap strings', () => {
         assert_type<t<str>, string>(true);
      });

      it('should unwrap fixed length strings (char<L>) to string', () => {
         assert_type<t<char<16>>, string>(true);
      });
   });

   describe('native arrays', () => {
      it('should unwrap flat primitive arrays to IGuerreroArray', () => {
         assert_type<t<u32[]>, IGuerreroArray<number>>(true);
         assert_type<t<str[]>, IGuerreroArray<string>>(true);
         assert_type<t<bool[]>, IGuerreroArray<boolean>>(true);
         assert_type<t<u64[]>, IGuerreroArray<bigint>>(true);
      });

      it('should unwrap nested native arrays (depth 2)', () => {
         assert_type<t<u32[][]>, IGuerreroArray<IGuerreroArray<number>>>(true);
      });

      it('should unwrap deeply nested native arrays (depth 3)', () => {
         assert_type<t<u32[][][]>, IGuerreroArray<IGuerreroArray<IGuerreroArray<number>>>>(true);
      });
   });

   describe('guerrero arrays (arr<T>)', () => {
      it('should unwrap flat arr<T>', () => {
         assert_type<t<arr<u32>>, IGuerreroArray<number>>(true);
         assert_type<t<arr<str>>, IGuerreroArray<string>>(true);
      });

      it('should unwrap nested arr<arr<T>>', () => {
         assert_type<t<arr<arr<f32>>>, IGuerreroArray<IGuerreroArray<number>>>(true);
      });

      it('should unwrap mixed arr<T[]> (array of native arrays)', () => {
         assert_type<t<arr<u32[]>>, IGuerreroArray<IGuerreroArray<number>>>(true);
      });
   });

   describe('abstract indexed arrays (abstract_indexed_arr<T>)', () => {
      it('should unwrap to IGuerreroArray', () => {
         assert_type<t<abstract_indexed_arr<u32>>, IGuerreroArray<number>>(true);
      });

      it('should handle nested abstract indexed arrays', () => {
         assert_type<
            t<abstract_indexed_arr<abstract_indexed_arr<u32>>>,
            IGuerreroArray<IGuerreroArray<number>>
         >(true);
      });
   });

   describe('fixed arrays (fixed_arr<T, L>)', () => {
      it('should unwrap to IGuerreroFixedArray', () => {
         assert_type<t<fixed_arr<u32, 4>>, IGuerreroFixedArray<number, 4> & FixedIndices<number, 4>>(true);
      });

      it('should unwrap nested fixed arrays', () => {
         assert_type<t<fixed_arr<fixed_arr<u32, 2>, 2>>, IGuerreroFixedArray<IGuerreroFixedArray<number, 2>, 2>>(true);
      });

      it('should unwrap fixed array of dynamic arrays', () => {
         assert_type<t<fixed_arr<u32[], 4>>, IGuerreroFixedArray<IGuerreroArray<number>, 4> & FixedIndices<IGuerreroArray<number>, 4>>(true);
      });
   });

   describe('tuples ([T, U, ...])', () => {
      it('should unwrap tuples to standard mutable tuples', () => {
         assert_type<t<[u32, str]>, [number, string]>(true);
         assert_type<t<[f32, f32, f32]>, [number, number, number]>(true);
      });

      it('should unwrap tuples containing complex types', () => {
         assert_type<t<[u32, u32[]]>, [number, IGuerreroArray<number>]>(true);
         assert_type<t<[str, map<str, u32>]>, [string, IGuerreroMap<string, number>]>(true);
      });
   });

   describe('maps (map<K, V>)', () => {
      it('should unwrap primitive maps', () => {
         assert_type<t<map<str, u32>>, IGuerreroMap<string, number>>(true);
         assert_type<t<map<u32, str>>, IGuerreroMap<number, string>>(true);
      });

      it('should unwrap maps with array values', () => {
         assert_type<t<map<str, u32[]>>, IGuerreroMap<string, IGuerreroArray<number>>>(true);
      });

      it('should unwrap maps with fixed array values', () => {
         assert_type<t<map<str, fixed_arr<f32, 3>>>, IGuerreroMap<string, IGuerreroFixedArray<number, 3>>>(true);
      });

      it('should unwrap maps with blob values', () => {
         assert_type<t<map<u32, blob>>, IGuerreroMap<number, IGuerreroBlob<u8>>>(true);
      });
   });

   describe('sets (set<T>)', () => {
      it('should unwrap primitive sets', () => {
         assert_type<t<set<u32>>, IGuerreroSet<number>>(true);
         assert_type<t<set<str>>, IGuerreroSet<string>>(true);
      });

      it('should unwrap sets of complex types', () => {
         assert_type<t<set<u32[]>>, IGuerreroSet<IGuerreroArray<number>>>(true);
      });
   });

   describe('blobs (blob<T>)', () => {
      it('should unwrap default blob to IGuerreroBlob<u8>', () => {
         assert_type<t<blob>, IGuerreroBlob<u8>>(true);
      });

      it('should unwrap typed blobs to their corresponding IGuerreroBlob interface', () => {
         assert_type<t<blob<u8>>, IGuerreroBlob<u8>>(true);
         assert_type<t<blob<u16>>, IGuerreroBlob<u16>>(true);
         assert_type<t<blob<u32>>, IGuerreroBlob<u32>>(true);
         assert_type<t<blob<u64>>, IGuerreroBlob<u64>>(true);

         assert_type<t<blob<i8>>, IGuerreroBlob<i8>>(true);
         assert_type<t<blob<i16>>, IGuerreroBlob<i16>>(true);
         assert_type<t<blob<i32>>, IGuerreroBlob<i32>>(true);
         assert_type<t<blob<i64>>, IGuerreroBlob<i64>>(true);

         assert_type<t<blob<f32>>, IGuerreroBlob<f32>>(true);
         assert_type<t<blob<f64>>, IGuerreroBlob<f64>>(true);
      });
   });

   describe('references (ref<T>)', () => {
      it('should unwrap weak references to their base unwrapped type (optional)', () => {
         assert_type<t<ref<u32>>, number | undefined>(true);
         assert_type<t<ref<str>>, string | undefined>(true);
         assert_type<t<ref<u32[]>>, IGuerreroArray<number> | undefined>(true);
         assert_type<t<ref<fixed_arr<f32, 3>>>, (IGuerreroFixedArray<number, 3> & FixedIndices<number, 3>) | undefined>(true);
      });

      it('should handle references to complex structures (optional)', () => {
         interface MyStruct {
            id: t<u32>;
            data: t<str>;
         }

         type Unwrapped = t<MyStruct>;

         assert_type<t<ref<MyStruct>>, Unwrapped | undefined>(true);
      });
   });

   describe('sparsesets', () => {
      it('should unwrap sparseset interface', () => {
         assert_type<t<sparseset>, IGuerreroSparseSet>(true);
      });
   });

   describe('objects (structs)', () => {
      it('should unwrap object properties', () => {
         type Struct = {
            a: u32,
            b: str,
            c: bool;
         };

         assert_type<t<Struct>, { a: number, b: string, c: boolean; }>(true);
      });

      it('should unwrap nested object properties', () => {
         type Deep = {
            inner: {
               val: f64;
            };
         };

         assert_type<t<Deep>, { inner: { val: number; }; }>(true);
      });

      it('should recursively unwrap objects containing arrays', () => {
         type Complex = {
            list: u32[];
         };

         assert_type<t<Complex>, { list: IGuerreroArray<number>; }>(true);
      });
   });

   describe('unions and optionals', () => {
      it('should unwrap optional primitives', () => {
         assert_type<t<u32 | null>, number | null>(true);
         assert_type<t<u32 | undefined>, number | undefined>(true);
      });

      it('should unwrap unions of primitives', () => {
         assert_type<t<u32 | str>, number | string>(true);
      });

      it('should unwrap unions containing arrays', () => {
         assert_type<t<u32 | u32[]>, number | IGuerreroArray<number>>(true);
      });
   });

   describe('guerrero true recursion', () => {
      it('should handle a class that refers to itself (linked list / tree style)', () => {
         interface Node {
            id: t<u32>;
            next?: t<Node>;
            children: t<arr<Node>>;
         }

         type Result = t<Node>;

         assert_type<Result['id'], number>(true);
         assert_type<Result['next'], Node | undefined>(true);
         assert_type<Result['children'], IGuerreroArray<Node>>(true);
      });

      it('should handle deep primitive nesting independently of object recursion', () => {
         type DeepMap = t<map<str, map<str, map<str, u32>>>>;

         type Expected = IGuerreroMap<string,
            IGuerreroMap<string,
               IGuerreroMap<string, number>
            >
         >;

         assert_type<DeepMap, Expected>(true);
      });

      it('should handle mutual recursion (A -> B -> A)', () => {
         interface A {
            b: t<B>;
         }
         interface B {
            a: t<A>;
         }

         type ResultA = t<A>;

         assert_type<ResultA['b']['a'], A>(true);
      });
   });
});