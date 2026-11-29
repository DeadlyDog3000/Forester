"""The veterans' rally cries: an old hand shouting to the men about him when their nerve is going (js/pvp.js rallyCry),
made with ElevenLabs speech (eleven_v3) in the game's own sergeant, corporal and officer voices,.
Each line i is order_rally<i>_NN.ogg (NN the voice); art/voice/orders.json counts them. Men's voices only: the
regiment's old hands are men. The key is read from ~/sis-tools/sfx/.el_key and never printed.

    python3 reckoning/tools/gen_rally.py          (only the ones not made yet)
"""
import json, pathlib, subprocess, sys, tempfile

OUT = pathlib.Path(__file__).resolve().parent.parent / "art" / "voice"
KEY = (pathlib.Path.home() / "sis-tools" / "sfx" / ".el_key").read_text().strip()
# (the words: the same list as RALLY in js/pvp.js, in the same order — the hint shows the line the voice says)
LINES = ["Steady, lads, steady! Hold your ground!", "Close up! Close up and stand!", "Eyes front! They're no better than you!",
         "Hold, damn you, hold! I've seen worse than this!", "Make ready! We've done this before, boys!", "Stand fast! Stand with me!"]
MEN = ["EIu91WV6HRBy8aSrSQrS", "rFxNMAuQGaOdgrBRSESb", "VYnLYi4aycnvtDHilRVm"]   # (Reckoning - Sergeant, Corporal, Officer)
WOMEN = []

def say(text, voice, dest):
    with tempfile.TemporaryDirectory() as td:
        raw = pathlib.Path(td) / "raw.mp3"
        body = {"text": "[shouting] " + text, "model_id": "eleven_v3", "voice_settings": {"stability": 0.0, "similarity_boost": 0.8, "style": 0.9}}
        r = subprocess.run(["curl", "-s", "-o", str(raw), "-w", "%{http_code}", "-X", "POST",
                            f"https://api.elevenlabs.io/v1/text-to-speech/{voice}?output_format=mp3_44100_128",
                            "-H", "xi-api-key: " + KEY, "-H", "Content-Type: application/json", "-d", json.dumps(body)], capture_output=True, text=True)
        if r.stdout != "200": print(dest.name, "failed", r.stdout, raw.read_text(errors="ignore")[:200] if raw.exists() else ""); return False
        # (as the orders: silence off both ends, the rumble off, levelled, Opus)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(raw), "-af",
                        "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.08,areverse,"
                        "highpass=f=110,acompressor=threshold=-18dB:ratio=4:attack=5:release=80,loudnorm=I=-14:TP=-1.5:LRA=7",
                        "-ar", "48000", "-ac", "1", "-c:a", "libopus", "-b:a", "64k", str(dest)], check=True)
        print("made", dest.name); return True

for i, line in enumerate(LINES):
    for key, voices in ((f"rally{i}", MEN), (f"rally{i}F", WOMEN)):
        for n, v in enumerate(voices):
            d = OUT / f"order_{key}_{n:02d}.ogg"
            if not d.exists(): say(line, v, d)
N = json.loads((OUT / "orders.json").read_text())
for i in range(len(LINES)):
    for key, voices in ((f"rally{i}", MEN), (f"rally{i}F", WOMEN)):
        c = 0
        while c < len(voices) and (OUT / f"order_{key}_{c:02d}.ogg").exists(): c += 1
        if c: N[key] = c
(OUT / "orders.json").write_text(json.dumps(N))
print("orders.json rally:", {k: v for k, v in N.items() if k.startswith("rally")})
