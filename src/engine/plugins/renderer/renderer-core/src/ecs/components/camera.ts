import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { f32, t } from '@eldritch-engine/type-utils/guerrero/markers';

import { Component } from '@eldritch-engine/ecs-core/types/component';

import { ComponentTag } from '@eldritch-engine/ecs-core/ecs/components/collaring/tag';

import type { Vec3 } from '@eldritch-engine/math/cpu/vec3';

export enum CameraProjectionType {
   /**
    * simulates how the human eye sees
    * 
    * distant objects appear smaller, creating a sense of depth
    */
   Perspective,

   /**
    * renders objects without perspective distortion. an object's size on screen remains constant regardless of its distance from the camera
    * 
    * often used for 2d games, ui elements, or architectural visualizations
    */
   Orthographic,
}

/**
 * marker component to identify the currently active camera
 */
@Reflectable()
export class ComponentCameraActive extends ComponentTag {
}

/** defines camera properties for rendering */
@Reflectable()
export class ComponentCamera extends Component {
   /** field of view in degrees (for perspective projection) */
   fov: t<f32> = 95.0;

   /** local offset applied to the camera's position relative to its entity */
   view_offset!: t<Vec3>;

   /** local rotation offset applied to the camera's rotation (in degrees) */
   rotation_offset!: t<Vec3>;

   /** type of projection (perspective or orthographic) */
   projection_type: t<CameraProjectionType> = CameraProjectionType.Perspective;

   /** vertical size for orthographic projection */
   orthographic_size: t<f32> = 10.0;
}