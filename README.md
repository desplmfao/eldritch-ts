# [archived] eldritch engine

> this was my magnum opus. it probably still will be, even if it’s never finished, or fast enough for peoples needs.
> 
> i’ve decided to archive this repo because i’m tired of fighting typescript. i spent so much time trying to bypass the garbage collector and the runtime limits, but i finally accepted that it’s never going to be as fast as native code or even javascript using the gc. i even started building a custom transpiler (the code is still in this monorepo) just to make it work, but i was fighting the entire language at that point.
>
> sometimes you have to let go to see your full potential. like the monks with the sand mandala, i’m sweeping this away. maybe i’ll start a new engine from scratch in zig that follows these same ideas, or maybe i won't. i'm making no promises.
>
> for now, this remains here as a thing of the past of what i was trying to do.

## what was eldritch?

eldritch was a personal research project built to see how far javascript runtimes could be pushed. it was built on my own terms to solve the frustrations i had with existing engines on any language i have ever used.

## architecture highlights

eldritch didn't run like a standard typescript engine. it utilized a near **zero-gc runtime** and `SharedArrayBuffer` for true multithreading.

*   **manual memory management:** it used a custom memory runtime to handle memory and pointer arithmetic directly in typescript, eliminating gc pauses, although, it isn't possible to get faster or even on par than the gc in javascript due to this.
*   **guerrero binary reflection:** a build pipeline that analyzed typescript classes and decorators (`@Reflectable`) to auto generate binary schemas. it flattened complex structs and arrays into raw binary buffers at build time.
*   **tddi (type driven dependency injection):** a bevy inspired ecs paradigm where systems declared dependencies via typescript types, resolved statically by a build time analyzer.

## project structure

*the following info is preserved for historical context.*

the engine was designed to be used as a sibling directory in a `pnpm` workspace.

```
my-dev-folder/
├── engine/                     <-- this repository
└── my-awesome-game/            <-- your game project's monorepo
```

### workspace configuration

the `pnpm-workspace.yaml` used to link the engine:

```yaml
packages:
   - "src/**"
   - "!**/node_modules/**"
   - "../engine/src/**"
```

### setup

```bash
# navigate to engine and install
cd ../engine
pnpm install

# navigate to game and install
cd ../my-awesome-game
pnpm install
```