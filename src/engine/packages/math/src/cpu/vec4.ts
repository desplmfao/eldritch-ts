'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/math/src/cpu/vec4.ts
 */

import * as vec4_ops from '@self/cpu/vec4_ops';

import type { Mat4Like } from '@self/cpu/mat4';

export class Vec4 {
   /** */
   get x(): number {
      return this[0]!;
   }

   /** */
   set x(v: number) {
      this[0] = v;
   }

   /** */
   get y(): number {
      return this[1]!;
   }

   /** */
   set y(v: number) {
      this[1] = v;
   }

   /** */
   get z(): number {
      return this[2]!;
   }

   /** */
   set z(v: number) {
      this[2] = v;
   }

   /** */
   get w(): number {
      return this[3]!;
   }

   /** */
   set w(v: number) {
      this[3] = v;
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
   static add = vec4_ops.add;

   /**
    * subtracts vector b from vector a
    *
    * @param out - the receiving vector
    * @param a - the first operand
    * @param b - the second operand
    *
    * @returns `out`
    */
   static subtract = vec4_ops.subtract;

   /**
    * multiplies two vec4's component-wise
    *
    * @param out - the receiving vector
    * @param a - the first operand
    * @param b - the second operand
    *
    * @returns `out`
    */
   static multiply = vec4_ops.multiply;

   /**
    * divides two vec4's component-wise
    *
    * @param out - the receiving vector
    * @param a - the first operand
    * @param b - the second operand
    *
    * @returns `out`
    */
   static divide = vec4_ops.divide;

   /**
    * scales a vec4 by a scalar number
    *
    * @param out - the receiving vector
    * @param a - the vector to scale
    * @param s - amount to scale the vector by
    *
    * @returns `out`
    */
   static scale = vec4_ops.scale;

   /**
    * calculates the dot product of two vec4's
    *
    * @param a - the first operand
    * @param b - the second operand
    *
    * @returns dot product of a and b
    */
   static dot = vec4_ops.dot;

   /**
    * normalizes a vec4
    *
    * @param out - the receiving vector
    * @param a - the vector to normalize
    *
    * @returns `out`
    */
   static normalize = vec4_ops.normalize;

   /**
    * copies the values from one vec4 to another
    *
    * @param out - the receiving vector
    * @param a - the source vector
    *
    * @returns `out`
    */
   static copy = vec4_ops.copy;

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
   static lerp = vec4_ops.lerp;

   /**
    * returns whether or not the vectors have exactly the same elements
    *
    * @param a - the first vector
    * @param b - the second vector
    *
    * @returns true if the vectors are equal
    */
   static equals = vec4_ops.equals;

   /**
    * returns whether or not the vectors have approximately the same elements
    *
    * @param a - the first vector
    * @param b - the second vector
    *
    * @returns true if the vectors are approximately equal
    */
   static equals_approximately = vec4_ops.equals_approximately;

   /**
    * calculates the length of a vec4
    *
    * @param a - the vector to calculate length of
    *
    * @returns length of a
    */
   static magnitude = vec4_ops.length;

   /**
    * calculates the squared length of a vec4
    *
    * @param a - vector to calculate squared length of
    *
    * @returns squared length of a
    */
   static magnitude_sq = vec4_ops.length_sq;

   /**
    * calculates the distance between two vec4's
    *
    * @param a - the first operand
    * @param b - the second operand
    *
    * @returns distance between a and b
    */
   static distance = vec4_ops.distance;

   /**
    * calculates the squared distance between two vec4's
    *
    * @param a - the first operand
    * @param b - the second operand
    *
    * @returns squared distance between a and b
    */
   static distance_sq = vec4_ops.distance_sq;

   /**
    * negates the components of a vec4
    *
    * @param out - the receiving vector
    * @param a - the vector to negate
    *
    * @returns `out`
    */
   static negate = vec4_ops.negate;

   /**
    * transforms the vec4 with a mat4
    *
    * @param out - the receiving vector
    * @param v - the vector to transform
    * @param m - matrix to transform with
    *
    * @returns `out`
    */
   static transform_mat4 = vec4_ops.transform_mat4;

   /**
    * returns the component-wise minimum of two vectors
    *
    * @param out - the receiving vector
    * @param a - the first operand
    * @param b - the second operand
    *
    * @returns `out`
    */
   static min = vec4_ops.min;

   /**
    * returns the component-wise maximum of two vectors
    *
    * @param out - the receiving vector
    * @param a - the first operand
    * @param b - the second operand
    *
    * @returns `out`
    */
   static max = vec4_ops.max;

   /**
    * adds another vector to this one
    *
    * @param b - the vector to add
    * @param out - the receiving vector. defaults to `this`
    *
    * @returns `out`
    */
   add(b: Vec4Like, out: Vec4 = this): Vec4 {
      return vec4_ops.add(out, this, b);
   }

   /**
    * subtracts another vector from this one
    *
    * @param b - the vector to subtract
    * @param out - the receiving vector. defaults to `this`
    *
    * @returns `out`
    */
   subtract(b: Vec4Like, out: Vec4 = this): Vec4 {
      return vec4_ops.subtract(out, this, b);
   }

   /**
    * multiplies this vector by another vector component-wise
    *
    * @param b - the vector to multiply by
    * @param out - the receiving vector. defaults to `this`
    *
    * @returns `out`
    */
   multiply(b: Vec4Like, out: Vec4 = this): Vec4 {
      return vec4_ops.multiply(out, this, b);
   }

   /**
    * divides this vector by another vector component-wise
    *
    * @param b - the vector to divide by
    * @param out - the receiving vector. defaults to `this`
    *
    * @returns `out`
    */
   divide(b: Vec4Like, out: Vec4 = this): Vec4 {
      return vec4_ops.divide(out, this, b);
   }

   /**
    * scales this vector by a scalar number
    *
    * @param s - amount to scale the vector by
    * @param out - the receiving vector. defaults to `this`
    *
    * @returns `out`
    */
   scale(s: number, out: Vec4 = this): Vec4 {
      return vec4_ops.scale(out, this, s);
   }

   /**
    * normalizes this vector
    *
    * @param out - the receiving vector. defaults to `this`
    *
    * @returns `out`
    */
   normalize(out: Vec4 = this): Vec4 {
      return vec4_ops.normalize(out, this);
   }

   /**
    * negates the components of this vector
    *
    * @param out - the receiving vector. defaults to `this`
    *
    * @returns `out`
    */
   negate(out: Vec4 = this): Vec4 {
      return vec4_ops.negate(out, this);
   }

   /**
    * copies the values from another vector to this one
    *
    * @param a - the source vector
    *
    * @returns `this`
    */
   copy(a: Vec4Like): Vec4 {
      return vec4_ops.copy(this, a);
   }

   /**
    * performs a linear interpolation between this vector and another
    *
    * @param b - the second operand
    * @param t - interpolation amount, in the range [0-1]
    * @param out - the receiving vector. defaults to `this`
    *
    * @returns `out`
    */
   lerp(b: Vec4Like, t: number, out: Vec4 = this): Vec4 {
      return vec4_ops.lerp(out, this, b, t);
   }

   /**
    * sets this vector to the component-wise minimum of itself and another vector
    *
    * @param b - the second operand
    * @param out - the receiving vector. defaults to `this`
    *
    * @returns `out`
    */
   min(b: Vec4Like, out: Vec4 = this): Vec4 {
      return vec4_ops.min(out, this, b);
   }

   /**
    * sets this vector to the component-wise maximum of itself and another vector
    *
    * @param b - the second operand
    * @param out - the receiving vector. defaults to `this`
    *
    * @returns `out`
    */
   max(b: Vec4Like, out: Vec4 = this): Vec4 {
      return vec4_ops.max(out, this, b);
   }

   /**
    * transforms this vector with a mat4
    *
    * @param m - matrix to transform with
    * @param out - the receiving vector. defaults to `this`
    *
    * @returns `out`
    */
   transform_mat4(m: Mat4Like, out: Vec4 = this): Vec4 {
      return vec4_ops.transform_mat4(out, this, m);
   }

   /**
    * calculates the dot product of this vector and another
    *
    * @param b - the second operand
    *
    * @returns dot product
    */
   dot(b: Vec4Like): number {
      return vec4_ops.dot(this, b);
   }

   /**
    * calculates the length of this vector
    *
    * @returns length
    */
   magnitude(): number {
      return vec4_ops.length(this);
   }

   /**
    * calculates the squared length of this vector
    *
    * @returns squared length
    */
   magnitude_sq(): number {
      return vec4_ops.length_sq(this);
   }

   /**
    * calculates the distance between this vector and another
    *
    * @param b - the second operand
    *
    * @returns distance
    */
   distance(b: Vec4Like): number {
      return vec4_ops.distance(this, b);
   }

   /**
    * calculates the squared distance between this vector and another
    *
    * @param b - the second operand
    *
    * @returns squared distance
    */
   distance_sq(b: Vec4Like): number {
      return vec4_ops.distance_sq(this, b);
   }

   /**
    * returns whether or not this vector has exactly the same elements as another
    *
    * @param b - the second vector
    *
    * @returns true if the vectors are equal
    */
   equals(b: Vec4Like): boolean {
      return vec4_ops.equals(this, b);
   }

   /**
    * returns whether or not this vector has approximately the same elements as another
    *
    * @param b - the second vector
    *
    * @returns true if the vectors are approximately equal
    */
   equals_approximately(b: Vec4Like): boolean {
      return vec4_ops.equals_approximately(this, b);
   }
}

export interface Vec4Like {
   readonly length: 4;

   [index: number]: number | undefined;

   [0]: number;
   [1]: number;
   [2]: number;
   [3]: number;
};

export interface Vec4 extends Vec4Like {
}