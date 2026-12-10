# Taps the first thing on the emulator screen whose text or description contains the given words (used by the phone-app check only).
import re, subprocess, sys, time
want = sys.argv[1].lower()
for attempt in range(6):
    subprocess.run(["adb", "shell", "uiautomator", "dump", "/sdcard/t.xml"], capture_output=True)
    xml = subprocess.run(["adb", "shell", "cat", "/sdcard/t.xml"], capture_output=True, text=True).stdout
    for node in re.findall(r"<node [^>]*>", xml):
        t = (re.search(r' text="([^"]*)"', node) or [None, ""])[1] + " " + (re.search(r' content-desc="([^"]*)"', node) or [None, ""])[1]
        if want in t.lower():
            m = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
            x, y = (int(m[1]) + int(m[3])) // 2, (int(m[2]) + int(m[4])) // 2
            print(f"TAP '{t.strip()}' at {x},{y}"); subprocess.run(["adb", "shell", "input", "tap", str(x), str(y)]); sys.exit(0)
    time.sleep(2)
print(f"NOT FOUND: {want}"); print("ON SCREEN:", [x for x in re.findall(r' text="([^"]{2,80})"', xml)][:40])
