import type { MetadataProperty } from '@eldritch-engine/type-utils/guerrero/index';

export interface ReflectableOptions {
   /** */
   definition_type?: 'enum' | 'struct' | 'interface';
   /** */
   extends?: string | string[];
   /** */
   implements?: string[];
   /** */
   alias_for?: string;
   /** */
   alias_mode?: 'substitute' | 'extend';
   /** controls strictness of type resolution for properties */
   validation?: 'strict' | 'loose';
}

export interface ReflectPropertyOptions extends Partial<Omit<MetadataProperty, 'property_key' | 'order' | 'type' | 'start_line' | 'end_line' | 'is_optional'>> {
}

export function Reflectable(
   options?: ReflectableOptions
): ClassDecorator {
   return (target: Function) => {
   };
}

export function ReflectProperty(
   options?: ReflectPropertyOptions
): PropertyDecorator {
   return (target: Object, property_key: string | symbol) => {
   };
}