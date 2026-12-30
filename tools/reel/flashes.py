"""Counts hard light changes: python3 flashes.py film.mp4. More than 3 flashes (6 opposite changes) in a second is unpleasant and can be dangerous for some people."""
import subprocess, sys
out = subprocess.run(["ffmpeg", "-hide_banner", "-i", sys.argv[1], "-vf", "signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-", "-f", "null", "-"], capture_output=True, text=True).stdout
light = [max(0, (float(l.split("=")[1]) - 16) / 219) ** 2.2 for l in out.splitlines() if "YAVG" in l]
changes, low, high, way = [], light[0], light[0], 0
for i, x in enumerate(light):
    low, high = min(low, x), max(high, x)
    if way >= 0 and high - x >= .1 and x < .8: changes.append((i, "-", round(high, 2), round(x, 2))); way, low, high = -1, x, x
    elif way <= 0 and x - low >= .1 and low < .8: changes.append((i, "+", round(low, 2), round(x, 2))); way, low, high = 1, x, x
print(changes)
print("most opposite changes in one second:", max([sum(1 for c in changes if a[0] <= c[0] < a[0] + 60) for a in changes] or [0]))
