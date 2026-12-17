from pathlib import Path
import unittest


ROOT = Path(__file__).resolve().parents[1]


class MobileNavigationRegressionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.css = (ROOT / "styles.css").read_text(encoding="utf-8")

    def test_workspace_drawer_opens_from_the_hamburger_side(self):
        self.assertIn("inset:0 0 0 auto;width:min(300px,86vw);height:100dvh;", self.css)
        self.assertIn("border-radius:24px 0 0 24px;background:color-mix", self.css)
        self.assertIn("box-shadow:-24px 0 70px rgba(15,23,42,.18);transform:translateX(110%);", self.css)
        self.assertIn("position:absolute;right:16px;bottom:18px;", self.css)

    def test_client_messages_page_hides_the_active_tab_top_dot(self):
        self.assertIn(
            '.ff-bottom-nav .nav-item[href="client-chats.html"].active::after{\n  display:none!important',
            self.css,
        )

    def test_client_mobile_hero_has_aligned_search_and_two_action_tiles(self):
        self.assertIn("grid-template-columns:24px minmax(0,1fr) auto", self.css)
        self.assertIn("grid-template-columns:repeat(2,minmax(0,1fr))", self.css)
        self.assertIn(".client-hero:after{display:none}", self.css)

    def test_root_and_dist_stylesheets_remain_identical(self):
        self.assertEqual(
            (ROOT / "styles.css").read_bytes(),
            (ROOT / "dist" / "styles.css").read_bytes(),
        )


if __name__ == "__main__":
    unittest.main()
