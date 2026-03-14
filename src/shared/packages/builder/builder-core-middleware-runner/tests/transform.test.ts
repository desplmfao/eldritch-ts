'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/builder/builder-core-middleware-runner/tests/transform.test.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import * as swc from '@swc/core/index';

import { apply_distributed_enum_transform } from '@self/transform';
import { MockBuildTimeRegistry } from '@eldritch-engine/type-utils/builder/registry';

const PARSER_OPTIONS: swc.ParseOptions = {
   syntax: 'typescript',
   tsx: false,
   decorators: true,
   dynamicImport: true,
};

describe('distributed enum transform', () => {
   let registry: MockBuildTimeRegistry;

   const project_root = '/app';
   const file_path = '/app/src/systems/game.ts';
   const enum_file_path = '/app/src/enums/game_state.ts';
   const internal_views_path = 'src/__generated__/internal.ts';

   before_each(() => {
      registry = new MockBuildTimeRegistry();
      registry.project_root_path = project_root;
   });

   it('should rewrite enum access inside world method calls like set_state and in_state', async () => {
      const code = `\
import { GameState } from '../enums/game_state';

class MySystem {
   update(world: World) {
      world.set_state(GameState.Menu);

      if (world.in_state(GameState.Playing)) {
         console.log('playing');
      }
   }
}\
`;

      registry.resolve_canonical_identifier = (name: string, context: string) => {
         if (name === 'GameState') {
            return {
               name: 'GameState',
               file_path: enum_file_path
            };
         }

         return {
            name,
            file_path: context
         };
      };

      const canonical_id = `${enum_file_path}::GameState`;
      registry.distributed_definitions.set(canonical_id, 'GeneratedStates');

      const result = await apply_distributed_enum_transform(
         code,
         registry,
         file_path,
         internal_views_path,
         {
            parser_options: PARSER_OPTIONS,
            verbose: false
         }
      );

      expect(result).to_contain(`import { GeneratedStates } from '../__generated__/internal';`);

      const expected_menu_access = 'GeneratedStates.src_enums_game_state_ts__GameState__Menu';
      const expected_playing_access = 'GeneratedStates.src_enums_game_state_ts__GameState__Playing';

      expect(result).to_contain(`world.set_state(${expected_menu_access})`);
      expect(result).to_contain(`world.in_state(${expected_playing_access})`);
   });

   it('should not rewrite enums that are not marked as distributed', async () => {
      const code = `\
import { LocalEnum } from './local';

world.set_state(LocalEnum.Value);\
`;

      registry.resolve_canonical_identifier = (name, ctx) => ({ name, file_path: ctx });


      const result = await apply_distributed_enum_transform(
         code,
         registry,
         file_path,
         internal_views_path,
         { parser_options: PARSER_OPTIONS }
      );

      expect(result).to_contain('world.set_state(LocalEnum.Value)');
      expect(result).not.to_contain('GeneratedStates');
   });

   it('should zombify (remove) the original enum declaration if it is in the file being processed', async () => {
      const code = `\
export enum MyDistributedEnum {
   A = 0,
   B = 1
}

function test() {
   return MyDistributedEnum.A;
}\
`;
      const current_file = '/app/src/defs.ts';

      registry.resolve_canonical_identifier = (name, ctx) => ({ name, file_path: ctx });

      const canonical_id = `${current_file}::MyDistributedEnum`;
      registry.distributed_definitions.set(canonical_id, 'GlobalEnums');

      const result = await apply_distributed_enum_transform(
         code,
         registry,
         current_file,
         internal_views_path,
         {
            parser_options: PARSER_OPTIONS
         }
      );

      expect(result).not.to_contain('export enum MyDistributedEnum');
      expect(result).to_contain('function test() {');

      expect(result).to_contain('return GlobalEnums.src_defs_ts__MyDistributedEnum__A');
   });

   describe('import declaration handling', () => {
      const target_enum_file = '/app/src/target_enum.ts';

      before_each(() => {
         registry.resolve_canonical_identifier = (name: string, context: string) => {
            if (name === 'MyEnum') {
               return {
                  name: 'MyEnum',
                  file_path: target_enum_file
               };
            }

            return {
               name,
               file_path: context
            };
         };

         const id = `${target_enum_file}::MyEnum`;

         registry.distributed_definitions.set(id, 'GlobalEnums');
      });

      it('should completely remove an import statement if it only contains the distributed enum', async () => {
         const code = `\
import { MyEnum } from './target_enum';

console.log(MyEnum.A);\
`;
         const result = await apply_distributed_enum_transform(
            code,
            registry,
            file_path,
            internal_views_path,
            {
               parser_options: PARSER_OPTIONS
            }
         );

         expect(result).not.to_contain(`import { MyEnum } from './target_enum';`);
         expect(result).to_contain(`import { GlobalEnums } from '../__generated__/internal';`);
         expect(result).to_contain(`console.log(GlobalEnums.src_target_enum_ts__MyEnum__A)`);
      });

      it('should rewrite an import statement to exclude the distributed enum but keep others', async () => {
         const code = `\
import { MyEnum, OtherClass } from './target_enum';
import { AnotherThing } from './other';

const x = new OtherClass();
const y = MyEnum.B;\
`;

         const result = await apply_distributed_enum_transform(
            code,
            registry,
            file_path,
            internal_views_path,
            {
               parser_options: PARSER_OPTIONS
            }
         );

         expect(result).to_contain(`import { OtherClass } from './target_enum';`);
         expect(result).not.to_contain(`import { MyEnum, OtherClass }`);
         expect(result).to_contain(`import { AnotherThing } from './other';`);
         expect(result).to_contain(`const y = GlobalEnums.src_target_enum_ts__MyEnum__B;`);
      });

      it('should handle aliased imports correctly during removal', async () => {
         const code = `\
import { MyEnum as LocalAlias, KeepMe } from './target_enum';

console.log(LocalAlias.C);\
`;
         registry.resolve_canonical_identifier = (name: string, context: string) => {
            if (name === 'LocalAlias') {
               return {
                  name: 'MyEnum',
                  file_path: target_enum_file
               };
            }

            return {
               name,
               file_path: context
            };
         };

         const result = await apply_distributed_enum_transform(
            code,
            registry,
            file_path,
            internal_views_path,
            {
               parser_options: PARSER_OPTIONS
            }
         );

         expect(result).to_contain(`import { KeepMe } from './target_enum';`);
         expect(result).to_contain(`console.log(GlobalEnums.src_target_enum_ts__MyEnum__C)`);
      });
   });
});