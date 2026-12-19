"""Regenerate the bundled CJK font subsets from the characters used in scripts/ and web/src/.
The result is written to assets/fonts/ (Godot, TTF) and web/public/assets/fonts/ (PixiJS, WOFF2).
Run after adding new Chinese text:  python tools/subset_fonts.py
Needs fonttools and brotli (pip install fonttools brotli) and Noto Sans/Serif TC variable fonts."""
import glob, io, os, shutil, subprocess, tempfile
SRC = {"NotoSansTC-subset.ttf": r"C:/Windows/Fonts/NotoSansTC-VF.ttf",
       "NotoSerifTC-subset.ttf": r"C:/Windows/Fonts/NotoSerifTC-VF.ttf"}
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
chars = set(chr(c) for c in range(0x20, 0x7f))
chars |= set("，。、！？：；「」『』（）【】《》…—·－～％＋×÷→←↑↓●○◆◇■□★☆▶◀▲▼♦")
for f in glob.glob(os.path.join(root, "scripts", "*.gd")) + glob.glob(os.path.join(root, "web", "src", "*.js")) + glob.glob(os.path.join(root, "scenes", "*.tscn")) + [os.path.join(root, "project.godot")]:
    chars |= set(io.open(f, encoding="utf-8").read())
chars = "".join(sorted(c for c in chars if ord(c) >= 0x20))
with tempfile.NamedTemporaryFile("w", encoding="utf-8", suffix=".txt", delete=False) as t:
    t.write(chars)
for out, src in SRC.items():
    subprocess.check_call(["pyftsubset", src, "--text-file=" + t.name, "--layout-features=*",
                           "--output-file=" + os.path.join(root, "assets", "fonts", out)])
os.unlink(t.name)
web_fonts = os.path.join(root, "web", "public", "assets", "fonts")
os.makedirs(web_fonts, exist_ok=True)
# the web version gets WOFF2 (brotli-compressed, much smaller to download); needs `pip install brotli`
for out in SRC:
    subprocess.check_call(["pyftsubset", os.path.join(root, "assets", "fonts", out), "--unicodes=*",
                           "--layout-features=*", "--flavor=woff2",
                           "--output-file=" + os.path.join(web_fonts, out.replace(".ttf", ".woff2"))])
    stale = os.path.join(web_fonts, out)
    if os.path.exists(stale):
        os.remove(stale)
print("web fonts: %s" % ", ".join(sorted(os.listdir(web_fonts))))
