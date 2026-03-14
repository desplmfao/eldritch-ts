'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/builtins/montenegro/safety.ts
 */

export function assume(
   condition: boolean
): void {
   // nop - implemented by compiler
}

export function likely(
   condition: boolean
): boolean {
   return condition;
}

export function unlikely(
   condition: boolean
): boolean {
   return condition;
}