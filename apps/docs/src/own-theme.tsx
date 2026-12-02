import { builtinThemes } from "@orz/themes";
import {
  createThemeStore,
  type ThemePref,
  ThemeProvider,
  type ThemeStore,
} from "@orz/ui/theme";
import {
  type ComponentProps,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { SITE_STYLES } from "./head.ts";

/**
 * A box that wears a theme and style of its own while the page keeps the visitor's: a theme store
 * on its own root, its rule scoped to that root, which never reads or writes the visitor's pick.
 * The root paints the theme's ground as `<body>` does; classes given to it still answer to the
 * page's look, so what should wear its own goes inside. `pointer` forces the pointer's sizes on
 * the root and on the overlays opened inside it, which portal out of it to the end of `<body>`.
 * `eager` draws the children in the page's look until the store is made, then once more in its own;
 * without it they wait for the store. A pick of the visitor's own is `useTheme().pref`, passed on.
 */
export function OwnTheme({
  pref,
  pointer,
  eager = false,
  children,
  ...props
}: {
  pref: ThemePref;
  pointer?: "fine" | "coarse";
  eager?: boolean;
  children: ReactNode;
} & Omit<ComponentProps<"div">, "children">) {
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const [store, setStore] = useState<ThemeStore | null>(null);
  const latest = useRef(pref);
  latest.current = pref;
  // Made once the root is in the document: a store given no root paints <html>, the visitor's.
  useEffect(() => {
    if (root === null) return;
    const made = createThemeStore({
      storageKey: "orz-docs-own-theme",
      persistPref: false,
      persistCustomThemes: false,
      themes: builtinThemes,
      terminalThemes: builtinThemes,
      styles: SITE_STYLES,
      root,
    });
    // Before the children first draw under it, so they never show the store's opening pick.
    made.setPref(latest.current);
    setStore(made);
    return () => {
      made.dispose();
      setStore(null);
    };
  }, [root]);
  // By value: the caller builds a new object on every render.
  const key = JSON.stringify(pref);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` stands for `pref`
  useEffect(() => {
    store?.setPref(pref);
  }, [store, key]);
  useEffect(() => {
    const portal = store?.getPortalContainer();
    if (!portal) return;
    if (pointer === undefined) delete portal.dataset.pointer;
    else portal.dataset.pointer = pointer;
  }, [store, pointer]);
  let body: ReactNode = null;
  if (store !== null) {
    body = <ThemeProvider store={store}>{children}</ThemeProvider>;
  } else if (eager) {
    body = children;
  }
  return (
    <div ref={setRoot} data-pointer={pointer} {...props}>
      {body}
    </div>
  );
}
