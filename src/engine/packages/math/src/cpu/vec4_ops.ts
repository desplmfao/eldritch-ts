'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/math/src/cpu/vec4_ops.ts
 */

import { EPSILON } from '@self/common';

import type { Vec4Like } from '@self/cpu/vec4';
import type { Mat4Like } from '@self/cpu/mat4';

/**
 * sets the components of a vec4 to the given values
 *
 * @param out - the receiving vector
 * @param x - component x
 * @param y - component y
 * @param z - component z
 * @param w - component w
 *
 * @returns `out`
 */
export function set<T extends Vec4Like>(
   out: T,
   //
   x: number,
   y: number,
   z: number,
   w: number
): T {
   out[0] = x;
   out[1] = y;
   out[2] = z;
   out[3] = w;

   return out;
}

/**
 * adds two vec4's
 *
 * @param out - the receiving vector
 * @param a - the first operand
 * @param b - the second operand
 *
 * @returns `out`
 */
export function add<T extends Vec4Like>(
   out: T,
   //
   a: Vec4Like,
   b: Vec4Like
): T {
   out[0] = (a[0] + b[0]);
   out[1] = (a[1] + b[1]);
   out[2] = (a[2] + b[2]);
   out[3] = (a[3] + b[3]);

   return out;
}

/**
 * subtracts vector b from vector a
 *
 * @param out - the receiving vector
 * @param a - the first operand
 * @param b - the second operand
 *
 * @returns `out`
 */
export function subtract<T extends Vec4Like>(
   out: T,
   //
   a: Vec4Like,
   b: Vec4Like
): T {
   out[0] = (a[0] - b[0]);
   out[1] = (a[1] - b[1]);
   out[2] = (a[2] - b[2]);
   out[3] = (a[3] - b[3]);

   return out;
}

/**
 * multiplies two vec4's component-wise
 *
 * @param out - the receiving vector
 * @param a - the first operand
 * @param b - the second operand
 *
 * @returns `out`
 */
export function multiply<T extends Vec4Like>(
   out: T,
   //
   a: Vec4Like,
   b: Vec4Like
): T {
   out[0] = (a[0] * b[0]);
   out[1] = (a[1] * b[1]);
   out[2] = (a[2] * b[2]);
   out[3] = (a[3] * b[3]);

   return out;
}

/**
 * divides two vec4's component-wise
 *
 * @param out - the receiving vector
 * @param a - the first operand
 * @param b - the second operand
 *
 * @returns `out`
 */
export function divide<T extends Vec4Like>(
   out: T,
   //
   a: Vec4Like,
   b: Vec4Like
): T {
   out[0] = (a[0] / b[0]);
   out[1] = (a[1] / b[1]);
   out[2] = (a[2] / b[2]);
   out[3] = (a[3] / b[3]);

   return out;
}

/**
 * scales a vec4 by a scalar number
 *
 * @param out - the receiving vector
 * @param a - the vector to scale
 * @param s - amount to scale the vector by
 *
 * @returns `out`
 */
export function scale<T extends Vec4Like>(
   out: T,
   //
   a: Vec4Like,
   s: number
): T {
   out[0] = (a[0] * s);
   out[1] = (a[1] * s);
   out[2] = (a[2] * s);
   out[3] = (a[3] * s);

   return out;
}

/**
 * calculates the dot product of two vec4's
 *
 * @param a - the first operand
 * @param b - the second operand
 *
 * @returns dot product of a and b
 */
export function dot(
   a: Vec4Like,
   b: Vec4Like
): number {
   return (
      a[0] * b[0]
      + a[1] * b[1]
      + a[2] * b[2]
      + a[3] * b[3]
   );
}

/**
 * calculates the length of a vec4
 *
 * @param a - the vector to calculate length of
 *
 * @returns length of a
 */
export function length(
   a: Vec4Like
): number {
   const x = a[0];
   const y = a[1];
   const z = a[2];
   const w = a[3];

   return Math.sqrt(
      x * x
      + y * y
      + z * z
      + w * w
   );
}

/**
 * calculates the squared length of a vec4
 *
 * @param a - vector to calculate squared length of
 *
 * @returns squared length of a
 */
export function length_sq(
   a: Vec4Like
): number {
   const x = a[0];
   const y = a[1];
   const z = a[2];
   const w = a[3];

   return (
      x * x
      + y * y
      + z * z
      + w * w
   );
}

/**
 * calculates the distance between two vec4's
 *
 * @param a - the first operand
 * @param b - the second operand
 *
 * @returns distance between a and b
 */
export function distance(
   a: Vec4Like,
   b: Vec4Like
): number {
   const x = b[0] - a[0];
   const y = b[1] - a[1];
   const z = b[2] - a[2];
   const w = b[3] - a[3];

   return Math.sqrt(
      x * x
      + y * y
      + z * z
      + w * w
   );
}

/**
 * calculates the squared distance between two vec4's
 *
 * @param a - the first operand
 * @param b - the second operand
 *
 * @returns squared distance between a and b
 */
export function distance_sq(
   a: Vec4Like,
   b: Vec4Like
): number {
   const x = b[0] - a[0];
   const y = b[1] - a[1];
   const z = b[2] - a[2];
   const w = b[3] - a[3];

   return (
      x * x
      + y * y
      + z * z
      + w * w
   );
}

/**
 * normalizes a vec4
 *
 * @param out - the receiving vector
 * @param a - the vector to normalize
 *
 * @returns `out`
 */
export function normalize<T extends Vec4Like>(
   out: T,
   //
   a: Vec4Like
): T {
   const len = length(a);

   if (len > 0) {
      const inv_len = 1 / len;

      out[0] = (a[0] * inv_len);
      out[1] = (a[1] * inv_len);
      out[2] = (a[2] * inv_len);
      out[3] = (a[3] * inv_len);
   }

   return out;
}

/**
 * negates the components of a vec4
 *
 * @param out - the receiving vector
 * @param a - the vector to negate
 *
 * @returns `out`
 */
export function negate<T extends Vec4Like>(
   out: T,
   //
   a: Vec4Like
): T {
   out[0] = -a[0];
   out[1] = -a[1];
   out[2] = -a[2];
   out[3] = -a[3];

   return out;
}

/**
 * copies the values from one vec4 to another
 *
 * @param out - the receiving vector
 * @param a - the source vector
 *
 * @returns `out`
 */
export function copy<T extends Vec4Like>(
   out: T,
   a: Vec4Like
): T {
   out[0] = a[0];
   out[1] = a[1];
   out[2] = a[2];
   out[3] = a[3];

   return out;
}

/**
 * returns whether or not the vectors have approximately the same elements
 *
 * @param a - the first vector
 * @param b - the second vector
 *
 * @returns true if the vectors are approximately equal
 */
export function equals_approximately(
   a: Vec4Like,
   b: Vec4Like
): boolean {
   return (
      Math.abs(a[0] - b[0]) <= EPSILON * Math.max(1.0, Math.abs(a[0]), Math.abs(b[0]))
      && Math.abs(a[1] - b[1]) <= EPSILON * Math.max(1.0, Math.abs(a[1]), Math.abs(b[1]))
      && Math.abs(a[2] - b[2]) <= EPSILON * Math.max(1.0, Math.abs(a[2]), Math.abs(b[2]))
      && Math.abs(a[3] - b[3]) <= EPSILON * Math.max(1.0, Math.abs(a[3]), Math.abs(b[3]))
   );
}

/**
 * returns whether or not the vectors have exactly the same elements
 *
 * @param a - the first vector
 * @param b - the second vector
 *
 * @returns true if the vectors are equal
 */
export function equals(
   a: Vec4Like,
   b: Vec4Like
): boolean {
   return (
      a[0] === b[0]
      && a[1] === b[1]
      && a[2] === b[2]
      && a[3] === b[3]
   );
}

/**
 * performs a linear interpolation between two vec4's
 *
 * @param out - the receiving vector
 * @param a - the first operand
 * @param b - the second operand
 * @param t - interpolation amount, in the range [0-1]
 *
 * @returns `out`
 */
export function lerp<T extends Vec4Like>(
   out: T,
   //
   a: Vec4Like,
   b: Vec4Like,
   t: number
): T {
   out[0] = (a[0] + t * (b[0] - a[0]));
   out[1] = (a[1] + t * (b[1] - a[1]));
   out[2] = (a[2] + t * (b[2] - a[2]));
   out[3] = (a[3] + t * (b[3] - a[3]));

   return out;
}

/**
 * returns the component-wise minimum of two vectors
 *
 * @param out - the receiving vector
 * @param a - the first operand
 * @param b - the second operand
 *
 * @returns `out`
 */
export function min<T extends Vec4Like>(
   out: T,
   //
   a: Vec4Like,
   b: Vec4Like
): T {
   out[0] = Math.min(a[0], b[0]);
   out[1] = Math.min(a[1], b[1]);
   out[2] = Math.min(a[2], b[2]);
   out[3] = Math.min(a[3], b[3]);

   return out;
}

/**
 * returns the component-wise maximum of two vectors
 *
 * @param out - the receiving vector
 * @param a - the first operand
 * @param b - the second operand
 *
 * @returns `out`
 */
export function max<T extends Vec4Like>(
   out: T,
   //
   a: Vec4Like,
   b: Vec4Like
): T {
   out[0] = Math.max(a[0], b[0]);
   out[1] = Math.max(a[1], b[1]);
   out[2] = Math.max(a[2], b[2]);
   out[3] = Math.max(a[3], b[3]);

   return out;
}

/**
 * transforms the vec4 with a mat4
 *
 * @param out - the receiving vector
 * @param v - the vector to transform
 * @param m - matrix to transform with
 *
 * @returns `out`
 */
export function transform_mat4<T extends Vec4Like>(
   out: T,
   //
   v: Vec4Like,
   m: Mat4Like
): T {
   const x = v[0];
   const y = v[1];
   const z = v[2];
   const w = v[3];

   out[0] = (m[0] * x + m[4] * y + m[8] * z + m[12] * w);
   out[1] = (m[1] * x + m[5] * y + m[9] * z + m[13] * w);
   out[2] = (m[2] * x + m[6] * y + m[10] * z + m[14] * w);
   out[3] = (m[3] * x + m[7] * y + m[11] * z + m[15] * w);

   return out;
}