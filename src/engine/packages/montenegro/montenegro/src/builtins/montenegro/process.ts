import type { t, i32 } from '@eldritch-engine/type-utils/guerrero/markers';

// argv
// env

// exit_code
// exit(code: i32): void
// trap

// stdin
// stdout
// stderr

// time
// hrtime
// hruptime

// threads_count - if i eventually get wasm threads support, always 1 for now

// --- debug only stuff

// arch - wasm32, wasm64 (future for native?, x64, arm64)
// platform - wasm (future for native?, linux, windows, macos)
// version - same as package.json version

// build.name - montenegro
// build.is_debug - true if built in debug mode
// build.target_features - includes the list of compiled features from the montenegro compiler (currently just defaults to everything enabled in wasm 3.0 spec)
// build.flags - includes every single flag used, mostly for the optimization passes
// build.strategy - guerrero strategy compiled with
// build.timestamp - the timestamp of when the wasm binary was built

export function __wasm_panic(
   code: t<i32>
): void {
   __wasm_unreachable();
}