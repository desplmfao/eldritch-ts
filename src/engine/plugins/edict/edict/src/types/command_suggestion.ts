'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/edict/edict/src/types/command_suggestion.ts
 */

/** represents a single suggestion for command input completion */
export interface CommandSuggestion {
   /** the text to be inserted if this suggestion is chosen */
   text: string;
   /** an optional tooltip to display alongside the suggestion */
   tooltip?: string;
}