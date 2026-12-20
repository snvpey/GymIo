import { act, renderHook } from "@testing-library/react-native";
import { useDelayedFlag } from "../useDelayedFlag";

describe("useDelayedFlag (GYM-197)", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("turns on only after the delay, and off as soon as the wait ends", () => {
    const { result, rerender } = renderHook(({ active }) => useDelayedFlag(active, 5000), {
      initialProps: { active: true },
    });

    act(() => jest.advanceTimersByTime(4999));
    expect(result.current).toBe(false);

    act(() => jest.advanceTimersByTime(1));
    expect(result.current).toBe(true);

    rerender({ active: false });
    expect(result.current).toBe(false);
  });

  it("never turns on for a quick answer", () => {
    const { result, rerender } = renderHook(({ active }) => useDelayedFlag(active, 5000), {
      initialProps: { active: true },
    });

    act(() => jest.advanceTimersByTime(2000));
    rerender({ active: false });
    act(() => jest.advanceTimersByTime(10000));
    expect(result.current).toBe(false);
  });
});
