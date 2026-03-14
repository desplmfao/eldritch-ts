'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/input/input-core/src/types/physical_keys.ts
 */

export enum PhysicalKey {
   KeyEscape,
   KeyPrintScreen,
   KeyScrollLock,
   KeyPause,
   KeyContextMenu,

   KeyF1,
   KeyF2,
   KeyF3,
   KeyF4,
   KeyF5,
   KeyF6,
   KeyF7,
   KeyF8,
   KeyF9,
   KeyF10,
   KeyF11,
   KeyF12,

   KeyBackquote,
   KeyDigit1,
   KeyDigit2,
   KeyDigit3,
   KeyDigit4,
   KeyDigit5,
   KeyDigit6,
   KeyDigit7,
   KeyDigit8,
   KeyDigit9,
   KeyDigit0,
   KeyMinus,
   KeyEqual,
   KeyBackspace,

   KeyTab,
   KeyQ,
   KeyW,
   KeyE,
   KeyR,
   KeyT,
   KeyY,
   KeyU,
   KeyI,
   KeyO,
   KeyP,
   KeyBracketLeft,
   KeyBracketRight,
   KeyBackslash,

   KeyCapsLock,
   KeyA,
   KeyS,
   KeyD,
   KeyF,
   KeyG,
   KeyH,
   KeyJ,
   KeyK,
   KeyL,
   KeySemicolon,
   KeyQuote,
   KeyEnter,

   KeyShiftLeft,
   KeyZ,
   KeyX,
   KeyC,
   KeyV,
   KeyB,
   KeyN,
   KeyM,
   KeyComma,
   KeyPeriod,
   KeySlash,
   KeyShiftRight,

   KeyInsert,
   KeyHome,
   KeyPageUp,
   KeyDelete,
   KeyEnd,
   KeyPageDown,

   KeyControlLeft,
   KeyAltLeft,
   KeySpace,
   KeyAltRight,
   KeyControlRight,

   KeyNumLock,
   KeyNumpad0,
   KeyNumpad1,
   KeyNumpad2,
   KeyNumpad3,
   KeyNumpad4,
   KeyNumpad5,
   KeyNumpad6,
   KeyNumpad7,
   KeyNumpad8,
   KeyNumpad9,
   KeyNumpadAdd,
   KeyNumpadSubtract,
   KeyNumpadMultiply,
   KeyNumpadDivide,
   KeyNumpadDecimal,
   KeyNumpadEnter,

   KeyArrowUp,
   KeyArrowLeft,
   KeyArrowDown,
   KeyArrowRight,

   KeyMediaPlayPause,
   KeyMediaStop,
   KeyMediaNextTrack,
   KeyMediaPreviousTrack,



   MouseButtonLeft,
   MouseButtonMiddle,
   MouseButtonRight,
   MouseButtonBack,
   MouseButtonForward,
   MouseMoveX,
   MouseMoveY,
   MouseWheelX,
   MouseWheelY,



   GamepadButtonSouth, // A
   GamepadButtonEast,  // B
   GamepadButtonWest,  // X
   GamepadButtonNorth, // Y
   GamepadLeftBumper,
   GamepadRightBumper,
   GamepadLeftTriggerButton,
   GamepadRightTriggerButton,
   GamepadSelect,
   GamepadStart,
   GamepadLeftStickPress,
   GamepadRightStickPress,
   GamepadDpadUp,
   GamepadDpadDown,
   GamepadDpadLeft,
   GamepadDpadRight,

   GamepadLeftStickX,
   GamepadLeftStickY,
   GamepadRightStickX,
   GamepadRightStickY,
   GamepadLeftTrigger,
   GamepadRightTrigger,
}

export type Chord = PhysicalKey[];