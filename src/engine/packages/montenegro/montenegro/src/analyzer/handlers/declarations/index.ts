import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';

import { handle_function_declaration } from '@self/analyzer/handlers/declarations/declaration/function';
import { handle_variable_declaration } from '@self/analyzer/handlers/declarations/declaration/variable';

import { UnsupportedFeatureError } from '@self/diagnostics/errors/syntax';

export function handle_declaration(
   visitor: IMontenegroVisitor,
   //
   node: swc.Declaration
): swc.Declaration {
   switch (node.type) {
      case 'FunctionDeclaration': {
         return handle_function_declaration(visitor, node);
      }

      case 'VariableDeclaration': {
         return handle_variable_declaration(visitor, node);
      }

      case 'ClassDeclaration': {
         return visitor.visitClassDeclaration(node);
      }

      default: {
         visitor.ctx.raise(new UnsupportedFeatureError(visitor.ctx, node.span, `declaration type '${node.type}'`));

         return node;
      }
   }
}