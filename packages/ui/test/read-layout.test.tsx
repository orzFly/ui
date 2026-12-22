import { act, render } from "@testing-library/react";
import { StrictMode, useLayoutEffect, useState } from "react";
import { beforeEach, expect, it } from "vitest";
import {
  readLayoutSoon,
  useAskLayoutRead,
  useLayoutRead,
} from "../src/lib/read-layout.ts";

let log: string[] = [];
beforeEach(() => {
  log = [];
});

function Block({ name, on = true }: { name: string; on?: boolean }) {
  const [size, setSize] = useState("unread");
  useLayoutRead(() => {
    log.push(`read ${name}`);
    return () => {
      log.push(`write ${name}`);
      setSize("read");
    };
  }, [on]);
  return <p>{`${name} ${size}`}</p>;
}

it("reads for the rest of a commit's blocks before it writes for any, in the update itself", () => {
  const { container } = render(
    <>
      <Block name="a" />
      <Block name="b" />
      <Block name="c" />
    </>,
  );
  // The first has nothing before it to read over, so it waits for no one.
  expect(log).toEqual([
    "read a",
    "write a",
    "read b",
    "read c",
    "write b",
    "write c",
  ]);
  expect(container.textContent).toBe("a readb readc read");
});

it("costs a block on its own no render", async () => {
  let renders = 0;
  function Lone() {
    renders++;
    useLayoutRead(() => {
      log.push("read");
      return () => {
        log.push("write");
      };
    });
    return null;
  }
  // A write of the test before stands until its task is over.
  await act(async () => {});
  render(<Lone />);
  expect(log).toEqual(["read", "write"]);
  expect(renders).toBe(1);
});

it("reads again when a dependency changes, and only then", () => {
  const { rerender } = render(<Block name="a" />);
  log = [];
  rerender(<Block name="a" />);
  expect(log).toEqual([]);
  rerender(<Block name="a" on={false} />);
  expect(log).toEqual(["read a", "write a"]);
});

it("reads after every commit without dependencies, and does not chase its own renders", () => {
  function Always({ n }: { n: number }) {
    useLayoutRead(() => {
      log.push(`read ${n}`);
      return undefined;
    });
    return null;
  }
  const { rerender } = render(<Always n={1} />);
  expect(log).toEqual(["read 1"]);
  rerender(<Always n={2} />);
  expect(log).toEqual(["read 1", "read 2"]);
});

it("reads for a block mounted twice by StrictMode", () => {
  const { container } = render(
    <StrictMode>
      <Block name="a" />
    </StrictMode>,
  );
  expect(container.textContent).toBe("a read");
});

it("asks nothing of a block that left before its turn", () => {
  function Gone() {
    const [here, setHere] = useState(true);
    useLayoutRead(() => () => setHere(false), []);
    return here ? <Block name="a" /> : null;
  }
  render(<Gone />);
  log = [];
  act(() => {});
  expect(log).toEqual([]);
});

it("reads together what effects ask for as they run, each once", () => {
  function Asks({ name, asks }: { name: string; asks: boolean }) {
    const ask = useAskLayoutRead();
    useLayoutEffect(() => {
      log.push(`effect ${name}`);
      if (!asks) return;
      ask(() => {
        log.push(`read ${name}`);
        return () => {
          log.push(`write ${name}`);
        };
      });
    }, [ask, name, asks]);
    return null;
  }
  const pair = (
    <>
      <Asks name="a" asks />
      <Asks name="b" asks={false} />
      <Asks name="c" asks />
    </>
  );
  const { rerender } = render(pair);
  rerender(pair);
  expect(log).toEqual([
    "effect a",
    "effect b",
    "effect c",
    "read a",
    "read c",
    "write a",
    "write c",
  ]);
});

it("takes what is asked for outside a commit together too, unless it is taken back", async () => {
  const read = (name: string) => () => {
    log.push(`read ${name}`);
    return () => {
      log.push(`write ${name}`);
    };
  };
  await act(async () => {
    readLayoutSoon(read("a"));
    readLayoutSoon(read("b"))();
    readLayoutSoon(read("c"));
    expect(log).toEqual([]);
  });
  expect(log).toEqual(["read a", "read c", "write a", "write c"]);
});
