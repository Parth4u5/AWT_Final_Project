import type { ListQuery, PaginationMeta, SortOrder } from "@jsflow/shared";

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function buildPaginationMeta(
  page: number,
  limit: number,
  total: number,
): PaginationMeta {
  return {
    page,
    limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
  };
}

export function resolveSort(
  sort: SortOrder,
  popularField = "stats.views",
): Record<string, 1 | -1> {
  switch (sort) {
    case "oldest":
      return { createdAt: 1 };
    case "title":
      return { title: 1, createdAt: -1 };
    case "popular":
      return { [popularField]: -1, createdAt: -1 };
    case "newest":
    default:
      return { createdAt: -1 };
  }
}

export function buildFilterQuery(
  query: ListQuery,
  searchFields: readonly string[],
): Record<string, unknown> {
  const filter: Record<string, unknown> = {};

  if (query.category) {
    filter.category = query.category;
  }
  if (query.difficulty) {
    filter.difficulty = query.difficulty;
  }
  if (query.q && query.q.trim() !== "") {
    const regex = new RegExp(escapeRegex(query.q.trim()), "i");
    filter.$or = searchFields.map((field) => ({ [field]: regex }));
  }

  return filter;
}
