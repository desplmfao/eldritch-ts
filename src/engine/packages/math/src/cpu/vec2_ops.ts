'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/math/src/cpu/vec2_ops.ts
 */

import { EPSILON } from '@self/common';

import type { Mat3Like } from '@self/cpu/mat3';
import type { Vec2Like } from '@self/cpu/vec2';

/**
 * sets the components of a vec2 to the given values
 *
 * @param out - the receiving vector
 * @param x - component x
 * @param y - component y
 *
 * @returns `out`
 */
export function set<T extends Vec2Like>(
   out: T,
   //
   x: number,
   y: number,
): T {
   out[0] = x;
   out[1] = y;

   return out;
}

/**
 * adds two vec2's
 *
 * @param out - the receiving vector
 * @param a - the first operand
 * @param b - the second operand
 *
 * @returns `out`
 */
export function add<T extends Vec2Like>(
   out: T,
   //
   a: Vec2Like,
   b: Vec2Like
): T {
   out[0] = (a[0] + b[0]);
   out[1] = (a[1] + b[1]);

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
export function subtract<T extends Vec2Like>(
   out: T,
   //
   a: Vec2Like,
   b: Vec2Like
): T {
   out[0] = (a[0] - b[0]);
   out[1] = (a[1] - b[1]);

   return out;
}

/**
 * multiplies two vec2's component-wise
 *
 * @param out - the receiving vector
 * @param a - the first operand
 * @param b - the second operand
 *
 * @returns `out`
 */
export function multiply<T extends Vec2Like>(
   out: T,
   //
   a: Vec2Like,
   b: Vec2Like
): T {
   out[0] = (a[0] * b[0]);
   out[1] = (a[1] * b[1]);

   return out;
}

/**
 * divides two vec2's component-wise
 *
 * @param out - the receiving vector
 * @param a - the first operand
 * @param b - the second operand
 *
 * @returns `out`
 */
export function divide<T extends Vec2Like>(
   out: T,
   //
   a: Vec2Like,
   b: Vec2Like
): T {
   out[0] = (a[0] / b[0]);
   out[1] = (a[1] / b[1]);

   return out;
}

/**
 * scales a vec2 by a scalar number
 *
 * @param out - the receiving vector
 * @param a - the vector to scale
 * @param s - amount to scale the vector by
 *
 * @returns `out`
 */
export function scale<T extends Vec2Like>(
   out: T,
   //
   a: Vec2Like,
   s: number
): T {
   out[0] = (a[0] * s);
   out[1] = (a[1] * s);

   return out;
}

/**
 * calculates the dot product of two vec2's
 *
 * @param a - the first operand
 * @param b - the second operand
 *
 * @returns dot product of a and b
 */
export function dot(
   a: Vec2Like,
   b: Vec2Like
): number {
   return (
      a[0] * b[0]
      + a[1] * b[1]
   );
}

/**
 * calculates the length of a vec2
 *
 * @param a - the vector to calculate length of
 *
 * @returns length of a
 */
export function length(
   a: Vec2Like
): number {
   const x = a[0];
   const y = a[1];

   return Math.sqrt(
      x * x
      + y * y
   );
}

/**
 * calculates the squared length of a vec2
 *
 * @param a - vector to calculate squared length of
 *
 * @returns squared length of a
 */
export function length_sq(
   a: Vec2Like
): number {
   const x = a[0];
   const y = a[1];

   return (
      x * x
      + y * y
   );
}

/**
 * calculates the distance between two vec2's
 *
 * @param a - the first operand
 * @param b - the second operand
 *
 * @returns distance between a and b
 */
export function distance(
   a: Vec2Like,
   b: Vec2Like
): number {
   const x = b[0] - a[0];
   const y = b[1] - a[1];

   return Math.sqrt(
      x * x
      + y * y
   );
}

/**
 * calculates the squared distance between two vec2's
 *
 * @param a - the first operand
 * @param b - the second operand
 *
 * @returns squared distance between a and b
 */
export function distance_sq(
   a: Vec2Like,
   b: Vec2Like
): number {
   const x = b[0] - a[0];
   const y = b[1] - a[1];

   return x * x
      + y * y;
}

/**
 * normalizes a vec2
 *
 * @param out - the receiving vector
 * @param a - the vector to normalize
 *
 * @returns `out`
 */
export function normalize<T extends Vec2Like>(
   out: T,
   //
   a: Vec2Like
): T {
   const len = length(a);

   if (len > 0) {
      const inv_len = 1 / len;

      out[0] = (a[0] * inv_len);
      out[1] = (a[1] * inv_len);
   }

   return out;
}

/**
 * negates the components of a vec2
 *
 * @param out - the receiving vector
 * @param a - the vector to negate
 *
 * @returns `out`
 */
export function negate<T extends Vec2Like>(
   out: T,
   //
   a: Vec2Like
): T {
   out[0] = -a[0];
   out[1] = -a[1];

   return out;
}

/**
 * copies the values from one vec2 to another
 *
 * @param out - the receiving vector
 * @param a - the source vector
 *
 * @returns `out`
 */
export function copy<T extends Vec2Like>(
   out: T,
   //
   a: Vec2Like
): T {
   out[0] = a[0];
   out[1] = a[1];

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
   a: Vec2Like,
   b: Vec2Like
): boolean {
   return (
      Math.abs(a[0] - b[0]) <= EPSILON * Math.max(1.0, Math.abs(a[0]), Math.abs(b[0]))
      && Math.abs(a[1] - b[1]) <= EPSILON * Math.max(1.0, Math.abs(a[1]), Math.abs(b[1]))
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
   a: Vec2Like,
   b: Vec2Like
): boolean {
   return (
      a[0] === b[0]
      && a[1] === b[1]
   );
}

/**
 * performs a linear interpolation between two vec2's
 *
 * @param out - the receiving vector
 * @param a - the first operand
 * @param b - the second operand
 * @param t - interpolation amount, in the range [0-1]
 *
 * @returns `out`
 */
export function lerp<T extends Vec2Like>(
   out: T,
   //
   a: Vec2Like,
   b: Vec2Like,
   t: number
): T {
   out[0] = (a[0] + t * (b[0] - a[0]));
   out[1] = (a[1] + t * (b[1] - a[1]));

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
export function min<T extends Vec2Like>(
   out: T,
   //
   a: Vec2Like,
   b: Vec2Like
): T {
   out[0] = Math.min(a[0], b[0]);
   out[1] = Math.min(a[1], b[1]);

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
export function max<T extends Vec2Like>(
   out: T,
   //
   a: Vec2Like,
   b: Vec2Like
): T {
   out[0] = Math.max(a[0], b[0]);
   out[1] = Math.max(a[1], b[1]);

   return out;
}

/**
 * transforms the vec2 with a mat3
 * (2x3 transformation matrix)
 *
 * @param out - the receiving vector
 * @param v - the vector to transform
 * @param m - matrix to transform with
 *
 * @returns `out`
 */
export function transform_mat3<T extends Vec2Like>(
   out: T,
   //
   v: Vec2Like,
   m: Mat3Like
): T {
   const x = v[0];
   const y = v[1];

   out[0] = (m[0] * x + m[3] * y + m[6]);
   out[1] = (m[1] * x + m[4] * y + m[7]);

   return out;
}