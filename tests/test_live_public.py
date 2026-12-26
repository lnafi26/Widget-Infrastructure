import base64,json,tempfile,unittest
from pathlib import Path
from types import SimpleNamespace
from datetime import datetime,timezone
from pipelines.live_public import publish,H,ISS,STATIONS
from pipelines.common.fetch import FetchError
NOW=int(datetime(2026,12,25,12,tzinfo=timezone.utc).timestamp()*1000)
def check(s):
    s=s.ljust(68)[:68];return s+str(sum(int(c) if c.isdigit() else int(c=="-") for c in s)%10)
def tle(epoch):
    return (check("1 25544U 98067A   "+epoch+"  .00000000  00000-0  00000-0 0  999")+"\n"+check("2 25544  51.0000  10.0000 0001000  10.0000  10.0000 15.0000000000000")).encode()
JPEG=b"\xff\xd8\xff\xc0\x00\x08\x08\x02\xda\x02\xda\x00\xff\xd9"
class Client:
    def __init__(self,fail=False,epoch="26359.45000000"):self.calls=[];self.fail=fail;self.epoch=epoch
    def get(self,url,limit):
        self.calls.append(url)
        if self.fail:raise FetchError("upstream","test")
        if url==ISS:body=tle(self.epoch)
        elif url==STATIONS:body=json.dumps({"stations":[{"id":"123","name":"Station","lat":40,"lng":-74}]}).encode()
        else:body=JPEG
        return SimpleNamespace(body=body)
class PublicTests(unittest.TestCase):
    def test_hourly_and_independent_failure(self):
        with tempfile.TemporaryDirectory() as d:
            c=Client();publish(d,c,NOW);p=Path(d)/"public.json";a=json.loads(p.read_text());self.assertEqual(len(c.calls),3)
            self.assertEqual(base64.b64decode(a["datasets"]["lunar"]["value"]["jpeg"]),JPEG)
            c=Client();publish(d,c,NOW+H);b=json.loads(p.read_text());self.assertEqual(len(c.calls),1)
            c=Client(True);publish(d,c,NOW+2*H);q=json.loads(p.read_text());self.assertEqual(q["datasets"],b["datasets"])
            self.assertEqual(q["health"]["iss"]["execution"],"upstream")
            c=Client();publish(d,c,NOW+3*H);self.assertNotIn(ISS,c.calls)
    def test_regressing_iss(self):
        with tempfile.TemporaryDirectory() as d:
            publish(d,Client(),NOW);p=Path(d)/"public.json";a=json.loads(p.read_text())
            publish(d,Client(epoch="26359.40000000"),NOW+2*H);b=json.loads(p.read_text())
            self.assertEqual(b["datasets"]["iss"],a["datasets"]["iss"])
