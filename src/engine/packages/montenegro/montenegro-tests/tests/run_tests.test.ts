'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-tests/tests/run_tests.test.ts
 */

import { describe } from '@eldritch-engine/test/index';

import { make_test as codegen_class_access_test } from '@self/codegen/class/e2e_class_access';
import { make_test as codegen_class_getter_test } from '@self/codegen/class/e2e_class_getter';
import { make_test as codegen_class_inheritance_test } from '@self/codegen/class/e2e_class_inheritance';
import { make_test as codegen_class_member_get_test } from '@self/codegen/class/e2e_class_member_get';
import { make_test as codegen_class_member_set_test } from '@self/codegen/class/e2e_class_member_set';
import { make_test as codegen_class_new_dynamic_test } from '@self/codegen/class/e2e_class_new_dynamic';
import { make_test as codegen_class_new_test } from '@self/codegen/class/e2e_class_new';
import { make_test as codegen_class_params_test } from '@self/codegen/class/e2e_class_params';
import { make_test as codegen_class_private_hash_test } from '@self/codegen/class/e2e_class_private_hash';
import { make_test as codegen_class_readonly_test } from '@self/codegen/class/e2e_class_readonly';
import { make_test as codegen_class_setter_test } from '@self/codegen/class/e2e_class_setter';
import { make_test as codegen_class_static_test } from '@self/codegen/class/e2e_class_static';
import { make_test as codegen_class_this_test } from '@self/codegen/class/e2e_class_this';
import { make_test as codegen_class_interface_validation_test } from '@self/codegen/class/e2e_interface_validation';
import { make_test as codegen_class_instanceof_test } from '@self/codegen/class/e2e_class_instanceof';
import { make_test as codegen_class_generics_test } from '@self/codegen/class/e2e_class_generics';

import { make_test as codegen_expressions_optional_chaining_test } from '@self/codegen/expressions/e2e_optional_chaining';

import { make_test as codegen_function_funcref_test } from '@self/codegen/function/e2e_funcref';
import { make_test as codegen_function_inline_test } from '@self/codegen/function/e2e_inline';
import { make_test as codegen_function_generics_test } from '@self/codegen/function/e2e_generics';

import { make_test as codegen_types_as_test } from '@self/codegen/types/e2e_as';

import { make_test as runtime_typedarray_bigint64_test } from '@self/runtime/builtins/ecmascript/class/typedarray/BigInt64Array';
import { make_test as runtime_typedarray_biguint64_test } from '@self/runtime/builtins/ecmascript/class/typedarray/BigUint64Array';
import { make_test as runtime_typedarray_float32_test } from '@self/runtime/builtins/ecmascript/class/typedarray/Float32Array';
import { make_test as runtime_typedarray_float64_test } from '@self/runtime/builtins/ecmascript/class/typedarray/Float64Array';
import { make_test as runtime_typedarray_int16_test } from '@self/runtime/builtins/ecmascript/class/typedarray/Int16Array';
import { make_test as runtime_typedarray_int32_test } from '@self/runtime/builtins/ecmascript/class/typedarray/Int32Array';
import { make_test as runtime_typedarray_int8_test } from '@self/runtime/builtins/ecmascript/class/typedarray/Int8Array';
import { make_test as runtime_typedarray_uint16_test } from '@self/runtime/builtins/ecmascript/class/typedarray/Uint16Array';
import { make_test as runtime_typedarray_uint32_test } from '@self/runtime/builtins/ecmascript/class/typedarray/Uint32Array';
import { make_test as runtime_typedarray_uint8_test } from '@self/runtime/builtins/ecmascript/class/typedarray/Uint8Array';

import { make_test as runtime_raw_arraybuffer_test } from '@self/runtime/builtins/ecmascript/class/typedarray/raw/ArrayBuffer';
import { make_test as runtime_raw_dataview_test } from '@self/runtime/builtins/ecmascript/class/typedarray/raw/DataView';
import { make_test as runtime_raw_sharedarraybuffer_test } from '@self/runtime/builtins/ecmascript/class/typedarray/raw/SharedArrayBuffer';

import { make_test as runtime_ecmascript_math_test } from '@self/runtime/builtins/ecmascript/class/Math';
import { make_test as runtime_montenegro_safety_test } from '@self/runtime/builtins/montenegro/safety';

async function main(): Promise<void> {
   describe('codegen', () => {
      describe('class', () => {
         codegen_class_access_test();
         codegen_class_getter_test();
         codegen_class_inheritance_test();
         codegen_class_member_get_test();
         codegen_class_member_set_test();
         codegen_class_new_dynamic_test();
         codegen_class_new_test();
         codegen_class_params_test();
         codegen_class_private_hash_test();
         codegen_class_readonly_test();
         codegen_class_setter_test();
         codegen_class_static_test();
         codegen_class_this_test();
         codegen_class_interface_validation_test();
         codegen_class_instanceof_test();
         codegen_class_generics_test();
      });

      describe('expressions', () => {
         codegen_expressions_optional_chaining_test();
      });

      describe('function', () => {
         codegen_function_funcref_test();
         codegen_function_inline_test();
         codegen_function_generics_test();
      });

      describe('types', () => {
         codegen_types_as_test();
      });
   });

   describe('runtime', () => {
      describe('builtins', () => {
         describe('ecmascript', () => {
            describe('class', () => {
               runtime_ecmascript_math_test();

               describe('typedarray', () => {
                  runtime_typedarray_bigint64_test();
                  runtime_typedarray_biguint64_test();
                  runtime_typedarray_float32_test();
                  runtime_typedarray_float64_test();
                  runtime_typedarray_int16_test();
                  runtime_typedarray_int32_test();
                  runtime_typedarray_int8_test();
                  runtime_typedarray_uint16_test();
                  runtime_typedarray_uint32_test();
                  runtime_typedarray_uint8_test();
               });

               describe('raw', () => {
                  runtime_raw_arraybuffer_test();
                  runtime_raw_dataview_test();
                  runtime_raw_sharedarraybuffer_test();
               });
            });
         });

         describe('montenegro', () => {
            runtime_montenegro_safety_test();
         });
      });
   });
}

await main();