"""Read the customer's XLSX with stdlib XML; never modify the source workbook."""
import hashlib
import json
from pathlib import Path
import sys
import xml.etree.ElementTree as ET
import zipfile

ROOT = Path(__file__).resolve().parents[1]
SOURCE = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "customer files/4574316747930935043_2513751326103907.xlsx"
NS = {"s": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
GROUPS = [
    ("A1", 14, "hvac", "Wind", "ac"),
    ("B1", 14, "install", "Droplets", "plumbing"),
    ("C1", 14, "electrical", "Zap", "electric"),
    ("D1", 14, "repair", "Wrench", "washer"),
    ("E1", 14, "clean", "Sparkles", "cleaning"),
    ("F1", 14, "carpentry", "Hammer", None),
    ("G1", 14, "decor", "Armchair", None),
    ("H1", 14, "masonry", "Hammer", None),
    ("A15", 25, "assembly", "Wrench", None),
    ("B15", 25, "move", "Truck", "moving"),
    ("C15", 25, "doors", "House", None),
    ("D15", 25, "security", "ShieldCheck", None),
    ("E15", 25, "garden", "Sprout", "garden"),
    ("F15", 25, "construction", "Hammer", None),
    ("G15", 25, "handyman", "Wrench", None),
    ("H15", 25, "events", "CalendarCheck", None),
    ("B26", 35, "digital", "LayoutGrid", None),
    ("C26", 35, "mobile", "Phone", None),
    ("D26", 35, "computer", "SlidersHorizontal", None),
]
CORRECTIONS = {
    "نصب محافظ رق": "نصب محافظ برق",
    "خدمات امنیتی و وشمندسازی": "خدمات امنیتی و هوشمندسازی",
    "نب آیفون تصویری": "نصب آیفون تصویری",
    "خهوشمندسازی روشنایی": "هوشمندسازی روشنایی",
    "تعمیر سایل خانگی متفرقه": "تعمیر وسایل خانگی متفرقه",
    "وانت باز": "وانت بار",
}
LEGACY = {"A2":"ac", "A8":"heating", "B4":"plumbing", "C2":"electric", "C5":"lights", "D2":"washer", "E2":"home-clean", "E3":"stairs", "E7":"sofa", "E8":"carpet", "B16":"moving", "B19":"packing", "E17":"garden", "E20":"pruning"}

def main():
    cells = {}
    with zipfile.ZipFile(SOURCE) as archive:
        strings = []
        if "xl/sharedStrings.xml" in archive.namelist():
            strings = ["".join(t.text or "" for t in item.findall(".//s:t", NS)) for item in ET.fromstring(archive.read("xl/sharedStrings.xml")).findall("s:si", NS)]
        root = ET.fromstring(archive.read("xl/worksheets/sheet1.xml"))
        for cell in root.findall("s:sheetData/s:row/s:c", NS):
            node = cell.find("s:v", NS)
            value = node.text if node is not None else ""
            if cell.get("t") == "s": value = strings[int(value)]
            elif cell.get("t") == "inlineStr": value = "".join(t.text or "" for t in cell.findall(".//s:t", NS))
            if value and value.strip(): cells[cell.get("r")] = value.strip()
    groups, used = [], set()
    for header, end, group_id, icon, image in GROUPS:
        raw_name = cells[header]
        group = {"id":group_id,"name":CORRECTIONS.get(raw_name,raw_name),"icon":icon,"image":image,"sourceCell":header,"sourceName":raw_name,"specialties":[]}
        used.add(header)
        for row in range(int(header[1:])+1,end+1):
            ref = f"{header[0]}{row}"
            if ref not in cells: continue
            raw = cells[ref]
            name = CORRECTIONS.get(raw,raw)
            service_id = LEGACY.get(ref, f"{group_id}-{hashlib.sha256(raw.encode()).hexdigest()[:10]}")
            group["specialties"].append({"id":service_id,"name":name,"sourceCell":ref,"sourceName":raw})
            used.add(ref)
        groups.append(group)
    assert used == set(cells), f"Unmapped cells: {set(cells)-used}"
    services = [s for g in groups for s in g["specialties"]]
    assert len({s["id"] for s in services}) == len(services)
    output = {"source":SOURCE.name,"categoryCount":len(groups),"specialtyCount":len(services),"groups":groups}
    (ROOT / "server/catalog/customer-specialties.json").write_text(json.dumps(output,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(f"Imported {len(groups)} categories / {len(services)} specialties; every non-empty source cell accounted for.")

if __name__ == "__main__": main()
