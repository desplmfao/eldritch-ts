'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/utils/registry.ts
 */

/**
 * a marker function used to request a list of all concrete implementations of an abstract class at build time
 *
 * at runtime (without build transformation), this returns an empty array
 *
 * during the build process, this call is replaced with an import to the generated internal registry
 *
 * @example
 * ```ts
 * export const SHAPES = define_abstract_registry(Shape);
 * ```
 *
 * @param ctor the abstract base class constructor
 */
export function define_abstract_registry<T>(
   ctor: abstract new (...args: any[]) => unknown
): (() => T)[] {
   return [];
}