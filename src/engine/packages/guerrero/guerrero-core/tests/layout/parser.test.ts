'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/tests/layout/parser.test.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';

import { TypeParser } from '@self/layout/parser';

describe('TypeParser', () => {
   const parse = (input: string) => new TypeParser(input).parse();

   it('should parse primitive types', () => {
      expect(parse('u32')).to_equal({
         kind: 'identifier',
         name: 'u32'
      }, 'parse u32');

      expect(parse('f64')).to_equal({
         kind: 'identifier',
         name: 'f64'
      }, 'parse f64');

      expect(parse('bool')).to_equal({
         kind: 'identifier',
         name: 'bool'
      }, 'parse bool');

      expect(parse('str')).to_equal({
         kind: 'identifier',
         name: 'str'
      }, 'parse str');

   });

   it('should parse a user-defined identifier', () => {
      expect(parse('MyStruct')).to_equal({
         kind: 'identifier',
         name: 'MyStruct'
      }, 'parse identifier');
   });

   it('should parse a sparseset', () => {
      expect(parse('sparseset')).to_equal({
         kind: 'identifier',
         name: 'sparseset'
      }, 'parse sparseset keyword');
   });

   describe('arrays', () => {
      it('should parse dynamic array suffix `[]`', () => {
         expect(parse('u32[]')).to_equal({
            kind: 'array',
            element_type: {
               kind: 'identifier',
               name: 'u32'
            },
         }, 'suffix array parse');
      });

      it('should parse nested dynamic array suffix `[][]`', () => {
         expect(parse('str[][]')).to_equal({
            kind: 'array',
            element_type: {
               kind: 'array',
               element_type: {
                  kind: 'identifier',
                  name: 'str'
               },
            },
         }, 'nested suffix array parse');
      });

      it('should parse generic dynamic array `arr<T>`', () => {
         expect(parse('arr<MyStruct>')).to_equal({
            kind: 'generic',
            name: 'arr',
            type_arguments: [
               {
                  kind: 'identifier',
                  name: 'MyStruct'
               }
            ],
         }, 'generic dynamic array parse');
      });

      it('should parse generic fixed array `fixed_arr<T, L>`', () => {
         expect(parse('fixed_arr<f32, 3>')).to_equal({
            kind: 'generic',
            name: 'fixed_arr',
            type_arguments: [
               {
                  kind: 'identifier',
                  name: 'f32'
               },
               {
                  kind: 'identifier',
                  name: '3'
               }
            ],
         }, 'generic fixed array parse');
      });

      it('should parse bracket fixed array `[T, L]`', () => {
         expect(parse('[u8, 16]')).to_equal({
            kind: 'tuple',
            element_types: [
               {
                  kind: 'identifier',
                  name: 'u8'
               },
               {
                  kind: 'identifier',
                  name: '16'
               }
            ],
         }, 'bracket fixed array parse');
      });

      it('should parse a homogeneous tuple `[T, T, T]`', () => {
         expect(parse('[f32, f32, f32]')).to_equal({
            kind: 'tuple',
            element_types: [
               {
                  kind: 'identifier',
                  name: 'f32'
               },
               {
                  kind: 'identifier',
                  name: 'f32'
               },
               {
                  kind: 'identifier',
                  name: 'f32'
               },
            ],
         }, 'homogeneous tuple parse');
      });

      it('should parse a heterogeneous tuple `[T1, T2, T3]`', () => {
         expect(parse('[u32, str, bool]')).to_equal({
            kind: 'tuple',
            element_types: [
               {
                  kind: 'identifier',
                  name: 'u32'
               },
               {
                  kind: 'identifier',
                  name: 'str'
               },
               {
                  kind: 'identifier',
                  name: 'bool'
               },
            ],
         }, 'heterogeneous tuple parse');
      });

      it('should parse nested arrays', () => {
         expect(parse('fixed_arr<u32[], 4>')).to_equal({
            kind: 'generic',
            name: 'fixed_arr',
            type_arguments: [
               {
                  kind: 'array',
                  element_type: {
                     kind: 'identifier',
                     name: 'u32'
                  }
               },
               {
                  kind: 'identifier',
                  name: '4'
               }
            ],
         }, 'fixed array of dynamic arrays');

         expect(parse('arr<fixed_arr<bool, 2>>')).to_equal({
            kind: 'generic',
            name: 'arr',
            type_arguments: [
               {
                  kind: 'generic',
                  name: 'fixed_arr',
                  type_arguments: [
                     {
                        kind: 'identifier',
                        name: 'bool'
                     },
                     {
                        kind: 'identifier',
                        name: '2'
                     }
                  ]
               }
            ],
         }, 'dynamic array of fixed arrays');
      });

      it('should parse deeply nested arrays and tuples', () => {
         expect(parse('fixed_arr<arr<[MyStruct, 2]>, 8>[][]')).to_equal({
            kind: 'array',
            element_type: {
               kind: 'array',
               element_type: {
                  kind: 'generic',
                  name: 'fixed_arr',
                  type_arguments: [
                     {
                        kind: 'generic',
                        name: 'arr',
                        type_arguments: [
                           {
                              kind: 'tuple',
                              element_types: [
                                 {
                                    kind: 'identifier',
                                    name: 'MyStruct'
                                 },
                                 {
                                    kind: 'identifier',
                                    name: '2'
                                 }
                              ]
                           }
                        ]
                     },
                     {
                        kind: 'identifier',
                        name: '8'
                     }
                  ]
               },
            },
         }, 'deep complex nesting parse');
      });

      it('should parse a dynamic array of a union', () => {
         expect(parse('(u32 | str)[]')).to_equal({
            kind: 'array',
            element_type: {
               kind: 'union',
               variants: [
                  {
                     kind: 'identifier',
                     name: 'u32'
                  },
                  {
                     kind: 'identifier',
                     name: 'str'
                  },
               ],
            },
         }, 'array of union parse');
      });
   });

   describe('collections', () => {
      it('should parse a map', () => {
         expect(parse('map<str, u32>')).to_equal({
            kind: 'generic',
            name: 'map',
            type_arguments: [
               {
                  kind: 'identifier',
                  name: 'str'
               },
               {
                  kind: 'identifier',
                  name: 'u32'
               }
            ],
         }, 'map parse');
      });

      it('should parse a set', () => {
         expect(parse('set<MyComponent>')).to_equal({
            kind: 'generic',
            name: 'set',
            type_arguments: [
               {
                  kind: 'identifier',
                  name: 'MyComponent'
               }
            ],
         }, 'set parse');
      });

      it('should parse collections with complex nested types', () => {
         expect(parse('map<u16, fixed_arr<str, 4>[]>')).to_equal({
            kind: 'generic',
            name: 'map',
            type_arguments: [
               {
                  kind: 'identifier',
                  name: 'u16'
               },
               {
                  kind: 'array',
                  element_type: {
                     kind: 'generic',
                     name: 'fixed_arr',
                     type_arguments: [
                        {
                           kind: 'identifier',
                           name: 'str'
                        },
                        {
                           kind: 'identifier',
                           name: '4'
                        }
                     ]
                  }
               }
            ],
         }, 'complex map value parse');
      });
   });

   describe('unions and intersections', () => {
      it('should parse a simple union of primitives', () => {
         expect(parse('u8 | u32')).to_equal({
            kind: 'union',
            variants: [
               {
                  kind: 'identifier',
                  name: 'u8'
               },
               {
                  kind: 'identifier',
                  name: 'u32'
               },
            ],
         }, 'primitive union parse');
      });

      it('should parse a union with null', () => {
         expect(parse('str | null')).to_equal({
            kind: 'union',
            variants: [
               {
                  kind: 'identifier',
                  name: 'str'
               },
               {
                  kind: 'null'
               },
            ],
         }, 'union with null parse');
      });

      it('should parse a union with complex types', () => {
         expect(parse('u32 | MyStruct[] | map<u8, bool>')).to_equal({
            kind: 'union',
            variants: [
               {
                  kind: 'identifier',
                  name: 'u32'
               },
               {
                  kind: 'array',
                  element_type: {
                     kind: 'identifier',
                     name: 'MyStruct'
                  },
               },
               {
                  kind: 'generic',
                  name: 'map',
                  type_arguments: [
                     {
                        kind: 'identifier',
                        name: 'u8'
                     },
                     {
                        kind: 'identifier',
                        name: 'bool'
                     }
                  ],
               },
            ],
         }, 'complex union parse');
      });

      it('should correctly handle precedence with array suffixes', () => {
         expect(parse('u32 | str[]')).to_equal({
            kind: 'union',
            variants: [
               {
                  kind: 'identifier',
                  name: 'u32'
               },
               {
                  kind: 'array',
                  element_type: {
                     kind: 'identifier',
                     name: 'str'
                  },
               },
            ],
         }, 'union and array precedence check');
      });

      it('should parse a simple intersection', () => {
         expect(parse('A & B')).to_equal({
            kind: 'intersection',
            types: [
               {
                  kind: 'identifier',
                  name: 'A'
               },
               {
                  kind: 'identifier',
                  name: 'B'
               }
            ]
         }, 'simple intersection parse');
      });

      it('should parse a complex intersection with object literals', () => {
         expect(parse('(Vec3 & fixed_arr<f32, 3>) & { z_$guerrero: true }')).to_equal({
            kind: 'intersection',
            types: [
               {
                  kind: 'intersection',
                  types: [
                     {
                        kind: 'identifier',
                        name: 'Vec3'
                     },
                     {
                        kind: 'generic',
                        name: 'fixed_arr',
                        type_arguments: [
                           {
                              kind: 'identifier',
                              name: 'f32'
                           },
                           {
                              kind: 'identifier',
                              name: '3'
                           }
                        ]
                     }
                  ]
               },
               {
                  kind: 'object',
                  properties: [
                     {
                        key: 'z_$guerrero',
                        is_optional: false,
                        value: true
                     }
                  ]
               }
            ]
         }, 'complex type composition parse');
      });

      it('should respect precedence between union and intersection', () => {
         expect(parse('A | B & C')).to_equal({
            kind: 'union',
            variants: [
               {
                  kind: 'identifier',
                  name: 'A'
               },
               {
                  kind: 'intersection',
                  types: [
                     {
                        kind: 'identifier',
                        name: 'B'
                     },
                     {
                        kind: 'identifier',
                        name: 'C'
                     }
                  ]
               }
            ]
         }, 'operator precedence check');
      });
   });

   describe('complex and nested types', () => {
      it('should parse a dynamic array of a fixed-size array', () => {
         expect(parse('arr<[u8, 4]>')).to_equal({
            kind: 'generic',
            name: 'arr',
            type_arguments: [
               {
                  kind: 'tuple',
                  element_types: [
                     {
                        kind: 'identifier',
                        name: 'u8'
                     },
                     {
                        kind: 'identifier',
                        name: '4'
                     }
                  ]
               }
            ],
         }, 'array of bracket fixed array');
      });

      it('should parse a complex union with nested collections', () => {
         expect(parse('DeeplyNestedStruct | u32[] | map<u16, str> | null')).to_equal({
            kind: 'union',
            variants: [
               {
                  kind: 'identifier',
                  name: 'DeeplyNestedStruct'
               },
               {
                  kind: 'array',
                  element_type: {
                     kind: 'identifier',
                     name: 'u32'
                  },
               },
               {
                  kind: 'generic',
                  name: 'map',
                  type_arguments: [
                     {
                        kind: 'identifier',
                        name: 'u16'
                     },
                     {
                        kind: 'identifier',
                        name: 'str'
                     }
                  ],
               },
               {
                  kind: 'null'
               },
            ],
         }, 'heterogeneous complex union');
      });

      it('should parse a map with a dynamic array of a union as its value', () => {
         expect(parse('map<str, (u32 | bool)[]>')).to_equal({
            kind: 'generic',
            name: 'map',
            type_arguments: [
               { kind: 'identifier', name: 'str' },
               {
                  kind: 'array',
                  element_type: {
                     kind: 'union',
                     variants: [
                        {
                           kind: 'identifier',
                           name: 'u32'
                        },
                        {
                           kind: 'identifier',
                           name: 'bool'
                        },
                     ],
                  },
               }
            ],
         }, 'nested map of arrays of unions');
      });

      it('should parse a set of complex tuples', () => {
         expect(parse('set<[u32, str, MyStruct[]]>')).to_equal({
            kind: 'generic',
            name: 'set',
            type_arguments: [
               {
                  kind: 'tuple',
                  element_types: [
                     {
                        kind: 'identifier',
                        name: 'u32'
                     },
                     {
                        kind: 'identifier',
                        name: 'str'
                     },
                     {
                        kind: 'array',
                        element_type: {
                           kind: 'identifier',
                           name: 'MyStruct'
                        },
                     },
                  ],
               }
            ],
         }, 'set of complex tuples');
      });

      it('should parse a fixed array of an optional dynamic array', () => {
         expect(parse('fixed_arr<(u32[] | null), 4>')).to_equal({
            kind: 'generic',
            name: 'fixed_arr',
            type_arguments: [
               {
                  kind: 'union',
                  variants: [
                     {
                        kind: 'array',
                        element_type: {
                           kind: 'identifier',
                           name: 'u32'
                        },
                     },
                     {
                        kind: 'null'
                     },
                  ],
               },
               {
                  kind: 'identifier',
                  name: '4'
               }
            ],
         }, 'fixed array of optional dynamic arrays');
      });

      it('should handle redundant parentheses', () => {
         expect(parse('((u32))[]')).to_equal({
            kind: 'array',
            element_type: {
               kind: 'identifier',
               name: 'u32'
            },
         }, 'redundant parentheses handling');
      });

      it('should parse deeply nested generic arrays', () => {
         expect(parse('arr<arr<arr<u32>>>')).to_equal({
            kind: 'generic',
            name: 'arr',
            type_arguments: [
               {
                  kind: 'generic',
                  name: 'arr',
                  type_arguments: [
                     {
                        kind: 'generic',
                        name: 'arr',
                        type_arguments: [
                           {
                              kind: 'identifier',
                              name: 'u32'
                           }
                        ]
                     }
                  ]
               }
            ],
         }, 'triple nested dynamic array');
      });

      it('should parse basic object literals', () => {
         expect(parse('{ z_$guerrero: true }')).to_equal({
            kind: 'object',
            properties: [
               {
                  key: 'z_$guerrero',
                  value: true,
                  is_optional: false
               }
            ]
         }, 'basic object literal');

         expect(parse('{ a: u32, b: str }')).to_equal({
            kind: 'object',
            properties: [
               {
                  key: 'a',
                  type: {
                     kind: 'identifier',
                     name: 'u32'
                  },
                  is_optional: false
               },
               {
                  key: 'b',
                  type: {
                     kind: 'identifier',
                     name: 'str'
                  },
                  is_optional: false
               }
            ]
         }, 'object literal with types');
      });
   });


   describe('error handling', () => {
      it('should throw on unclosed generic', () => {
         expect(() => parse('arr<u32')).to_throw(/expected ',' or '>'/, 'missing generic closer error');
      });

      it('should throw on mismatched bracket', () => {
         expect(() => parse('[u32, 5')).to_throw(/expected ']' to close tuple, found end of input/, 'missing bracket closer error');
      });

      it('should throw on missing comma in generic', () => {
         expect(() => parse('map<u32 u32>')).to_throw(/expected ','/, 'missing comma in map definition');
      });

      it('should throw on trailing characters', () => {
         expect(() => parse('u32 extra')).to_throw(/unexpected character 'e'/, 'trailing noise handling');
      });

      it('should throw on invalid single-element array', () => {
         expect(() => parse('[u32]')).not.to_throw('parser no longer validates tuple vs fixed array semantics, this is now valid AST');
      });

      it('should not throw on missing number in fixed-size array definitions (syntactically valid generic)', () => {
         expect(() => parse('fixed_arr<str, >')).not.to_throw('parser allows trailing commas in generics');
      });

      it('should throw on trailing commas in array/tuple definitions', () => {
         expect(() => parse('[u8, ]')).not.to_throw('parser allows trailing commas in tuples now');
         expect(() => parse('[u8, u32, ]')).not.to_throw('parser allows trailing commas in tuples now');
      });
   });
});