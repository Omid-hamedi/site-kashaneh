"""Consistent pagination response matching frontend PaginatedResponse contract."""
from __future__ import annotations

import math
from typing import Any

from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response


from .search_filters import compute_pagination_meta

__all__ = ["KashanehPagination", "compute_pagination_meta"]


class KashanehPagination(PageNumberPagination):
    page_query_param = "page"
    page_size_query_param = "page_size"
    page_size = 9
    max_page_size = 60

    def get_paginated_response(self, data: list[Any]) -> Response:
        page_size = self.get_page_size(self.request) or self.page_size
        total_count = self.page.paginator.count
        total_pages = max(1, math.ceil(total_count / page_size)) if total_count > 0 else 1
        return Response(
            {
                "results": data,
                "count": total_count,
                "page": self.page.number,
                "pageSize": page_size,
                "totalPages": total_pages,
            }
        )
