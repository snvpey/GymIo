// GYM-207: rows and group lists grow by 10, 10, 20, 40, 80, then 80, one page per end reached.
import { act, renderHook } from "@testing-library/react-native";
import { progressiveCount, progressivePageSize, useProgressiveCount } from "../progressiveLoading";

describe("progressive page sizes", () => {
  it("follows 10, 10, 20, 40, 80, then stays at 80", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 9].map(progressivePageSize)).toEqual([10, 10, 20, 40, 80, 80, 80, 80]);
  });

  it("adds the pages up", () => {
    expect([1, 2, 3, 4, 5, 6, 7].map(progressiveCount)).toEqual([10, 20, 40, 80, 160, 240, 320]);
  });
});

describe("useProgressiveCount", () => {
  it("shows the first page, then one more page per end reached, up to the total", () => {
    const { result } = renderHook(() => useProgressiveCount(45));
    expect(result.current).toMatchObject({ count: 10, hasMore: true });
    act(() => result.current.loadMore());
    expect(result.current.count).toBe(20);
    act(() => result.current.loadMore());
    expect(result.current.count).toBe(40);
    act(() => result.current.loadMore());
    expect(result.current).toMatchObject({ count: 45, hasMore: false });
  });

  it("adds a page once when the end is reported twice before the next render", () => {
    const { result } = renderHook(() => useProgressiveCount(200));
    act(() => {
      result.current.loadMore();
      result.current.loadMore();
    });
    expect(result.current.count).toBe(20);
  });

  it("has nothing more to load for a short list", () => {
    const { result } = renderHook(() => useProgressiveCount(4));
    expect(result.current).toMatchObject({ count: 4, hasMore: false });
    act(() => result.current.loadMore());
    expect(result.current.count).toBe(4);
  });
});
