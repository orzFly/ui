// A sibling package's contract, as small as covers every shape a part takes: no dimensions, one
// with a default beside one without, and a part drawn by a look of another name.
import type { ContractParts } from "../../../src/names/index.ts";

export const CONTRACT = {
  gauge: {
    tone: { values: ["calm", "loud"], default: "calm" },
    side: { values: ["start", "end"] },
  },
  "gauge-mark": {},
  dial: {},
} as const satisfies ContractParts;

export const LOOKS = ["dial", "gauge"] as const;

export const LOOK_OF: {
  readonly [P in keyof typeof CONTRACT]?: (typeof LOOKS)[number];
} = { "gauge-mark": "gauge" };
