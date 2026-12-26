import json
import unittest
from tools.diagnose_sources import semantic

class WikiMarkupTests(unittest.TestCase):
    def test_linked_bold_tier(self):
        # Fictional example, not a source page or actual character rating.
        raw = "'''[[Rating System|Tier]]:''' {{Example-A}} | {{Example-B}}"
        raw += "\n" + "Synthetic test padding. " * 12
        page = {"title":"Example character","revisions":[{"revid":1,"slots":{"main":{"*":raw}}}]}
        body = json.dumps({"query":{"pages":{"1":page}}}).encode()
        result = semantic({"name":"vsbattles test","kind":"wiki"},body)
        self.assertTrue(result["fields"]["Tier"])
        self.assertNotIn("tier_candidate",result["fields"])
        self.assertNotIn("tier_markup_sample",result["fields"])
        self.assertNotIn("Example-A",json.dumps(result))
