'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/codegen/utils.ts
 */

import type { PropertyLayout } from '@eldritch-engine/type-utils/guerrero/index';

/**
 * extracts the underlying type string from a property layout.
 *
 * if the property is an optional wrapper (a union of [Type, Null/Undefined]), this returns the inner 'Type'
 *
 * otherwise, it returns the raw type string
 */
export function get_effective_property_type(layout: PropertyLayout): string {
   if (
      layout.binary_info.is_union
      && layout.binary_info.is_optional
      && layout.binary_info.variants?.length === 1
   ) {
      return layout.binary_info.variants[0]!.type_string;
   }

   return layout.type;
}

// TODO: add more utils here, i know there is duplicated code for some checks everywhere