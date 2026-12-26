import copy
import json
import unittest
from tools.personnel_catalog import FILE, validate

class PersonnelCatalogTest(unittest.TestCase):
    def setUp(self):
        self.data = json.loads(FILE.read_text())

    def test_seed(self):
        self.assertEqual(validate(self.data), 4)

    def test_duplicate(self):
        self.data["characters"].append(copy.deepcopy(self.data["characters"][0]))
        with self.assertRaises(AssertionError):
            validate(self.data)

    def test_unapproved_asset(self):
        self.data["characters"][0]["portrait"] = "../secret.png"
        with self.assertRaises(AssertionError):
            validate(self.data)

    def test_unknown_agency(self):
        self.data["characters"][0]["agency"] = "unknown"
        with self.assertRaises(AssertionError):
            validate(self.data)
