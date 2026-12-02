import { createContext, useContext } from "react";

/**
 * Where the overlays below portal when given no `container`. `ThemeProvider` sets it to its
 * store's `getPortalContainer()`, so a menu opened inside a theme store's own root wears that
 * root's look; null, outside one, leaves them in `<body>`.
 */
export const PortalContainerContext = createContext<HTMLElement | null>(null);

/**
 * The container an overlay of the app's own passes its portal, as every `@orz/ui` overlay does:
 * undefined, which a Radix portal and `createPortal(…, container ?? document.body)` read as
 * `<body>`, outside a root of its own.
 */
export function usePortalContainer(): HTMLElement | undefined {
  return useContext(PortalContainerContext) ?? undefined;
}
