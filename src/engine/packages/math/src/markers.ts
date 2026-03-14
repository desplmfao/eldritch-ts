'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/math/src/markers.ts
 */

import type { fixed_arr, u32, i32, f32 } from '@eldritch-engine/type-utils/guerrero/markers';

import type { Mat3 } from '@self/cpu/mat3';
import type { Mat4 } from '@self/cpu/mat4';
import type { Quat } from '@self/cpu/quat';
import type { Vec2 } from '@self/cpu/vec2';
import type { Vec3 } from '@self/cpu/vec3';
import type { Vec4 } from '@self/cpu/vec4';

/**
 * 3x3 matrix type
 *
 * defaults to 32-bit floats
 */
export type mat3<T extends number = f32> = (Mat3 & fixed_arr<T, 9>) & { z_$guerrero: true };

/**
 * 4x4 matrix type
 *
 * defaults to 32-bit floats
 */
export type mat4<T extends number = f32> = (Mat4 & fixed_arr<T, 16>) & { z_$guerrero: true };

/**
 * quaternion type
 *
 * defaults to 32-bit floats
 */
export type quat<T extends number = f32> = (Quat & fixed_arr<T, 4>) & { z_$guerrero: true };

/**
 * 2-component vector type
 *
 * defaults to 32-bit floats
 */
export type vec2<T extends number = f32> = (Vec2 & fixed_arr<T, 2>) & { z_$guerrero: true };

/**
 * 3-component vector type
 *
 * defaults to 32-bit floats
 */
export type vec3<T extends number = f32> = (Vec3 & fixed_arr<T, 3>) & { z_$guerrero: true };

/**
 * 4-component vector type
 *
 * defaults to 32-bit floats
 */
export type vec4<T extends number = f32> = (Vec4 & fixed_arr<T, 4>) & { z_$guerrero: true };

/** 2-component vector of 32-bit floats */
export type vec2f = vec2<f32>;
/** 2-component vector of 32-bit signed integers */
export type vec2i = vec2<i32>;
/** 2-component vector of 32-bit unsigned integers */
export type vec2u = vec2<u32>;

/** 3-component vector of 32-bit floats */
export type vec3f = vec3<f32>;
/** 3-component vector of 32-bit signed integers */
export type vec3i = vec3<i32>;
/** 3-component vector of 32-bit unsigned integers */
export type vec3u = vec3<u32>;

/** 4-component vector of 32-bit floats */
export type vec4f = vec4<f32>;
/** 4-component vector of 32-bit signed integers */
export type vec4i = vec4<i32>;
/** 4-component vector of 32-bit unsigned integers */
export type vec4u = vec4<u32>;