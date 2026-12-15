import type { EntitySpawnDefinition, EntityId } from '@eldritch-engine/ecs-core/types/entity';

/**
 * adds edict specific methods to the world interface
 * 
 * @internal
 */
export interface IWorldMixin {
   /**
    * defers the creation of a hierarchical command graph from a single definition object
    * 
    * the entities will be spawned at the end of the `FixedFlush` schedule.
    *
    * @param definition a `EntitySpawnDefinition` object describing the root of the command tree and its children recursively
    */
   command_spawn_defer(definition: EntitySpawnDefinition): void;

   /**
    * creates a hierarchical command graph from a single definition object immediately, bypassing the command buffer
    * 
    * @param definition a recursive `EntitySpawnDefinition` object describing the entity and its children
    * 
    * @returns the `EntityId` of the root command entity spawned from the definition
    */
   command_spawn_direct(definition: EntitySpawnDefinition): Promise<EntityId>;
}

export interface IResourceCommandBuffer {
   command_spawn_commands: EntitySpawnDefinition[];
}