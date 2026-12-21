import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  LoadMoreFailure,
  LoadMoreFooter,
} from "../src/components/load-more.tsx";
import { partCascaded } from "./part-css.ts";

const sentenceOf = () => {
  const sentence = screen.getByRole("status").querySelector("span");
  if (!sentence) throw new Error("no message line");
  return sentence;
};

describe("LoadMoreFailure", () => {
  it("says it in one sentence that ends in a full stop and keeps the raw error to its title", () => {
    render(
      <LoadMoreFailure
        error={new Error("503 Service Unavailable")}
        onRetry={() => {}}
        retrying={false}
        focusRequested={{ current: false }}
      />,
    );
    const sentence = sentenceOf();
    expect(sentence.textContent).toBe("Couldn't load more.");
    expect(sentence.getAttribute("title")).toBe("503 Service Unavailable");
  });
});

describe("LoadMoreFooter", () => {
  it("turns into the same failure, the raw error out of the sentence", () => {
    render(
      <LoadMoreFooter
        pending={false}
        error={new Error("timed out")}
        onLoadMore={() => {}}
        focusRequested={{ current: false }}
      />,
    );
    const sentence = sentenceOf();
    expect(sentence.textContent).toBe("Couldn't load more.");
    expect(sentence.textContent).not.toContain("timed out");
    expect(sentence.getAttribute("title")).toBe("timed out");
  });

  describe("after a click on it", () => {
    const failure = new Error("timed out");
    // A field beside the list, where a reader may move the focus during a load.
    const view = (
      focusRequested: { current: boolean },
      pending: boolean,
      error: Error | null,
    ) => (
      <>
        <input aria-label="Search" />
        <LoadMoreFooter
          pending={pending}
          error={error}
          onLoadMore={() => {}}
          focusRequested={focusRequested}
        />
      </>
    );
    const button = (name: string) => screen.getByRole("button", { name });

    it("puts the focus on Load more when a retry succeeds and takes Retry away", () => {
      const focusRequested = { current: false };
      const { rerender } = render(view(focusRequested, false, failure));
      button("Retry").focus();
      focusRequested.current = true;
      rerender(view(focusRequested, true, failure));
      rerender(view(focusRequested, false, null));
      expect(document.activeElement).toBe(button("Load more"));
      expect(focusRequested.current).toBe(false);
    });

    it("keeps the click while the page loads, so a failure puts the focus on Retry", () => {
      const focusRequested = { current: false };
      const { rerender } = render(view(focusRequested, false, null));
      button("Load more").focus();
      focusRequested.current = true;
      rerender(view(focusRequested, true, null));
      expect(focusRequested.current).toBe(true);
      rerender(view(focusRequested, false, failure));
      expect(document.activeElement).toBe(button("Retry"));
    });

    it("leaves the focus where the reader moved it while the retry ran", () => {
      const focusRequested = { current: false };
      const { rerender } = render(view(focusRequested, false, failure));
      button("Retry").focus();
      focusRequested.current = true;
      rerender(view(focusRequested, true, failure));
      const search = screen.getByRole("textbox", { name: "Search" });
      search.focus();
      rerender(view(focusRequested, false, null));
      expect(document.activeElement).toBe(search);
      expect(focusRequested.current).toBe(false);
    });

    it("leaves the focus on the body after a load that never failed", () => {
      const focusRequested = { current: false };
      const { rerender } = render(view(focusRequested, false, null));
      // A click that does not focus its button, as in Safari.
      focusRequested.current = true;
      rerender(view(focusRequested, true, null));
      rerender(view(focusRequested, false, null));
      expect(document.activeElement).toBe(document.body);
      expect(focusRequested.current).toBe(false);
    });

    it("spends a click left by an earlier footer without taking the focus", () => {
      const focusRequested = { current: true };
      render(view(focusRequested, false, null));
      expect(document.activeElement).toBe(document.body);
      expect(focusRequested.current).toBe(false);
    });
  });
});

// The footer's failure stands where its Load more did, centred under the list; one a list
// places itself, beside its own load-more control, is not.
describe("the failure's place", () => {
  it("is centred in the footer alone", () => {
    const failure = {
      error: new Error("timed out"),
      focusRequested: { current: false },
    };
    const { unmount } = render(
      <LoadMoreFooter pending={false} onLoadMore={() => {}} {...failure} />,
    );
    expect(partCascaded(screen.getByRole("status"), "justify-content")).toBe(
      "center",
    );
    unmount();
    render(
      <LoadMoreFailure onRetry={() => {}} retrying={false} {...failure} />,
    );
    expect(
      partCascaded(screen.getByRole("status"), "justify-content"),
    ).toBeUndefined();
  });
});
