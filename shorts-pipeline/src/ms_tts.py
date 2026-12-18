# Microsoft neyron TTS (Edge "o'qib berish" xizmati, edge-tts paketi) — ElevenLabs kvotasi tugaganda o'zbekcha
# muqobil: uz-UZ-SardorNeural / uz-UZ-MadinaNeural. Har bir so'zning vaqti (WordBoundary) ham yoziladi.
# Foydalanish: python3 src/ms_tts.py <matn.txt> <ovoz> <rate> <pitch> <volume> <chiqish.mp3> <so'zlar.json>
# O'rnatish: pip install edge-tts. Proksi orqali ishlasa: EDGE_TTS_CAFILE=/yo'l/ca-bundle.crt
import asyncio, json, os, ssl, sys

import edge_tts
import edge_tts.communicate as comm

if os.environ.get("EDGE_TTS_CAFILE"):
    comm.SSL_CTX = ssl.create_default_context(cafile=os.environ["EDGE_TTS_CAFILE"])


async def main(txt, voice, rate, pitch, volume, mp3, out):
    text = open(txt, encoding="utf-8").read()
    com = edge_tts.Communicate(text, voice, rate=rate, pitch=pitch, volume=volume, boundary="WordBoundary")
    words = []
    with open(mp3, "wb") as f:
        async for ch in com.stream():
            if ch["type"] == "audio":
                f.write(ch["data"])
            elif ch["type"] == "WordBoundary":
                s = ch["offset"] / 1e7
                words.append({"w": ch["text"], "start": round(s, 4), "end": round(s + ch["duration"] / 1e7, 4)})
    json.dump(words, open(out, "w", encoding="utf-8"), ensure_ascii=False)


if __name__ == "__main__":
    asyncio.run(main(*sys.argv[1:8]))
