import { act, renderHook } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { usePictureUrl } from "../src/hooks/use-picture-url.ts";

const PNG = new File(["png"], "a.png", { type: "image/png" });
const OTHER = new File(["other"], "b.png", { type: "image/png" });
const svg = (name: string) =>
  new File(
    [`<svg xmlns="http://www.w3.org/2000/svg" id="${name}"/>`],
    `${name}.svg`,
    { type: "image/svg+xml" },
  );
const drawn = (url: string | undefined) => atob(url?.split(",")[1] ?? "");

const show = (file: File | null) =>
  renderHook(({ file }) => usePictureUrl(file), {
    initialProps: { file },
    wrapper: StrictMode,
  });

describe("usePictureUrl", () => {
  afterEach(() => vi.restoreAllMocks());

  it("has an address while there is a file, and gives back each it made", () => {
    const made = vi.spyOn(URL, "createObjectURL");
    const revoked = vi.spyOn(URL, "revokeObjectURL");
    const { result, rerender, unmount } = show(null);
    expect(result.current).toBeUndefined();
    rerender({ file: PNG });
    const first = result.current;
    expect(first).toMatch(/^blob:/);
    rerender({ file: PNG });
    expect(result.current).toBe(first);
    rerender({ file: OTHER });
    expect(result.current).not.toBe(first);
    expect(revoked).toHaveBeenCalledWith(first);
    rerender({ file: null });
    expect(result.current).toBeUndefined();
    unmount();
    expect(revoked.mock.calls.flat().sort()).toEqual(
      made.mock.results.map(({ value }) => value).sort(),
    );
  });

  it("makes another for a file that comes back, and not the one it gave back", () => {
    const seen: (string | undefined)[] = [];
    const { rerender } = renderHook(
      ({ file }: { file: File | null }) => seen.push(usePictureUrl(file)),
      { initialProps: { file: PNG as File | null } },
    );
    const [, first] = seen;
    rerender({ file: null });
    seen.length = 0;
    rerender({ file: PNG });
    expect(seen).not.toContain(first);
    expect(seen.at(-1)).toMatch(/^blob:/);
  });

  it("has none for an SVG until it is read, and never one of a file before it", async () => {
    const [first, second] = [svg("first"), svg("second")];
    const { result, rerender } = show(first);
    expect(result.current).toBeUndefined();
    rerender({ file: second });
    await act(async () => {
      await first.arrayBuffer();
    });
    expect(drawn(result.current)).toContain('id="second"');
    rerender({ file: first });
    expect(result.current).toBeUndefined();
  });
});
