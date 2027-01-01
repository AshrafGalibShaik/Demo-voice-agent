import { handler } from '../http.mjs';
import { token } from '../core.mjs';

// .trim() forgives a stray space or line break in the pasted key.
export const POST = handler((body) => token({ key: (process.env.GEMINI_API_KEY || process.env.KEY)?.trim(), voice: process.env.VOICE?.trim() }, body));
