export function normalizePagination(
  page?: number,
  pageSize?: number,
  defaultSize = 8,
  maxSize = 100
): { page: number; pageSize: number; offset: number } {
  const safePage = Math.max(1, page ?? 1);
  const safePageSize = Math.min(maxSize, Math.max(1, pageSize ?? defaultSize));
  return {
    page: safePage,
    pageSize: safePageSize,
    offset: (safePage - 1) * safePageSize,
  };
}
