import { useCallback, useRef, useState } from "react";

/**
 * GYM-207: a row (or a group's full list) shows 10 exercises, then 10 more when the end is
 * reached, then 20, 40, 80 and 80 again, like a Java ArrayList growing. The catalog is on the
 * phone (GYM-198), so a "page" is only more cards rendered: nothing is fetched, and what is shown
 * stays there offline.
 */
export const PROGRESSIVE_PAGE_SIZES: readonly number[] = [10, 10, 20, 40, 80];

/** Size of the page at index pageIndex (0 is the first page): 10, 10, 20, 40, 80, then 80. */
export function progressivePageSize(pageIndex: number): number {
  return PROGRESSIVE_PAGE_SIZES[Math.min(Math.max(pageIndex, 0), PROGRESSIVE_PAGE_SIZES.length - 1)];
}

/** Items shown once `pages` pages are loaded: 10, 20, 40, 80, 160, 240... */
export function progressiveCount(pages: number): number {
  let count = 0;
  for (let i = 0; i < pages; i++) count += progressivePageSize(i);
  return count;
}

/**
 * How many of `total` items to render. loadMore adds the next page once: called again before the
 * render that follows it (onEndReached firing twice), it does nothing, so a page is never added
 * twice.
 */
export function useProgressiveCount(total: number): { count: number; hasMore: boolean; loadMore: () => void } {
  const [pages, setPages] = useState(1);
  const requestedPages = useRef(1);
  const count = Math.min(total, progressiveCount(pages));
  const hasMore = count < total;
  const loadMore = useCallback(() => {
    if (!hasMore || requestedPages.current > pages) return;
    requestedPages.current = pages + 1;
    setPages(pages + 1);
  }, [hasMore, pages]);
  return { count, hasMore, loadMore };
}
