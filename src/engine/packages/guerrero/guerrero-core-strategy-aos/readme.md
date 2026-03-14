# @eldritch-engine/guerrero-core-strategy-aos

this package implements the array of structures codegen strategy for guerrero

this strategy compiles your classes into transient **views** backed by a binary buffer

this simulates c-style structs and pointers in typescript, enabling high-performance memory layouts and true zero-copy multithreading

## features

*   **binary backing**: all data is stored in a contiguous binary buffer using a tlsf allocator
*   **zero-copy sharing**: because data exists in a array buffer, passing complex object graphs to workers involves sending a single 4-byte pointer. no serialization or `postMessage` overhead
*   **predictable gc**: static structures generate zero garbage. dynamic structures (like strings, arrays, or maps) are manually managed by the classes, eliminating gc pauses during gameplay

### transient views
instances of your class are just lightweight wrappers (views) around a memory address. creating a `new Position(...)` does not allocate memory for the data itself, it only allocates the wrapper. the data lives in the buffer

### pointers
references to other objects are stored as 32-bit integer offsets (pointers) within the buffer. `guerrero` automatically dereferences these pointers when you access the property, creating a new view for the target object on demand

## caveats

*   **manual memory management**: dynamic types and objects created via `allocator.create()` **must** be manually freed using `.free()`, or memory will leak
*   **reference identity**: `obj_a.child === obj_a.child` is **false**. accessing a property twice creates two distinct view instances that point to the same memory address. use `z_$equals()` or check `z_$byte_offset` for real equality
*   **strict typing**: data types are enforced at the binary level. you cannot assign a string to a number field, and overflows will wrap or truncate according to standard binary rules