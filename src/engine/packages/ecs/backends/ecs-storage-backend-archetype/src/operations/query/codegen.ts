'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/backends/ecs-storage-backend-archetype/src/operations/query/codegen.ts
 */

import type { QueryRequest } from '@eldritch-engine/ecs-core/types/world_storage_backend';
import { QueryMode, QueryTarget, type JITQueryFunction } from '@self/operations/query/types';

import { get_component_id } from '@eldritch-engine/ecs-core/registries';

const AsyncFunction = Object.getPrototypeOf(async function () { }).constructor as new (...args: string[]) => JITQueryFunction;

export function generate_query_function(
   components: QueryRequest[],
   is_reactive: boolean,
   mode: QueryMode,
   target: QueryTarget,
   is_async: boolean
): JITQueryFunction {

   const is_batch = mode === QueryMode.Batch;
   const col_count = components.length;

   let code = '';

   if (is_reactive) {
      code += `
      const summaries = args[0];
      const leafs = args[1];

      const timeline_head = args[2];
      const timeline_arch = args[3];
      const timeline_page = args[4];
      const timeline_row = args[5];
      const timeline_tick_end = args[6];

      const arch_list = args[7];
      const allowed_mask = args[8];
      const removed_leafs = args[9];
      const generations = args[10];
      const zombie_leafs = args[11];
      const allocator = args[12];
      const ctors = args[13];
      const bitsets = args[14];
      
      const set_count = summaries.length;
      const summary_len = set_count > 0 ? summaries[0].length : 0;
      
      let summary_index = cursor ? cursor.summary_index : 0;
      let current_summary = cursor ? cursor.current_summary : 0;
      let current_leaf = cursor ? cursor.current_leaf : 0;
      let current_base_index = cursor ? cursor.current_base_index : 0;
      let current_leaf_base_index = cursor ? cursor.current_leaf_base_index : 0;
      
      let last_internal_id = cursor ? cursor.last_internal_id : -1;
      `;
   } else {
      code += `
      const archetypes = args[0];
      const removed_leafs = args[1];

      const timeline_head = args[2];
      const timeline_arch = args[3];
      const timeline_page = args[4];
      const timeline_row = args[5];
      const timeline_tick_end = args[6];

      const arch_list = args[7];
      const generations = args[8];
      const allocator = args[9];
      const ctors = args[10];
      const bitsets = args[11];
      
      const arch_len = archetypes.length;

      let arch_index = cursor ? cursor.archetype_index : 0;
      let page_index = cursor ? cursor.page_index : 0;
      let cursor_index = cursor ? cursor.entity_index : 0;
      `;
   }

   if (
      mode === QueryMode.Direct
      && target === QueryTarget.Component
   ) {
      for (let i = 0; i < col_count; i++) {
         code += `let v${i} = new ctors[${i}](allocator.buffer, 0, allocator, undefined, undefined, false, bitsets[${i}], -1);\n`;
      }
   }

   if (is_batch) {
      code += `let count = 0;`;
   } else if (is_async) {
      code += `let yield_counter = 0;`;
   }

   if (is_reactive) {
      for (let i = 0; i < col_count; i++) {
         code += `let col_idx_${i} = -1; let size_${i} = 0;\n`;
      }

      code += `
      for (; summary_index < summary_len; summary_index++) {
         if (current_summary === 0) {
            let sum = summaries[0].get(summary_index);

            for (let j = 1; j < set_count; j++) {
               sum &= summaries[j].get(summary_index);

               if (sum === 0) {
                  break;
               }
            }

            if (sum === 0) {
               continue;
            }

            current_summary = sum;
            current_base_index = summary_index * 32;
         }

         while (current_summary !== 0) {
            if (current_leaf === 0) {
               const lsb = current_summary & -current_summary;
               const idx = current_base_index + (31 - Math.clz32(lsb));

               current_summary &= (current_summary - 1);

               let leaf = leafs[0].get(idx);

               for (let j = 1; j < set_count; j++) {
                  leaf &= leafs[j].get(idx);

                  if (leaf === 0) {
                     break;
                  }
               }

               if (leaf === 0) {
                  continue;
               }

               current_leaf = leaf;
               current_leaf_base_index = idx * 32;
            }

            while (current_leaf !== 0) {
               const leaf_lsb = current_leaf & -current_leaf;

               const entity_idx = current_leaf_base_index + (31 - Math.clz32(leaf_lsb));
               const entity_id = (entity_idx | (generations.get(entity_idx) << 20)) >>> 0;

               current_leaf &= (current_leaf - 1);
               
               const del_leaf_idx = entity_idx >>> 5;
               const del_bit = (1 << (entity_idx & 31));

               if ((removed_leafs.get(del_leaf_idx) & del_bit) !== 0) {
                  continue;
               }

               const record_idx = timeline_head.get(entity_idx);
               
               if (
                  record_idx === 0
                  || timeline_tick_end.get(record_idx) !== 0xFFFFFFFF
               ) {
                  continue;
               }

               const internal_id = timeline_arch.get(record_idx);

               if (allowed_mask[internal_id] !== 1) {
                  continue;
               }
               
               const p_idx = timeline_page.get(record_idx);
               const row_index = timeline_row.get(record_idx);

               const arch = arch_list.get(internal_id);

               if (internal_id !== last_internal_id) {
                  if (!arch) {
                     last_internal_id = -1;

                     continue;
                  }

                  ${components
            .map((c, i) => {
               const id = get_component_id(c.ctor);

               return `
               col_idx_${i} = arch.component_ids.indexOf(${id});

               size_${i} = col_idx_${i} !== -1
                  ? arch.component_sizes.get(col_idx_${i})
                  : 0;
               `;
            })
            .join('\n')}
                  last_internal_id = internal_id;
               }

               const page = arch.pages.get(p_idx);
               
               ${components
            .map((c, i) => `const ptr_base_${i} = col_idx_${i} !== -1 ? page.data_pointers.get(col_idx_${i}) : 0;`)
            .join('\n')}

               ${generate_action_block_unrolled(mode, target, is_async, col_count, 'row_index', '0', components)}
            }

            current_leaf = 0;
         }

         current_summary = 0;
      }
      `;
   } else {
      code += `
      for (; arch_index < arch_len; arch_index++) {
         const archetype = archetypes[arch_index];
         const pages = archetype.pages;
         const pages_len = pages.length;

         if (pages_len === 0) {
            continue;
         }

         const comp_ids = archetype.component_ids;
         const comp_sizes = archetype.component_sizes;

         ${components
            .map((c, i) => {
               const id = get_component_id(c.ctor);

               return `
            const col_idx_${i} = comp_ids.indexOf(${id});

            const size_${i} = col_idx_${i} !== -1
               ? comp_sizes.get(col_idx_${i})
               : 0;
            `;
            })
            .join('\n')}

         for (; page_index < pages_len; page_index++) {
            const page = pages.get(page_index);

            if (
               !page
               || page.count === 0
            ) {
               cursor_index = 0;

               continue;
            }

            const page_count = page.count;
            const entities = page.entities;
            const data_pointers = page.data_pointers;

            ${components
            .map((c, i) => `const ptr_base_${i} = col_idx_${i} !== -1 ? data_pointers.get(col_idx_${i}) : 0;`)
            .join('\n')}

            let i = cursor_index;

            for (; i < page_count - 3; i += 4) {
               {
                  const row_index = i;
                  const entity_id = entities.get(row_index);

                  ${generate_action_block_unrolled(mode, target, is_async, col_count, 'row_index', 'i + 1', components)}
               }

               {
                  const row_index = i + 1;
                  const entity_id = entities.get(row_index);

                  ${generate_action_block_unrolled(mode, target, is_async, col_count, 'row_index', 'i + 2', components)}
               }

               {
                  const row_index = i + 2;
                  const entity_id = entities.get(row_index);

                  ${generate_action_block_unrolled(mode, target, is_async, col_count, 'row_index', 'i + 3', components)}
               }

               {
                  const row_index = i + 3;
                  const entity_id = entities.get(row_index);

                  ${generate_action_block_unrolled(mode, target, is_async, col_count, 'row_index', 'i + 4', components)}
               }
            }

            for (; i < page_count; i++) {
               const row_index = i;
               const entity_id = entities.get(row_index);

               ${generate_action_block_unrolled(mode, target, is_async, col_count, 'row_index', 'i + 1', components)}
            }
            
            cursor_index = 0;
         }

         page_index = 0;
      }
      `;
   }

   if (is_batch) {
      code += `
      if (cursor) {
         if (typeof arch_index !== 'undefined') {
            cursor.archetype_index = arch_index;
            cursor.page_index = page_index;
            cursor.entity_index = cursor_index; 
         }

         if (typeof summary_index !== 'undefined') {
            cursor.summary_index = summary_index;
            cursor.current_summary = current_summary;
            cursor.current_leaf = current_leaf;
            cursor.current_base_index = current_base_index;
            cursor.current_leaf_base_index = current_leaf_base_index;
            cursor.last_internal_id = last_internal_id;
         }
      }

      return count;
      `;
   }

   /// #if BUILDTIME_ADD_SOURCE_URL_TO_JIT
   const type_name = is_reactive ? 'reactive' : 'standard';
   const target_name = target === QueryTarget.Component ? 'comp' : 'ent';
   const mode_name = mode === QueryMode.Direct ? 'each' : 'view';
   const comp_names = components.map(c => get_component_id(c.ctor) + (c.relations.length > 0 ? '_rel_' + c.relations.map(r => get_component_id(r)).join('_') : '')).join('_');
   const debug_name = `query_${type_name}_${target_name}_${mode_name}_${comp_names}`;

   code += `\n//# sourceURL=eldritch://jit/query/${debug_name}.js`;
   /// #endif

   const args = ['args', 'cursor', 'out_ids', 'out_components', 'batch_limit', 'callback', 'yield_every'];

   return is_async
      ? new AsyncFunction(...args, code)
      : new Function(...args, code) as JITQueryFunction;
}

export function generate_action_block_unrolled(
   mode: QueryMode,
   target: QueryTarget,
   //
   is_async: boolean,
   col_count: number,
   index_var: string,
   next_cursor_expr: string,
   components: QueryRequest[]
): string {
   if (mode === QueryMode.Direct) {
      let call_args = 'entity_id';
      let preparation = '';

      if (
         target === QueryTarget.Component
         && col_count > 0
      ) {
         const comp_vars = new Array(components.length);

         for (let i = 0; i < components.length; i++) {
            comp_vars[i] = `a_v${i}`;
         }

         for (let i = 0; i < components.length; i++) {
            const c = components[i]!;

            if (c.relations.length > 0) {
               preparation += `
               let a_v${i} = undefined;
               {
                  let current_id = entity_id;
                  let resolved_ptr = 0;
                  let valid = true;

                  ${c.relations
                     .map((rel_ctor, depth) => {
                        const rel_id = get_component_id(rel_ctor);

                        return `
                     if (valid) {
                        const idx = current_id & 0xFFFFF;
                        const rec_idx = timeline_head.get(idx);

                        if (
                           rec_idx === 0
                           || timeline_tick_end.get(rec_idx) !== 0xFFFFFFFF
                        ) {
                           valid = false;
                        } else {
                           const arch_id = timeline_arch.get(rec_idx);
                           const page_idx = timeline_page.get(rec_idx);
                           const row_idx = timeline_row.get(rec_idx);
                           
                           const arch = arch_list.get(arch_id);
                           
                           if (!arch) {
                              valid = false;
                           } else {
                              const r_col = arch.component_ids.indexOf(${rel_id});

                              if (r_col === -1) {
                                 valid = false;
                              } else {
                                 const p_page = arch.pages.get(page_idx);
                                 const r_size = arch.component_sizes.get(r_col);
                                 const r_ptr = p_page.data_pointers.get(r_col) + (row_idx * r_size);
                                 
                                 const tid = allocator.view.getUint32(r_ptr, true);

                                 if (tid === 0) {
                                    valid = false;
                                 } else {
                                    if (generations.get(tid & 0xFFFFF) !== ((tid >>> 20) & 0xFFF)) {
                                       valid = false;
                                    } else {
                                          current_id = tid;

                                          ${depth === c.relations.length - 1
                              ? `
                                          const t_idx = current_id & 0xFFFFF;
                                          const t_rec = timeline_head.get(t_idx);

                                          if (
                                             t_rec !== 0
                                             && timeline_tick_end.get(t_rec) === 0xFFFFFFFF
                                          ) {
                                             const t_arch_id = timeline_arch.get(t_rec);
                                             const t_page_idx = timeline_page.get(t_rec);
                                             const t_row = timeline_row.get(t_rec);
                                             const t_arch = arch_list.get(t_arch_id);

                                             if (t_arch) {
                                                const t_col = t_arch.component_ids.indexOf(${get_component_id(c.ctor)});

                                                if (t_col !== -1) {
                                                   const t_page = t_arch.pages.get(t_page_idx);
                                                   const t_size = t_arch.component_sizes.get(t_col);

                                                   resolved_ptr = t_page.data_pointers.get(t_col) + (t_row * t_size);
                                                }
                                             }
                                          }
                                          `
                              : ''}
                                       }
                                   }
                               }
                           }
                        }
                     }`;
                     })
                     .join('\n')}

                  if (valid && resolved_ptr !== 0) {
                     v${i}.z_$byte_offset = resolved_ptr;
                     v${i}.z_$entity_index = current_id & 0xFFFFF;

                     a_v${i} = v${i};
                  }
               }
               `;
            } else {
               preparation += `

               let a_v${i} = undefined;

               if (ptr_base_${i} !== 0) {
                  v${i}.z_$byte_offset = ptr_base_${i} + (${index_var} * size_${i});
                  v${i}.z_$entity_index = entity_id & 0xFFFFF;

                  a_v${i} = v${i};
               }
               `;
            }
         }

         call_args = `entity_id, ${comp_vars.join(', ')}`;
      }

      return `
         ${preparation}

         if (${is_async ? 'await ' : ''}callback(${call_args}) === false) {
            return;
         }

         ${is_async
            ? `\
         if (++yield_counter >= yield_every) {
            yield_counter = 0; await Promise.resolve();
         }`
            : ''}
      `;
   } else {
      let writes = `out_ids[count] = entity_id;`;

      if (
         target === QueryTarget.Component
         && col_count > 0
      ) {
         writes += `const comp_start = count * ${col_count};`;

         for (let i = 0; i < components.length; i++) {
            const c = components[i]!;

            if (c.relations.length > 0) {
               writes += `
               {
                  let current_id = entity_id;
                  let resolved = undefined;
                  let valid = true;

                  ${c.relations
                     .map((rel_ctor, depth) => {
                        const rel_id = get_component_id(rel_ctor);

                        return `
                     if (valid) {
                        const idx = current_id & 0xFFFFF;
                        const rec_idx = timeline_head.get(idx);

                        if (
                           rec_idx === 0
                           || timeline_tick_end.get(rec_idx) !== 0xFFFFFFFF
                        ) {
                           valid = false;
                        } else {
                           const arch_id = timeline_arch.get(rec_idx);
                           const page_idx = timeline_page.get(rec_idx);
                           const row_idx = timeline_row.get(rec_idx);
                           const arch = arch_list.get(arch_id);
                           
                           if (!arch) {
                              valid = false;
                           } else {
                              const r_col = arch.component_ids.indexOf(${rel_id});

                              if (r_col === -1) {
                                 valid = false;
                              } else {
                                 const p_page = arch.pages.get(page_idx);
                                 const r_size = arch.component_sizes.get(r_col);
                                 const r_ptr = p_page.data_pointers.get(r_col) + (row_idx * r_size);

                                 const tid = allocator.view.getUint32(r_ptr, true);

                                 if (tid === 0) {
                                    valid = false;
                                 } else {
                                    if (generations.get(tid & 0xFFFFF) !== ((tid >>> 20) & 0xFFF)) {
                                       valid = false;
                                    } else {
                                       current_id = tid;

                                       ${depth === c.relations.length - 1
                              ? `
                                       const t_idx = current_id & 0xFFFFF;
                                       const t_rec = timeline_head.get(t_idx);

                                       if (
                                          t_rec !== 0
                                          && timeline_tick_end.get(t_rec) === 0xFFFFFFFF
                                       ) {
                                          const t_arch_id = timeline_arch.get(t_rec);
                                          const t_page_idx = timeline_page.get(t_rec);
                                          const t_row = timeline_row.get(t_rec);
                                          const t_arch = arch_list.get(t_arch_id);

                                          if (t_arch) {
                                             const t_col = t_arch.component_ids.indexOf(${get_component_id(c.ctor)});

                                             if (t_col !== -1) {
                                                const t_page = t_arch.pages.get(t_page_idx);
                                                const t_size = t_arch.component_sizes.get(t_col);

                                                const resolved_ptr = t_page.data_pointers.get(t_col) + (t_row * t_size);

                                                resolved = new ctors[${i}](allocator.buffer, resolved_ptr, allocator, undefined, undefined, false, bitsets[${i}], current_id & 0xFFFFF);
                                             }
                                          }
                                       }
                                          `
                              : ''}
                                    }
                                 }
                              }
                           }
                        }
                     }`;
                     })
                     .join('\n')}

                  out_components[comp_start + ${i}] = resolved;
               }
               `;
            } else {
               writes += `out_components[comp_start + ${i}] = ptr_base_${i} !== 0 ? new ctors[${i}](allocator.buffer, ptr_base_${i} + (${index_var} * size_${i}), allocator, undefined, undefined, false, bitsets[${i}], entity_id & 0xFFFFF) : undefined;`;
            }
         }
      }

      return `
         ${writes}

         if (++count >= batch_limit) {
            if (cursor) {
               if (typeof arch_index !== 'undefined') {
                  cursor.archetype_index = arch_index;
                  cursor.page_index = page_index;
                  cursor.entity_index = ${next_cursor_expr}; 
               }

               if (typeof summary_index !== 'undefined') {
                  cursor.summary_index = summary_index;
                  cursor.current_summary = current_summary;
                  cursor.current_leaf = current_leaf;
                  cursor.current_base_index = current_base_index;
                  cursor.current_leaf_base_index = current_leaf_base_index;
                  cursor.last_internal_id = last_internal_id;
               }
            }

            return count;
         }
      `;
   }
}