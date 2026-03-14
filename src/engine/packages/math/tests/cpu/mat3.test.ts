'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/math/tests/cpu/mat3.test.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';
import type { t } from '@eldritch-engine/type-utils/guerrero/markers';

import type { mat3 } from '@self/markers';
import { Mat3, type Mat3Like } from '@self/cpu/mat3';
import { Mat4 } from '@self/cpu/mat4';
import { Quat } from '@self/cpu/quat';

@Reflectable()
export class Mat3TestStruct {
   f!: t<mat3>;
}

describe('mat3', () => {
   let buffer: ArrayBuffer;
   let allocator: TlsfAllocator;
   let struct: Mat3TestStruct;

   before_each(() => {
      buffer = new ArrayBuffer(16384);
      allocator = new TlsfAllocator(buffer);

      // @ts-expect-error - constructor injected by build system
      struct = new Mat3TestStruct(buffer, 0, allocator);
   });

   describe('basic operations', () => {
      it('should initialize to identity', () => {
         struct.f.identity();
         expect(struct.f[0]).to_be(1);
         expect(struct.f[4]).to_be(1);
         expect(struct.f[8]).to_be(1);
         expect(struct.f[1]).to_be(0);
      });

      it('should copy values from another matrix', () => {
         // @ts-expect-error
         const source = new Array(9).fill(0).map((_, i) => i) as Mat3Like;

         struct.f.copy(source);
         expect([...struct.f]).to_equal([0, 1, 2, 3, 4, 5, 6, 7, 8]);
      });
   });

   describe('math operations', () => {
      it('should multiply two matrices', () => {
         struct.f.identity();

         const other = new Mat3().identity();

         struct.f.multiply(other);
         expect(struct.f.equals(other)).to_be(true);

         struct.f.from_scaling([2, 2]);
         other.from_scaling([3, 3]);
         struct.f.multiply(other);

         const expected = new Mat3().from_scaling([6, 6]);
         expect(struct.f.equals(expected)).to_be(true);
      });

      it('should transpose the matrix', () => {
         struct.f.copy([
            1, 2, 3,
            4, 5, 6,
            7, 8, 9
         ] as unknown as Mat3Like);

         struct.f.transpose();

         expect([...struct.f]).to_equal([
            1, 4, 7,
            2, 5, 8,
            3, 6, 9
         ]);
      });

      it('should calculate determinant', () => {
         struct.f.identity();
         expect(struct.f.determinant()).to_be(1);

         struct.f.from_scaling([5, 2]);
         expect(struct.f.determinant()).to_be(10);
      });

      it('should invert the matrix', () => {
         struct.f.from_rotation(Math.PI / 2);
         const original = new Mat3().copy(struct.f);

         struct.f.invert();
         struct.f.multiply(original);

         expect(struct.f.equals_approximately(new Mat3().identity())).to_be(true);
      });
   });

   describe('transformations', () => {
      it('should create translation matrix', () => {
         struct.f.from_translation([10, 20]);
         expect(struct.f[6]).to_be(10);
         expect(struct.f[7]).to_be(20);
      });

      it('should create rotation matrix', () => {
         struct.f.from_rotation(Math.PI);
         expect(struct.f[0]).to_be_close_to(-1, 5);
         expect(struct.f[4]).to_be_close_to(-1, 5);
      });

      it('should create scaling matrix', () => {
         struct.f.from_scaling([5, 10]);
         expect(struct.f[0]).to_be(5);
         expect(struct.f[4]).to_be(10);
      });
   });

   describe('conversions', () => {
      it('should create from Mat4 (extract upper-left 3x3)', () => {
         const m4 = new Mat4().identity();
         m4[0] = 5; m4[1] = 2;
         m4[4] = 3; m4[5] = 9;

         struct.f.from_mat4(m4);
         expect(struct.f[0]).to_be(5);
         expect(struct.f[1]).to_be(2);
         expect(struct.f[3]).to_be(3);
         expect(struct.f[4]).to_be(9);
      });

      it('should create from Quat', () => {
         const q = new Quat().identity();
         q.set_axis_angle([0, 0, 1], Math.PI);

         struct.f.from_quat(q);
         expect(struct.f[0]).to_be_close_to(-1, 5);
         expect(struct.f[4]).to_be_close_to(-1, 5);
      });
   });

   describe('iteration protocols', () => {
      it('should support spreading and for...of', () => {
         struct.f.identity();
         const arr = [...struct.f];

         expect(arr.length).to_be(9);
         expect(arr[0]).to_be(1);
         expect(arr[8]).to_be(1);

         let count = 0;
         for (const _ of struct.f) {
            count++;
         }

         expect(count).to_be(9);
      });
   });
});