'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core-tddi/src/index.ts
 */

import { EventReaderGenerator } from '@self/generators/event_reader';
import { EventWriterGenerator } from '@self/generators/event_writer';
import { LocalGenerator } from '@self/generators/local';
import { QueryGenerator } from '@self/generators/query';
import { ResourceGenerator } from '@self/generators/resource';
import { OptionGenerator } from '@self/generators/option';
import { OrGenerator } from '@self/generators/or';

export const GENERATORS = [
   new QueryGenerator(),
   new ResourceGenerator(),
   new LocalGenerator(),
   new EventReaderGenerator(),
   new EventWriterGenerator(),
   new OptionGenerator(),
   new OrGenerator(),
];

export const IMPORT_MAP = new Map([
   ['z_$tddi_get_res', '@eldritch-engine/ecs-core/reflect/tddi_helpers'],
   ['z_$tddi_get_event_reader', '@eldritch-engine/ecs-core/reflect/tddi_helpers'],
   ['z_$tddi_get_event_writer', '@eldritch-engine/ecs-core/reflect/tddi_helpers']
]);