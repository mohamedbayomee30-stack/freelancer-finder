from pathlib import Path
import unittest


ROOT = Path(__file__).resolve().parents[1]


class FreelancerHomeMotionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.css = (ROOT / "styles.css").read_text(encoding="utf-8")
        cls.html = (ROOT / "freelancer-profile.html").read_text(encoding="utf-8")

    def test_home_profile_avatar_gets_a_blue_pulsing_ring(self):
        self.assertIn(".ff-home-avatar-wrap::before", self.css)
        self.assertIn("@keyframes ff-home-avatar-ring", self.css)
        self.assertIn("@keyframes ff-home-avatar-aura", self.css)
        self.assertIn(".ff-home-avatar-status{", self.css)
        self.assertIn("ff-home-avatar-wrap", self.html)
        self.assertIn("ff-home-avatar-status", self.html)

    def test_home_globe_orbits_rotate_and_globe_floats(self):
        self.assertIn(".ff-home-orbit-one{", self.css)
        self.assertIn(".ff-home-orbit-two{", self.css)
        self.assertIn("@keyframes ff-home-orbit-spin-one", self.css)
        self.assertIn("@keyframes ff-home-orbit-spin-two", self.css)
        self.assertIn("@keyframes ff-home-globe-float", self.css)
        self.assertIn("ff-home-hero-art", self.html)

    def test_home_motion_respects_reduced_motion_preference(self):
        self.assertIn("@media(prefers-reduced-motion:reduce){", self.css)
        self.assertIn(".ff-home-avatar-wrap::after", self.css)


if __name__ == "__main__":
    unittest.main()
