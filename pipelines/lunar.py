"""UTC frame numbering for reviewed NASA SVS annual series."""
from datetime import datetime, timezone

# 2026 legacy URLs passed the prior live gate; 2027 uses the exact asset
# layout observed in NASA's new Dial-A-Moon viewer at both year boundaries.
# Do not extrapolate series IDs or silently reuse a previous year's frames.
SERIES = {2026:"a005500/a005587", 2027:"a005600/a005691"}
MIGRATED_YEARS = frozenset({2027})
LEGACY_BASE = "https://svs.gsfc.nasa.gov/vis/a000000/"
ASSET_BASE = "https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/"


def frame_number(when):
    if when.tzinfo is None:
        raise ValueError("timezone required")
    when = when.astimezone(timezone.utc)
    start = datetime(when.year,1,1,tzinfo=timezone.utc)
    return int((when-start).total_seconds()//3600)+1


def frame_url(when):
    if when.tzinfo is None:
        raise ValueError("timezone required")
    year = when.astimezone(timezone.utc).year
    if year not in SERIES:
        raise ValueError("unregistered lunar year")
    filename = "moon."+str(frame_number(when)).zfill(4)+".jpg"
    if year in MIGRATED_YEARS:
        return ASSET_BASE+SERIES[year]+"/frames/730x730_1x1_30p.jpg/_jcr_content/items/"+filename
    return LEGACY_BASE+SERIES[year]+"/frames/730x730_1x1_30p/"+filename


def jpeg_dimensions(body):
    """Parse the SOF header, not a full pixel decode."""
    if not body.startswith(b"\xff\xd8") or not body.endswith(b"\xff\xd9"):
        raise ValueError("invalid JPEG markers")
    i = 2
    while i+4 <= len(body):
        if body[i] != 255:
            raise ValueError("invalid JPEG segment")
        while i < len(body) and body[i] == 255:
            i += 1
        if i >= len(body):
            break
        marker = body[i]
        i += 1
        if marker in (0xDA, 0xD9):
            break
        length = int.from_bytes(body[i:i+2],"big")
        if length < 2 or i+length > len(body):
            raise ValueError("truncated JPEG segment")
        if marker in (0xC0,0xC1,0xC2,0xC3,0xC5,0xC6,0xC7,0xC9,0xCA,0xCB,0xCD,0xCE,0xCF):
            if length < 8:
                raise ValueError("invalid JPEG frame")
            return (int.from_bytes(body[i+5:i+7],"big"),int.from_bytes(body[i+3:i+5],"big"))
        i += length
    raise ValueError("missing JPEG frame")
