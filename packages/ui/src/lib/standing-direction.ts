import { Direction as RadixDirection } from "radix-ui";
import {
  type Context,
  createContext,
  type ReactElement,
  useContext,
  useLayoutEffect,
  useReducer,
  useRef,
} from "react";
import {
  type Direction,
  directionAround,
  directionIn,
  watchDirection,
} from "./direction.ts";

// Radix's `useDirection` answers "ltr" where a provider says so and where there is none, and only
// the second is the page's to say. The provider is one element, whose type is the context.
const Provided =
  ((
    RadixDirection.Provider({
      dir: "ltr",
      children: null,
    }) as ReactElement | null
  )?.type as unknown as Context<Direction | undefined> | undefined) ??
  createContext<Direction | undefined>(undefined);

/**
 * The direction the app has given a part of Radix's: its own `dir`, else that of a
 * `DirectionProvider` around it. Undefined leaves it to the page.
 *
 * Radix takes a part it is given none for to be read from the left, and writes that on it. A part of
 * the library's writes what it was given alone, so with nothing given the page's own `dir` reaches
 * it, on the server's first frame and at a later change alike.
 */
export function useGivenDirection(
  dir: Direction | undefined,
): Direction | undefined {
  const provided = useContext(Provided);
  return dir ?? provided;
}

/**
 * The direction `at()` stands in while `on`, for what is drawn by it rather than by the page's
 * style. Read in the render that turns it on, or before the first frame where there is no element
 * yet, then followed; kept once it is off, through a closing. Until it is read the part is drawn as
 * `unread` says, and renders again only if that was wrong: never on a page read from the left.
 */
export function useStandingDirection(
  on: boolean,
  at: () => Element | null | undefined,
  unread: () => Direction = () => "ltr",
): Direction | undefined {
  const now = useRef<{ on: boolean; read: Direction | undefined }>({
    on: false,
    read: undefined,
  }).current;
  if (on !== now.on) {
    now.on = on;
    const el = on ? at() : null;
    if (el) now.read = directionAround(el);
  }
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `at` reads a ref, and `unread` is asked once
  useLayoutEffect(() => {
    const el = on ? at() : null;
    if (!el) return;
    const look = () => {
      const read = directionAround(el);
      const drawn = now.read ?? unread();
      now.read = read;
      if (read !== drawn) rerender();
    };
    look();
    return watchDirection(el, look);
  }, [on]);
  return now.read;
}

/**
 * The `dir` for the surface of an overlay, which is drawn at the end of `container`, the page's end
 * without one, and read as what opened it is. Undefined where the two agree, as they do on any page
 * read one way throughout, and where nothing on the page opened it.
 */
export function useOverlayDirection(
  open: boolean,
  opener: () => Element | null | undefined,
  container: Element | DocumentFragment | null | undefined,
): Direction | undefined {
  const around = () => {
    const into = container ?? document.body;
    return "matches" in into ? directionIn(into) : "ltr";
  };
  const read = useStandingDirection(open, opener, around);
  return read === undefined || read === around() ? undefined : read;
}
