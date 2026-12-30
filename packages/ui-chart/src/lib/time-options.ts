import {
  type ResolvedTimestampOptions,
  useTimestampOptions,
} from "@orz/ui/components/timestamp";
import * as React from "react";
import { wallClock } from "./time-ticks.ts";

/**
 * The options a chart writes its dates and times with, the same object until what they write may
 * change. The clock's `now` moves on at each render, and only its year is read here, to leave
 * this year's out; kept whole, it would have every date of the chart written again at each step
 * of a pointer. `timeZone` in place of the reader's.
 */
export function useSteadyOptions(timeZone?: string): ResolvedTimestampOptions {
  const options = useTimestampOptions();
  const { locale, now, digits } = options;
  const zone = timeZone ?? options.timeZone;
  const year = digits ? 0 : wallClock(now, zone).year;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `now` by its year
  return React.useMemo(
    () => ({ locale, timeZone: zone, now, digits }),
    [locale, zone, digits, year],
  );
}
