import { System } from '@eldritch-engine/ecs-core/types/system';
import type { Res } from '@eldritch-engine/ecs-core/types/markers';

import { ResourceActionState } from '@self/ecs/resources/action_state';

import { action_state_reset_latched } from '@self/logic/action_state';

export class SystemInputCleanup extends System {
   update(action_state: Res<ResourceActionState>): void {
      action_state_reset_latched(action_state);
   }
}