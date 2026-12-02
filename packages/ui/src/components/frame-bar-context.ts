import * as React from "react";
import type { SurfaceIntent } from "./intent.ts";

/** Inside a `FrameBar`: a strip of tabs there stands on the frame's lid, over its panels. */
export const FrameBarContext = React.createContext(false);

/**
 * The intent of the frame a `FrameBar` is on. Every `Frame` provides it, one
 * without an intent `undefined`, so a frame inside one in an intent (a failed
 * run's log) starts neutral, and its lid with it.
 */
export const FrameIntentContext = React.createContext<
  SurfaceIntent | undefined
>(undefined);
