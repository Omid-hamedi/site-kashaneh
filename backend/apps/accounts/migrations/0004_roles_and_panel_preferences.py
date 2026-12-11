"""Add customizable AdminRole, AdminPanelPreference, and granular RBAC fields on AdminUser."""
from __future__ import annotations

import uuid

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0003_admin_permissions"),
    ]

    operations = [
        migrations.CreateModel(
            name="AdminRole",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4, editable=False, primary_key=True, serialize=False
                    ),
                ),
                ("slug", models.SlugField(max_length=64, unique=True)),
                ("name", models.CharField(max_length=120, unique=True)),
                ("description", models.TextField(blank=True)),
                ("is_system", models.BooleanField(default=False)),
                ("drawer_permissions", models.JSONField(blank=True, default=list)),
                ("crud_permissions", models.JSONField(blank=True, default=dict)),
                ("action_permissions", models.JSONField(blank=True, default=list)),
                ("subsection_permissions", models.JSONField(blank=True, default=dict)),
            ],
            options={
                "db_table": "kashaneh_admin_roles",
                "ordering": ["-is_system", "name"],
                "verbose_name": "نقش مدیریتی",
                "verbose_name_plural": "نقش های مدیریتی",
            },
        ),
        migrations.AddField(
            model_name="adminuser",
            name="custom_role",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name="admin_users",
                to="accounts.adminrole",
            ),
        ),
        migrations.AddField(
            model_name="adminuser",
            name="granular_permissions",
            field=models.JSONField(blank=True, default=dict),
        ),
        migrations.CreateModel(
            name="AdminPanelPreference",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4, editable=False, primary_key=True, serialize=False
                    ),
                ),
                ("pinned_sections", models.JSONField(blank=True, default=list)),
                ("layout_config", models.JSONField(blank=True, default=dict)),
                (
                    "admin_user",
                    models.OneToOneField(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="panel_preference",
                        to="accounts.adminuser",
                    ),
                ),
            ],
            options={
                "db_table": "kashaneh_admin_panel_preferences",
                "verbose_name": "چیدمان پنل مدیر",
                "verbose_name_plural": "چیدمان پنل مدیران",
            },
        ),
    ]
