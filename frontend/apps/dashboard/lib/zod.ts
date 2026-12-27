import { z } from "zod";

/**
 * Zod, without the code that it writes at run time to check objects faster: the content security policy refuses eval
 * (016), and every form would try it once. Import it from here, so this is set before the first schema is made.
 */
z.config({ jitless: true });

export { z };
