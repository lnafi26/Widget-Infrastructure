import unittest
from tools.personnel_discover import mcu_candidates, tv_candidates, review_queue, dcu_candidates

class DiscoverTest(unittest.TestCase):
    def test_filter_variants_and_continuities(self):
        base={"id":1,"name":"Tony Stark","alias":"Iron Man","continuity":"MCU","multiverse_designation":"Earth-616","variant_of":None}
        results=mcu_candidates([base,dict(base,id=2,variant_of=1),dict(base,id=3,continuity="X-Men Universe"),dict(base,id=4,multiverse_designation="Unknown")])
        self.assertEqual([r["id"] for r in results],["mcuapi:1"])
        self.assertNotIn("description",results[0])
    def test_dedupe_and_match(self):
        p=dcu_candidates()[0]
        active={"characters":[{"id":"terrific-dcu","agency":"argus","name":"Mister Terrific"}]}
        out=review_queue([p,p],active)
        self.assertEqual(len(out),1)
        self.assertEqual(out[0]["status"],"possible-existing")
        with self.assertRaises(ValueError):
            review_queue([p,dict(p,name="Different")],active)
    def test_show_identity(self):
        show={"id":62998,"name":"Gen V","type":"Scripted","premiered":"2023-09-29","webChannel":{"name":"Prime Video"},"_embedded":{"cast":[{"character":{"id":2,"name":"Marie Moreau"},"person":{"name":"Actor"}}]}}
        out=tv_candidates(show,62998)
        self.assertEqual(out[0]["agency"],"fbsa")
        self.assertNotIn("person",out[0])
        with self.assertRaises(ValueError):
            tv_candidates(show,37196)

if __name__=="__main__":
    unittest.main()
