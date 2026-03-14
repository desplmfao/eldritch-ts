'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/backends/ecs-storage-backend-archetype/src/constants.ts
 */

/** default maximum number of entities supported by the record cache and bitsets */
export const MAX_ENTITIES = (1024 * 1024);

/** size of the archetype fingerprint in 32-bit integers (4 * 32 = 128 bits) */
export const FINGERPRINT_SIZE = 4;

/** 
 * default capacity for the entity timeline buffer
 *
 * determines how many total history records (across all entities) can be stored before recycling occurs
 *
 * default: 1 record per entity
 */
export const MAX_TIMELINE_RECORDS = MAX_ENTITIES * 1;

/** the maximum number of entities that can be stored inside a single archetype page */
export const PAGE_CAPACITY = 1024;