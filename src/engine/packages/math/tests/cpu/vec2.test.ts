'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/math/tests/cpu/vec2.test.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';
import type { t } from '@eldritch-engine/type-utils/guerrero/markers';

import type { vec2, vec2i, vec2u } from '@self/markers';
import { Vec2, type Vec2Like } from '@self/cpu/vec2';
import { Mat3 } from '@self/cpu/mat3';

@Reflectable()
export class Vec2TestStruct {
   f!: t<vec2>;
   i!: t<vec2i>;
   u!: t<vec2u>;
}

describe('vec2', () => {
   let buffer: ArrayBuffer;
   let allocator: TlsfAllocator;
   let struct: Vec2TestStruct;

   before_each(() => {
      buffer = new ArrayBuffer(16384);
      allocator = new TlsfAllocator(buffer);

      // @ts-expect-error
      struct = new Vec2TestStruct(buffer, 0, allocator);
   });

   describe('property getters & setters', () => {
      it('should sync .x/.y with index [0]/[1]', () => {
         struct.f[0] = 10;
         struct.f[1] = 20;
         expect(struct.f.x).to_be(10);
         expect(struct.f.y).to_be(20);

         struct.f.x = 30;
         struct.f.y = 40;
         expect(struct.f[0]).to_be(30);
         expect(struct.f[1]).to_be(40);
      });
   });

   describe('static math operations', () => {
      it('should perform addition (static)', () => {
         struct.f.x = 1;
         struct.f.y = 2;

         const b = [3, 4] as Vec2Like;
         Vec2.add(struct.f, struct.f, b);

         expect(struct.f.x).to_be_close_to(4, 5);
         expect(struct.f.y).to_be_close_to(6, 5);
      });

      it('should perform subtraction (static)', () => {
         struct.f.x = 10;
         struct.f.y = 10;

         Vec2.subtract(struct.f, struct.f, [2, 3]);

         expect(struct.f.x).to_be_close_to(8, 5);
         expect(struct.f.y).to_be_close_to(7, 5);
      });

      it('should perform multiplication (static)', () => {
         struct.f.x = 2;
         struct.f.y = 5;

         Vec2.multiply(struct.f, struct.f, [4, 2]);

         expect(struct.f.x).to_be_close_to(8, 5);
         expect(struct.f.y).to_be_close_to(10, 5);
      });

      it('should perform division (static)', () => {
         struct.f.x = 10;
         struct.f.y = 20;

         Vec2.divide(struct.f, struct.f, [2, 5]);

         expect(struct.f.x).to_be_close_to(5, 5);
         expect(struct.f.y).to_be_close_to(4, 5);
      });

      it('should handle lerp (static)', () => {
         const a = [0, 0] as Vec2Like;
         const b = [10, 20] as Vec2Like;

         Vec2.lerp(struct.f, a, b, 0.5);

         expect(struct.f.x).to_be(5);
         expect(struct.f.y).to_be(10);
      });

      it('should handle negate (static)', () => {
         struct.f.x = 5;
         struct.f.y = -5;

         Vec2.negate(struct.f, struct.f);

         expect(struct.f.x).to_be(-5);
         expect(struct.f.y).to_be(5);
      });
   });

   describe('instance math operations (chainable)', () => {
      it('should perform chainable arithmetic', () => {
         struct.f.x = 1;
         struct.f.y = 1;

         struct.f
            .add([1, 1])
            .scale(5)
            .subtract([2, 2]);

         expect(struct.f.x).to_be_close_to(8, 5);
         expect(struct.f.y).to_be_close_to(8, 5);
      });

      it('should support out parameter in instance methods', () => {
         struct.f.x = 5;
         struct.f.y = 5;

         const other = [0, 0] as Vec2Like;
         // @ts-expect-error
         struct.f.add([1, 1], other);

         expect(struct.f.x).to_be(5);
         expect(other[0]).to_be(6);
         expect(other[1]).to_be(6);
      });
   });

   describe('geometric operations', () => {
      it('should calculate dot product', () => {
         struct.f.x = 2;
         struct.f.y = 3;

         expect(struct.f.dot([4, 5])).to_be(23); // (2 * 4) + (3 * 5)
      });

      it('should calculate magnitude and distance', () => {
         struct.f.x = 3;
         struct.f.y = 4;

         expect(struct.f.magnitude()).to_be_close_to(5, 5);
         expect(struct.f.magnitude_sq()).to_be(25);

         const target = [6, 8] as Vec2Like;
         expect(struct.f.distance(target)).to_be_close_to(5, 5);
      });

      it('should normalize a vector', () => {
         struct.f.x = 10;
         struct.f.y = 0;
         struct.f.normalize();

         expect(struct.f.x).to_be_close_to(1, 5);
         expect(struct.f.y).to_be_close_to(0, 5);
      });

      it('should transform by mat3', () => {
         struct.f.x = 1;
         struct.f.y = 1;

         const m = new Mat3().identity();
         m[6] = 10;
         m[7] = 20;

         struct.f.transform_mat3(m);
         expect(struct.f.x).to_be_close_to(11, 5);
         expect(struct.f.y).to_be_close_to(21, 5);
      });
   });

   describe('iteration protocols', () => {
      it('should support for...of loop', () => {
         struct.f.x = 1.1;
         struct.f.y = 2.2;

         const results: number[] = [];
         for (const val of struct.f) {
            results.push(val);
         }

         expect(results.length).to_be(2);
         expect(results[0]).to_be_close_to(1.1, 5);
         expect(results[1]).to_be_close_to(2.2, 5);
      });

      it('should support array spreading', () => {
         struct.f.x = 7;
         struct.f.y = 8;

         const arr = [...struct.f];
         expect(arr).to_equal([7, 8]);
      });

      it('should provide .entries(), .keys(), and .values()', () => {
         struct.f.x = 9;
         struct.f.y = 10;

         expect([...struct.f.entries()]).to_equal([[0, 9], [1, 10]]);
         expect([...struct.f.keys()]).to_equal([0, 1]);
         expect([...struct.f.values()][0]).to_be_close_to(9, 5);
      });
   });

   describe('edge cases', () => {
      it('should handle normalize on a zero vector', () => {
         struct.f.x = 0;
         struct.f.y = 0;

         expect(() => struct.f.normalize()).not.to_throw();
         expect(struct.f.x).to_be(0);
         expect(struct.f.y).to_be(0);
      });

      it('should handle division by zero', () => {
         struct.f.x = 10;
         struct.f.y = 10;
         struct.f.divide([0, 2]);

         expect(struct.f.x).to_be(Infinity);
         expect(struct.f.y).to_be(5);
      });

      it('should handle equality checks', () => {
         struct.f.x = 1;
         struct.f.y = 1;

         expect(struct.f.equals([1, 1])).to_be(true);
         expect(struct.f.equals_approximately([1.0000001, 1])).to_be(true);
      });

      it('should handle min and max', () => {
         struct.f.x = 10;
         struct.f.y = -10;
         struct.f.min([5, 5]);

         expect(struct.f.x).to_be(5);
         expect(struct.f.y).to_be(-10);

         struct.f.max([20, 20]);
         expect(struct.f.x).to_be(20);
         expect(struct.f.y).to_be(20);
      });
   });

   describe('type-specific variants (vec2i, vec2u)', () => {
      it('should handle negative numbers in vec2i', () => {
         struct.i[0] = -500;
         struct.i[1] = 1000;
         expect(struct.i.x).to_be(-500);

         Vec2.add(struct.i, struct.i, [100, 100]);
         expect(struct.i.x).to_be(-400);
      });

      it('should handle unsigned 32-bit limits in vec2u', () => {
         const MAX_U32 = 4294967295;
         struct.u.x = MAX_U32;
         expect(struct.u.x).to_be(MAX_U32);

         struct.u.x = MAX_U32 + 1;
         expect(struct.u.x).to_be(0);

         struct.u.x = -1;
         expect(struct.u.x).to_be(MAX_U32);
      });
   });
});