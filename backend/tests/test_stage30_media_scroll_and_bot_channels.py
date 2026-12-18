"""Stage 30 verification tests for admin media/scroll fixes and multi-bot channel connections."""
from __future__ import annotations

import pathlib
import py_compile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]


def read_text(rel: str) -> str:
    return (ROOT / rel).read_text(encoding="utf-8")


class Stage30MediaScrollAndBotChannelTests(unittest.TestCase):
    def test_zero_zwnj_in_touched_files(self) -> None:
        files = [
            "src/components/ui/Dialog.tsx",
            "src/components/admin/AdminMediaPreviewGrid.tsx",
            "src/pages/admin/AdminPropertyDetailPage.tsx",
            "src/pages/admin/AdminPropertyFormPage.tsx",
            "src/pages/admin/AdminMediaPage.tsx",
            "src/pages/admin/AdminMessagesPage.tsx",
            "src/pages/admin/AdminAdTemplatesPage.tsx",
            "src/pages/admin/AdminCommunicationsPage.tsx",
            "src/types/kashaneh.ts",
            "src/services/seedData.ts",
            "src/services/kashanehApi.ts",
            "server-bots.ts",
            "server.ts",
            "backend/apps/bots/models.py",
            "backend/apps/bots/migrations/0008_bot_add_to_channel.py",
            "backend/apps/bots/adapters.py",
            "backend/apps/bots/telethon_service.py",
            "backend/apps/bots/serializers.py",
            "backend/apps/bots/services.py",
            "backend/apps/bots/command_handler.py",
            "backend/apps/bots/runner.py",
            "backend/apps/bots/telethon_runner.py",
            "backend/apps/bots/views.py",
            "backend/apps/bots/urls.py",
        ]
        for rel in files:
            content = read_text(rel)
            self.assertNotIn("\u200c", content, f"Found forbidden ZWNJ in {rel}")

    def test_python_files_compile_cleanly(self) -> None:
        py_files = [
            "backend/apps/bots/models.py",
            "backend/apps/bots/migrations/0008_bot_add_to_channel.py",
            "backend/apps/bots/adapters.py",
            "backend/apps/bots/telethon_service.py",
            "backend/apps/bots/serializers.py",
            "backend/apps/bots/services.py",
            "backend/apps/bots/command_handler.py",
            "backend/apps/bots/runner.py",
            "backend/apps/bots/telethon_runner.py",
            "backend/apps/bots/views.py",
            "backend/apps/bots/urls.py",
        ]
        for rel in py_files:
            py_compile.compile(str(ROOT / rel), doraise=True)

    def test_dialog_and_admin_media_scroll_layouts(self) -> None:
        dialog = read_text("src/components/ui/Dialog.tsx")
        self.assertIn("100dvh", dialog)
        self.assertIn("overflow-y-auto", dialog)
        self.assertIn("footer", dialog)

        grid = read_text("src/components/admin/AdminMediaPreviewGrid.tsx")
        self.assertIn("overflow-y-auto", grid)
        self.assertIn("max-h-[", grid)

        detail = read_text("src/pages/admin/AdminPropertyDetailPage.tsx")
        self.assertIn("AdminMediaPreviewGrid", detail)
        self.assertIn("uploadMediaFile", detail)
        self.assertIn("video/mp4", detail)

        for rel in [
            "src/pages/admin/AdminPropertyFormPage.tsx",
            "src/pages/admin/AdminMediaPage.tsx",
            "src/pages/admin/AdminAdTemplatesPage.tsx",
        ]:
            txt = read_text(rel)
            self.assertIn("overflow-y-auto", txt, f"Expected scrollable bounded area in {rel}")
        self.assertIn("<Dialog", read_text("src/pages/admin/AdminMessagesPage.tsx"))

    def test_django_bots_add_to_channel_and_security(self) -> None:
        models_txt = read_text("backend/apps/bots/models.py")
        self.assertIn("add_to_channel_enabled", models_txt)
        self.assertIn("connected_channels", models_txt)

        cmd_txt = read_text("backend/apps/bots/command_handler.py")
        self.assertIn("BOT_ADD_CHANNEL_ROW", cmd_txt)
        self.assertIn("menu:/add_channel", cmd_txt)
        self.assertIn("awaiting_channel_connect", cmd_txt)
        self.assertIn("add_to_channel_enabled", cmd_txt)

        adapters_txt = read_text("backend/apps/bots/adapters.py")
        self.assertIn("my_chat_member", adapters_txt)
        self.assertIn("verify_channel_access", adapters_txt)

        services_txt = read_text("backend/apps/bots/services.py")
        self.assertIn("build_add_to_channel_guide", services_txt)
        self.assertIn("verify_and_save_bot_channel", services_txt)
        self.assertIn("select_bot_primary_destination", services_txt)
        self.assertIn("handle_telegram_my_chat_member", services_txt)

        views_txt = read_text("backend/apps/bots/views.py")
        self.assertIn("AdminBotChannelVerifyView", views_txt)
        self.assertIn("AdminBotChannelDestinationView", views_txt)
        self.assertIn("AdminBotChannelDeleteView", views_txt)
        self.assertIn('HasAdminPermission.for_keys("bots")', views_txt)

        urls_txt = read_text("backend/apps/bots/urls.py")
        self.assertIn("channels/verify/", urls_txt)
        self.assertIn("channels/select-destination/", urls_txt)

    def test_express_bots_add_to_channel_and_security(self) -> None:
        bots_txt = read_text("server-bots.ts")
        self.assertIn("addToChannelEnabled", bots_txt)
        self.assertIn("connectedChannels", bots_txt)
        self.assertIn("BOT_ADD_CHANNEL_ROW", bots_txt)
        self.assertIn("buildExpressAddToChannelGuide", bots_txt)
        self.assertIn("verifyAndRecordExpressBotChannel", bots_txt)
        self.assertIn("handleExpressTelegramMyChatMember", bots_txt)
        self.assertIn("my_chat_member", bots_txt)
        self.assertIn("awaiting_channel_connect", bots_txt)

        server_txt = read_text("server.ts")
        self.assertIn("/api/v1/admin/bots/:platform/channels/verify/", server_txt)
        self.assertIn("/api/v1/admin/bots/:platform/channels/select-destination/", server_txt)
        self.assertIn("/api/v1/admin/bots/:platform/channels/:channelId/", server_txt)
        self.assertIn("authorizeExpressAdmin(req, res, 'bots')", server_txt)

    def test_admin_ui_and_no_public_bot_channel_links(self) -> None:
        admin_comm = read_text("src/pages/admin/AdminCommunicationsPage.tsx")
        self.assertIn("افزودن به کانال", admin_comm)
        self.assertIn("verifyBotChannelConnection", admin_comm)
        self.assertIn("selectBotChannelDestination", admin_comm)
        self.assertIn("disconnectBotChannel", admin_comm)
        self.assertIn("addToChannelEnabled", admin_comm)

        public_dirs = [ROOT / "src/pages/public", ROOT / "src/components/layout"]
        for d in public_dirs:
            for p in d.rglob("*.tsx"):
                txt = p.read_text(encoding="utf-8")
                self.assertNotIn("startchannel", txt, f"Public component must not expose startchannel: {p}")
                self.assertNotIn("افزودن ربات به کانال", txt, f"Public component must not expose bot channel button: {p}")


if __name__ == "__main__":
    unittest.main(verbosity=2)
