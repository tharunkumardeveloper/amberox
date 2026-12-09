// Vercel Function: serves every /api/* route with the compiled Express app.
// The server is built by `npm run build` (see vercel.json) before functions are bundled.
export { default } from '../server/dist/vercel.js';
