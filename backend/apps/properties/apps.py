from django.apps import AppConfig


class PropertiesConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.properties"
    verbose_name = "املاک و فیلدهای پویا"

    def ready(self) -> None:
        from . import signals  # noqa: F401
