from pathlib import Path
import unittest


ROOT = Path(__file__).resolve().parents[1]


class MobileWorkspaceHeaderTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.css = (ROOT / "styles.css").read_text(encoding="utf-8")
        cls.dist_css = (ROOT / "dist" / "styles.css").read_text(encoding="utf-8")

    def test_source_and_production_fallback_styles_are_identical(self):
        self.assertEqual(self.css, self.dist_css)

    def test_mobile_header_restores_page_title_and_hides_duplicate_chip(self):
        self.assertIn("Unified mobile workspace header", self.css)
        self.assertIn("body.ff-workspace-mode .topbar .ff-page-heading", self.css)
        self.assertIn("display: flex !important;", self.css)
        self.assertIn("body.ff-workspace-mode .ff-page-title-chip", self.css)
        self.assertIn("display: none !important;", self.css)

    def test_mobile_controls_use_compact_dimensions(self):
        self.assertIn("width: 36px !important;", self.css)
        self.assertIn("height: 36px !important;", self.css)
        self.assertIn("min-width: 30px;", self.css)

    def test_narrow_screens_get_a_wrapped_header_without_overflow(self):
        self.assertIn("@media (max-width: 340px)", self.css)
        self.assertIn("grid-template-columns: minmax(0, 1fr);", self.css)

    def test_freelancer_home_hero_is_compact_on_mobile(self):
        self.assertIn("body.ff-workspace-mode .ff-home-hero", self.css)
        self.assertIn("min-height: 180px;", self.css)


if __name__ == "__main__":
    unittest.main()
