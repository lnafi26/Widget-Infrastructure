import re
import unittest
class WikiMarkupTests(unittest.TestCase):
    def test_linked_bold_tier(self):
        line="'''[[Tiering System|Tier]]:''' At least {{Low 4-C}}, likely {{4-B}}, possibly '''higher'''"
        plain=re.sub(r"\[\[([^\]|]+)\|([^\]]+)\]\]",r"\2",line)
        plain=re.sub(r"\x27{2,}","",plain.replace("[[","").replace("]]",""))
        match=re.match(r"(?i)^\s*[*| ]*Tier\s*[:=]\s*(.+)",plain)
        self.assertEqual(match.group(1),"At least {{Low 4-C}}, likely {{4-B}}, possibly higher")
