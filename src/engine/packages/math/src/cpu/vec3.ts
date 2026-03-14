'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/math/src/cpu/vec3.ts
 */

import * as vec3_ops from '@self/cpu/vec3_ops';

import type { QuatLike } from '@self/cpu/quat';
import type { Mat3Like } from '@self/cpu/mat3';

export class Vec3 {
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

   /**
    * adds two vec3's
    *
    * @param out - the receiving vector
    * @param a - the first operand
    * @param b - the second operand
    *
    * @returns `out`
    */
   static add = vec3_ops.add;

   /**
    * subtracts vector b from vector a
    *
    * @param out - the receiving vector
    * @param a - the first operand
    * @param b - the second operand
    *
    * @returns `out`
    */
   static subtract = vec3_ops.subtract;

   /**
    * multiplies two vec3's component-wise
    *
    * @param out - the receiving vector
    * @param a - the first operand
    * @param b - the second operand
    *
    * @returns `out`
    */
   static multiply = vec3_ops.multiply;

   /**
    * divides two vec3's component-wise
    *
    * @param out - the receiving vector
    * @param a - the first operand
    * @param b - the second operand
    *
    * @returns `out`
    */
   static divide = vec3_ops.divide;

   /**
    * scales a vec3 by a scalar number
    *
    * @param out - the receiving vector
    * @param a - the vector to scale
    * @param s - amount to scale the vector by
    *
    * @returns `out`
    */
   static scale = vec3_ops.scale;

   /**
    * calculates the dot product of two vec3's
    *
    * @param a - the first operand
    * @param b - the second operand
    *
    * @returns dot product of a and b
    */
   static dot = vec3_ops.dot;

   /**
    * computes the cross product of two vec3's
    *
    * @param out - the receiving vector
    * @param a - the first operand
    * @param b - the second operand
    *
    * @returns `out`
    */
   static cross = vec3_ops.cross;

   /**
    * normalizes a vec3
    *
    * @param out - the receiving vector
    * @param a - the vector to normalize
    *
    * @returns `out`
    */
   static normalize = vec3_ops.normalize;

   /**
    * copies the values from one vec3 to another
    *
    * @param out - the receiving vector
    * @param a - the source vector
    *
    * @returns `out`
    */
   static copy = vec3_ops.copy;

   /**
    * performs a linear interpolation between two vec3's
    *
    * @param out - the receiving vector
    * @param a - the first operand
    * @param b - the second operand
    * @param t - interpolation amount, in the range [0-1]
    *
    * @returns `out`
    */
   static lerp = vec3_ops.lerp;

   /**
    * returns whether or not the vectors have exactly the same elements
    *
    * @param a - the first vector
    * @param b - the second vector
    *
    * @returns true if the vectors are equal
    */
   static equals = vec3_ops.equals;

   /**
    * returns whether or not the vectors have approximately the same elements
    *
    * @param a - the first vector
    * @param b - the second vector
    *
    * @returns true if the vectors are approximately equal
    */
   static equals_approximately = vec3_ops.equals_approximately;

   /**
    * calculates the length of a vec3
    *
    * @param a - the vector to calculate length of
    *
    * @returns length of a
    */
   static magnitude = vec3_ops.length;

   /**
    * calculates the squared length of a vec3
    *
    * @param a - vector to calculate squared length of
    *
    * @returns squared length of a
    */
   static magnitude_sq = vec3_ops.length_sq;

   /**
    * calculates the distance between two vec3's
    *
    * @param a - the first operand
    * @param b - the second operand
    *
    * @returns distance between a and b
    */
   static distance = vec3_ops.distance;

   /**
    * calculates the squared distance between two vec3's
    *
    * @param a - the first operand
    * @param b - the second operand
    *
    * @returns squared distance between a and b
    */
   static distance_sq = vec3_ops.distance_sq;

   /**
    * negates the components of a vec3
    *
    * @param out - the receiving vector
    * @param a - the vector to negate
    *
    * @returns `out`
    */
   static negate = vec3_ops.negate;

   /**
    * transforms the vec3 with a mat3
    *
    * @param out - the receiving vector
    * @param v - the vector to transform
    * @param m - matrix to transform with
    *
    * @returns `out`
    */
   static transform_mat3 = vec3_ops.transform_mat3;

   /**
    * transforms the vec3 with a quat
    *
    * @param out - the receiving vector
    * @param v - the vector to transform
    * @param q - quaternion to transform with
    *
    * @returns `out`
    */
   static transform_quat = vec3_ops.transform_quat;

   /**
    * returns the component-wise minimum of two vectors
    *
    * @param out - the receiving vector
    * @param a - the first operand
    * @param b - the second operand
    *
    * @returns `out`
    */
   static min = vec3_ops.min;

   /**
    * returns the component-wise maximum of two vectors
    *
    * @param out - the receiving vector
    * @param a - the first operand
    * @param b - the second operand
    *
    * @returns `out`
    */
   static max = vec3_ops.max;

   /**
    * adds another vector to this one
    *
    * @param b - the vector to add
    * @param out - the receiving vector. defaults to `this`
    *
    * @returns `out`
    */
   add(b: Vec3Like, out: Vec3 = this): Vec3 {
      return vec3_ops.add(out, this, b);
   }

   /**
    * subtracts another vector from this one
    *
    * @param b - the vector to subtract
    * @param out - the receiving vector. defaults to `this`
    *
    * @returns `out`
    */
   subtract(b: Vec3Like, out: Vec3 = this): Vec3 {
      return vec3_ops.subtract(out, this, b);
   }

   /**
    * multiplies this vector by another vector component-wise
    *
    * @param b - the vector to multiply by
    * @param out - the receiving vector. defaults to `this`
    *
    * @returns `out`
    */
   multiply(b: Vec3Like, out: Vec3 = this): Vec3 {
      return vec3_ops.multiply(out, this, b);
   }

   /**
    * divides this vector by another vector component-wise
    *
    * @param b - the vector to divide by
    * @param out - the receiving vector. defaults to `this`
    *
    * @returns `out`
    */
   divide(b: Vec3Like, out: Vec3 = this): Vec3 {
      return vec3_ops.divide(out, this, b);
   }

   /**
    * scales this vector by a scalar number
    *
    * @param s - amount to scale the vector by
    * @param out - the receiving vector. defaults to `this`
    *
    * @returns `out`
    */
   scale(s: number, out: Vec3 = this): Vec3 {
      return vec3_ops.scale(out, this, s);
   }

   /**
    * computes the cross product of this vector and another
    *
    * @param b - the second operand
    * @param out - the receiving vector. defaults to `this`
    *
    * @returns `out`
    */
   cross(b: Vec3Like, out: Vec3 = this): Vec3 {
      return vec3_ops.cross(out, this, b);
   }

   /**
    * normalizes this vector
    *
    * @param out - the receiving vector. defaults to `this`
    *
    * @returns `out`
    */
   normalize(out: Vec3 = this): Vec3 {
      return vec3_ops.normalize(out, this);
   }

   /**
    * negates the components of this vector
    *
    * @param out - the receiving vector. defaults to `this`
    *
    * @returns `out`
    */
   negate(out: Vec3 = this): Vec3 {
      return vec3_ops.negate(out, this);
   }

   /**
    * copies the values from another vector to this one
    *
    * @param a - the source vector
    *
    * @returns `this`
    */
   copy(a: Vec3Like): Vec3 {
      return vec3_ops.copy(this, a);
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
   lerp(b: Vec3Like, t: number, out: Vec3 = this): Vec3 {
      return vec3_ops.lerp(out, this, b, t);
   }

   /**
    * transforms this vector with a mat3
    *
    * @param m - matrix to transform with
    * @param out - the receiving vector. defaults to `this`
    *
    * @returns `out`
    */
   transform_mat3(m: Mat3Like, out: Vec3 = this): Vec3 {
      return vec3_ops.transform_mat3(out, this, m);
   }

   /**
    * transforms this vector with a quat
    *
    * @param q - quaternion to transform with
    * @param out - the receiving vector. defaults to `this`
    *
    * @returns `out`
    */
   transform_quat(q: QuatLike, out: Vec3 = this): Vec3 {
      return vec3_ops.transform_quat(out, this, q);
   }

   /**
    * sets this vector to the component-wise minimum of itself and another vector
    *
    * @param b - the second operand
    * @param out - the receiving vector. defaults to `this`
    *
    * @returns `out`
    */
   min(b: Vec3Like, out: Vec3 = this): Vec3 {
      return vec3_ops.min(out, this, b);
   }

   /**
    * sets this vector to the component-wise maximum of itself and another vector
    *
    * @param b - the second operand
    * @param out - the receiving vector. defaults to `this`
    *
    * @returns `out`
    */
   max(b: Vec3Like, out: Vec3 = this): Vec3 {
      return vec3_ops.max(out, this, b);
   }

   /**
    * calculates the dot product of this vector and another
    *
    * @param b - the second operand
    *
    * @returns dot product
    */
   dot(b: Vec3Like): number {
      return vec3_ops.dot(this, b);
   }

   /**
    * calculates the length of this vector
    *
    * @returns length
    */
   magnitude(): number {
      return vec3_ops.length(this);
   }

   /**
    * calculates the squared length of this vector
    *
    * @returns squared length
    */
   magnitude_sq(): number {
      return vec3_ops.length_sq(this);
   }

   /**
    * calculates the distance between this vector and another
    *
    * @param b - the second operand
    *
    * @returns distance
    */
   distance(b: Vec3Like): number {
      return vec3_ops.distance(this, b);
   }

   /**
    * calculates the squared distance between this vector and another
    *
    * @param b - the second operand
    *
    * @returns squared distance
    */
   distance_sq(b: Vec3Like): number {
      return vec3_ops.distance_sq(this, b);
   }

   /**
    * returns whether or not this vector has exactly the same elements as another
    *
    * @param b - the second vector
    *
    * @returns true if the vectors are equal
    */
   equals(b: Vec3Like): boolean {
      return vec3_ops.equals(this, b);
   }

   /**
    * returns whether or not this vector has approximately the same elements as another
    *
    * @param b - the second vector
    *
    * @returns true if the vectors are approximately equal
    */
   equals_approximately(b: Vec3Like): boolean {
      return vec3_ops.equals_approximately(this, b);
   }
}

export interface Vec3Like {
   readonly length: 3;

   [index: number]: number | undefined;

   [0]: number;
   [1]: number;
   [2]: number;
};

export interface Vec3 extends Vec3Like {
}