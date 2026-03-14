# native is due for a rewrite, the codebase in here is unmaintable

# @eldritch-engine/guerrero-core-strategy-native-legacy

this package implements the **native** codegen strategy for guerrero

unlike the other strategies which use typed arrays and manual memory management to back your data structures, the **native strategy compiles your classes into standard javascript objects**

this is ideal for game logic that doesn't require multithreading, or for rapid prototyping where debugging ease is prioritized over raw memory layout control

## features

*   **1:1 mapping**: generates classes that look and behave almost exactly like their source definitions
*   **javascript semantics**: uses native `Array`, `Map`, `Set`, and object properties. no pointers, no manual memory management
*   **debugging**: easy to inspect in standard debuggers (chrome devtools, vscode) as standard objects
*   **compatibility**: seamless interop with external libraries that expect standard objects
*   **performance**: utilizes v8/jscore optimizations for standard object shapes (hidden classes)