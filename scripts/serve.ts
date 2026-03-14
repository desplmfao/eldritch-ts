'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/scripts/serve.ts
 */

import { serve, file, ErrorLike } from 'bun';

import { default as fs } from 'node:fs';
import { default as path } from 'node:path';

const args = process.argv.slice(2);
const relative_target_path = args[0] || '.';
const ROOT_DIR = path.resolve(process.cwd(), relative_target_path);

const START_PORT = 8080;
const MAX_PORT_RETRIES = 100;

if (!fs.existsSync(ROOT_DIR)) {
   console.error(`\n[error] target directory does not exist:\n   ${ROOT_DIR}\n`);
   process.exit(1);
}

function try_start_server(port: number) {
   try {
      return serve({
         port: port,

         routes: {
            '/*': async (req: Request) => {
               const url = new URL(req.url);
               let file_path = path.join(ROOT_DIR, url.pathname);

               if (
                  fs.existsSync(file_path)
                  && fs.statSync(file_path).isDirectory()
               ) {
                  file_path = path.join(file_path, 'index.html');
               }

               const file_ref = file(file_path);

               if (await file_ref.exists()) {
                  return new Response(
                     file_ref,
                     {
                        headers: {
                           'Cross-Origin-Opener-Policy': 'same-origin',
                           'Cross-Origin-Embedder-Policy': 'require-corp',
                           //
                           'Cache-Control': 'no-cache',
                        },
                     }
                  );
               }

               return new Response('404 not found', { status: 404 });
            }
         }
      });
   } catch (e) {
      if ((e as ErrorLike).code === 'EADDRINUSE') {
         return null;
      }

      throw e;
   }
}

async function main() {
   let current_port = START_PORT;
   let server_instance = null;

   for (let i = 0; i < MAX_PORT_RETRIES; i++) {
      server_instance = try_start_server(current_port);

      if (server_instance) {
         break;
      }

      current_port++;
   }

   if (!server_instance) {
      console.error(`\n[error] could not find an available port after ${MAX_PORT_RETRIES} attempts (starting from ${START_PORT})`);
      process.exit(1);
   }

   console.info(`\neldritch development server running`);
   console.info(`   http://localhost:${current_port}/\n`);
   console.info(`   root: ${ROOT_DIR}`);
}

await main();