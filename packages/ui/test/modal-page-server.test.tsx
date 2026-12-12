// @vitest-environment node
import { renderToString } from "react-dom/server";
import { expect, it } from "vitest";
import {
  ModalPage,
  ModalPageBehind,
  ModalPageContent,
  ModalPageTitle,
} from "../src/components/modal-page.tsx";

// A page loaded at an item's address renders open on the server, where
// nothing may be measured, and the first frame stands on what it wrote.
it("renders open on the server without a window, what is behind covered", () => {
  expect(typeof window).toBe("undefined");
  const html = renderToString(
    <ModalPage defaultOpen closeHref="/tasks">
      <ModalPageBehind>
        <a href="/tasks/3">Fix the build</a>
      </ModalPageBehind>
      <ModalPageContent>
        <ModalPageTitle>Fix the build</ModalPageTitle>
      </ModalPageContent>
    </ModalPage>,
  );
  expect(html).toMatch(
    /<div[^>]*data-slot="modal-page-behind"[^>]*data-state="covered"[^>]*data-hold="pending"[^>]*inert=""/,
  );
  expect(html).toContain('role="dialog"');
  expect(html).toContain('href="/tasks"');
});
