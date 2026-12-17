# Local English TTS fallback (no API credits): Kokoro-82M (Apache-2.0) via kokoro-onnx,
# plus word timings from faster-whisper, re-mapped onto the words of the spoken text.
#
#   python src/kokoro_tts.py <model.onnx> <voices.bin> <voice> <speed> <lang> <text-file> <out.wav> <out.json>
#
# out.json: {"words": [{"w", "start", "end"}]} — one entry per whitespace-separated word of the text,
# the same shape tts.mjs builds from ElevenLabs' /with-timestamps alignment.
import json, re, sys, difflib
import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

model, voices, voice, speed, lang, txt_file, out_wav, out_json = sys.argv[1:9]
text = open(txt_file, encoding='utf-8').read().strip()

kok = Kokoro(model, voices)
samples, sr = kok.create(text, voice=voice, speed=float(speed), lang=lang)
sf.write(out_wav, samples, sr)

# --- word timings: transcribe the clip we just made, then align transcript tokens to the script words ---
from faster_whisper import WhisperModel
a16 = np.interp(np.arange(0, len(samples) * 16000 / sr) * sr / 16000, np.arange(len(samples)), samples).astype('float32')
wm = WhisperModel('base.en', device='cpu', compute_type='int8')
segs, _ = wm.transcribe(a16, word_timestamps=True, language='en')
heard = [(w.word, w.start, w.end) for s in segs for w in s.words]

norm = lambda s: re.sub(r'[^a-z0-9]', '', s.lower())
script = text.split()
A = [norm(w) for w in script]
B = [norm(w) for w, _, _ in heard]
times = [None] * len(script)
for blk in difflib.SequenceMatcher(None, A, B, autojunk=False).get_matching_blocks():
    for k in range(blk.size):
        _, s, e = heard[blk.b + k]
        times[blk.a + k] = [s, e]

# unmatched words (numbers read out, names whisper spells differently): spread them over the gap
# between their matched neighbours, in proportion to their length
dur = len(samples) / sr
i = 0
while i < len(script):
    if times[i] is not None: i += 1; continue
    j = i
    while j < len(script) and times[j] is None: j += 1
    t0 = times[i - 1][1] if i > 0 else (heard[0][1] if heard else 0.0)
    t1 = times[j][0] if j < len(script) else (heard[-1][2] if heard else dur)
    if t1 <= t0: t1 = t0 + 0.12 * (j - i)
    lens = [max(1, len(A[k])) for k in range(i, j)]
    tot, acc = sum(lens), t0
    for k, L in zip(range(i, j), lens):
        d = (t1 - t0) * L / tot
        times[k] = [acc, acc + d]; acc += d
    i = j

out = [{'w': w, 'start': round(max(0.0, s), 3), 'end': round(min(dur, max(e, s + 0.05)), 3)} for w, (s, e) in zip(script, times)]
json.dump({'words': out}, open(out_json, 'w'))
print(f'{len(script)} words, {sum(1 for x in A if x in B)} matched, {dur:.2f}s')
