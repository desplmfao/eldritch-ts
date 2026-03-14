'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/builtins/montenegro/guerrero.ts
 */

// is_f32
// is_f64
// ... (only primitives for now)
// is_signed

// i8x16 - same as assemblyscript
// ...
// f64x2

// is_pod - not a guerrero implemented type
// is_ref
// is_function
// is_class
// is_struct - different from class, this is for stuff that require more than just primitives, but it will capture the same stuff from is_class, is_class is just for purely class/primitive stuff inside of it, no guerrero types like maps
// is_primitive
// is_enum
// is_union
// is_intersection
// is_tuple
// is_abstract
// is_str
// is_fstr
// is_arr
// is_map
// is_set
// is_sset - sparseset

// is_null - just use if null checks smh
// is_readonly
// is_optional
// is_managed *unsure
// is_const *is_reaadonly?
// is_virtual - is a manually made getter or setter

// size_of
// offset_of
// align_of
// type_id_of - requires a rewrite of guerrero to make type_ids be on every struct not only abstract structs
// name_of - debug only

// instance_of_id(instance_ptr, type_id) - checks if the struct is of the type id, would be used for instanceof syntax internally
// id_to_ctor - type id to constructor function, can be used with the new keyword

// bit_offset_of
// bit_width_of
// bit_mask_of

// enum_count
// enum_name

// checked_cast
// unsafe_cast
// bit_cast