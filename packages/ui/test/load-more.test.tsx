import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  LoadMoreFailure,
  LoadMoreFooter,
} from "../src/components/load-more.tsx";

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
});
