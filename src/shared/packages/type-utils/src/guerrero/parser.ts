export type TypeNode =
   | IdentifierTypeNode
   | ArrayTypeNode
   | GenericTypeNode
   | UnionTypeNode
   | IntersectionTypeNode
   | TupleTypeNode
   | ObjectLiteralTypeNode
   | FunctionTypeNode
   | NullTypeNode
   | StringLiteralTypeNode
   | TypeofTypeNode
   | UnknownTypeNode;

export interface BaseTypeNode {
   kind: string;
}

export interface IdentifierTypeNode extends BaseTypeNode {
   kind: 'identifier';
   name: string;
   path?: string;
}

export interface TupleTypeNode extends BaseTypeNode {
   kind: 'tuple';
   element_types: TypeNode[];
}

export interface ArrayTypeNode extends BaseTypeNode {
   kind: 'array';
   element_type: TypeNode;
}

export interface GenericTypeNode extends BaseTypeNode {
   kind: 'generic';
   name: string;
   type_arguments: TypeNode[];
   path?: string;
}

export interface UnionTypeNode extends BaseTypeNode {
   kind: 'union';
   variants: TypeNode[];
}

export interface IntersectionTypeNode extends BaseTypeNode {
   kind: 'intersection';
   types: TypeNode[];
}

export interface ObjectLiteralTypeNode extends BaseTypeNode {
   kind: 'object';
   properties: {
      key: string;
      type?: TypeNode;
      is_optional: boolean;
      value?: boolean | number | string;
   }[];
}

export interface FunctionTypeNode extends BaseTypeNode {
   kind: 'function';
   parameters: {
      name: string;
      type: TypeNode;
      is_optional: boolean;
   }[];
   return_type: TypeNode;
}

export interface NullTypeNode extends BaseTypeNode {
   kind: 'null';
}

export interface StringLiteralTypeNode extends BaseTypeNode {
   kind: 'string_literal';
   value: string;
}

export interface TypeofTypeNode extends BaseTypeNode {
   kind: 'typeof';
   name: string;
   path?: string;
}

export interface UnknownTypeNode extends BaseTypeNode {
   kind: 'unknown';
   raw: string;
   error?: string;
}