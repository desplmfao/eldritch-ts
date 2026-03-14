'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-native-legacy/src/codegen/constants.ts
 */

export const IMPORT_MAP: ReadonlyMap<string, string> = new Map([
   ['SparseSet', '@eldritch-engine/utils/std/sparse_set'],
   ['DeepSet', '@eldritch-engine/utils/std/collections/deep_set'],
   //
   ['deep_clone', '@eldritch-engine/utils/std/object'],
   ['deep_equal', '@eldritch-engine/utils/std/object'],
   ['deep_hash', '@eldritch-engine/utils/hash'],
   //
   ['hash_djb2', '@eldritch-engine/utils/hash'],
]);