'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/scheduler_master.ts
 */

import { default_logger } from '@eldritch-engine/logger-core/logger';

import type { IWorld } from '@self/types/world';
import type { System, SystemEntry } from '@self/types/system';
import type { Plugin } from '@self/types/plugin';
import type { SystemSetConstructor, SystemSetConfig } from '@self/types/system_set';
import { Schedule, SCHEDULE_TO_NAME } from '@self/types/schedule';

import { ResourceSystemLastWriteTick, ResourceComponentLastWriteTick, ResourceWorldTick } from '@self/ecs/resources/core';

import { get_component_id, get_system_id } from '@self/registries';

/** @internal */
const AsyncFunction = Object.getPrototypeOf(async function () { }).constructor;

/** @internal */
export const SCRATCH_ADJ: number[][] = [];
/** @internal */
export const SCRATCH_QUEUE_SLICE: number[] = [];
/** @internal */
export let SCRATCH_DFS_VISITED = new Uint8Array(2048);
/** @internal */
export let SCRATCH_DFS_ON_STACK = new Uint8Array(2048);
/** @internal */
export const SCRATCH_DFS_STACK: number[] = [];

/** @internal */
export class GraphBuffers {
   /** index into adj_edges where edges for node i start */
   adj_start: Int32Array;
   /** number of edges for node i */
   adj_count: Int32Array;
   /** flat array of edges */
   adj_edges: Int32Array;

   in_degree: Int32Array;
   queue: Int32Array;

   /** tracking current usage */
   edge_cursor: number = 0;

   constructor(capacity: number, edge_capacity_guess: number) {
      this.adj_start = new Int32Array(capacity);
      this.adj_count = new Int32Array(capacity);
      this.adj_edges = new Int32Array(edge_capacity_guess);
      this.in_degree = new Int32Array(capacity);
      this.queue = new Int32Array(capacity);
   }

   ensure_node_capacity(count: number) {
      if (count > this.adj_start.length) {
         const new_cap = Math.max(count, this.adj_start.length * 2);

         const old_start = this.adj_start;
         this.adj_start = new Int32Array(new_cap);
         this.adj_start.set(old_start);

         const old_count = this.adj_count;
         this.adj_count = new Int32Array(new_cap);
         this.adj_count.set(old_count);

         this.in_degree = new Int32Array(new_cap);
         this.queue = new Int32Array(new_cap);
      }
   }

   ensure_edge_capacity(count: number) {
      if (count > this.adj_edges.length) {
         const new_cap = Math.max(count, this.adj_edges.length * 2);
         const old_edges = this.adj_edges;

         this.adj_edges = new Int32Array(new_cap);
         this.adj_edges.set(old_edges);
      }
   }

   reset(node_count: number) {
      this.adj_start.fill(0, 0, node_count);
      this.adj_count.fill(0, 0, node_count);
      this.in_degree.fill(0, 0, node_count);

      this.edge_cursor = 0;
   }
}

export interface SystemMetadata {
   /** */
   id: number;
   /** */
   system: System;
   /** */
   owner_plugin: Plugin;
   /** system type id from registry */
   type_id: number;
   /** */
   global_id: string;
   /** */
   schedules: Set<Schedule>;
}

export type JITScheduleExecutor = (
   world: IWorld,
   resources: {
      sys_last_tick: ResourceSystemLastWriteTick,
      comp_last_tick: ResourceComponentLastWriteTick,
      world_tick: ResourceWorldTick;
   },
   executor_helper: (world: IWorld, sys: System) => Promise<void>
) => Promise<void>;

export class MasterScheduler {
   /** */
   z_$world: IWorld;

   /** mapping system instances to numeric ids */
   system_to_id: Map<System, number> = new Map();

   /** mapping system type id (from registry) to list of system instance ids */
   system_type_to_instance_indices: Map<number, number[]> = new Map();

   /** flat array of system metadata indexed by numeric id */
   system_data: SystemMetadata[] = [];

   /** */
   set_configs: Map<SystemSetConstructor, SystemSetConfig> = new Map();
   /** set -> list of system numeric ids */
   systems_in_sets: Map<SystemSetConstructor, number[]> = new Map();

   /** schedule -> list of system numeric ids in that schedule */
   schedule_systems_index: Map<Schedule, number[]> = new Map();

   /** compiled executors */
   executors: Map<Schedule, JITScheduleExecutor> = new Map();

   /** cache of the sorted system ids for each schedule, used for debugging and introspection */
   plan_cache: Map<Schedule, number[]> = new Map();

   /** */
   dirty_schedules: Set<Schedule> = new Set();

   /** */
   buffers: GraphBuffers;

   constructor(world: IWorld) {
      this.z_$world = world;

      this.buffers = new GraphBuffers(128, 512);
   }

   configure_set(
      set: SystemSetConstructor,
      config: SystemSetConfig
   ): void {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      if (!this.set_configs.has(set)) {
         this.set_configs.set(
            set,
            {
               before: [],
               after: []
            }
         );
      }

      const existing_config = this.set_configs.get(set)!;

      if (config.before) {
         existing_config.before = [...(existing_config.before || []), ...config.before];
      }

      if (config.after) {
         existing_config.after = [...(existing_config.after || []), ...config.after];
      }

      logger.trace(`configured set '${set.name}'`);

      for (let i = 0; i < Schedule.zzz_length; i++) {
         this.dirty_schedules.add(i);
      }
   }

   register_system(
      plugin: Plugin,
      system: System,
      schedules: Schedule | Schedule[]
   ): void {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      const plugin_name = plugin.constructor.name;
      const system_name = system.constructor.name;
      const global_id = `${plugin_name}::${system_name}`;
      const type_id = get_system_id(system.constructor);

      const schedule_list = Array.isArray(schedules) ? schedules : [schedules];
      const schedule_set = new Set(schedule_list);

      let id = this.system_to_id.get(system);
      let metadata: SystemMetadata;

      if (id == null) {
         id = this.system_data.length;
         this.system_to_id.set(system, id);

         if (!this.system_type_to_instance_indices.has(type_id)) {
            this.system_type_to_instance_indices.set(type_id, []);
         }

         this.system_type_to_instance_indices.get(type_id)!.push(id);

         metadata = {
            id,
            system,
            owner_plugin: plugin,
            type_id,
            global_id,
            schedules: schedule_set
         };

         this.system_data.push(metadata);
      } else {
         metadata = this.system_data[id]!;

         for (const s of schedule_set) {
            metadata.schedules.add(s);
         }
      }

      for (const schedule of schedule_set) {
         if (!this.schedule_systems_index.has(schedule)) {
            this.schedule_systems_index.set(schedule, []);
         }

         const list = this.schedule_systems_index.get(schedule)!;

         if (!list.includes(id)) {
            list.push(id);
         }

         this.dirty_schedules.add(schedule);
      }

      for (const set of system.sets) {
         if (!this.systems_in_sets.has(set)) {
            this.systems_in_sets.set(set, []);
         }

         const list = this.systems_in_sets.get(set)!;

         if (!list.includes(id)) {
            list.push(id);
         }
      }

      logger.trace(`system '${global_id}' (id: ${id}, type: ${type_id}) registered`);
   }

   unregister_system(
      plugin: Plugin,
      system: System
   ): void {
      const logger = default_logger.get_namespaced_logger('<namespace>');
      const id = this.system_to_id.get(system);

      if (id != null) {
         const metadata = this.system_data[id]!;
         const type_id = metadata.type_id;

         for (const schedule of metadata.schedules) {
            this.dirty_schedules.add(schedule);

            const list = this.schedule_systems_index.get(schedule);

            if (list) {
               const idx = list.indexOf(id);

               if (idx > -1) {
                  list.splice(idx, 1);
               }
            }
         }

         for (const set of system.sets) {
            const list = this.systems_in_sets.get(set);

            if (list) {
               const idx = list.indexOf(id);

               if (idx > -1) {
                  list.splice(idx, 1);
               }
            }
         }

         const type_indices = this.system_type_to_instance_indices.get(type_id);

         if (type_indices) {
            const idx = type_indices.indexOf(id);

            if (idx > -1) {
               type_indices.splice(idx, 1);
            }
         }

         this.system_to_id.delete(system);

         logger.trace(`system '${metadata.global_id}' unregistered`);
      }
   }

   rebuild_dirty_schedules(): void {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      if (this.dirty_schedules.size === 0) {
         return;
      }

      logger.trace(`rebuilding ${this.dirty_schedules.size} dirty schedules...`);

      for (const schedule of this.dirty_schedules) {
         this.build_execution_plan_for_schedule(schedule);
      }

      this.dirty_schedules.clear();
   }

   get_execution_plan(
      schedule: Schedule
   ): SystemEntry[] {
      const ids = this.plan_cache.get(schedule);

      if (!ids) {
         return [];
      }

      return ids
         .map((id) => {
            const meta = this.system_data[id]!;

            return {
               system: meta.system,
               order: meta.system.order
            };
         });
   }

   build_execution_plan_for_schedule(
      schedule: Schedule
   ): void {
      const logger = default_logger.get_namespaced_logger('<namespace>');
      const system_ids = this.schedule_systems_index.get(schedule);

      if (
         !system_ids
         || system_ids.length === 0
      ) {
         this.executors.set(schedule, async () => { });
         this.plan_cache.set(schedule, []);

         return;
      }

      const node_count = system_ids.length;
      const local_to_global = system_ids;
      const global_to_local = new Map<number, number>();

      for (let i = 0; i < node_count; i++) {
         global_to_local.set(local_to_global[i]!, i);
      }

      this.buffers.ensure_node_capacity(node_count);
      this.buffers.reset(node_count);
      this.buffers.ensure_edge_capacity(node_count * 4);

      while (SCRATCH_ADJ.length < node_count) {
         SCRATCH_ADJ.push([]);
      }

      for (let i = 0; i < node_count; i++) {
         SCRATCH_ADJ[i]!.length = 0;
      }

      for (let i = 0; i < node_count; i++) {
         const sys_id = local_to_global[i]!;
         const meta = this.system_data[sys_id]!;

         const dep_ctors = meta.system.dependencies.systems;

         if (dep_ctors) {
            for (const dep_ctor of dep_ctors) {
               const dep_type_id = get_system_id(dep_ctor);
               const dep_instances = this.system_type_to_instance_indices.get(dep_type_id);

               if (dep_instances) {
                  for (const dep_global_id of dep_instances) {
                     if (global_to_local.has(dep_global_id)) {
                        const u = global_to_local.get(dep_global_id)!;
                        const v = i;

                        if (!SCRATCH_ADJ[u]!.includes(v)) {
                           SCRATCH_ADJ[u]!.push(v);

                           this.buffers.in_degree[v]!++;
                        }
                     }
                  }
               }
            }
         }
      }

      for (const [set_ctor, config] of this.set_configs) {
         const systems_in_set = this.systems_in_sets.get(set_ctor);

         if (!systems_in_set) {
            continue;
         }

         const valid_in_set: number[] = [];

         for (const sys_id of systems_in_set) {
            if (global_to_local.has(sys_id)) {
               valid_in_set.push(global_to_local.get(sys_id)!);
            }
         }

         if (valid_in_set.length === 0) {
            continue;
         }

         if (config.before) {
            for (const target_set of config.before) {
               this.z_$apply_set_edge(valid_in_set, target_set, global_to_local, SCRATCH_ADJ);
            }
         }

         if (config.after) {
            for (const target_set of config.after) {
               this.z_$apply_set_edge_reverse(valid_in_set, target_set, global_to_local, SCRATCH_ADJ);
            }
         }
      }

      const queue = this.buffers.queue;
      let q_head = 0;
      let q_tail = 0;

      for (let i = 0; i < node_count; i++) {
         if (this.buffers.in_degree[i] === 0) {
            queue[q_tail++] = i;
         }
      }

      this.z_$sort_queue_slice(queue, 0, q_tail, local_to_global);

      const sorted_indices: number[] = [];
      let processed_count = 0;

      while (q_head < q_tail) {
         const u = queue[q_head++]!;
         sorted_indices.push(u);

         processed_count++;

         const neighbors = SCRATCH_ADJ[u]!;
         let new_nodes_start = q_tail;

         for (const v of neighbors) {
            this.buffers.in_degree[v]!--;

            if (this.buffers.in_degree[v] === 0) {
               queue[q_tail++] = v;
            }
         }

         if (q_tail > new_nodes_start) {
            this.z_$sort_queue_slice(queue, new_nodes_start, q_tail, local_to_global);
         }
      }

      if (processed_count !== node_count) {
         const cycle_indices = this.z_$find_cycle(node_count, SCRATCH_ADJ);
         const cycle_names = cycle_indices.map(local_idx => {
            const global_idx = local_to_global[local_idx]!;
            return `[${this.system_data[global_idx]!.global_id}]`;
         });

         const visual_chain = cycle_names.join(' -> ');
         const message = `cycle detected in schedule ${SCHEDULE_TO_NAME[schedule]}! path: ${visual_chain}`;

         logger.critical(message);
         throw new Error(message);
      }

      const final_plan_ids = sorted_indices.map(local_idx => local_to_global[local_idx]!);
      this.plan_cache.set(schedule, final_plan_ids);

      const executor = this.compile_schedule(schedule, final_plan_ids);

      this.executors.set(schedule, executor);
   }

   compile_schedule(schedule: Schedule, sorted_system_ids: number[]): JITScheduleExecutor {
      let body = `
      const sys_meta = this.system_data;
      const r_sys_ticks = resources.sys_last_tick.data;
      const r_comp_ticks = resources.comp_last_tick.data;
      const current_tick = resources.world_tick.data;
      `;

      for (let i = 0; i < sorted_system_ids.length; i++) {
         const id = sorted_system_ids[i]!;
         const meta = this.system_data[id]!;

         const sys_idx = `sys_${id}`;
         const meta_idx = `meta_${id}`;

         body += `
         // system: ${meta.global_id}
         const ${meta_idx} = sys_meta[${id}];
         const ${sys_idx} = ${meta_idx}.system;
         
         let run_${id} = true;
         `;

         if (meta.system.conditions.length > 0) {
            body += `
            if (run_${id}) {
               const conds = ${sys_idx}.conditions;

               for (let c = 0; c < conds.length; c++) {
                  try {
                     const res = await conds[c](world);

                     if (!res) {
                        run_${id} = false;
                        
                        break;
                     }
                  } catch (e) {
                     console.error('condition failed for ${meta.global_id}', e);

                     run_${id} = false;

                     break;
                  }
               }
            }
            `;
         }

         const comps = meta.system.dependencies.components;

         if (
            comps
            && comps.length > 0
         ) {
            body += `
            if (run_${id}) {
               const last_run = r_sys_ticks.get('${meta.system.constructor.name}') ?? -1;

               if (last_run !== -1) {
                  let dirty = false;
            `;

            for (const ctor of comps) {
               const id = get_component_id(ctor);

               body += `
                  if (r_comp_ticks[${id}] > last_run) {
                     dirty = true;
                  }
               `;
            }

            body += `
                  if (!dirty) {
                     run_${id} = false;
                  }
               }
            }
            `;
         }

         body += `
         if (run_${id}) {
            await executor_helper(world, ${sys_idx});

            r_sys_ticks.set('${meta.system.constructor.name}', current_tick);
         }
         `;
      }

      /// #if BUILDTIME_ADD_SOURCE_URL_TO_JIT
      const schedule_name = SCHEDULE_TO_NAME[schedule];

      body += `\n//# sourceURL=eldritch://jit/schedule/${schedule_name}.js`;
      /// #endif

      // TODO: dont use bind
      try {
         const fn = new AsyncFunction('world', 'resources', 'executor_helper', body);

         return fn.bind(this) as JITScheduleExecutor;
      } catch (e) {
         console.error('compilation failed:', e);

         return async () => { };
      }
   }

   async execute_system_helper(
      world: IWorld,
      //
      system: System
   ) {
      await system.update(world);
   }

   async run_schedule(
      schedule: Schedule,
      //
      resources: {
         sys_last_tick: ResourceSystemLastWriteTick,
         comp_last_tick: ResourceComponentLastWriteTick,
         world_tick: ResourceWorldTick;
      }
   ): Promise<void> {
      const executor = this.executors.get(schedule);

      if (executor) {
         await executor(this.z_$world, resources, this.execute_system_helper);
      }
   }

   async initialize_all_systems(): Promise<void> {
      const unique_systems = new Set<System>();

      for (const meta of this.system_data) {
         if (this.system_to_id.has(meta.system)) {
            unique_systems.add(meta.system);
         }
      }

      for (const sys of unique_systems) {
         const id = this.system_to_id.get(sys)!;
         const meta = this.system_data[id]!;

         await meta.owner_plugin.scheduler.initialize_system_internal(this.z_$world, sys);
      }
   }

   async cleanup_all_systems(): Promise<void> {
      const unique_systems = new Set<System>();

      for (const meta of this.system_data) {
         if (this.system_to_id.has(meta.system)) {
            unique_systems.add(meta.system);
         }
      }

      for (const sys of unique_systems) {
         const id = this.system_to_id.get(sys)!;
         const meta = this.system_data[id]!;

         await meta.owner_plugin.scheduler.cleanup_system_internal(this.z_$world, sys);
      }

      this.system_to_id.clear();
      this.system_type_to_instance_indices.clear();
      this.system_data = [];
      this.set_configs.clear();
      this.systems_in_sets.clear();
      this.schedule_systems_index.clear();
      this.executors.clear();
      this.plan_cache.clear();
      this.dirty_schedules.clear();
   }

   /**
    * @internal
    */
   z_$apply_set_edge(
      source_local_indices: number[],
      target_set: SystemSetConstructor,
      global_to_local: Map<number, number>,
      adj: number[][]
   ) {
      const target_global_ids = this.systems_in_sets.get(target_set);

      if (!target_global_ids) {
         return;
      }

      for (const t_global of target_global_ids) {
         const t_local = global_to_local.get(t_global);

         if (t_local != null) {
            for (const s_local of source_local_indices) {
               if (s_local === t_local) {
                  continue;
               }

               if (!adj[s_local]!.includes(t_local)) {
                  adj[s_local]!.push(t_local);

                  this.buffers.in_degree[t_local]!++;
               }
            }
         }
      }
   }

   /**
    * @internal
    */
   z_$apply_set_edge_reverse(
      dest_local_indices: number[],
      target_set: SystemSetConstructor,
      global_to_local: Map<number, number>,
      adj: number[][]
   ) {
      const source_global_ids = this.systems_in_sets.get(target_set);

      if (!source_global_ids) {
         return;
      }

      for (const s_global of source_global_ids) {
         const s_local = global_to_local.get(s_global);

         if (s_local != null) {
            for (const d_local of dest_local_indices) {
               if (s_local === d_local) {
                  continue;
               }

               if (!adj[s_local]!.includes(d_local)) {
                  adj[s_local]!.push(d_local);

                  this.buffers.in_degree[d_local]!++;
               }
            }
         }
      }
   }

   /**
    * @internal
    */
   z_$sort_queue_slice(
      queue: Int32Array,
      start: number,
      end: number,
      local_to_global: number[]
   ) {
      if (end - start <= 1) {
         return;
      }

      SCRATCH_QUEUE_SLICE.length = 0;

      for (let i = start; i < end; i++) {
         SCRATCH_QUEUE_SLICE.push(queue[i]!);
      }

      SCRATCH_QUEUE_SLICE.sort((a_local, b_local) => {
         const a_global = local_to_global[a_local]!;
         const b_global = local_to_global[b_local]!;
         const a_sys = this.system_data[a_global]!.system;
         const b_sys = this.system_data[b_global]!.system;

         return a_sys.order - b_sys.order;
      });

      for (let i = 0; i < SCRATCH_QUEUE_SLICE.length; i++) {
         queue[start + i] = SCRATCH_QUEUE_SLICE[i]!;
      }
   }

   /**
    * find a cycle in the remaining graph nodes via dfs
    *
    * @internal
    */
   z_$find_cycle(
      node_count: number,
      adj: number[][]
   ): number[] {
      if (SCRATCH_DFS_VISITED.length < node_count) {
         const new_size = Math.max(node_count, SCRATCH_DFS_VISITED.length * 2);

         SCRATCH_DFS_VISITED = new Uint8Array(new_size);
         SCRATCH_DFS_ON_STACK = new Uint8Array(new_size);
      } else {
         SCRATCH_DFS_VISITED.fill(0, 0, node_count);
         SCRATCH_DFS_ON_STACK.fill(0, 0, node_count);
      }

      SCRATCH_DFS_STACK.length = 0;

      const dfs = (u: number): number[] | undefined => {
         SCRATCH_DFS_VISITED[u] = 1;
         SCRATCH_DFS_ON_STACK[u] = 1;

         SCRATCH_DFS_STACK.push(u);

         for (const v of adj[u]!) {
            if (SCRATCH_DFS_ON_STACK[v]) {
               const cycle_start_idx = SCRATCH_DFS_STACK.indexOf(v);
               const cycle = SCRATCH_DFS_STACK.slice(cycle_start_idx);

               cycle.push(v);

               return cycle;
            }

            if (!SCRATCH_DFS_VISITED[v]) {
               const result = dfs(v);

               if (result) {
                  return result;
               }
            }
         }

         SCRATCH_DFS_ON_STACK[u] = 0;
         SCRATCH_DFS_STACK.pop();

         return;
      };

      for (let i = 0; i < node_count; i++) {
         if (
            (this.buffers.in_degree[i]! > 0)
            && !SCRATCH_DFS_VISITED[i]
         ) {
            const cycle = dfs(i);

            if (cycle) {
               return cycle;
            }
         }
      }

      return [];
   }
}