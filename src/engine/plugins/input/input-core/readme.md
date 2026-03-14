# @eldritch-engine/plugin-input-core

**input-core** provides the platform-agnostic foundation for the eldritch input plugin

it decouples physical hardware events from logical gameplay actions, allowing you to build control schemes that work across keyboards, mice, and gamepads without changing your game logic

## architecture

the system operates on three abstraction layers:

1.  **logical actions**: string or number identifiers representing gameplay intents
2.  **input mapping**: a configuration resource that binds physical keys to these logical actions
3.  **action state**: a queryable resource providing the current status of every action, normalized across devices

## features

*   **device agnostic**: handle input from keyboards, mice, and gamepads through a unified api
*   **chords**: map multi-key combinations to a single action. individual keys are automatically suppressed when part of an active chord
*   **gesture detection**: built-in support for advanced interactions like **taps**, **double taps**, and **long holds** with configurable timing windows
*   **axis pairs**: automatically combine four digital inputs or two analog axes into a normalized 2d vector for movement
*   **subtick precision**: action state includes high-precision timing offsets, enabling subtick accuracy for specific gameplay mechanics (like a geometry dash clone)

## getting started

add the plugin to your world (along with a platform specific adapter):

```ts
await world.add_plugins([
   new PluginInputCore(),
   new PluginInputAdapterBrowser()
]);
```

### defining bindings

bindings map physical hardware inputs to logical actions

this should be done during your game's startup

```ts
// simple button binding
world.input.bind_button('Jump', PhysicalKey.KeySpace);
world.input.bind_button('Fire', PhysicalKey.MouseButtonLeft);

// axis binding
world.input.bind_axis_single('Throttle', PhysicalKey.GamepadRightTrigger);

// 2d axis pair
world.input.bind_axis_pair(
   'Move',
   {
      digital_up: PhysicalKey.KeyW,
      digital_down: PhysicalKey.KeyS,
      digital_left: PhysicalKey.KeyA,
      digital_right: PhysicalKey.KeyD,
      // also bind gamepad sticks
      analog_x: PhysicalKey.GamepadLeftStickX,
      analog_y: PhysicalKey.GamepadLeftStickY
   }
);
```

### querying state

systems query the input state using the `world.input` api

you typically check for actions, not keys

```ts
class PlayerController extends System {
   update(world: IWorld) {
      // check if 'Jump' was pressed this frame (any device)
      if (world.input.any_just_pressed('Jump')) {
         this.jump();
      }

      // get movement vector
      // automatically handles normalization and deadzones
      const move_vec = world.input.get_first_axis_pair('Move')?.pair;
      
      if (move_vec) {
         this.move(move_vec[0], move_vec[1]);
      }
      
      // check specific device
      if (world.input.pressed('Crouch', DEVICE_ID_KEYBOARD)) {
         this.crouch();
      }
   }
}
```

## advanced usage

### chords
chords allow you to trigger actions only when multiple keys are pressed simultaneously

the system handles the complexity of suppressing the individual keys so they don't fire their own actions

```ts
// 'Save' only triggers when Ctrl+S are pressed together
world.input.bind_chord('Save', [PhysicalKey.KeyControlLeft, PhysicalKey.KeyS]);

// if you have 'Crouch' bound to 'S', it will NOT trigger while the chord is active
```

### gestures
the system can detect complex temporal patterns

```ts
// triggers 'Dash' on a double tap of Shift
world.input.bind_double_tap(
   'Dash',
   PhysicalKey.KeyShiftLeft,
   {
      timing_override: { max_double_tap_interval_ms: 250 }
   }
);

// triggers 'ChargeAttack' only after holding mouse down for 500ms
world.input.bind_hold(
   'ChargeAttack',
   PhysicalKey.MouseButtonLeft,
   {
      timing_override: { min_hold_duration_ms: 500 }
   }
);
```

## scheduling caveats

**important:** input event processing is destructive

raw events are consumed by the first schedule that runs the processing system

if you enable **eager reactive triggers** (subticks) in the adapter:
1.  input events are processed immediately in a `Subtick`
2.  `just_pressed` / `just_released` flags are set **only for that specific subtick**
3.  by the time `FixedUpdate` or `RenderUpdate` runs, the events are gone and transient flags are reset

**implication:**
if using subticks, systems in `FixedUpdate` or `RenderUpdate` will **never** see `just_pressed` return true because the event was already consumed

you should either:
*   handle ephemeral input logic (`just_pressed`) inside `Subtick` systems
*   rely on persistent state (`pressed`) which remains valid across schedules