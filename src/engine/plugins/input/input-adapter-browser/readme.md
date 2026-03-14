# @eldritch-engine/plugin-input-adapter-browser

this package provides the browser-specific hardware adapter for the eldritch input system

it hooks into standard web apis to feed the engine's core input system with raw hardware events

## features

*   **dom integration**: automatically attaches listeners to `document` and `canvas` for keyboard and mouse events
*   **gamepad api**: polls connected gamepads every frame, normalizing buttons and axes to the engine's physical key format
*   **pointer lock**: built-in handling for requesting and managing pointer lock state on the game canvas
*   **high frequency input**: supports eager reactive triggers to run ticks (subticks) immediately upon receiving input events, minimizing latency

## configuration

configure the adapter when adding it to your world:

```ts
await world.add_plugin(
   new PluginInputAdapterBrowser({
      // input events trigger an immediate world subtick
      eager_reactive_trigger: true 
   })
);
```

## browser security & timing

modern browsers reduce the precision of `performance.now()` to mitigate side channel attacks

this timer quantization can cause jitter in input timestamps

to enable microsecond precision timestamps (required for smooth subtick processing), you **must** serve your application with cross-origin isolation headers:

```http
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

without these headers, input timestamps will be snapped to the nearest 100μs or 1ms, degrading the quality of subtick dt