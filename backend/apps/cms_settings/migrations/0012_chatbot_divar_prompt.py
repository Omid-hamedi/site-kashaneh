from __future__ import annotations

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("cms_settings", "0011_site_content_and_chatbot_ad_prompt"),
    ]

    operations = [
        migrations.AddField(
            model_name="chatbotsettings",
            name="divar_prompt_master",
            field=models.TextField(
                default=(
                    "متن آگهی ملک را با رعایت استانداردهای انتشار آگهی در پلتفرم دیوار بازنویسی کن: "
                    "عنوان کوتاه، شفاف و دقیق (شامل نوع ملک، متراژ و محله)، متن بدنه خلاصه و ساختارمند بدون لینک کانال یا ربات، "
                    "و حفظ دقیق تمام اعداد، قیمت، متراژ، طبقه، کد ملک و شرایط معامله بدون تغییر یا حذف."
                )
            ),
        ),
    ]
