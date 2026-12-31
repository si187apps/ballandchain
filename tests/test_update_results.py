"""Pure-logic tests for scripts/update_results.py. Run: python3 -m unittest discover -s tests -p 'test_*.py'"""
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import update_results as u  # noqa: E402

CHE = {"Chelsea", "CHE"}
AVL = {"Aston Villa", "AVL"}


class GradeLeg(unittest.TestCase):
    def test_btts(self):
        self.assertIs(u.grade_leg("Both teams to score", 1, 1), True)
        self.assertIs(u.grade_leg("Both teams to score", 0, 2), False)
        self.assertIs(u.grade_leg("Both teams to score", 0, 0), False)

    def test_over_under(self):
        self.assertIs(u.grade_leg("Over 2.5 goals", 2, 1), True)
        self.assertIs(u.grade_leg("Over 2.5 goals", 1, 1), False)
        self.assertIs(u.grade_leg("Under 2.5 goals", 1, 1), True)
        self.assertIs(u.grade_leg("Under 3.5 goals", 2, 2), False)
        self.assertIs(u.grade_leg("Over 0.5 goals", 0, 0), False)

    def test_draw_and_sides(self):
        self.assertIs(u.grade_leg("Draw", 2, 2), True)
        self.assertIs(u.grade_leg("Draw", 0, 2), False)
        self.assertIs(u.grade_leg("Home win", 1, 0), True)
        self.assertIs(u.grade_leg("Away win", 1, 0), False)
        self.assertIs(u.grade_leg("Away win", 0, 2), True)

    def test_double_chance_and_win_with_btts(self):
        self.assertIs(u.grade_leg("Home win or draw", 1, 1), True)
        self.assertIs(u.grade_leg("Home win or draw", 0, 1), False)
        self.assertIs(u.grade_leg("Away win and both teams to score", 1, 2), True)
        self.assertIs(u.grade_leg("Away win and both teams to score", 0, 2), False)
        self.assertIs(u.grade_leg("Away win and both teams to score", 2, 2), False)

    def test_win_by_two_or_more(self):
        for side, hg, ag, want in (("Home", 2, 0, True), ("Home", 3, 1, True), ("Home", 1, 0, False), ("Home", 1, 1, False), ("Home", 0, 2, False),
                                   ("Away", 0, 2, True), ("Away", 0, 1, False), ("Away", 2, 2, False)):
            self.assertIs(u.grade_leg(f"{side} win by 2 or more", hg, ag), want, (side, hg, ag))

    def test_team_to_win(self):
        self.assertIs(u.grade_leg("Aston Villa to win", 0, 2, CHE, AVL), True)
        self.assertIs(u.grade_leg("Chelsea to win", 0, 2, CHE, AVL), False)
        self.assertIs(u.grade_leg("chelsea to win", 3, 2, CHE, AVL), True)
        self.assertIsNone(u.grade_leg("Arsenal to win", 1, 0, CHE, AVL), "unknown team stays ungraded")

    def test_props_are_never_graded(self):
        for label in ["Morgan Rogers (Chelsea) 1+ shot on target",
                      "Nicolas Jackson (Villa) to score in the first half",
                      "Nicolas Jackson (Villa) 1+ shot on target in the first half",
                      "Over 2.5 goals in the first half", "Over 2 goals", "Both teams to score and draw"]:
            self.assertIsNone(u.grade_leg(label, 0, 2, CHE, AVL), label)


REC = """{
 "pulled": "old",
 "weeks": [
  {
   "gw": 15,
   "calls": [
    {
     "id": "che-avl",
     "h": "CHE",
     "a": "AVL",
     "ko": "2026-12-12T20:00:00Z",
     "ft": null,
     "said": "x"
    }
   ]
  },
  {
   "gw": 16,
   "calls": [
    {
     "id": "che-avl",
     "h": "CHE",
     "a": "AVL",
     "ko": "2026-12-21T20:00:00Z",
     "ft": null,
     "said": "x"
    }
   ]
  }
 ]
}
"""


class TextEdits(unittest.TestCase):
    def test_ft_only_touches_the_right_week_and_keeps_format(self):
        new, ok = u.set_call_ft(REC, 16, "CHE", "AVL", "2026-12-21T20:00:00Z", 0, 2)
        self.assertTrue(ok)
        self.assertEqual(new.count('"ft": null'), 1)
        self.assertEqual(new.replace('"ft": [0, 2]', '"ft": null'), REC)
        self.assertEqual(json.loads(new)["weeks"][1]["calls"][0]["ft"], [0, 2])
        self.assertIsNone(json.loads(new)["weeks"][0]["calls"][0]["ft"])

    def test_ft_no_match(self):
        self.assertEqual(u.set_call_ft(REC, 16, "ARS", "MUN", "x", 1, 0), (REC, False))

    BETS = """{"bets": [
 {
  "id": "b1",
  "legs": [
   {
    "label": "Both teams to score",
    "result": null
   },
   {
    "label": "Both teams to score",
    "result": true
   },
   {
    "label": "Rogers 1+ shot on target",
    "result": null
   }
  ],
  "status": "pending"
 },
 {
  "id": "b2",
  "legs": [
   {
    "label": "Both teams to score",
    "result": null
   }
  ]
 }
]}
"""

    def test_bet_legs_only_null_ones_in_the_named_bet(self):
        new, done = u.set_bet_legs(self.BETS, "b1", {"Both teams to score": False})
        self.assertEqual(done, ["Both teams to score"])
        d = json.loads(new)["bets"]
        self.assertEqual([l["result"] for l in d[0]["legs"]], [False, True, None])
        self.assertEqual(d[0]["status"], "pending", "status is never touched")
        self.assertIsNone(d[1]["legs"][0]["result"], "other bets untouched")

    def test_double_chance_under(self):
        l = "Home win or draw and under 3.5 goals"
        self.assertEqual([u.grade_leg(l, *s) for s in [(1, 0), (1, 1), (2, 1), (3, 1), (2, 2), (0, 1)]],
                         [True, True, True, False, False, False])

    def test_pulled(self):
        self.assertIn('"pulled": "2026-01-01T00:00:00Z"', u.set_pulled(REC, "2026-01-01T00:00:00Z"))

    def test_final_flag(self):
        self.assertTrue(u.is_final({"finished": True}))
        self.assertTrue(u.is_final({"finished": False, "finished_provisional": True}))
        self.assertFalse(u.is_final({"finished": False, "finished_provisional": False}))


if __name__ == "__main__":
    unittest.main()
