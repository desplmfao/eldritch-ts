# @eldritch-engine/plugin-edict

**edict** is a high-performance, ecs-native command processing system designed for the eldritch engine

unlike traditional command parsers that rely on static hashmaps or regex, edict represents the entire command syntax tree as a living entity graph within the ecs world

this allows for dynamic permission inheritance, recursive aliases, and zero-overhead runtime lookups via an auto-compiled prefix trie

## features

*   **ecs-native definitions**: commands, arguments, and aliases are just entities with components. modifying the command structure is as simple as adding or removing components
*   **compiled runtime trie**: the entity graph is automatically compiled into a trie structure and flat arrays on dirty graph nodes, ensuring O(k) (k is input length) lookup times regardless of graph complexity
*   **recursive aliases**: create aliases that point to other commands (or other aliases). aliases can rename arguments, reorder them, or inject literal values (macros)
*   **dynamic permissions**: permissions are components (`ComponentPermission`). because commands are hierarchical, a subcommand automatically inherits required permissions from its parents
*   **type-safe parsing**: includes a registry of argument parsers (`integer`, `float`, `word`, `string`, `boolean`, `greedy_words`) and validation components (`ComponentNumberRange`, `ComponentStringLength`, `ComponentStringRegex`)

## getting started

add the plugin to your world:

```ts
import { PluginEdict } from '@eldritch-engine/plugin-edict';

await world.add_plugin(new PluginEdict());
```

### defining a command

commands are defined as a hierarchy of entities. the root entity is the command name, and its children are arguments or subcommands

use the `world.command_spawn_defer` (or `_direct`) helper to spawn the tree:

```ts
// defines: /heal <target> <amount>
world.command_spawn_defer({
   // root: /heal
   components: [
      [ComponentName, { value: 'heal' }],
      [ComponentCommandNode, { type: CommandNodeType.Literal }]
   ],
   children: [
      {
         // argument 1: <target> (parsed as a 'player')
         components: [
            [ComponentName, { value: 'target' }],
            [ComponentCommandNode, { type: CommandNodeType.Argument }],
            [ComponentArgType, { type_name: 'player' }] // assumes 'player' parser is registered
         ],
         children: [
            {
               // argument 2: <amount> (parsed as 'integer')
               components: [
                  [ComponentName, { value: 'amount' }],
                  [ComponentCommandNode, { type: CommandNodeType.Argument }],
                  [ComponentArgType, { type_name: 'integer' }]
               ]
            }
         ]
      }
   ]
});
```

### handling commands

the easiest way to react to a command is by extending `SystemCommand`. this abstraction automatically links your system to the compiled command entity and ensures it only runs when that specific command is executed

```ts
export class HealCommandSystem extends SystemCommand {
   constructor() {
      // define the path to the command we want to handle
      super(['heal', 'target', 'amount']);
   }

   // this query will only contain invocations for the '/heal <target> <amount>' command
   update(invocations: Query<ComponentCommandInvocation, [Added<ComponentCommandInvocation>]>) {
      for (const [entity, [invocation]] of invocations) {
         const logger = default_logger.get_namespaced_logger('<namespace>');

         // arguments are parsed and validated before reaching here
         const [target_name, amount] = invocation.parsed_args as [string, number];
         
         logger.trace(`healing ${target_name} for ${amount} hp`);
      }
   }
}
```

### creating aliases

aliases are powerful tools that let you reshape existing commands. they can act as shortcuts, macros, or renames

#### simple alias
creates `/gm` as an alias for `/gamemode`

```ts
world.command_spawn_defer({
   components: [
      [ComponentName, { value: 'gm' }],
      [ComponentCommandNode, { type: CommandNodeType.Alias }],
      // points to the target command path
      [ComponentAliasOf, { target_path: ['gamemode'] }]
   ]
});
```

#### macro alias (literal injection)
creates `/creative` which executes `/gamemode creative`

```ts
world.command_spawn_defer({
   components: [
      [ComponentName, { value: 'creative' }],
      [ComponentCommandNode, { type: CommandNodeType.Alias }],
      [ComponentAliasOf, { target_path: ['gamemode', 'mode'] }],
      // injects "creative" into the 'mode' argument of the target
      [ComponentAliasLiterals, { 
         values: new Map([['mode', 'creative']]) 
      }]
   ]
});
```

#### complex mapping
creates `/spawn_at <x> <y> <z> <entity>` mapping to `/summon <entity> <position>`
note how we change the order of arguments using `ComponentArgumentMap`

```ts
world.command_spawn_defer({
   components: [
      [ComponentName, { value: 'spawn_at' }],
      [ComponentCommandNode, { type: CommandNodeType.Alias }],
      [ComponentAliasOf, { target_path: ['summon', 'entity', 'position'] }]
   ],
   children: [
      {
         // this argument maps to the 'position' argument of /summon
         components: [
            [ComponentName, { value: 'coords' }],
            [ComponentCommandNode, { type: CommandNodeType.Argument }],
            [ComponentArgumentMap, { target_argument_name: 'position' }]
         ]
      },
      {
         // this argument maps to the 'entity' argument of /summon
         components: [
            [ComponentName, { value: 'mob_type' }],
            [ComponentCommandNode, { type: CommandNodeType.Argument }],
            [ComponentArgumentMap, { target_argument_name: 'entity' }]
         ]
      }
   ]
});
```

## validation

edict provides built-in components to validate input before it reaches your systems. attach these to argument nodes:

*   **`ComponentNumberRange`**: constrain integers or floats (min/max)
*   **`ComponentStringLength`**: constrain string length (min/max)
*   **`ComponentStringRegex`**: enforce a regex pattern (e.g., alphanumeric only)

## execution pipeline

1.  **input:** raw strings enter via `ResourceRawCommandInput`
2.  **matching:** `SystemMatchCommands` uses the Trie to find the deepest matching command entity
3.  **alias resolution:** `SystemResolveAlias` recursively resolves aliases, injecting literals and remapping arguments until a concrete command is found
4.  **permissions:** `SystemCheckPermissions` verifies the sender has all `ComponentPermission` tags required by the command path
5.  **parsing:** `SystemParseArguments` uses registered parsers to convert string inputs into typed values
6.  **invocation:** if all steps pass, a `ComponentCommandInvocation` is spawned, which your systems consume