"""Views for authenticated favorites (zero guest storage) and property comparison."""
from __future__ import annotations

from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.authentication import CustomerJWTAuthentication
from apps.accounts.permissions import IsCustomerAuthenticated
from apps.properties.serializers import PropertyPublicSerializer

from .models import CompareList
from .serializers import CompareRequestSerializer, FavoriteToggleSerializer
from .services import (
    add_user_favorite,
    compare_active_properties,
    get_user_favorite_properties,
    remove_user_favorite,
    save_user_compare_list,
    toggle_user_favorite,
)


class FavoriteListView(APIView):
    """Authenticated customer favorites list only; guests cannot create or view favorites."""

    authentication_classes = [CustomerJWTAuthentication]
    permission_classes = [IsCustomerAuthenticated]

    def get(self, request):
        props = get_user_favorite_properties(request.user.account)
        serialized = PropertyPublicSerializer(props, many=True).data
        return Response({"count": len(serialized), "results": serialized})


class FavoriteItemView(APIView):
    authentication_classes = [CustomerJWTAuthentication]
    permission_classes = [IsCustomerAuthenticated]

    def post(self, request, property_id):
        created, total = add_user_favorite(user=request.user.account, property_id=property_id)
        return Response(
            {
                "property_id": str(property_id),
                "is_favorited": True,
                "created": created,
                "favorites_count": total,
            },
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )

    def delete(self, request, property_id):
        total = remove_user_favorite(user=request.user.account, property_id=property_id)
        return Response(
            {
                "property_id": str(property_id),
                "is_favorited": False,
                "favorites_count": total,
            }
        )


class FavoriteToggleView(APIView):
    authentication_classes = [CustomerJWTAuthentication]
    permission_classes = [IsCustomerAuthenticated]

    def post(self, request):
        serializer = FavoriteToggleSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        is_fav, total = toggle_user_favorite(
            user=request.user.account, property_id=serializer.validated_data["property_id"]
        )
        return Response(
            {
                "property_id": str(serializer.validated_data["property_id"]),
                "is_favorited": is_fav,
                "favorites_count": total,
            }
        )


class PublicCompareView(APIView):
    """Stateless comparison endpoint (max 4 active properties, no guest favorites stored)."""

    permission_classes = [AllowAny]

    def get(self, request):
        raw_ids = [item.strip() for item in (request.query_params.get("ids") or "").split(",") if item.strip()]
        return Response(compare_active_properties(raw_ids))

    def post(self, request):
        serializer = CompareRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(compare_active_properties(serializer.validated_data["property_ids"]))


class CustomerSavedCompareView(APIView):
    authentication_classes = [CustomerJWTAuthentication]
    permission_classes = [IsCustomerAuthenticated]

    def get(self, request):
        clist = CompareList.objects.filter(user=request.user.account).first()
        if not clist:
            return Response({"count": 0, "properties": [], "comparison_rows": []})
        ids = list(clist.properties.values_list("id", flat=True))
        if not ids:
            return Response({"count": 0, "properties": [], "comparison_rows": []})
        return Response(compare_active_properties(ids))

    def put(self, request):
        serializer = CompareRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(
            save_user_compare_list(
                user=request.user.account, raw_ids=serializer.validated_data["property_ids"]
            )
        )

    def delete(self, request):
        CompareList.objects.filter(user=request.user.account).delete()
        return Response({"count": 0, "properties": [], "comparison_rows": []})
