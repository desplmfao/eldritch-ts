'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/scripts/git_reflog_stat.ts
 */

import { $ } from 'bun';

import { Logger } from '../src/shared/packages/logger/logger-core/src/logger';

const logger = new Logger({
   log_level: 1,
   use_prefix: false,
   have_time: false
}).get_namespaced_logger('');

interface ReflogEntry {
   hash: string;
   timestamp: number;
   selector: string;
   message: string;
}

interface FileChange {
   path: string;
   insertions: number;
   deletions: number;
}

interface CommitStats {
   hash: string;
   timestamp: number;
   message: string;
   is_on_main: boolean;
   changes: FileChange[];
}

interface WorkSession {
   start: number;
   end: number;
   hashes: string[];
}

function parse_numstat(text: string): FileChange[] {
   const lines = text.trim().split('\n');
   const changes: FileChange[] = [];

   for (const line of lines) {
      if (!line.trim()) {
         continue;
      }

      const [ins, del, file_path] = line.split(/\s+/);

      const n_ins = ins === '-' ? 0 : Number.parseInt(ins, 10);
      const n_del = del === '-' ? 0 : Number.parseInt(del, 10);

      if (file_path) {
         changes.push({
            path: file_path,
            insertions: n_ins,
            deletions: n_del
         });
      }
   }

   return changes;
}

async function get_commit_stats(hash: string): Promise<FileChange[]> {
   try {
      const result = await $`git diff --numstat ${hash}~1 ${hash}`.quiet().text();

      return parse_numstat(result);
   } catch (e) {
      return [];
   }
}

function format_duration(seconds: number): string {
   const h = Math.floor(seconds / 3600);
   const m = Math.floor((seconds % 3600) / 60);

   return `${h}h ${m}m`;
}

async function main(): Promise<void> {
   const args = process.argv.slice(2);

   if (args.length < 2) {
      logger.error('usage: bun run scripts/git_effort.ts <start_ref> <end_ref>');
      process.exit(1);
   }

   const [raw_start, raw_end] = args;
   const start_ref = raw_start === 'HEAD' ? 'HEAD@{0}' : raw_start!;
   const end_ref = raw_end === 'HEAD' ? 'HEAD@{0}' : raw_end!;

   logger.info(`analyzing reflog between %cyan%${start_ref}%r% and %cyan%${end_ref}%r%...`);

   let main_branch = 'main';

   try {
      await $`git rev-parse --verify main`.quiet();
   } catch {
      main_branch = 'master';
   }

   const start_hash = (await $`git rev-parse ${start_ref}`.quiet().text()).trim();
   const end_hash = (await $`git rev-parse ${end_ref}`.quiet().text()).trim();

   const main_hashes = new Set(
      (await $`git rev-list ${main_branch}`.quiet().text())
         .trim()
         .split('\n')
   );

   const reflog_raw = await $`git reflog --format='%H|%at|%gd|%gs'`.quiet().text();

   const all_entries: ReflogEntry[] = reflog_raw
      .trim()
      .split('\n')
      .map((line) => {
         const [hash, at, gd, gs] = line.split('|');

         return {
            hash: hash!,
            timestamp: parseInt(at!, 10),
            selector: gd!,
            message: gs!
         };
      });

   const find_idx = (ref: string) => all_entries
      .findIndex((e) =>
         e.hash.toLowerCase().startsWith(ref.toLowerCase())
         || e.selector.toLowerCase() === ref.toLowerCase()
      );

   const start_idx = find_idx(start_ref);
   const end_idx = find_idx(end_ref);

   if (start_idx === -1 || end_idx === -1) {
      if (start_idx === -1) {
         logger.error(`ref not found: ${start_ref}`);
      }

      if (end_idx === -1) {
         logger.error(`ref not found: ${end_ref}`);
      }

      process.exit(1);
   }

   const slice_start = Math.min(start_idx, end_idx);
   const slice_end = Math.max(start_idx, end_idx);
   const range = all_entries.slice(slice_start, slice_end + 1);

   const commit_entries = range.filter((e) => e.message.startsWith('commit'));
   const stats: CommitStats[] = [];
   const sorted_entries = [...commit_entries].sort((a, b) => a.timestamp - b.timestamp);

   for (const entry of sorted_entries) {
      const changes = await get_commit_stats(entry.hash);

      stats.push({
         hash: entry.hash,
         timestamp: entry.timestamp,
         message: entry.message,
         is_on_main: main_hashes.has(entry.hash),
         changes
      });
   }

   if (stats.length === 0) {
      logger.warn('no commit actions found in the specified reflog range');

      return;
   }

   const sessions: WorkSession[] = [];

   // rough
   const SESSION_THRESHOLD_SEC = 2 * 60 * 60; // 2 hours
   const PADDING_SEC = 10 * 60;               // 10 minutes

   let current_session: WorkSession | null = null;

   for (const s of stats) {
      if (!current_session) {
         current_session = {
            start: s.timestamp - PADDING_SEC,
            end: s.timestamp,
            hashes: [s.hash]
         };

         continue;
      }
      if (s.timestamp - current_session.end <= SESSION_THRESHOLD_SEC) {
         current_session.end = s.timestamp;
         current_session.hashes.push(s.hash);
      } else {
         sessions.push(current_session);

         current_session = {
            start: s.timestamp - PADDING_SEC,
            end: s.timestamp,
            hashes: [s.hash]
         };
      }
   }

   if (current_session) {
      sessions.push(current_session);
   }

   const net_result_raw = await $`git diff --numstat ${start_hash} ${end_hash}`.quiet().text();
   const net_changes = parse_numstat(net_result_raw);

   let gross_ins = 0;
   let gross_del = 0;
   let net_ins = 0;
   let net_del = 0;
   let main_commits_count = 0;
   let ghost_commits_count = 0;

   const unique_files_gross = new Set<string>();
   const unique_files_net = new Set<string>();

   let total_active_time = 0;

   for (const sess of sessions) total_active_time += (sess.end - sess.start);

   for (const s of stats) {
      if (s.is_on_main) {
         main_commits_count++;
      } else {
         ghost_commits_count++;
      }

      for (const c of s.changes) {
         gross_ins += c.insertions;
         gross_del += c.deletions;

         unique_files_gross.add(c.path);
      }
   }

   for (const c of net_changes) {
      net_ins += c.insertions;
      net_del += c.deletions;

      unique_files_net.add(c.path);
   }

   logger.info('');
   logger.info('%bold%==================================================%r%');
   logger.info('%bold%              GIT REFLOG STAT REPORT              %r%');
   logger.info('%bold%==================================================%r%');

   logger.info(`analyzed commits : ${stats.length} (%green%${main_commits_count} finalized%r%, %magenta%${ghost_commits_count} ghost%r%)`);
   logger.info(`work sessions    : ${sessions.length}`);
   logger.info(`estimated time   : %green%${format_duration(total_active_time)}%r%`);

   logger.info('');
   logger.info('%bold%[total performed] (has ghost commits)%r%');
   logger.info(`insertions       : %green%+${gross_ins}%r%`);
   logger.info(`deletions        : %red%-${gross_del}%r%`);
   logger.info(`files touched    : ${unique_files_gross.size}`);

   logger.info('');
   logger.info('%bold%[actual change in codebase]%r%');
   logger.info(`insertions       : %green%+${net_ins}%r%`);
   logger.info(`deletions        : %red%-${net_del}%r%`);
   logger.info(`net lines        : ${net_ins - net_del}`);
   logger.info(`files finalized  : ${unique_files_net.size}`);
   logger.info('%bold%==================================================%r%');

   logger.info('');
   logger.info('%bold%COMMIT HISTORY LOG:%r%');

   for (const s of stats) {
      const date = new Date(s.timestamp * 1000).toLocaleString();

      let c_ins = 0;
      let c_del = 0;

      for (const c of s.changes) {
         c_ins += c.insertions;
         c_del += c.deletions;
      }

      const type_tag = s.is_on_main
         ? '%green%[MAIN]%r%'
         : '%magenta%[GHOST]%r%';

      const short_hash = s.hash.substring(0, 7);

      logger.info(`${type_tag} %dim%${short_hash}%r% [%yellow%${date}%r%] %green%+${c_ins}%r% %red%-${c_del}%r% : ${s.message}`);
   }
}

main().catch((err) => {
   logger.error(`fatal error in effort script: ${err.message}`);
   process.exit(1);
});