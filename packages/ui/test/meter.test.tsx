import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Meter } from "../src/components/meter.tsx";

const meter = (name = "Seats") => screen.getByRole("meter", { name });
const fill = () =>
  meter().querySelector<HTMLElement>("[data-slot=meter-fill]") as HTMLElement;

describe("Meter", () => {
  it("is a meter that reports its value and range", () => {
    render(<Meter aria-label="Seats" value={14} max={20} />);
    expect(meter().getAttribute("aria-valuenow")).toBe("14");
    expect(meter().getAttribute("aria-valuemin")).toBe("0");
    expect(meter().getAttribute("aria-valuemax")).toBe("20");
    expect(meter().dataset.slot).toBe("meter");
  });

  it("holds the value to its range", () => {
    const { rerender } = render(
      <Meter aria-label="Seats" value={25} max={20} />,
    );
    expect(meter().getAttribute("aria-valuenow")).toBe("20");
    expect(fill().style.getPropertyValue("--meter-fill")).toBe("100%");
    rerender(<Meter aria-label="Seats" value={-3} max={20} />);
    expect(meter().getAttribute("aria-valuenow")).toBe("0");
    expect(fill().style.getPropertyValue("--meter-fill")).toBe("0%");
  });

  it("fills its share of the range, from min", () => {
    const { rerender } = render(
      <Meter aria-label="Seats" value={14} max={20} />,
    );
    expect(fill().style.getPropertyValue("--meter-fill")).toBe("70%");
    rerender(<Meter aria-label="Seats" value={30} min={20} max={60} />);
    expect(meter().getAttribute("aria-valuemin")).toBe("20");
    expect(fill().style.getPropertyValue("--meter-fill")).toBe("25%");
    rerender(<Meter aria-label="Seats" value={5} min={5} max={5} />);
    expect(fill().style.getPropertyValue("--meter-fill")).toBe("0%");
  });

  it("marks its intent, and has none unless set", () => {
    const { rerender } = render(
      <Meter aria-label="Seats" value={19} max={20} />,
    );
    expect(meter().dataset.intent).toBeUndefined();
    rerender(<Meter aria-label="Seats" value={19} max={20} intent="warning" />);
    expect(meter().dataset.intent).toBe("warning");
    rerender(<Meter aria-label="Seats" value={20} max={20} intent="danger" />);
    expect(meter().dataset.intent).toBe("danger");
  });

  it("puts its name, its spoken value and its class on the root", () => {
    render(
      <>
        <span id="storage-label">Storage</span>
        <Meter
          aria-labelledby="storage-label"
          aria-valuetext="14 of 20 seats"
          value={14}
          max={20}
          className="w-40"
        />
      </>,
    );
    const root = meter("Storage");
    expect(root.getAttribute("aria-valuetext")).toBe("14 of 20 seats");
    expect(root.classList.contains("w-40")).toBe(true);
  });
});
