# «Xoinga aylangan afsona» epizodini yaratadi: episodes/figo-xoin.json
# sfx/pops dagi "w": "so'z" subtitr so'zining indeksiga aylantiriladi (qo'lda sanash shart emas).
import json, re, os

S = []
def sc(id, art, avatar, text, speech=None, subtitle=None, prosody=None, pops=(), sfx=(), visual='', **kw):
    S.append(dict(id=id, art=art, avatar=avatar, text=text, speech=speech, subtitle=subtitle, prosody=prosody,
                  pops=list(pops), sfx=list(sfx), visual=visual, **kw))

sc('hook', 'hook', 'surprised',
   'Xoinga aylangan afsona! Bir paytlar butun Kataloniya uni sevardi. Keyin esa… o‘sha muxlislar unga cho‘chqa boshini otdi!',
   speech='Xoinga aylangan afsona! Bir paytlar butun Kataloniya uni sevardi. Keyin esa… o‘sha muxlislar unga cho‘chqa boshini otdi!',
   prosody={'rate': '-6%', 'pitch': '-2Hz'},
   sfx=[{'type': 'boom', 'w': 'Xoinga', 'gain': 0.7}, {'type': 'heartbeat', 'w': 'Bir', 'untilWord': 'esa…', 'gain': 0.5},
        {'type': 'slowhit', 'w': 'cho‘chqa', 'gain': 0.6}],
   visual='Qorong‘i fon, yurak urishi. «XOINGA AYLANGAN AFSONA» yozuvi yorilib chiqadi; Figuning surati qora-oq kartochkada, ustidan qizil yoriq tushadi.')

sc('legend', 'legend', 'talking',
   'Luish Figu. «Barselona»ning sardori, yetti raqamli futbolka egasi. «Kamp Nou» uning har bir harakatini olqishlar bilan kutib olardi. Kataloniyaliklar uchun u shunchaki yulduz emas, jamoaning ramzi edi!',
   prosody={'rate': '+0%', 'pitch': '+2Hz'},
   pops=[{'text': 'SARDOR', 'w': 'sardori,', 'color': '#ffd23f'}],
   sfx=[{'type': 'crowd', 'w': 'Luish', 'untilWord': 'edi!', 'gain': 0.35}, {'type': 'roar', 'w': 'olqishlar', 'gain': 0.45}],
   visual='Ko‘k-qizil yo‘l-yo‘l 7-raqamli futbolka, qo‘lida sardor tasmasi; projektor nurlari va qarsak chalayotgan tribuna.')

sc('promise', 'promise', 'pointing',
   '2000-yilning yozi. «Real Madrid» prezidentligiga nomzod Florentino Peres hammani larzaga solgan va’da beradi: «Saylovda yutsam, Luish Figu Madridda o‘ynaydi!»',
   subtitle='2000-yilning{3} yozi. «Real Madrid» prezidentligiga nomzod Florentino Peres hammani larzaga solgan va’da beradi: «Saylovda yutsam, Luish Figu Madridda o‘ynaydi!»',
   speech='Ikki ming yilning yozi. «Real Madrid» prezidentligiga nomzod Florentino Peres hammani larzaga solgan va‘da beradi: «Saylovda yutsam, Luish Figu Madridda o‘ynaydi!»',
   prosody={'rate': '+2%', 'pitch': '+0Hz'},
   sfx=[{'type': 'whoosh', 'p': 0, 'gain': 0.5}, {'type': 'boom', 'w': '«Saylovda', 'gain': 0.5}],
   visual='Minbar ortida yuzsiz siluet (FLORENTINO PERES yozuvi), saylov qutisi, katta nutq pufagi: «FIGU MADRIDDA O‘YNAYDI!»')

sc('contract', 'contract', 'surprised',
   'Bu shunchaki gap emas edi. Peres Figuning agenti bilan yashirin dastlabki kelishuv imzolaydi. Sharti dahshatli: Peres yutsa-yu, Figu «Real»ga o‘tmasa, taxminan 30 million yevro jarima to‘laydi!',
   subtitle='Bu shunchaki gap emas edi. Peres Figuning agenti bilan yashirin dastlabki kelishuv imzolaydi. Sharti dahshatli: Peres yutsa-yu, Figu «Real»ga o‘tmasa, taxminan 30{1} million yevro jarima to‘laydi!',
   speech='Bu shunchaki gap emas edi. Peres Figuning agenti bilan yashirin dastlabki kelishuv imzolaydi. Sharti dahshatli: Peres yutsa-yu, Figu «Real»ga o‘tmasa, taxminan o‘ttiz million yevro jarima to‘laydi!',
   prosody={'rate': '+4%', 'pitch': '+2Hz'},
   sfx=[{'type': 'tick', 'w': 'yashirin', 'dur': 2.0, 'gain': 0.35}, {'type': 'thud', 'w': 'Sharti', 'gain': 0.5}, {'type': 'coin', 'w': 'million', 'gain': 0.45}],
   visual='Qorong‘ida stol ustida «YASHIRIN KELISHUV» hujjati, ruchka imzo chizadi; qizil muhr: «JARIMA ≈ 30 MLN €».')

sc('bet', 'bet', 'talking',
   'Figu ham, agenti ham Peresning g‘alabasiga ishonmagan. Figu omma oldida qat’iy aytgan: «Men «Barselona»da qolaman!» Muxlislar unga ishondi…',
   speech='Figu ham, agenti ham Peresning g‘alabasiga ishonmagan. Figu omma oldida qat‘iy aytgan: «Men «Barselona»da qolaman!» Muxlislar unga ishondi…',
   prosody={'rate': '-3%', 'pitch': '+0Hz'},
   sfx=[{'type': 'chime', 'w': '«Men', 'gain': 0.35}],
   visual='Gazeta sahifasi: «FIGU: “QOLAMAN!”»; yonida yurakchalar bilan muxlislar siluetlari.')

sc('twist', 'twist', 'surprised',
   'Ammo 16-iyul kuni hammasi ostin-ustun bo‘ldi. Florentino Peres saylovda g‘alaba qozondi! Endi ortga yo‘l yo‘q edi.',
   subtitle='Ammo 16-iyul{3} kuni hammasi ostin-ustun bo‘ldi. Florentino Peres saylovda g‘alaba qozondi! Endi ortga yo‘l yo‘q edi.',
   speech='Ammo o‘n oltinchi iyul kuni hammasi ostin-ustun bo‘ldi. Florentino Peres saylovda g‘alaba qozondi! Endi ortga yo‘l yo‘q edi.',
   prosody={'rate': '+6%', 'pitch': '+4Hz'},
   pops=[{'text': 'PERES G‘OLIB!', 'w': 'qozondi!', 'color': '#ffd23f', 'size': 96}],
   sfx=[{'type': 'thunder', 'w': 'Ammo', 'gain': 0.55}, {'type': 'roar', 'w': 'g‘alaba', 'gain': 0.4}, {'type': 'bassdrop', 'w': 'Endi', 'gain': 0.5}],
   visual='Kalendar varag‘i «16-IYUL 2000» ga uchib ochiladi, chaqmoq; ovoz berish ustunlari o‘sadi, «PERES G‘OLIB!» muhri.')

sc('fee', 'fee', 'surprised',
   '«Real» Figuning shartnomasidagi 60 million yevrodan ortiq tovon pulini to‘liq to‘ladi. Bu o‘sha davr uchun jahon rekordi edi!',
   subtitle='«Real» Figuning shartnomasidagi 60{1} million yevrodan ortiq tovon pulini to‘liq to‘ladi. Bu o‘sha davr uchun jahon rekordi edi!',
   speech='«Real» Figuning shartnomasidagi oltmish million yevrodan ortiq tovon pulini to‘liq to‘ladi. Bu o‘sha davr uchun jahon rekordi edi!',
   prosody={'rate': '+4%', 'pitch': '+4Hz'},
   pops=[{'text': 'JAHON REKORDI', 'w': 'rekordi', 'color': '#ffd23f', 'size': 92}],
   sfx=[{'type': 'tick', 'w': 'million', 'dur': 1.6, 'gain': 0.3}, {'type': 'coin', 'w': 'to‘ladi.', 'gain': 0.5}, {'type': 'boom', 'w': 'jahon', 'gain': 0.55}],
   visual='Hisoblagich 0 dan «≈ 62 MLN €» gacha sanaydi (10 mlrd peseta), pul dastalari to‘planadi; «JAHON REKORDI» lentasi.')

sc('unveil', 'unveil', 'talking',
   '2000-yil 24-iyul. Luish Figu oppoq libosda «Real Madrid» futbolchisi sifatida taqdim etildi. «Barselona»da esa bu kun xiyonat kuni bo‘lib qoldi.',
   subtitle='2000-yil{3} 24-iyul.{3} Luish Figu oppoq libosda «Real Madrid» futbolchisi sifatida taqdim etildi. «Barselona»da esa bu kun xiyonat kuni bo‘lib qoldi.',
   speech='Ikki ming yil, yigirma to‘rtinchi iyul. Luish Figu oppoq libosda «Real Madrid» futbolchisi sifatida taqdim etildi. «Barselona»da esa bu kun xiyonat kuni bo‘lib qoldi.',
   prosody={'rate': '-4%', 'pitch': '-2Hz'},
   sfx=[{'type': 'whoosh', 'w': 'Luish', 'gain': 0.5}, {'type': 'crowd', 'w': 'taqdim', 'dur': 2.0, 'gain': 0.25}, {'type': 'slowhit', 'w': 'xiyonat', 'gain': 0.6}],
   visual='Sana kartasi «24-IYUL 2000». Ko‘k-qizil 7-raqamli futbolka aylanib oq 10-raqamli futbolkaga aylanadi; kamera chaqnashlari.')

sc('hate', 'hate', 'surprised',
   'Kataloniya portladi! Muxlislar uning ismi yozilgan futbolkalarni yoqdi. Ko‘chalarda bitta so‘z yangradi: «Xoin!»',
   speech='Kataloniya portladi! Muxlislar uning ismi yozilgan futbolkalarni yoqdi. Ko‘chalarda bitta so‘z yangradi: «Xoin!»',
   prosody={'rate': '+8%', 'pitch': '+5Hz', 'volume': '+10%'},
   pops=[{'text': 'XOIN!', 'w': '«Xoin!»', 'color': '#ff4d4d', 'size': 130}],
   sfx=[{'type': 'boom', 'w': 'portladi!', 'gain': 0.6}, {'type': 'hiss', 'w': 'yoqdi.', 'dur': 2.0, 'gain': 0.4}, {'type': 'roar', 'w': '«Xoin!»', 'gain': 0.55}],
   visual='Yonayotgan futbolkalar, tutun; «XOIN», «IUDA», «PULPARAST» plakatlari ko‘tariladi.')

sc('return', 'return', 'surprised',
   '2000-yil 21-oktyabr. Figu «Real» libosida «Kamp Nou»ga ilk bor qaytdi. Yuz mingga yaqin muxlis tinimsiz hushtak chaldi, «Xoin!», «Iuda!» deb hayqirdi. Shovqin shu qadar dahshatli ediki, Figu burchak to‘plarini tepishdan ham qochdi.',
   subtitle='2000-yil{3} 21-oktyabr.{3} Figu «Real» libosida «Kamp Nou»ga ilk bor qaytdi. Yuz mingga yaqin muxlis tinimsiz hushtak chaldi, «Xoin!», «Iuda!» deb hayqirdi. Shovqin shu qadar dahshatli ediki, Figu burchak to‘plarini tepishdan ham qochdi.',
   speech='Ikki ming yil, yigirma birinchi oktyabr. Figu «Real» libosida «Kamp Nou»ga ilk bor qaytdi. Yuz mingga yaqin muxlis tinimsiz hushtak chaldi, «Xoin!», «Iuda!» deb hayqirdi. Shovqin shu qadar dahshatli ediki, Figu burchak to‘plarini tepishdan ham qochdi.',
   prosody={'rate': '+4%', 'pitch': '+3Hz'},
   pops=[{'text': '≈ 100 000', 'w': 'Yuz', 'color': '#ffd23f', 'x': 1560, 'y': 170}],
   sfx=[{'type': 'crowd', 'w': 'Figu', 'untilWord': 'qochdi.', 'gain': 0.5}, {'type': 'whistle', 'w': 'hushtak', 'gain': 0.5},
        {'type': 'whistle', 'w': '«Xoin!»,', 'gain': 0.4}, {'type': 'roar', 'w': 'Shovqin', 'gain': 0.5}],
   visual='Sana kartasi «21-OKTYABR 2000». Stadion kosasi, shovqin o‘lchagich qizil zonaga chiqadi, hushtak belgilari va soxta banknotlar yog‘iladi.')

sc('pighead', 'pighead', 'surprised',
   'Lekin nafratning cho‘qqisi hali oldinda edi. 2002-yil 23-noyabr. Figu burchak to‘pini tepish uchun yaqinlashadi… Tribunadan unga qarab chaqmoqlar, shishalar, tangalar uchadi. Va nihoyat… qovurilgan cho‘chqa boshi!',
   subtitle='Lekin nafratning cho‘qqisi hali oldinda edi. 2002-yil{4} 23-noyabr.{3} Figu burchak to‘pini tepish uchun yaqinlashadi… Tribunadan unga qarab chaqmoqlar, shishalar, tangalar uchadi. Va nihoyat… qovurilgan cho‘chqa boshi!',
   speech='Lekin nafratning cho‘qqisi hali oldinda edi. Ikki ming ikkinchi yil, yigirma uchinchi noyabr. Figu burchak to‘pini tepish uchun yaqinlashadi… Tribunadan unga qarab chaqmoqlar, shishalar, tangalar uchadi. Va nihoyat… qovurilgan cho‘chqa boshi!',
   prosody={'rate': '+2%', 'pitch': '+3Hz'},
   pops=[{'text': 'CHO‘CHQA BOSHI!', 'w': 'boshi!', 'color': '#ff4d4d', 'size': 100}],
   sfx=[{'type': 'heartbeat', 'w': 'Figu', 'untilWord': 'Tribunadan', 'gain': 0.5}, {'type': 'crowd', 'w': 'Tribunadan', 'untilWord': 'boshi!', 'gain': 0.5},
        {'type': 'whoosh', 'w': 'uchadi.', 'gain': 0.5}, {'type': 'slowhit', 'w': 'qovurilgan', 'gain': 0.7}],
   visual='Sana kartasi «23-NOYABR 2002». Burchak bayrog‘i yonida 10-raqamli oq siluet; tribunadan chaqmoq, shisha, tanga yog‘iladi, oxirida sekin harakatda cho‘chqa boshi siluet ko‘rinishida tushadi.')

sc('stop', 'stop', 'surprised',
   'Hakam o‘yinni o‘n besh daqiqadan ko‘proq to‘xtatib turishga majbur bo‘ldi. Futbol tarixi bunday manzarani kam ko‘rgan.',
   subtitle='Hakam o‘yinni 15{2} daqiqadan ko‘proq to‘xtatib turishga majbur bo‘ldi. Futbol tarixi bunday manzarani kam ko‘rgan.',
   speech='Hakam o‘yinni o‘n besh daqiqadan ko‘proq to‘xtatib turishga majbur bo‘ldi. Futbol tarixi bunday manzarani kam ko‘rgan.',
   prosody={'rate': '-4%', 'pitch': '-2Hz'},
   sfx=[{'type': 'whistle', 'w': 'Hakam', 'gain': 0.6}, {'type': 'tick', 'w': '15', 'dur': 2.4, 'gain': 0.35}],
   visual='Hakam hushtagi va sekundomer: 0 dan 15+ daqiqagacha aylanadi; «O‘YIN TO‘XTATILDI» lentasi.')

sc('result', 'result', 'talking',
   'Madridda Figu 5 mavsum o‘ynadi. 2 marta La Liga va 1 marta Chempionlar Ligasi g‘olibi bo‘ldi. 2000-yil oxirida esa «Oltin to‘p»ni qo‘lga kiritdi!',
   subtitle='Madridda Figu 5{1} mavsum o‘ynadi. 2{1} marta La Liga va 1{1} marta Chempionlar Ligasi g‘olibi bo‘ldi. 2000-yil{3} oxirida esa «Oltin to‘p»ni qo‘lga kiritdi!',
   speech='Madridda Figu besh mavsum o‘ynadi. Ikki marta La Liga va bir marta Chempionlar Ligasi g‘olibi bo‘ldi. Ikki ming yil oxirida esa «Oltin to‘p»ni qo‘lga kiritdi!',
   prosody={'rate': '+2%', 'pitch': '+2Hz'},
   sfx=[{'type': 'chime', 'w': 'La', 'gain': 0.4}, {'type': 'chime', 'w': 'Chempionlar', 'gain': 0.4}, {'type': 'boom', 'w': '«Oltin', 'gain': 0.5}],
   visual='Kubok javoni: 5 MAVSUM, 2× LA LIGA, 1× CHEMPIONLAR LIGASI; oxirida «Oltin to‘p» bilan Figuning 2000-yilgi surati.')

sc('verdict', 'verdict', 'talking',
   'Ammo Kataloniyada u umrbod bitta nom bilan qoldi: xoin. Afsona bo‘lib kelgan… xoin bo‘lib ketgan.',
   speech='Ammo Kataloniyada u umrbod bitta nom bilan qoldi: xoin. Afsona bo‘lib kelgan… xoin bo‘lib ketgan.',
   prosody={'rate': '-10%', 'pitch': '-4Hz'},
   sfx=[{'type': 'slowhit', 'w': 'xoin.', 'gain': 0.6}, {'type': 'heartbeat', 'w': 'Afsona', 'dur': 3.0, 'gain': 0.45}],
   visual='Ekran ikkiga bo‘linadi: chapda «AFSONA» (ko‘k-qizil) so‘nadi, o‘ngda qizil «XOIN» muhri; o‘rtada Figuning qora-oq surati.')

sc('outro', 'outro', 'pointing',
   'Sizningcha-chi? Figu xoinmi yoki o‘z kelajagini tanlagan professionalmi? Fikringizni izohlarda yozing va kanalga obuna bo‘ling!',
   prosody={'rate': '+2%', 'pitch': '+3Hz'},
   badge={'text': 'OBUNA BO‘LING', 'icon': 'bell', 'tap': True, 'w': 'obuna'},
   sfx=[{'type': 'whoosh', 'p': 0, 'gain': 0.4}, {'type': 'pop', 'w': 'xoinmi', 'gain': 0.4}, {'type': 'pop', 'w': 'professionalmi?', 'gain': 0.4}, {'type': 'chime', 'w': 'obuna', 'gain': 0.45}],
   visual='Ikki ustunli ovoz berish: «XOIN» va «PROFESSIONAL», ustunlar tebranadi; «OBUNA BO‘LING» tugmasi va qo‘ng‘iroqcha.')


def tokens(s):
    return [re.sub(r'\{\d+\}$', '', t) for t in (s['subtitle'] or s['text']).split()]

def idx(s, w):
    tk = tokens(s)
    if w in tk: return tk.index(w)
    for k, t in enumerate(tk):
        if w.lower() in t.lower(): return k
    raise SystemExit(f'{s["id"]}: so‘z topilmadi: {w}')

DATES = {'unveil': ('24-iyul.', '2000', '24', 'IYUL'), 'return': ('21-oktyabr.', '2000', '21', 'OKTYABR'), 'pighead': ('23-noyabr.', '2002', '23', 'NOYABR')}
CHIPS = {'legend': '1-QISM · AFSONA', 'promise': '2-QISM · YASHIRIN O‘YIN', 'contract': '2-QISM · YASHIRIN O‘YIN', 'bet': '2-QISM · YASHIRIN O‘YIN',
         'twist': '3-QISM · TRANSFER', 'fee': '3-QISM · TRANSFER', 'unveil': '3-QISM · TRANSFER', 'hate': '4-QISM · NAFRAT', 'return': '4-QISM · NAFRAT',
         'pighead': '4-QISM · NAFRAT', 'stop': '4-QISM · NAFRAT', 'result': '5-QISM · NATIJA', 'verdict': '5-QISM · NATIJA'}
PAUSE = {'hook': 0.9, 'pighead': 1.8, 'stop': 0.8, 'verdict': 1.2}
for s in S:
    if s['id'] in PAUSE: s['pause'] = PAUSE[s['id']]
    if s['id'] in DATES: w, y, d, m = DATES[s['id']]; s['date'] = {'word': idx(s, w), 'year': y, 'day': d, 'month': m}
    if s['id'] in CHIPS: s['chip'] = CHIPS[s['id']]
    # subtitr va ovoz so'zlari soni mosligini tekshirish
    spans = [int(m.group(1)) if (m := re.search(r'\{(\d+)\}$', t)) else 1 for t in (s['subtitle'] or s['text']).split()]
    sp = (s['speech'] or s['text']).split()
    assert sum(spans) == len(sp), (s['id'], sum(spans), len(sp))
    for e in s['pops'] + s['sfx'] + ([s['badge']] if s.get('badge') else []):
        if 'w' in e: e['word'] = idx(s, e.pop('w'))
        if 'untilWord' in e: e['untilWord'] = idx(s, e['untilWord'])
    for k in [k for k, v in s.items() if v is None]: del s[k]

ep = {
    'id': 'figo-xoin',
    'page': 'web/story.html',
    'format': {'width': 1920, 'height': 1080, 'fps': 30},
    'title': 'XOINGA AYLANGAN AFSONA · LUISH FIGU',
    'voice': {'provider': 'edge', 'id': 'uz-UZ-SardorNeural', 'name': 'Microsoft Sardor (neyron, o‘zbekcha)', 'rate': '+0%', 'pitch': '+0Hz', 'tempo': 1.0},
    'avatar': {'image': 'assets/avatar/toj/toj.png', 'name': 'mrkhusanoff', 'mouth': [0.222, 0.79, 0.11]},
    'photos': {},
    'gap': 0.5, 'tail': 2.0, 'sfxGain': 0.6, 'music': {'gain': 0.1, 'mood': 'dark'},
    'scenes': S,
}
here = os.path.dirname(os.path.abspath(__file__))
pf = os.path.join(here, '..', 'assets', 'photos', 'figo', 'photos.json')
if os.path.exists(pf): ep['photos'] = json.load(open(pf, encoding='utf-8'))
json.dump(ep, open(os.path.join(here, 'figo-xoin.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('ok', len(S), 'sahna,', sum(len(s.get('speech') or s['text']) for s in S), 'belgi')
