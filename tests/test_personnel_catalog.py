import copy
import json
import unittest
from tools.personnel_catalog import FILE, validate

class PersonnelCatalogTest(unittest.TestCase):
    def setUp(self):
        self.data = json.loads(FILE.read_text())

    def test_seed(self):
        self.assertEqual(validate(self.data), 22)

    def test_dated_appearance_required(self):
        p=next(c for c in self.data["characters"] if c["id"]=="us-agent-mcu")
        self.assertEqual(p["appearance"],"The Falcon and the Winter Soldier (2021)")
        p["appearanceYear"]=None
        with self.assertRaises(AssertionError):validate(self.data)

    def test_appearance_source_required(self):
        p=self.data["characters"][0]
        p["appearanceYearSource"]="https://example.com"
        with self.assertRaises(AssertionError):validate(self.data)

    def test_appearance_projection_and_variant(self):
        p=next(c for c in self.data["characters"] if c["id"]=="black-noir-ii-tv")
        self.assertEqual(p["appearance"],"The Boys S4 (2024)")
        self.assertEqual(p["appearanceStatus"],"secondary-corroborated")
        p["appearance"]="The Boys (2019)"
        with self.assertRaises(AssertionError):validate(self.data)

    def test_coverage_report(self):
        from tools.personnel_catalog import coverage
        r=coverage(self.data)
        self.assertEqual(r["appearance"]["dated"],22)
        self.assertEqual(r["appearance"]["official_supported"],21)
        self.assertEqual(r["appearance"]["secondary_corroborated"],1)
        self.assertEqual(r["power"]["direct"],8)

    def test_secondary_is_separate(self):
        record=next(c for c in self.data["characters"] if c["power"].get("fallback"))
        self.assertIsNone(record["power"]["tier"])
        record["power"]["fallback"]["source"]="https://example.com"
        with self.assertRaises(AssertionError):
            validate(self.data)

    def test_direct_live_profile_provenance(self):
        p=next(c for c in self.data["characters"] if c["id"]=="superman-dcu")["power"]
        self.assertEqual(p["tier"],"7-C")
        self.assertEqual(p["verification"],"live-profile")
        self.assertIsNone(p["revision"])
        p.pop("retrieved")
        with self.assertRaises((AssertionError, KeyError)):
            validate(self.data)

    def test_form_specific_tier(self):
        p=next(c for c in self.data["characters"] if c["id"]=="sentry-mcu")["power"]
        self.assertIn("likely 4-B",p["tier"])
        self.assertEqual(p["forms"][-1],{"form":"Bob Reynolds","tier":"Unknown"})
        p.pop("form")
        with self.assertRaises(AssertionError):
            validate(self.data)

    def test_normalized_profile(self):
        k=next(c for c in self.data["characters"] if c["id"]=="kimiko-tv")
        self.assertEqual(k["franchise"],"The Boys (TV)")
        self.assertEqual(k["aliases"],["The Female"])
        self.assertEqual(k["affiliations"],["The Boys"])
        self.assertIn("limb regeneration",k["capabilityList"])
        k["capabilityList"].append("unsupported")
        with self.assertRaises(AssertionError):
            validate(self.data)

    def test_continuity_and_alias_provenance(self):
        c=next(c for c in self.data["characters"] if c["id"]=="guy-gardner-dcu")
        c["franchise"]="DC (Comics)"
        with self.assertRaises(AssertionError):
            validate(self.data)
        c["franchise"]="DC (DCU)"
        c["aliasSources"][0]["source"]="https://example.com"
        with self.assertRaises(AssertionError):
            validate(self.data)

    def test_duplicate(self):
        self.data["characters"].append(copy.deepcopy(self.data["characters"][0]))
        with self.assertRaises(AssertionError):
            validate(self.data)

    def test_unapproved_asset(self):
        self.data["characters"][0]["portrait"] = "../secret.png"
        with self.assertRaises((AssertionError, TypeError)):
            validate(self.data)

    def test_unknown_agency(self):
        self.data["characters"][0]["agency"] = "unknown"
        with self.assertRaises(AssertionError):
            validate(self.data)

    def test_unverified_tier_rejected(self):
        next(c for c in self.data["characters"] if c["power"]["status"] == "unverified")["power"]["tier"] = "5-C"
        with self.assertRaises(AssertionError):
            validate(self.data)

    def test_portrait_host_rejected(self):
        self.data["characters"][0]["portrait"]["url"] = "https://evil.example/portrait.png"
        with self.assertRaises(AssertionError):
            validate(self.data)

    def test_capability_provenance_required(self):
        self.data["characters"][0]["capabilitySource"] = "https://example.com"
        with self.assertRaises(AssertionError):
            validate(self.data)

    def test_lore_host_locked(self):
        self.data["characters"][0]["wiki"][0]["host"] = "marvel.fandom.com"
        with self.assertRaises(AssertionError):
            validate(self.data)

    def test_wiki_review_requires_revision(self):
        self.data["characters"][0]["lore"]["status"] = "verified"
        with self.assertRaises(AssertionError):
            validate(self.data)

    def test_exact_profile_review(self):
        from tools.personnel_catalog import review_response
        q=self.data["characters"][0]["wiki"][1]
        obj={"query":{"pages":[{"title":q["title"],"revisions":[{"revid":7,"slots":{"main":{"content":"'''Tier:''' 5-C"}}}]}]}}
        result=review_response(q,obj)
        self.assertEqual(result["status"],"review-required")
        self.assertEqual(result["tier_candidates"],[{"index":0,"tier":"5-C"}])
        obj["query"]["pages"][0]["title"]="Different continuity"
        self.assertEqual(review_response(q,obj)["status"],"identity-unverified")

    def test_tier_candidates_refuse_ambiguous(self):
        from pipelines.personnel import tier_candidates
        self.assertEqual(tier_candidates("'''Tier:''' 5-C | 4-B"),[])
        self.assertEqual(tier_candidates("'''Tier:''' 5-C, possibly higher"),[])
