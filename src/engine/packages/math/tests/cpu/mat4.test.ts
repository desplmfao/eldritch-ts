'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/math/tests/cpu/mat4.test.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';
import type { t } from '@eldritch-engine/type-utils/guerrero/markers';

import type { mat4 } from '@self/markers';
import { Mat4, type Mat4Like } from '@self/cpu/mat4';
import { Quat } from '@self/cpu/quat';

@Reflectable()
export class Mat4TestStruct {
   f!: t<mat4>;
}

describe('mat4 (exhaustive)', () => {
   let buffer: ArrayBuffer;
   let allocator: TlsfAllocator;
   let struct: Mat4TestStruct;

   before_each(() => {
      buffer = new ArrayBuffer(16384);
      allocator = new TlsfAllocator(buffer);

      // @ts-expect-error
      struct = new Mat4TestStruct(buffer, 0, allocator);
   });

   describe('basic operations', () => {
      it('should initialize to identity', () => {
         struct.f.identity();
         expect(struct.f[0]).to_be(1);
         expect(struct.f[5]).to_be(1);
         expect(struct.f[10]).to_be(1);
         expect(struct.f[15]).to_be(1);
         expect(struct.f[12]).to_be(0);
      });
   });

   describe('3d transformations', () => {
      it('should translate', () => {
         struct.f.identity().translate([10, 20, 30]);
         expect(struct.f[12]).to_be(10);
         expect(struct.f[13]).to_be(20);
         expect(struct.f[14]).to_be(30);
      });

      it('should scale', () => {
         struct.f.identity().scale([2, 3, 4]);
         expect(struct.f[0]).to_be(2);
         expect(struct.f[5]).to_be(3);
         expect(struct.f[10]).to_be(4);
      });

      it('should rotate around X axis', () => {
         struct.f.identity().rotate_x(Math.PI); // 180 deg
         expect(struct.f[5]).to_be_close_to(-1, 5); // cos(pi)
         expect(struct.f[10]).to_be_close_to(-1, 5);
      });

      it('should rotate around arbitrary axis', () => {
         struct.f.identity().rotate(Math.PI, [0, 1, 0]);
         expect(struct.f[0]).to_be_close_to(-1, 5);
         expect(struct.f[10]).to_be_close_to(-1, 5);
      });

      it('should create from quaternion', () => {
         const q = new Quat().identity();
         q.set_axis_angle([1, 0, 0], Math.PI / 2);

         struct.f.from_quat(q);
         expect(struct.f[5]).to_be_close_to(0, 5);
         expect(struct.f[6]).to_be_close_to(1, 5);
      });
   });

   describe('projections & views', () => {
      it('should generate perspective matrix', () => {
         const fovy = Math.PI / 4;
         const aspect = 16 / 9;
         const near = 0.1;
         const far = 1000;

         struct.f.perspective(fovy, aspect, near, far);

         // Basic sanity checks for perspective projection
         expect(struct.f[11]).to_be(-1); // Perspective W-divider
         expect(struct.f[10]).to_be_less_than(0); // Near/Far mapping
         expect(struct.f[15]).to_be(0);
      });

      it('should generate ortho matrix', () => {
         struct.f.ortho(-1, 1, -1, 1, 0.1, 100);
         expect(struct.f[15]).to_be(1);
         expect(struct.f[0]).to_be(1); // 2 / (right - left)
      });

      it('should generate look_at matrix', () => {
         const eye = [0, 0, 10] as [number, number, number];
         const center = [0, 0, 0] as [number, number, number];
         const up = [0, 1, 0] as [number, number, number];

         struct.f.look_at(eye, center, up);

         // looking from +Z to origin, eye is at (0,0,10)
         // The translation part should represent the eye position inverted in view space
         expect(struct.f[14]).to_be_close_to(-10, 5);
      });
   });

   describe('math properties', () => {
      it('should invert complex transforms', () => {
         struct.f.identity()
            .translate([1, 2, 3])
            .rotate_x(0.5);

         const original = new Mat4().copy(struct.f);
         struct.f.invert();
         struct.f.multiply(original);

         expect(struct.f.equals_approximately(new Mat4().identity())).to_be(true);
      });

      it('should calculate determinant', () => {
         struct.f.identity().scale([2, 2, 2]);
         expect(struct.f.determinant()).to_be(8); // 2 * 2 * 2 * 1
      });
   });

   describe('iteration & equality', () => {
      it('should check approximate equality', () => {
         struct.f.identity();
         const other = new Mat4().identity();
         other[0] = 1.00000001;

         expect(struct.f.equals_approximately(other)).to_be(true);
         expect(struct.f.equals(other)).to_be(false);
      });

      it('should spread into array', () => {
         struct.f.identity();
         const arr = [...struct.f];
         expect(arr.length).to_be(16);
      });
   });
});