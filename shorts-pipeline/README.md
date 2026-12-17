# Futbol Shorts pipeline (1080x1920)

Ssenariy (JSON) → ElevenLabs ovoz → HTML5 Canvas taktik animatsiya + gapiruvchi avatar → Playwright kadrlar → FFmpeg `.mp4`.
Hech qanday TV translyatsiya kadri ishlatilmaydi: maydon, o'yinchilar va avatar to'liq chiziladi.

## Ishga tushirish

```bash
npm install                       # playwright
npx playwright install chromium   # yoki tizimda Google Chrome bo'lsa shart emas (CHROME_PATH ham ishlaydi)
export ELEVENLABS_API_KEY=...     # ixtiyoriy; bo'lmasa sintetik placeholder ovoz
export ELEVENLABS_VOICE_ID=...    # ixtiyoriy; ElevenLabs Voice Library'dan tanlangan ovoz
export ELEVENLABS_MODEL=eleven_v4 # standart; o'zbek tilini (uz) v4 qo'llaydi, v3 emas
export VOICE_TEMPO=1.25           # ixtiyoriy; ovozni ffmpeg bilan tezlashtirish (v4 'speed' sozlamasini e'tiborsiz qoldiradi)
npm run build                     # -> out/wc2022-final-dimaria/wc2022-final-dimaria.mp4
```

Talab: Node 18+, `ffmpeg` va `ffprobe` PATH'da.

Tekshirish uchun alohida kadrlar: `node src/build.mjs episodes/<epizod>.json --skip-video --still 5,12.5`
Brauzerda jonli ko'rish: `npx serve .` → `http://localhost:3000/web/?ep=wc2022-final-dimaria` (avval build qiling).

## Qanday ishlaydi

1. **`src/tts.mjs`**: har bir sahna matnini alohida ovozlashtiradi (`/with-timestamps`: har bir so'zning aniq vaqti olinadi, subtitr shu bilan yonadi; gol animatsiyasi hisob aytilgan paytga bog'lanadi). Natija `out/<id>/audio/` ga keshlanadi (matn o'zgarmasa qayta kredit sarflanmaydi).
2. **`src/audio.mjs`**: sahnalarni pauzalar bilan bitta `voice.wav` ga yig'adi va har bir sahna qachon boshlanib tugashini o'lchaydi (`timeline.json`). Har kadr uchun ovoz balandligini (RMS) hisoblaydi; avatarning og'zi shu bilan ochiladi.
3. **`web/player.js`**: `renderAt(t)` funksiyasi berilgan soniyadagi kadrni chizadi: maydon, o'yinchilar, to'p, uzatma chiziqlari, bo'sh zonalar, "GOL!", hisob, subtitr va avatar.
4. **`src/render.mjs`**: Playwright har bir kadrni (30 fps) olib, to'g'ridan-to'g'ri FFmpeg'ga uzatadi (H.264 + AAC, `+faststart`).

Animatsiya sahna ichidagi **ulush** (`p`: 0..1) bo'yicha yozilgan. Shuning uchun ovoz qisqa yoki uzun chiqsa ham harakat avtomatik moslashadi.

## Yangi epizod qo'shish

`episodes/` ga yangi JSON qo'shing (Claude'dan shu formatda yozib berishini so'rang):

- `players`: `pos: [x, y]` metrda. `x` 0..68 (chapdan o'ngga), `y` 0..105 (0 = yuqoridagi darvoza; hujum yuqoriga qarab).
- `scenes[]`:
  - `text`: diktor matni (subtitr ham shundan)
  - `avatar`: `talking` | `surprised` | `pointing` | `laughing`
  - `moves`: `{ "o'yinchiId": [x, y] }` sahna oxiridagi joylashuv
  - `ball`: `{type: pass|dribble|shot, from, to, p: [boshlanish, tugash]}`
  - `zones`: yoritiladigan bo'sh zona; `labels`: ismi ko'rsatiladigan o'yinchilar
  - `setup` + `ballStart`: sahna boshida maydonni yangi holatga o'rnatish (har bir gol alohida epizod bo'lsa). Faqat `setup` dagi o'yinchilar ko'rinadi
  - `moveWindow`: harakatlar qaysi ulushda bo'lishi, masalan `[0.4, 0.6]`
  - `goals`: `[{p, team: home|away, label, sub}]`; hisob va umumiy hisob avtomatik yangilanadi
  - `ball[].curve` (egri trayektoriya, metr), `ball[].lift` (havoda baland), turlar: `pass`, `cross`, `shot`, `header`, `dribble`
  - `minute`: sarlavhadagi daqiqa belgisi; `subtitle`: subtitr ovoz matnidan farq qilsa (masalan "to'rt-nol" → "4:0")
  - `card`: katta sarlavha kartochkasi (`kits` bilan jamoa rasmlari), `badge`: banner, `summary`: yakuniy kartochkalar
  - `visual`: rejissor uchun tavsif (jadvalga chiqadi)

Ssenariy jadvali: `node src/script-table.mjs episodes/<epizod>.json`

## O'z personajingiz (PNG)

Epizodda `"avatar": {"dir": "assets/avatar/qorbobo", "frame": "card", "name": "QORBOBO", "mouth": {...}}`.
`frame: "card"` butun personajni kartochkada ko'rsatadi (fonli rasmlar uchun qulay). `mouth` — og'iz joyi (rasmga nisbatan 0..1: x, y, kenglik); ovozga qarab og'iz ochilib-yopiladi.
Qorbobo rasmlari `assets/avatar/qorbobo/` da, jamoa formalari `assets/kits/` da.


`assets/avatar/` ga shaffof fonli PNG'lar qo'ying: `talking.png`, `surprised.png`, `pointing.png`, `laughing.png`.
Ixtiyoriy: `talking_open.png` va h.k. Ovoz baland bo'lganda og'zi ochiq variantga almashadi.
PNG bo'lmasa, canvas'da chizilgan placeholder personaj ishlatiladi.

## Eslatma

Namuna epizod (JCH-2022 final, Di Mariya goli, 36') — taxminiy taktik rekonstruksiya: hujum ketma-ketligi saqlangan, koordinatalar sxematik.

## Qo'shimcha effektlar (Liverpul–Portu epizodida qo'shilgan, hammasi ixtiyoriy)

Sahna maydonlari:
- `cam: [[p, x, y, zoom], ...]` — kamera: maydon ichida yaqin plan / umumiy plan (har 3–4 soniyada rakurs almashadi)
- `pops: [{word|p, text, color, size, dur}]` — ovoz bilan bir vaqtda chiqadigan yirik kalit so'zlar («QARSHI HUJUM», «0:0»). `word` — subtitrdagi so'z indeksi
- `clock: {from, to, p, count, hot}` — daqiqa taymeri (85' dan keyin qizarib lipillaydi)
- `lightning: [p...]` — chaqmoq; `card.board` — LED tablo, `card.shirts` — neon futbolkalar; `card.top` — kartochka matni joyi
- `versus: [...]` — ikki ustunli taqqoslash kartochkalari; `badge.icon: "comment"` — izoh belgisi
- `trails` + `trailTeams` — harakatdagi o'yinchilar ortida olovli/neon iz; `slowmo: [a, b]` — sekinlashtirish vinyeti
- `goals[].color` — stadion rangida "portlash", `goals[].shake` — kadr silkinishi
- `sfx: [{type, p|word, dur|until|untilWord, gain, offset}]` — ovoz effektlari (`src/sfx.mjs` da kod bilan sintez qilinadi, tayyor audio ishlatilmaydi):
  `crowd`, `roar`, `heartbeat`, `whistle`, `kick`, `net`, `boom`, `bassdrop`, `whoosh`, `thunder`, `steps`, `tick`, `slowhit`.
  Diktor gapirganda effektlar avtomatik pasayadi; natija `out/<id>/mix.wav`.

Build: `node src/build.mjs episodes/liverpool-porto-1-2.json`

## PSJ–Real epizodida qo‘shilgan (ixtiyoriy)

- `header` (sahnada): sarlavhani shu sahnadan boshlab almashtiradi (1-o‘yin → 2-o‘yin); `scoreStart`: hisob shu sahnadan qaytadan sanaladi; `header.note`: hisob ostidagi yozuv
- Subtitrda `2021/22-mavsum,{5}`: bu so‘z 5 ta aytilgan so‘zga to‘g‘ri keladi (so‘zma-so‘z vaqt saqlanadi)
- `anchorWord`: golni qaysi so‘zga bog‘lash (`-1` — bog‘lamaslik)
- `card.board.seq: [{word, score, sub}]` — tablo hisobi ovoz bilan almashadi; `card.crests` / `card.crest` — forma ranglaridan yasalgan klub qalqoni (logotip emas)
- `badge.word` — tugma shu so‘zda chiqadi; `badge.icon: "bell"`, `badge.tap: true` — obuna qo‘ng‘iroqchasi va bosish animatsiyasi

Build: `node src/build.mjs episodes/psg-real-3-2.json`

## 16:9 uzun format: «Qiziqarli kasblar» (1920x1080)

Futbol maydonisiz, hikoya uslubidagi video uchun alohida sahifa: `web/explainer.html` + `web/explainer.js`.
Epizodda `"page": "web/explainer.html"` va `"format": {"width": 1920, "height": 1080}` bo‘lsa, render shu sahifani ochadi.

- `scenes[].art` — kod bilan chiziladigan illyustratsiya (`snake_intro`, `milking`, `zap`, `egg_crack`, `robot_vs_human`, `butcher`, `delivery`, `island`, `pole`, `tourist`, `route`, `night_hunt`, `worms`, `price`, `rivals`, `office`, `sleep_lab`, `museum`, `artwork`, `intro`, `subscribe` ...)
- `scenes[].chapter` — kasb raqami (0..5, `-1` = kirish/yakun), `title` — sarlavha kartasi necha so‘zgacha turadi
- `scenes[].speech` — ovoz uchun alohida matn (subtitr `text`/`subtitle` dan olinadi): `18 dollar` → `o‘n sakkiz dollar`, `ba’zi` → `ba‘zi` (kirillda «баъзи»)
- `avatar.image` — bitta shaffof PNG (`assets/avatar/toj/toj.png`); gapirish/hayron/kulish/ko‘rsatish holatlari transform animatsiyalari bilan, og‘iz ovozga qarab ochiladi
- `music: {gain}` — kod bilan sintez qilingan yengil fon musiqasi (diktor gapirganda pasayadi); yangi SFX: `chime`, `hiss`, `bubble`, `pop`, `drip`, `zap`, `coin`, `crack`, `servo`, `buzz`, `engine`, `waves`, `thud`, `crickets`, `squish`, `snore`, `beep`

Build: `node src/build.mjs episodes/qiziqarli-kasblar.json` (tizimdagi Chromium uchun `CHROME_PATH=...`)

## 16:9: «Tabiiy anatomik rekordchilar Top-10» (1920x1080)

Sahifa: `web/records.html` + `web/records.js` (explainer asosida; 10 ta rekord, yuzsiz siluetlar va sxemalar, real shaxs rasmlari yo‘q).
- `chapters[]`: `{name, short, record, country}` — sarlavha kartasi va yuqoridagi belgi
- Subtitrda `251{4}` ishlaydi: ekranda «251», ovozda `speech` dagi «ikki yuz ellik bir»
- Sanab boruvchi o‘lchov hisoblagichlari (`counter`), o‘lchov chiziqlari (`dimLine`)

Build: `node src/build.mjs episodes/anatomik-rekordchilar.json`

## 16:9 English: «10 record-breaking cities» (1920x1080)

Sahifa: `web/cities.html` + `web/cities.js` (records.js asosida; shahar illyustratsiyalari kod bilan chizilgan: umumiy siluetlar, xarita sxemalari, hisoblagichlar; real foto va logotip yo‘q).
Epizod: `episodes/record-cities-en.json` (inglizcha ovoz, subtitr va ekran yozuvlari).

Ovoz uchun yangi `voice.provider: "kokoro"` — lokal Kokoro-82M (Apache-2.0) modeli, API krediti sarflanmaydi
(ElevenLabs bepul limiti tugaganda). So‘z vaqtlari `faster-whisper` bilan olinib, `speech` matni so‘zlariga moslanadi (`src/kokoro_tts.py`).

```bash
python3 -m venv ~/tts/venv && ~/tts/venv/bin/pip install kokoro-onnx soundfile faster-whisper
curl -L -o ~/tts/kokoro-v1.0.onnx https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
curl -L -o ~/tts/voices-v1.0.bin  https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin
KOKORO_PYTHON=~/tts/venv/bin/python KOKORO_DIR=~/tts node src/build.mjs episodes/record-cities-en.json
```

ElevenLabs bilan qayta ovozlash: epizoddagi `voice` ni `{"id": "<voice_id>", "model": "eleven_multilingual_v2", "language": "en"}` ga almashtiring (`provider` ni olib tashlang); qolgan hammasi o‘zgarmaydi.
