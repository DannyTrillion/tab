// The Stellar SDK expects Node's Buffer. Install it before anything else loads.
import { Buffer } from "buffer";

const g = globalThis as unknown as { Buffer?: typeof Buffer };
g.Buffer ??= Buffer;
