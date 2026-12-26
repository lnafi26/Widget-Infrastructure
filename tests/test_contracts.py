import unittest
from pipelines.common.contracts import manifest,health
class ContractsTests(unittest.TestCase):
    def test_manifest(self):
        item=dict(path="iss.json",sha256="a"*64,bytes=1,last_success="2026-01-01T00:00:00Z",max_age_seconds=60)
        value=dict(schema_version=1,datasets={"iss":item})
        manifest(value)
        item["path"]="../iss.json"
        with self.assertRaises(ValueError): manifest(value)
    def test_health(self):
        value=dict(schema_version=1,datasets={"iss":{"execution":"failure","freshness":"fresh"}})
        health(value)
        value["datasets"]["iss"]["freshness"]="success"
        with self.assertRaises(ValueError): health(value)
