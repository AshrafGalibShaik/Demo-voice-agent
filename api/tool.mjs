import { handler } from '../http.mjs';
import { tool } from '../core.mjs';

export const POST = handler(async (body) => [200, await tool(body)]);
