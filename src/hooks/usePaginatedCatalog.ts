import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Language,
  PaginatedCatalogQuery,
  PartCategoryId,
  RenaultModelId,
  SortOption,
  SparePart,
} from '../types/store';
import { API_CONFIG, apiService } from '../services/apiService';
import { mergeIncrementalParts } from '../utils/storeLogic';
import { invalidateCatalogCache } from '../utils/catalogCache';

export interface UsePaginatedCatalogParams {
  lang: Language;
  query: string;
  model: RenaultModelId;
  category: PartCategoryId;
  inStockOnly: boolean;
  sortBy: SortOption;
  catalog: SparePart[];
  pageSize?: number;
}

export interface UsePaginatedCatalogState {
  items: SparePart[];
  total: number;
  page: number;
  loadedPages: number[];
  limit: number;
  totalPages: number;
  hasMore: boolean;
  isLoading: boolean;
  isLoadingMore: boolean;
  isRefreshing: boolean;
  fromCache: boolean;
  error: string | null;
  goToPage: (nextPage: number) => void;
  loadMore: () => void;
  refresh: () => void;
}

/**
 * Manages paginated & incremental progressive catalog loading backed by the
 * lightweight two-tier client cache. Resets cleanly to page 1 whenever filters,
 * language, sort, or search query change, and guards against slow-network races.
 */
export function usePaginatedCatalog({
  lang,
  query,
  model,
  category,
  inStockOnly,
  sortBy,
  catalog,
  pageSize = API_CONFIG.CATALOG_PAGE_SIZE,
}: UsePaginatedCatalogParams): UsePaginatedCatalogState {
  const safeLimit = Math.max(1, Math.min(48, Math.floor(pageSize || API_CONFIG.CATALOG_PAGE_SIZE)));

  // Deterministic filter signature used to reset cleanly to page 1 on filter changes
  const filterSignature = useMemo(
    () =>
      [lang, model, category, query.trim().toLowerCase(), inStockOnly ? '1' : '0', sortBy].join(
        '|'
      ),
    [lang, model, category, query, inStockOnly, sortBy]
  );

  const [page, setPage] = useState(1);
  const [loadedPages, setLoadedPages] = useState<number[]>([1]);
  const [items, setItems] = useState<SparePart[]>(() => {
    const initialQuery: PaginatedCatalogQuery = {
      lang,
      query,
      model,
      category,
      inStockOnly,
      sortBy,
      page: 1,
      limit: safeLimit,
    };
    const cached = apiService.getCachedPartsPage(initialQuery);
    return cached ? cached.items : [];
  });
  const [total, setTotal] = useState<number>(catalog.length);
  const [totalPages, setTotalPages] = useState<number>(() =>
    Math.max(1, Math.ceil(catalog.length / safeLimit))
  );
  const [hasMore, setHasMore] = useState<boolean>(catalog.length > safeLimit);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [fromCache, setFromCache] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const activeRequestIdRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const prevFilterSigRef = useRef(filterSignature);

  const fetchSlice = useCallback(
    async (
      targetPage: number,
      mode: 'replace' | 'append' | 'refresh'
    ): Promise<void> => {
      const requestId = ++activeRequestIdRef.current;

      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller =
        typeof AbortController !== 'undefined' ? new AbortController() : null;
      abortControllerRef.current = controller;

      const reqQuery: PaginatedCatalogQuery = {
        lang,
        query,
        model,
        category,
        inStockOnly,
        sortBy,
        page: targetPage,
        limit: safeLimit,
      };

      // Instant zero-flicker cache hit path for non-forced reads
      if (mode !== 'refresh') {
        const cached = apiService.getCachedPartsPage(reqQuery);
        if (cached) {
          setItems((prev) =>
            mode === 'append' ? mergeIncrementalParts(prev, cached.items) : cached.items
          );
          setTotal(cached.total);
          setPage(cached.page);
          setTotalPages(cached.totalPages);
          setHasMore(cached.hasMore);
          setLoadedPages((prev) =>
            mode === 'append'
              ? Array.from(new Set([...prev, cached.page])).sort((a, b) => a - b)
              : [cached.page]
          );
          setFromCache(true);
          setIsLoading(false);
          setIsLoadingMore(false);
          setIsRefreshing(false);
          setError(null);
          return;
        }
      }

      setError(null);
      if (mode === 'append') {
        setIsLoadingMore(true);
      } else if (mode === 'refresh') {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }

      try {
        const res = await apiService.listPartsPage(reqQuery, {
          catalogOverride: catalog,
          forceRefresh: mode === 'refresh',
          signal: controller?.signal,
        });

        // Drop stale out-of-order responses from slow connections
        if (requestId !== activeRequestIdRef.current) return;

        setItems((prev) =>
          mode === 'append' ? mergeIncrementalParts(prev, res.items) : res.items
        );
        setTotal(res.total);
        setPage(res.page);
        setTotalPages(res.totalPages);
        setHasMore(res.hasMore);
        setLoadedPages((prev) =>
          mode === 'append'
            ? Array.from(new Set([...prev, res.page])).sort((a, b) => a - b)
            : [res.page]
        );
        setFromCache(res.fromCache);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        if (requestId !== activeRequestIdRef.current) return;
        setError(
          lang === 'fa'
            ? 'بارگذاری قطعات با خطا مواجه شد. لطفاً مجدداً تلاش کنید.'
            : lang === 'tr'
            ? 'Parçalar yüklenirken bir sorun oluştu. Lütfen tekrar deneyin.'
            : 'Unable to load spare parts right now. Please try again.'
        );
      } finally {
        if (requestId === activeRequestIdRef.current) {
          setIsLoading(false);
          setIsLoadingMore(false);
          setIsRefreshing(false);
        }
      }
    },
    [lang, query, model, category, inStockOnly, sortBy, safeLimit, catalog]
  );

  // Reset cleanly to page 1 whenever filters, search query, language, sort, or catalog changes
  useEffect(() => {
    const filterChanged = prevFilterSigRef.current !== filterSignature;
    prevFilterSigRef.current = filterSignature;

    if (filterChanged && page !== 1) {
      setPage(1);
    }

    void fetchSlice(1, 'replace');

    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterSignature, catalog, safeLimit]);

  const goToPage = useCallback(
    (nextPage: number) => {
      const clamped = Math.max(1, Math.min(totalPages, Math.floor(nextPage)));
      if (clamped === page && loadedPages.length === 1 && !error) return;
      void fetchSlice(clamped, 'replace');
    },
    [totalPages, page, loadedPages.length, error, fetchSlice]
  );

  const loadMore = useCallback(() => {
    if (!hasMore || isLoading || isLoadingMore) return;
    const nextPage = page + 1;
    if (nextPage > totalPages) return;
    void fetchSlice(nextPage, 'append');
  }, [hasMore, isLoading, isLoadingMore, page, totalPages, fetchSlice]);

  const refresh = useCallback(() => {
    invalidateCatalogCache();
    void fetchSlice(1, 'refresh');
  }, [fetchSlice]);

  return {
    items,
    total,
    page,
    loadedPages,
    limit: safeLimit,
    totalPages,
    hasMore,
    isLoading,
    isLoadingMore,
    isRefreshing,
    fromCache,
    error,
    goToPage,
    loadMore,
    refresh,
  };
}
