'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/reflect/decorators.ts
 */

import type { MetadataProperty } from '@eldritch-engine/type-utils/guerrero/index';

export interface ReflectableOptions {
   /** */
   definition_type?: 'enum' | 'struct' | 'interface';
   /** */
   extends?: string | string[];
   /** */
   implements?: string[];
   /** */
   alias_for?: string;
   /** */
   alias_mode?: 'substitute' | 'extend';
   /** controls strictness of type resolution for properties */
   validation?: 'strict' | 'loose';
}

export interface ReflectPropertyOptions extends Partial<Omit<MetadataProperty, 'property_key' | 'order' | 'type' | 'start_line' | 'end_line' | 'is_optional'>> {
}

export function Reflectable(
   options?: ReflectableOptions
): ClassDecorator {
   return (target: Function) => {
   };
}

export function ReflectProperty(
   options?: ReflectPropertyOptions
): PropertyDecorator {
   return (target: Object, property_key: string | symbol) => {
   };
}