'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/layout/parser.ts
 */

import type {
   TypeNode,
   UnionTypeNode,
   IntersectionTypeNode,
   ArrayTypeNode,
   TupleTypeNode,
   IdentifierTypeNode,
   GenericTypeNode,
   StringLiteralTypeNode,
   ObjectLiteralTypeNode,
   TypeofTypeNode,
   FunctionTypeNode
} from '@eldritch-engine/type-utils/guerrero/parser';

export class TypeParser {
   input: string;
   pos: number = 0;

   constructor(input: string) {
      this.input = input;
   }

   z_$format_error_message(
      message: string,
      position: number = this.pos
   ): string {
      const snippet_radius = 20;
      const start = Math.max(0, position - snippet_radius);
      const end = Math.min(this.input.length, position + snippet_radius);

      const snippet = this.input.substring(start, end);
      const pointer_pos = position - start;

      const pointer_line = ' '.repeat(pointer_pos) + '^';
      const formatted_snippet = `> ${snippet.replace(/\n/g, '\n> ')}`;
      const formatted_pointer = `  ${pointer_line}`;

      return `${message} at position ${position}\n${formatted_snippet}\n${formatted_pointer}\n`;
   }

   parse(): TypeNode {
      const type = this.parse_union();

      this.consume_whitespace();

      if (this.pos < this.input.length) {
         throw new Error(this.z_$format_error_message(`unexpected character '${this.input[this.pos]}'`));
      }

      return type;
   }

   parse_union(): TypeNode {
      let left = this.parse_intersection();
      this.consume_whitespace();

      if (this.peek() === '|') {
         const variants: TypeNode[] = [left];

         while (this.peek() === '|') {
            this.consume_char('|');

            variants.push(this.parse_intersection());

            this.consume_whitespace();
         }

         return {
            kind: 'union',
            variants
         } satisfies UnionTypeNode;
      }

      return left;
   }

   parse_intersection(): TypeNode {
      let left = this.parse_type_with_suffix();
      this.consume_whitespace();

      if (this.peek() === '&') {
         const types: TypeNode[] = [left];

         while (this.peek() === '&') {
            this.consume_char('&');

            types.push(this.parse_type_with_suffix());

            this.consume_whitespace();
         }

         return {
            kind: 'intersection',
            types
         } satisfies IntersectionTypeNode;
      }

      return left;
   }

   parse_type_with_suffix(): TypeNode {
      let base_type = this.parse_primary_type();

      while (this.peek() === '[') {
         this.consume_char('[');
         this.consume_whitespace();

         if (this.peek() === ']') {
            this.consume_char(']');

            base_type = {
               kind: 'array',
               element_type: base_type
            } satisfies ArrayTypeNode;
         } else {
            throw new Error(this.z_$format_error_message(`unexpected token. expected ']' for array suffix`));
         }
      }

      return base_type;
   }

   parse_primary_type(): TypeNode {
      this.consume_whitespace();

      if (this.peek() === '(') {
         const saved_pos = this.pos;

         try {
            return this.parse_function_type();
         } catch {
            this.pos = saved_pos;
            this.consume_char('(');

            const type = this.parse_union();
            this.consume_char(')');

            return type;
         }
      }

      if (this.peek() === '{') {
         return this.parse_object_literal();
      }

      if (this.peek() === '[') {
         return this.parse_bracket_tuple_type();
      }

      if (this.peek() === "'" || this.peek() === '"') {
         return this.parse_string_literal();
      }

      const raw_identifier = this.parse_identifier();

      if (raw_identifier === 'new') {
         this.consume_whitespace();

         return this.parse_function_type();
      }

      if (raw_identifier === 'typeof') {
         this.consume_whitespace();
         const target_name = this.parse_identifier();

         if (target_name === '') {
            throw new Error(this.z_$format_error_message(`expected an identifier after 'typeof'`));
         }

         let path: string | undefined;

         if (target_name.includes(':')) {
            const last_colon_idx = target_name.lastIndexOf(':');

            path = target_name.substring(0, last_colon_idx);

            const name = target_name.substring(last_colon_idx + 1);

            return {
               kind: 'typeof',
               name: name,
               path: path
            } satisfies TypeofTypeNode;
         }

         return {
            kind: 'typeof',
            name: target_name
         } satisfies TypeofTypeNode;
      }

      if (raw_identifier === '') {
         throw new Error(this.z_$format_error_message(`expected a type identifier`));
      }

      this.consume_whitespace();

      if (this.peek() === '<') {
         return this.parse_generic_type(raw_identifier);
      }

      if (
         raw_identifier === 'null'
         || raw_identifier === 'undefined'
      ) {
         return {
            kind: 'null'
         };
      }

      if (raw_identifier.includes(':')) {
         const last_colon_idx = raw_identifier.lastIndexOf(':');
         const path = raw_identifier.substring(0, last_colon_idx);
         const name = raw_identifier.substring(last_colon_idx + 1);

         if (!name) {
            throw new Error(this.z_$format_error_message(`invalid qualified identifier: missing class name after colon`));
         }

         return {
            kind: 'identifier',
            name,
            path
         } satisfies IdentifierTypeNode;
      }

      return {
         kind: 'identifier',
         name: raw_identifier
      };
   }

   z_$parse_function_parameters(): FunctionTypeNode['parameters'] {
      this.consume_char('(');

      const parameters: FunctionTypeNode['parameters'] = [];

      while (
         this.peek() !== ')'
         && this.pos < this.input.length
      ) {
         let param_name = this.parse_identifier(false);
         let is_optional = false;

         if (this.peek() === '?') {
            this.consume_char('?');

            is_optional = true;
         }

         if (this.peek() === ':') {
            this.consume_char(':');

            parameters.push({
               name: param_name,
               type: this.parse_union(),
               is_optional
            });
         } else {
            parameters.push({
               name: `arg${parameters.length}`,
               type: new TypeParser(param_name).parse(),
               is_optional
            });
         }

         if (this.peek() === ',') {
            this.consume_char(',');
         }
      }

      this.consume_char(')');

      return parameters;
   }

   parse_function_type(): FunctionTypeNode {
      const parameters = this.z_$parse_function_parameters();

      this.consume_whitespace();

      if (this.input.substring(this.pos, this.pos + 2) !== '=>') {
         throw new Error('expected =>');
      }

      this.pos += 2;
      this.consume_whitespace();

      const return_type = this.parse_union();

      return {
         kind: 'function',
         parameters,
         return_type
      };
   }

   parse_object_literal(): ObjectLiteralTypeNode {
      this.consume_char('{');

      const properties: ObjectLiteralTypeNode['properties'] = [];

      while (this.peek() !== '}') {
         if (this.pos >= this.input.length) {
            throw new Error(this.z_$format_error_message('unterminated object literal'));
         }

         const key = this.parse_identifier(false);

         this.consume_whitespace();

         if (
            this.peek() === '('
            || this.peek() === '<'
         ) {
            if (this.peek() === '<') {
               let depth = 0;

               while (this.pos < this.input.length) {
                  const char = this.input[this.pos];

                  switch (char) {
                     case '<': {
                        depth++;

                        break;
                     }

                     case '>': {
                        depth--;

                        break;
                     }
                  }

                  this.pos++;

                  if (depth === 0) {
                     break;
                  }
               }
            }

            const parameters = this.z_$parse_function_parameters();

            this.consume_whitespace();

            let return_type: TypeNode = {
               kind: 'identifier',
               name: 'any'
            };

            if (this.peek() === ':') {
               this.consume_char(':');

               return_type = this.parse_union();
            }

            properties.push({
               key,
               is_optional: false,
               type: {
                  kind: 'function',
                  parameters,
                  return_type
               }
            });

            this.consume_whitespace();

            if (
               this.peek() === ','
               || this.peek() === ';'
            ) {
               this.pos++;
               this.consume_whitespace();
            }

            continue;
         }

         this.consume_char(':');
         this.consume_whitespace();

         if (
            this.peek() === 't'
            || this.peek() === 'f'
         ) {
            const val = this.parse_identifier();

            if (val === 'true') {
               properties.push({
                  key,
                  is_optional: false,
                  value: true
               });
            } else if (val === 'false') {
               properties.push({
                  key,
                  is_optional: false,
                  value: false
               });
            } else {
               properties.push({
                  key,
                  is_optional: false,
                  type: {
                     kind: 'identifier',
                     name: val
                  }
               });
            }
         } else {
            const type = this.parse_union();

            properties.push({
               key,
               is_optional: false,
               type
            });
         }

         this.consume_whitespace();

         if (
            this.peek() === ','
            || this.peek() === ';'
         ) {
            this.pos++;

            this.consume_whitespace();
         }
      }

      this.consume_char('}');

      return {
         kind: 'object',
         properties
      };
   }

   parse_string_literal(): StringLiteralTypeNode {
      const quote = this.peek()!;

      this.consume_char(quote);

      let value = '';

      while (this.peek() !== quote) {
         if (this.pos >= this.input.length) {
            throw new Error(this.z_$format_error_message('unterminated string literal'));
         }

         const char = this.input[this.pos++];

         if (char === '\\') {
            if (this.pos >= this.input.length) {
               throw new Error(this.z_$format_error_message('unterminated escape sequence'));
            }

            value += this.input[this.pos++];
         } else {
            value += char;
         }
      }

      this.consume_char(quote);

      return {
         kind: 'string_literal',
         value
      };
   }

   parse_generic_type(
      generic_base: string
   ): TypeNode {
      this.consume_char('<');

      const args: TypeNode[] = [];

      while (this.peek() !== '>') {
         args.push(this.parse_union());

         this.consume_whitespace();

         if (this.peek() === '.') {
            this.pos--;
         }

         if (this.peek() === ',') {
            this.consume_char(',');
         } else if (this.peek() !== '>') {
            throw new Error(this.z_$format_error_message(`expected ',' or '>' in generic arguments of '${generic_base}'`));
         }
      }

      this.consume_char('>');

      return {
         kind: 'generic',
         name: generic_base,
         type_arguments: args
      } satisfies GenericTypeNode;
   }

   parse_bracket_tuple_type(): TypeNode {
      this.consume_char('[');

      const elements: TypeNode[] = [];

      while (this.peek() !== ']') {
         if (this.pos >= this.input.length) {
            throw new Error(this.z_$format_error_message(`expected ']' to close tuple, found end of input`));
         }

         elements.push(this.parse_union());
         this.consume_whitespace();

         if (this.peek() === ',') {
            this.consume_char(',');
         } else if (this.peek() !== ']') {
            // allow trailing comma
         }
      }

      this.consume_char(']');

      return {
         kind: 'tuple',
         element_types: elements
      } satisfies TupleTypeNode;
   }

   parse_identifier(allow_colon: boolean = true): string {
      this.consume_whitespace();
      let start = this.pos;

      while (
         this.pos < this.input.length
      ) {
         const char = this.input[this.pos]!;

         if (/[a-zA-Z0-9_\.\/\-@$]/.test(char)) {
            this.pos++;
         } else if (allow_colon && char === ':') {
            this.pos++;
         } else {
            break;
         }
      }

      return this.input.slice(start, this.pos);
   }

   parse_number(): number {
      this.consume_whitespace();
      let start = this.pos;

      while (
         this.pos < this.input.length
         && /[0-9]/.test(this.input[this.pos]!)
      ) {
         this.pos++;
      }

      const num_str = this.input.slice(start, this.pos);

      if (num_str.length === 0) {
         throw new Error(this.z_$format_error_message('expected a number'));
      }

      return Number.parseInt(num_str, 10);
   }

   peek(): string | undefined {
      return this.pos < this.input.length ? this.input[this.pos]! : undefined;
   }

   consume_char(char: string): void {
      this.consume_whitespace();

      if (this.input[this.pos] === char) {
         this.pos++;
      } else {
         throw new Error(this.z_$format_error_message(`expected '${char}' but found '${this.input[this.pos] ?? 'end of string'}'`));
      }

      this.consume_whitespace();
   }

   consume_whitespace(): void {
      while (
         this.pos < this.input.length
         && /\s/.test(this.input[this.pos]!)
      ) {
         this.pos++;
      }
   }
}

export function stringify_type_node(
   node: TypeNode
): string {
   switch (node.kind) {
      case 'identifier': {
         return node.name;
      }

      case 'string_literal': {
         return `'${node.value}'`;
      }

      case 'null': {
         return 'null';
      }

      case 'array': {
         const element_string = stringify_type_node(node.element_type);

         if (
            (
               element_string.includes(' ')
               || element_string.includes('|')
               || element_string.includes('&')
            )
            && !element_string.startsWith('(')
         ) {
            return `(${element_string})[]`;
         }

         return `${element_string}[]`;
      }

      case 'tuple': {
         return `[${node.element_types.map(stringify_type_node).join(', ')}]`;
      }

      case 'generic': {
         return `${node.name}<${node.type_arguments.map(stringify_type_node).join(', ')}>`;
      }

      case 'union': {
         return node.variants.map((v) => stringify_type_node(v)).join(' | ');
      }

      case 'intersection': {
         return node.types.map((t) => stringify_type_node(t)).join(' & ');
      }

      case 'object': {
         return '{ '
            + node.properties
               .map((p) => {
                  if (
                     p.type
                     && p.type.kind === 'function'
                  ) {
                     const params = p.type.parameters
                        .map((pm) => `${pm.name}${pm.is_optional ? '?' : ''}: ${stringify_type_node(pm.type)}`)
                        .join(', ');

                     return `${p.key}(${params}): ${stringify_type_node(p.type.return_type)}`;
                  }

                  return `${p.key}: ${p.value ?? stringify_type_node(p.type!)}`;
               })
               .join('; ')
            + ' }';
      }

      case 'typeof': {
         return `typeof ${node.name}`;
      }

      case 'function': {
         const params = node.parameters.map(p => `${p.name}${p.is_optional ? '?' : ''}: ${stringify_type_node(p.type)}`).join(', ');

         return `(${params}) => ${stringify_type_node(node.return_type)}`;
      }

      default: {
         return '';
      }
   }
}