import { httpServerHandler } from 'cloudflare:node';
import { server } from './server.mjs';

/* ==========================================
   PIREM FARM POS
   Cloudflare Worker Entry Point
========================================== */

const apiHandler = httpServerHandler(server);

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // Route backend API requests.
    if (
      url.pathname === '/api' ||
      url.pathname.startsWith('/api/')
    ) {
      return apiHandler.fetch(request, env, ctx);
    }

    // Serve the React frontend.
    return env.ASSETS.fetch(request);
  },
};
