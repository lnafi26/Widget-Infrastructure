import tempfile
import unittest
from pathlib import Path
from datetime import datetime,timezone
from pipelines.common.validate import encode,digest,verify
from pipelines.common.publish import stage
from pipelines.common.health import freshness

class CommonTests(unittest.TestCase):
    def test_integrity(self):
        body=encode({"b":2,"a":1})
        self.assertEqual(verify(body,digest(body)),{"a":1,"b":2})
        with self.assertRaises(ValueError): verify(body,"bad")
        with self.assertRaises(ValueError): encode(float("nan"))
    def test_last_good(self):
        with tempfile.TemporaryDirectory() as root:
            stage(root,"test.json",{"ok":True},lambda x:None)
            old=(Path(root)/"test.json").read_bytes()
            def reject(x): raise ValueError("invalid")
            with self.assertRaises(ValueError): stage(root,"test.json",{},reject)
            self.assertEqual((Path(root)/"test.json").read_bytes(),old)
            with self.assertRaises(ValueError): stage(root,"../bad.json",{},lambda x:None)
    def test_freshness(self):
        now=datetime(2026,1,1,tzinfo=timezone.utc)
        self.assertEqual(freshness(None,60,now),"missing")
        self.assertEqual(freshness("2026-01-01T00:00:00Z",60,now),"fresh")
        self.assertEqual(freshness("2025-12-31T23:00:00Z",60,now),"stale")
        self.assertEqual(freshness("2026-01-02T00:00:00Z",60,now),"invalid")
