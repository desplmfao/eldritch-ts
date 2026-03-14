'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/type-utils/src/guerrero/index.ts
 */

import type { FileOrigin } from '@self/builder/origin';

import type { map, arr, fixed_arr, set, blob, IGuerreroBlob, abstract_indexed_arr } from '@self/guerrero/markers';

import type {
   IGuerreroArray,
   IGuerreroFixedArray,
   IGuerreroMap,
   IGuerreroSet,
   IGuerreroSparseSet
} from '@self/guerrero/interfaces';

import type { TypeNode } from '@self/guerrero/parser';
import type { IMemoryViews } from '@self/guerrero/views';

import type { ImportInfo } from '@self/tddi/index';

import type { IsAny, IsUnknown } from '@self/index';

/** base type for representing a pointer/offset within a ArrayBufferLike */
export type Pointer = number;

/** represents a single node in the allocation tree for debugging and visualization */
export interface AllocationNode {
   /** the user pointer for this allocation */
   ptr: Pointer;
   /** the constructor of the IView that "owns" the data at this pointer */
   owner: IViewConstructor<IView>;
   /** the pointer to the parent allocation node, or `null` if this is a root allocation */
   parent_ptr?: Pointer;
   /** a set of pointers to direct child allocation nodes */
   children: Set<Pointer>;
}

/** interface for the allocation registry used for debugging memory hierarchy */
export interface IAllocationRegistry {
   /** */
   register(ptr: Pointer, owner: IViewConstructor<any>, parent_ptr?: Pointer): void;
   /** */
   unregister(ptr: Pointer): void;
   /** */
   get_node(ptr: Pointer): AllocationNode | undefined;
   /** */
   get_root_pointers(): ReadonlySet<Pointer>;
   /** */
   clear(): void;
}

export interface IAllocator {
   readonly buffer: ArrayBufferLike;

   /** unified container of fast typed array views over the entire buffer */
   readonly views: IMemoryViews;

   /**
    * allocates a block of memory
    *
    * @param size bytes to allocate
    * @param owner owner constructor for debugging
    * @param parent_ptr parent pointer for debugging
    */
   allocate(
      size: number,
      owner?: IViewConstructor<any>,
      parent_ptr?: Pointer
   ): Pointer;

   /**
    * frees a block of memory
    *
    * @param ptr pointer to free
    */
   free(ptr: Pointer): boolean;

   /**
    * reallocates a block of memory
    */
   reallocate(
      old_ptr: Pointer,
      new_size: number,
      owner?: IViewConstructor<any>,
      parent_ptr?: Pointer
   ): Pointer;

   /**
    * gets the size of an allocation
    */
   get_allocation_size(ptr: Pointer): number;

   /**
    * creates a new instance of a reflectable class, reusing pooled view instances if available
    *
    * @param ctor the constructor of the class to create
    * @param args additional arguments to pass to the constructor
    */
   create<T extends IView>(ctor: new (...args: any[]) => T, ...args: any[]): T;

   /**
    * destroys a view created via `create()`, freeing its memory and returning the view object to the pool
    *
    * @param view the view to destroy
    */
   destroy<T extends IView>(view: T): void;

   /// #if IS_SAFETY_ENABLED
   is_valid_memory_range(ptr: Pointer, size: number): boolean;

   readonly allocation_registry?: IAllocationRegistry;
   /// #endif
}

/** generic interface for ArrayBufferLike-backed views/wrappers */
export interface IView {
   /** the raw DataView used for memory access (legacy compat) */ // TODO: to be removed when everything is rewritten to use IMemoryViews
   readonly z_$view: DataView;
   /** centralized fast typed array accessors */
   readonly z_$views: IMemoryViews;

   /** the underlying buffer of the view */
   readonly z_$buffer: ArrayBufferLike;
   /** starting offset of this view/object in the buffer */
   z_$byte_offset: Pointer;
   /** the allocator responsible for this view's memory, if dynamic */
   readonly z_$allocator?: IAllocator;

   /** the constructor of the view that allocated this one, for hierarchy tracking */
   readonly z_$owner_constructor?: IViewConstructor<IView>;
   /** the pointer to the base of the allocation that owns this view */
   readonly z_$owner_allocation_ptr?: Pointer;

   /** releases the heap memory used by this instance and its children */
   free?(): void;
   /** copies all data from the source onto itself */
   z_$copy_from?(source: any): void;

   /** explicit resource management */
   [Symbol.dispose]?(): void;
}

export interface IViewConstructor<T extends IView = IView> {
   /** the pre-calculated binary layout schema for this type */
   readonly z_$schema: SchemaLayout;

   /** the constructor signature */
   new(
      buffer: ArrayBufferLike,
      byte_offset: Pointer,
      ...other: any[]
   ): T;
}

/** defines the contract for an IView-compatible struct that can be stored in a hash-based set or map */
export interface IHashable extends IView {
   /**  a custom hashing function that returns a 32-bit integer hash code for the object */
   z_$hash(): number;

   /**
    * a custom equality function to compare this object with another
    * 
    * @param other - the other object to compare against
    */
   z_$equals(other: this): boolean;
}

/** represents a raw decorator extracted from source code */
export interface RawDecorator {
   /** the name/identifier of the decorator */
   name: string;

   /**
    * arguments passed to the decorator, if any
    *
    * values are parsed using the static value parser and may be literals or simple identifiers
    *
    * if parsing fails or no arguments are provided, this may be undefined
    */
   arguments?: any[];

   /** the exact byte range of this decorator in the source file */
   span: { start: number; end: number; };

   /** the line/column location of this decorator */
   range: SourceRange;
}

/** base metadata common to all definitions */
export interface BaseMetadata {
   /** the name of the typescript class */
   name: string;

   /** a map of all imports available in the source file where this type is defined */
   imports?: Map<string, ImportInfo>;
}

/** metadata for an enum definition */
export interface MetadataEnum extends BaseMetadata {
   /** the type of definition this class represents */
   definition_type: 'enum';

   //

   /** enums cannot extend other types */
   extends?: never;
   /** enums cannot implement interfaces */
   implements?: never;
}

/** metadata for a struct (class-like) definition */
export interface MetadataStruct extends BaseMetadata {
   /** the type of definition this class represents */
   definition_type: 'struct';

   //

   /** the name of the single struct or interface this struct extends*/
   extends?: string;
   /** an array of names of interfaces this struct implements */
   implements?: string[];
}

/** metadata for an interface definition */
export interface MetadataInterface extends BaseMetadata {
   /** the type of definition this class represents */
   definition_type: 'interface';

   //

   /** an array of names of interfaces this interface extends */
   extends?: string[];
   /** interfaces do not implement other interfaces; they extend them */
   implements?: never;
}

/** */
export type Metadata = MetadataEnum | MetadataStruct | MetadataInterface;

/** metadata for a single variant within a union type */
export interface UnionVariantMetadata {
   /** the type string of the variant */
   type_string: string;
   /** the integer tag/discriminant for this variant */
   tag: number;
   /** the schema layout for this variant if it is a struct, otherwise undefined for primitives */
   schema?: SchemaLayout;
   /** detailed binary info for this variant */
   binary_info: BinaryTypeInfo;
}

/** defines the binary characteristics (size and alignment) of a reflected type */
export interface BinaryTypeInfo {
   /** size of the type in bytes */
   size: number;
   /** alignment requirement in bytes (must be a power of 2) */
   alignment: number;
   /** for map keys, the type string of the key element */
   key_type?: string;
   /** for arrays and map values, the type string of the element */
   element_type?: string;
   /** for fixed-size arrays, the number of elements */
   element_count?: number;
   /** indicates if this type represents a struct requiring recursive layout calculation */
   is_nested_struct?: boolean;
   /** indicates if the type represents a dynamic-size structure (string, dynamic array, map, set) */
   is_dynamic?: boolean;
   /** indicates if the type contains dynamic data internally */
   has_dynamic_data?: boolean;
   /** indicates if the type was explicitly marked as optional */
   is_optional?: boolean;
   /** indicates if the field itself is a pointer to the actual data */
   is_ptr?: boolean;
   /** if this property represents a typescript enum */
   is_enum?: boolean;
   /** if this property represents a tagged union */
   is_union?: boolean;
   /** if this property represents a tuple */
   is_tuple?: boolean;
   /** indicates if this type is an abstract base class stored as a pointer */
   is_abstract_type?: boolean;
   /** indicates if this is a nested array where the outer index maps 1:1 to an abstract registry, allowing monomorphic inner arrays */
   is_indexed_abstract?: boolean;
   /** if this property is a union, this holds the definitions of its variants */
   variants?: UnionVariantMetadata[];
   /** for bit-packed fields, the starting bit within the container field */
   bit_offset?: number;
   /** for bit-packed fields, the number of bits this property occupies */
   bit_width?: number;
   /** for array-like types, the pre-calculated schema for the element type */
   element_schema?: SchemaLayout;
   /** for tuple-like types, the pre-calculated schemas for each element */
   element_schemas?: SchemaLayout[];
   /** for map-like types, the pre-calculated schema for the key type */
   key_schema?: SchemaLayout;
}

/** defines a specific point in a source file */
export interface SourceLocation {
   /** 1-based line number */
   line: number;
   /** 1-based column number */
   column: number;
}

/** defines a range in a source file */
export interface SourceRange {
   start: SourceLocation;
   end: SourceLocation;
}

export interface MethodParameter {
   /** */
   name: string;
   /** */
   type: string;
   /** */
   type_node: TypeNode;
   /** */
   is_optional: boolean;
}

/** represents a member of a class found during analysis */
export interface ClassMemberMetadata {
   /** the name of the member */
   name: string;
   /** the type of member */
   kind: 'property' | 'method' | 'constructor' | 'accessor';
   /** whether the member is static */
   is_static: boolean;
   /** indicates if the member was defined with the 'override' keyword */
   is_override: boolean;

   /** accessibility modifier (default: public) */
   accessibility: 'public' | 'protected' | 'private';
   /** is abstract */
   is_abstract: boolean;
   /** is optional (property) */
   is_optional?: boolean;
   /** is readonly */
   is_readonly?: boolean;

   /** type string for properties */
   type?: string;

   /** parameters for methods/constructors */
   parameters?: MethodParameter[];
   /** return type string for methods */
   return_type?: string;
   /** return type source file for cross-file resolution */
   return_type_source_path?: string;
   /** indicates if the return type was wrapped in a marker */
   is_return_type_guerrero_wrapped?: boolean;

   /** whether this member should be forced to inline at call sites */
   force_inline?: boolean;

   /** the source range of the entire member definition */
   range: SourceRange;
   /** byte start offset in the file */
   start_offset: number;
   /** byte end offset in the file */
   end_offset: number;
   /** extracted jsdoc description */
   description?: string;
   /** raw decorators applied to this member */
   decorators?: RawDecorator[];
}

/** */
export interface MetadataProperty {
   /** the name of the property in the typescript class */
   property_key: string | symbol;
   /** order for schema generation */
   order: number;
   /** the specific type string */
   type: string;
   /** the fully qualified type string */
   fqt?: string;
   /** the structured, qualified type node */
   type_node?: TypeNode;
   /** optional display name for tools/editors */
   display_name?: string;
   /** optional description for tools/editors */
   description?: string;
   /** whether the property should be included during serialization */
   serializable?: boolean;
   /** hint that the property should not be directly modified by external systems */
   read_only?: boolean;
   /** indicates if the property was defined with the 'override' keyword */
   is_override?: boolean;

   /** 1-based start line number in the source file */
   start_line: number;
   /** 1-based start column number in the source file */
   start_column: number;
   /** 1-based end line number in the source file */
   end_line: number;
   /** 1-based end column number in the source file */
   end_column: number;

   /** exact byte start offset in the source file, including decorators/docs if applicable */
   start_offset: number;
   /** exact byte end offset in the source file */
   end_offset: number;

   /** */
   is_optional?: boolean;
   /** indicates if the property was explicitly wrapped in a t<...> marker */
   is_guerrero_wrapped?: boolean;
   /** for enum properties, specifies the underlying integer type */
   enum_base_type?: 'u8' | 'u16' | 'u32';
   /** for integer properties, specifies the number of bits it should occupy in a bitfield */
   bits?: number;
   /** the default value for this property, to be embedded in the schema */
   default_value?: unknown;
   /** raw decorators applied to this property */
   decorators?: RawDecorator[];

   /** for string properties, specifies the encoding (default: utf8) */
   encoding?: 'utf8' | 'ascii';

   /** 
    * forces deep equality checks for this property, overriding global defaults
    * 
    * @internal this is mapped from `equals` in the decorator options
    */
   use_deep_equality?: boolean;
}

/** calculated layout information for a single property within a binary schema */
export interface PropertyLayout extends MetadataProperty {
   /** calculated byte offset from the start of the structure */
   offset: number;
   /** calculated size of this property in bytes (can be size of a pointer for dynamic types) */
   size: number;
   /** calculated alignment requirement for this property */
   alignment: number;
   /** detailed binary type info derived from the reflection type string */
   binary_info: BinaryTypeInfo;
   /** the absolute path to the file defining the type */
   type_source_path?: string;
   /** true if this property was inherited from a parent class via `extends` */
   is_inherited?: boolean;

   /** if the property is an enum */
   is_enum?: boolean;
   /** if the property is an enum, this holds the member definitions for debug tooling */
   enum_members?: {
      name: string,
      value: number;
   }[];
   /** if the property is a union, this holds the variant definitions for debug tooling */
   variants?: UnionVariantMetadata[];
   /** for bit-packed fields, the starting bit within the container field */
   bit_offset?: number;
   /** for bit-packed fields, the number of bits this property occupies */
   bit_width?: number;
   /** the default value for this property, to be embedded in the schema */
   default_value?: unknown;

   /** 
    * a function to retrieve the schema for a nested struct
    */
   get_struct_schema?: () => SchemaLayout | undefined;

   /**
    * a function to resolve the concrete schema layout for a specific type id within an abstract registry
    */
   resolve_abstract_type?: (type_id: number) => SchemaLayout | undefined;
}

/** calculated layout information for a reflectable class/component */
export interface SchemaLayout {
   /** a direct reference to the constructor of the view class */
   class_ctor?: IViewConstructor<IView>;
   /** the original class name, used only at build-time before the constructor is available */
   class_name?: string;
   /** total size of the structure in bytes, including padding */
   total_size: number;
   /** the alignment requirement for the structure (max alignment of its members) */
   alignment: number;
   /** an ordered array of property layouts where the index corresponds to the property's 'order' */
   properties: PropertyLayout[];
   /** indicates if this layout contains any dynamically sized fields requiring an allocator */
   has_dynamic_data: boolean;

   /** 
    * indicates if the schema represents an abstract base class 
    */
   is_abstract_type?: boolean;

   /**
    * a function to resolve the concrete schema layout for a specific type id within an abstract registry
    */
   resolve_abstract_type?: (type_id: number) => SchemaLayout | undefined;
}

/** property keys that are internal to the guerrero engine and should be stripped from public data types */
export type InternalKeys =
   | 'z_$guerrero'
   | 'z_$tddi'
   | 'z_$brand'
   | 'z_$kind'
   | 'z_$phantom'
   | 'z_$cached_id'
   | 'z_$ids'
   | 'z_$mutated_bitset'
   | 'z_$entity_index'
   | 'z_$type_id'
   | 'z_$schema'
   | 'dependencies'
   | 'z_$copy_from'
   | 'z_$equals'
   | 'z_$hash';

/** structure holding metadata extracted by the swc visitor */
export interface MetadataClassExtracted {
   /** */
   class_name: string;
   /** */
   properties: MetadataProperty[];
   /** */
   is_reflectable: boolean;
   /** */
   is_exported: boolean;
   /** */
   is_abstract?: boolean;
   /** names of generic type parameters if this class is a template */
   type_params?: string[];
   /** the type of definition this class represents, defaults to 'struct' */
   definition_type: 'enum' | 'struct' | 'interface';
   /** names of types this class/interface extends */
   extends_type_names?: string[];
   /** names of interfaces this class implements */
   implements_type_names?: string[];
   /** */
   file_path: string;
   /** 1-based start line number of the class in the source file (including decorators) */
   start_line: number;
   /** byte offset for the start of the class declaration (including decorators) */
   start_offset: number;
   /** 1-based start column number of the class in the source file */
   start_column: number;
   /** 1-based end line number of the class in the source file */
   end_line: number;
   /** 1-based end column number of the class in the source file */
   end_column: number;
   /** byte offset for the end of the class declaration */
   end_offset: number;

   /** if definition_type is 'enum', this holds the parsed member definitions */
   enum_members?: {
      name: string;
      value: number;
   }[];

   /** the origin category of the file this type was defined in */
   origin?: FileOrigin;

   /** if this is a zombie class, specifies the guerrero type string it is an alias for */
   alias_for?: string;
   /** for zombie classes, specifies the aliasing mode */
   alias_mode?: 'substitute' | 'extend';
   /** controls strictness of type resolution for properties */
   validation?: 'strict' | 'loose';

   /** location of the opening brace `{` of the class body */
   class_body_start: SourceLocation;
   /** exact byte offset of the opening brace `{` */
   class_body_start_offset: number;
   /** location of the closing brace `}` of the class body */
   class_body_end: SourceLocation;
   /** exact byte offset of the closing brace `}` */
   class_body_end_offset: number;

   /** location of the `extends` keyword or clause if present */
   extends_clause?: SourceRange;
   /** location of the `implements` keyword or clause if present */
   implements_clause?: SourceRange;

   /** raw decorators applied to this class */
   decorators?: RawDecorator[];

   /** extracted jsdoc description */
   description?: string;

   /**
    * a registry of all members found in the class body
    *
    * keys are formatted as `${kind}::${name}` for disambiguation, except for constructor which is just `constructor`
    */
   members: Map<string, ClassMemberMetadata>;

   /** */
   has_manual_props?: boolean;

   /** a map of all imports available in the source file where this type is defined */
   imports?: Map<string, ImportInfo>;
}

/** represents a request to generate a registry getter for a specific abstract type in a file */
export type RegistryRequest =
   | {
      /** the start byte offset of the function call to replace */
      start: number;
      /** the end byte offset of the function call to replace */
      end: number;
      /** specifies an abstract registry for a specific base class */
      kind: 'abstract';
      /** the type string of the abstract class requested */
      target: string;
   };

export interface BaseMetadata {
   /** */
   name: string;
   /** */
   file_path: string;
   /** */
   start_line: number;
   /** */
   start_column: number;
   /** */
   end_line: number;
   /** */
   end_column: number;
   /** */
   start_offset: number;
   /** */
   end_offset: number;
   /** extracted jsdoc description */
   description?: string;
}

export interface FunctionMetadata extends BaseMetadata {
   /** */
   parameters: {
      name: string;
      type: string;
      type_node: TypeNode;
      is_optional: boolean;
   }[];

   /** */
   return_type: string;
   /** absolute path to where return_type is defined */
   return_type_source_path?: string;
   /** indicates if the return type was wrapped in a marker */
   is_return_type_guerrero_wrapped?: boolean;
   /** */
   return_type_node: TypeNode;

   /** whether this function should be forced to inline at call sites */
   force_inline?: boolean;

   /** */
   imports: Map<string, ImportInfo>;
}

export interface InterfacePropertyMetadata {
   /** */
   name: string;
   /** */
   property_key: string | symbol;
   /** */
   type_string: string;
   /** */
   type: string;
   /** */
   type_node: TypeNode;
   /** */
   order: number;
   /** */
   is_readonly: boolean;
   /** */
   is_optional: boolean;
   /** */
   description?: string;

   /** 1-based start line number */
   start_line: number;
   /** 1-based start column number */
   start_column: number;
   /** 1-based end line number */
   end_line: number;
   /** 1-based end column number */
   end_column: number;
   /** byte start offset */
   start_offset: number;
   /** byte end offset */
   end_offset: number;
}

export interface InterfaceMetadata extends BaseMetadata {
   /** */
   extends?: string[];
   /** */
   properties: InterfacePropertyMetadata[];
   /** */
   imports: Map<string, ImportInfo>;
   /** */
   validation?: 'strict' | 'loose';
}

export interface TypeAliasMetadata extends BaseMetadata {
   /** */
   target_type: string;
   /** */
   target_type_node: TypeNode;

   /***/
   params?: {
      name: string;
      default?: TypeNode;
   }[];

   /** */
   imports: Map<string, ImportInfo>;
}

export interface ConstantMetadata extends BaseMetadata {
   /** the type annotation string, if present */
   type?: string;
   /** structured type info */
   type_node?: TypeNode;
   /** the literal value, if it could be statically analyzed */
   value?: unknown;
   /** if true, the value was successfully extracted */
   has_value: boolean;
   /** is exported */
   is_exported: boolean;
   /** */
   imports: Map<string, ImportInfo>;
}

export type HasGuerreroBrand<T> = {
   [P in keyof T]: T[P] extends { z_$guerrero: true; } ? true : never
}[keyof T] extends never ? false : true;

export type DeferUnwrap<T> = T extends any
   ? OmitGuerreroBrand<T>
   : never;

export type OmitGuerreroObject<T, K = never> = {
   [P in keyof T as P extends (InternalKeys | K) ? never : P]:
   OmitGuerreroBrand<T[P]>
};

/**
 * recursively unwraps guerrero branded types into their corresponding native javascript types
 *
 * @template T the guerrero type to unwrap
 */
export type OmitGuerreroBrand<T> =
   IsAny<T> extends true ? any
   : IsUnknown<T> extends true ? unknown
   //
   : T extends (...args: any[]) => any ? T
   //
   : T extends { z_$guerrero: true; }
   ? T extends { z_$kind: 'ref'; } ? (T extends { z_$phantom?: infer E; } ? OmitGuerreroBrand<E> | undefined : never)
   : T extends { z_$kind: 'fixed_arr'; } ? (T extends fixed_arr<infer E, infer L> ? (T extends (infer R) & fixed_arr<E, L> ? (R extends fixed_arr<any, any> ? unknown : R) : unknown) & IGuerreroFixedArray<DeferUnwrap<E>, L> : never)
   : T extends { z_$kind: 'abstract_indexed_arr'; } ? (T extends abstract_indexed_arr<infer E> ? (T extends (infer R) & abstract_indexed_arr<E> ? (R extends abstract_indexed_arr<any> ? unknown : R) : unknown) & IGuerreroArray<DeferUnwrap<E>> : never)
   : T extends { z_$kind: 'arr'; } ? (T extends arr<infer E> ? (T extends (infer R) & arr<E> ? (R extends arr<any> ? unknown : R) : unknown) & IGuerreroArray<DeferUnwrap<E>> : never)
   : T extends { z_$kind: 'map'; } ? (T extends map<infer KM, infer VM> ? (T extends (infer R) & map<KM, VM> ? (R extends map<any, any> ? unknown : R) : unknown) & IGuerreroMap<DeferUnwrap<KM>, DeferUnwrap<VM>> : never)
   : T extends { z_$kind: 'set'; } ? (T extends set<infer E> ? (T extends (infer R) & set<E> ? (R extends set<any> ? unknown : R) : unknown) & IGuerreroSet<DeferUnwrap<E>> : never)
   : T extends { z_$kind: 'sparseset'; } ? IGuerreroSparseSet
   : T extends { z_$kind: 'blob'; } ? (T extends blob<infer E> ? (T extends (infer R) & blob<E> ? (R extends blob<any> ? unknown : R) : unknown) & IGuerreroBlob<E> : never)
   //
   : T extends number ? number
   : T extends boolean ? boolean
   : T extends string ? string
   : T extends bigint ? bigint
   //
   : T extends (infer R) & { z_$guerrero: true; } ? (R extends { z_$guerrero: true; } ? unknown : R)
   : never
   //
   : T extends readonly any[] ? (number extends T['length'] ? IGuerreroArray<DeferUnwrap<T[number]>> : { -readonly [P in keyof T]: DeferUnwrap<T[P]> })
   : T extends { z_$view: DataView; } | { z_$byte_offset: number; } | { z_$copy_from?(source: any): void; } | { z_$equals?(other: any): boolean; } | { z_$hash?(): number; } ? T
   : T extends object ? OmitGuerreroObject<T>
   : T;