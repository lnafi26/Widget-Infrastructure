"""Conservative wiki structural parser; no source prose is emitted by diagnostics."""
import re


ROSTER = {
    "Sentry": ("Robert Reynolds (Earth-199999)", "The Sentry (Marvel Cinematic Universe)"),
    "Captain America (Sam Wilson)": ("Samuel Wilson (Earth-199999)", "Falcon (Marvel Cinematic Universe)"),
    "Mister Fantastic": ("Reed Richards (Earth-828)", "Mister Fantastic (Marvel Cinematic Universe)"),
    "Iron Man": ("Anthony Stark (Earth-199999)", "Iron Man (Marvel Cinematic Universe)"),
    "Cyclops": ("Scott Summers (Earth-10005)", "Cyclops (FOX)"),
    "Daredevil": ("Matthew Murdock (Earth-199999)", "Daredevil (Marvel Cinematic Universe)"),
    "Nick Fury": ("Nicholas Fury (Earth-199999)", "Nick Fury (Marvel Cinematic Universe)"),
    "Daisy Johnson": ("Daisy Johnson (Earth-199999)", "Quake (Marvel Cinematic Universe)"),
}


def field_values(raw, label):
    # Preserve value markup; strip bold only from the label/boundary.
    name = re.escape(label)
    linked = r"\[\[(?:[^\]|]+\|)?" + name + r"\]\]"
    pattern = r"(?im)^[ \t]*[*| ]*'{0,3}(?:" + linked + "|" + name + r")'{0,3}[ \t]*[:=]'{0,3}[ \t]*([^\r\n]+)"
    return [m.group(1).strip() for m in re.finditer(pattern, raw)]


def split_groups(value):
    """Split top-level pipes only; refuse malformed or ambiguous nesting."""
    stack, parts, start, i = [], [], 0, 0
    while i < len(value):
        pair = value[i:i+2]
        if pair in ("{{","[["):
            stack.append(pair)
            i += 2
            continue
        if pair in ("}}","]]"):
            if not stack or stack.pop() != {"}}":"{{","]]":"[["}[pair]:
                return None
            i += 2
            continue
        if value[i] == "|" and not stack:
            parts.append(value[start:i].strip())
            start = i+1
        i += 1
    parts.append(value[start:].strip())
    return parts if not stack and all(parts) else None


def tier_groups(raw):
    tiers, keys = field_values(raw,"Tier"), field_values(raw,"Key")
    if len(tiers)!=1:
        return {"state":"missing" if not tiers else "ambiguous", "tier_groups":0, "key_groups":0, "pairs":[]}
    # HTML/ref/table pipes cannot be reliably parsed by this narrow parser.
    if re.search(r"<|<!--|\{\|", tiers[0]) or any(re.search(r"<|\{\|", k) for k in keys):
        return {"state":"ambiguous","tier_groups":0,"key_groups":0,"pairs":[]}
    groups = split_groups(tiers[0])
    keygroups = split_groups(keys[0]) if len(keys)==1 else None
    result = {"state":"ambiguous","tier_groups":len(groups or []),"key_groups":len(keygroups or []),"pairs":[]}
    if groups and keygroups and len(groups)==len(keygroups):
        result.update(state="candidate_aligned",pairs=list(zip(keygroups,groups)))
    elif groups and len(groups)==1 and not keys:
        result.update(state="single_unkeyed",pairs=[(None,groups[0])])
    return result


def structural_summary(raw):
    result = tier_groups(raw)
    return {k:v for k,v in result.items() if k!="pairs"}


def identity_matches(actual, expected):
    return actual.replace("_"," ").strip() == expected.replace("_"," ").strip()

def tier_candidates(raw):
    """Return only plain tier codes in independently reviewable groups; reject prose.

    Form names are not emitted because they can include arbitrary page markup.
    Index identifies the corresponding group for manual form selection.
    """
    result = tier_groups(raw)
    if result["state"] not in ("single_unkeyed", "candidate_aligned"):
        return []
    out = []
    for index, (_, value) in enumerate(result["pairs"]):
        # Accept a full exact code, optionally a simple wiki link or bold wrapper.
        value = re.sub(r"'{2,3}", "", value).strip()
        link = re.fullmatch(r"\[\[(?:[^|\[\]]+\|)?([^|\[\]]+)\]\]", value)
        if link:
            value = link.group(1).strip()
        if not re.fullmatch(r"(?:(?:High|Low) )?(?:[0-9]|1[01])(?:-[ABC])?\+?", value):
            return []
        out.append({"index":index,"tier":value})
    return out
