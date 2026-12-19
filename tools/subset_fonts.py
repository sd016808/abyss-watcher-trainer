"""Regenerate the bundled CJK font subsets from the characters used in scripts/.
Run after adding new Chinese text:  python tools/subset_fonts.py
Needs fonttools (pip install fonttools) and Noto Sans/Serif TC variable fonts."""
import glob, io, os, subprocess, tempfile
SRC = {"NotoSansTC-subset.ttf": r"C:/Windows/Fonts/NotoSansTC-VF.ttf",
       "NotoSerifTC-subset.ttf": r"C:/Windows/Fonts/NotoSerifTC-VF.ttf"}
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
chars = set(chr(c) for c in range(0x20, 0x7f))
chars |= set("，。、！？：；「」『』（）【】《》…—·－～％＋×÷→←↑↓●○◆◇■□★☆▶◀▲▼♦")
for f in glob.glob(os.path.join(root, "scripts", "*.gd")) + glob.glob(os.path.join(root, "scenes", "*.tscn")) + [os.path.join(root, "project.godot")]:
    chars |= set(io.open(f, encoding="utf-8").read())
chars = "".join(sorted(c for c in chars if ord(c) >= 0x20))
with tempfile.NamedTemporaryFile("w", encoding="utf-8", suffix=".txt", delete=False) as t:
    t.write(chars)
for out, src in SRC.items():
    subprocess.check_call(["pyftsubset", src, "--text-file=" + t.name, "--layout-features=*",
                           "--output-file=" + os.path.join(root, "assets", "fonts", out)])
os.unlink(t.name)
print("subset %d chars" % len(chars))
