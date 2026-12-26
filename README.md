# Fırın & Sofra

IST4017 Web Programlama dönem projesi. Restoran menüsü, sipariş ve masa rezervasyonu uygulaması.

Kategorili menü, müşteri kaydı, giriş, kalıcı sepet, sipariş geçmişi, mutfak paneli, masa rezervasyonu ve personel için menü yönetimi hazır.

## E2 · Docker Compose ile çalıştırma

Docker Desktop'ı Linux kapsayıcılarıyla başlatın. Proje kökünde (`compose.yaml` dosyasının yanında) şu komutu çalıştırın:

```powershell
docker compose up --build -d --wait
```

İlk derleme için internet bağlantısı gerekir. React arayüzünü [127.0.0.1:5706](http://127.0.0.1:5706/) adresinden açın. Nginx, derlenmiş arayüzü sunar ve `/api/` isteklerini iç ağdaki FastAPI servisine iletir. Menü sorgusu başarılı olduğunda arayüz başlar. Bu kurulumda bilgisayarda ayrıca Python, Node.js veya yerel bir `.env` dosyası gerekmez.

### E2 nasıl denenir?

1. `docker compose ps` çıktısında `sunucu` için `healthy`, `istemci` için `Up` durumunu kontrol edin.
2. [Menü API'sini](http://127.0.0.1:5706/api/menu) açın. İlk kurulumda üç kategori ve altı ürün gelir.
3. Aşağıdaki deneme hesaplarıyla ayrı tarayıcı oturumlarında giriş yapın. Müşteri olarak sipariş verin, personel olarak Mutfak ekranında siparişi kontrol edin.
4. `docker compose down` ile servisleri durdurup `docker compose up -d --wait` ile yeniden açın. Siparişlerim sayfasında kaydın korunduğunu kontrol edin.

Örnek veriler başlangıçta otomatik yüklenir. SQLite dosyası ve otomatik üretilen JWT anahtarı `restoran-verisi` biriminde saklanır. Yerel geliştirme veritabanı ayrı çalışır. `docker compose down -v` Docker verilerini de siler. Başlatma hatalarını incelemek için `docker compose logs sunucu istemci` komutunu kullanın.

## Docker kullanmadan yerel kurulum ve çalıştırma

Python 3.12, Node.js 24 LTS (en az 22.12) ve npm kullanın. Komutlar Windows PowerShell içindir.

### Sunucu

VS Code'da `WEB Proje` klasörünü açın. **Terminal > New Terminal** ile ilk PowerShell terminalini proje kökünde açın.

```powershell
cd sunucu
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
$anahtar = .\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(48))"
if (-not (Test-Path .env)) { "SECRET_KEY=$anahtar" | Set-Content -Encoding ascii .env }
.\.venv\Scripts\python.exe -m app.tohum
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

Python 3.12'yi `python` komutuyla kullanıyorsanız ilk kurulumda `py -3.12` yerine `python` yazabilirsiniz. Tohum komutu mevcut örnek hesapları, menü ürünlerini ve masaları çoğaltmadan tekrar çalıştırılabilir.

### İstemci

İkinci PowerShell terminalini proje kökünde açın. `package.json` dosyası `istemci` klasöründedir. Önce bu klasöre geçerek geliştirme sunucusunu çalıştırın.

```powershell
cd istemci
npm.cmd ci
npm.cmd run dev
```

Menüyü Vite terminalindeki **Local** bağlantısından açın. API dokümantasyonu [127.0.0.1:8000/docs](http://127.0.0.1:8000/docs) adresindedir. Vite geliştirme sunucusu tarayıcıdaki `/api` isteklerini FastAPI'ye iletir.

Bu Windows ortamında Rollup'ın yerel modülü Uygulama Denetimi tarafından engellendiği için Vite, Rollup'ın resmi WebAssembly dağıtımıyla çalışır.

## Deneme hesapları

| Rol | Kullanıcı adı | Şifre |
| --- | --- | --- |
| Müşteri | `demo_musteri` | `Deneme2026!` |
| Personel | `demo_personel` | `Deneme2026!` |

## API

| Yöntem ve yol | İşlem |
| --- | --- |
| `GET /menu` | Kategoriler ve ürünler |
| `POST /urunler` | Personel için yeni ürün |
| `PUT /urunler/{id}` | Personel için ürün bilgileri ve fiyat güncelleme |
| `PATCH /urunler/{id}/mevcut` | Personel için satış durumunu değiştirme |
| `POST /auth/kayit` | Müşteri kaydı |
| `POST /auth/token` | Form alanları `username` ve `password` ile giriş |
| `GET /auth/ben` | JWT ile oturumdaki kullanıcı |
| `GET /personel/ben` | Personel rolüne açık profil |
| `POST /siparisler` | Müşteri için taslak oluşturma |
| `POST /siparisler/{id}/kalemler` | Taslağa ürün ve adet ekleme |
| `GET /siparisler/{id}/kalemler` | Sipariş sahibi veya personel için kalem listesi |
| `POST /siparisler/{id}/onayla` | Güncel fiyatları hesaplayıp taslağı onaylama |
| `GET /siparisler/benim` | Müşterinin sayfalı sipariş geçmişi. `aktif=true` yalnızca aktif siparişleri getirir. |
| `WS /siparisler/canli` | Personel ve sipariş sahibi için canlı liste yenileme bildirimi |
| `GET /siparisler/aktif` | Personel için en eskiden en yeniye aktif siparişler |
| `PATCH /siparisler/{id}/durum` | Personel için durum ilerletme, müşteri için iptal |
| `GET /masalar/musait` | Tarih, `saatDilimi` ve `kisi` ile müsait masa arama |
| `GET /masalar` | Personel için masa listesi |
| `POST /masalar` | Personel için yeni masa |
| `PUT /masalar/{id}` | Personel için kapasite ve bölüm güncelleme |
| `POST /rezervasyonlar` | Müşteri için masa ayırtma |
| `GET /rezervasyonlar/benim` | Müşterinin rezervasyonları |
| `DELETE /rezervasyonlar/{id}` | Rezervasyon sahibinin iptal işlemi |
| `GET /rezervasyonlar?tarih=...` | Personelin seçili tarihteki rezervasyon listesi |

Fiyatlar veritabanında kuruş cinsinden tam sayı olarak tutulur. Arayüz fiyatı TL olarak biçimlendirir.

**Hesabım** sayfası en yeni aktif siparişi, en yakın yaklaşan rezervasyonu ve sepetteki ürünleri özetler. Ayrıntılara ilgili karttan ulaşabilirsiniz.

## Sipariş demosu

Müşteri hesabıyla ürünleri sepete ekleyin ve siparişi verin. Bir gizli pencerede personel hesabıyla giriş yapın ve **Mutfak** sayfasını açın. Siparişi **Hazırlanıyor**, **Hazır** ve **Teslim edildi** durumlarından geçirin. Müşteri **Siparişlerim** sayfasından durumu takip edebilir. WebSocket sipariş değiştiğinde iki ekranı da tetikler. Her iki liste ayrıca 15 saniyede bir yenilenir.

### E1 nasıl denenir?

1. Docker ile güncel sürümü başlatın (`docker compose up --build -d --wait`). Personel penceresinde **Mutfak** ekranını açık tutun ve **Canlı takip açık** yazısını kontrol edin.
2. Diğer pencerede müşteri olarak sipariş verin. Sayfayı yenilemeden siparişin mutfak listesine geldiğini ve numarasının eşleştiğini kontrol edin.
3. Müşteride **Siparişlerim** açıkken personel **Hazırlamaya başla** düğmesine bassın. Müşteri ekranında **Hazırlanıyor** görünür. Hazır ve teslim aşamalarını da takip edin. Yeni bir siparişi alındı aşamasında müşteri iptal ederse mutfak listesinden çıkar.
4. Tarayıcıda ağ bağlantısını kısa süre kesip tekrar açın. Bağlantı yeniden kurulduğunda liste güncellenir. Kesinti sırasında 15 saniyelik yenileme de çalışmaya devam eder.

WebSocket ilk mesajda oturum belirtecini doğrular. Sunucu yalnızca ilgili müşteri ile personele yenileme sinyali gönderir. Liste verileri mevcut rol ve sahiplik kontrolünden geçen HTTP istekleriyle alınır.

Sipariş, taslak oluşturma, ürün ve adet ekleme ve sunucuda onaylama adımlarından oluşur. Onayda fiyatlar sipariş kalemlerine kopyalanır ve tek veritabanı işlemiyle kaydedilir. Bağlantı kesilirse ödeme içermeyen bu akış aynı sepetle yeniden denenebilir. İstemci aynı taslağa döner, sunucu kalemleri çoğaltmadan adetleri günceller.

## Rezervasyon demosu

Müşteri hesabıyla **Masa ayırt** ekranında tarih, saat ve kişi sayısı seçin. Bir masayı ayırtıp **Rezervasyonlarım** ekranından kontrol edin. Personel hesabıyla **Masa yönetimi** ekranında aynı tarihi seçin. Müşteri rezervasyonu iptal edince masa tekrar müsait görünür.

Tarih denetimi Türkiye saatine göre yapılır. Rezervasyon sırasında müsaitlik yazma işlemi içinde yeniden denetlenir. SQLite'taki kısmi benzersiz indeks, aynı masa, tarih ve saat diliminde yalnızca bir aktif rezervasyona izin verir.

## Menü yönetimi demosu

Personel hesabıyla **Menü yönetimi** ekranında mevcut bir kategoriye ürün ekleyin. Fiyat örneği olarak `125,50` veya `125.50` girebilirsiniz. **Düzenle** ile ürünün bilgilerini güncelleyin. **Tükendi olarak işaretle** düğmesine bastığınızda ürün ziyaretçi menüsünde tükendi olarak görünür ve sepete ekleme düğmesi kalkar. **Satışa aç** ile ürün yeniden sipariş edilebilir.

Fiyat değişikliği yeni onaylara uygulanır. Önceden onaylanmış siparişler kaydedilen birim fiyatları ve toplamı korur.

## Kontroller

`sunucu/` içinde `.\.venv\Scripts\python.exe -m pytest -q` çalıştırın. Testler geçici bir SQLite veritabanı kullanır. `istemci/` içinde `npm.cmd exec -- tsc --noEmit` ile tip denetimini, `npm.cmd run build` ile üretim derlemesini çalıştırın.

Proje planı ve ilk uygulama taslağında ChatGPT kullanıldı. API işlevleri, rol denetimleri ve arayüz derlemesini doğrulamak için yukarıdaki kontroller kullanılır.

## Arayüz görselleri

Açılış görseli ve altı örnek yemek fotoğrafı yerleşik ImageGen aracıyla üretildi. Görseller küçültülerek WebP biçiminde `istemci/public/gorseller/menu/` klasöründe tutulur. Menü, görseli bulunan yemekleri adlarıyla eşler. Personelin eklediği diğer ürünler metin kartı olarak gösterilir.

Giriş ve kayıt ekranları için taş fırın, masa ayırtma ekranı için hazırlanmış masa görseli kullanılır. Bu iki görsel `istemci/public/gorseller/mekan/` klasöründedir. Personel menüsü ürünleri tanımayı kolaylaştırmak için müşteri menüsündeki küçük görselleri kullanır.

### ImageGen istemleri

Her üretimde aşağıdaki ortak istem ilgili fotoğrafın açıklamasıyla birlikte kullanıldı.

> Use case: photorealistic-natural. Real editorial food photography for a contemporary Turkish stone-oven restaurant, warm natural side light, matte handmade ceramics, toasted umber and cream color palette with restrained olive accents, genuine food texture and natural styling. Reference look: a small, refined, independent Turkish restaurant photographed for a food magazine. No type, lettering, branding, watermarks, people, graphic overlays or borders.

- `sofra.webp` — Asset type: wide website hero photograph. An abundant but refined Turkish dinner on a dark warm walnut table, close three-quarter overhead view. Main focus a whole golden stone-oven chicken, roast potatoes and lemon on a rustic oval plate with charred lemons. Around it a small bowl of ruby roasted beets, rustic sourdough, olive oil and linen. Subject concentrated around center-right, with all important food inside the middle 70% to survive narrow crops. Sunlit, tactile and appetizing, with gentle real shadows and subtle background separation. Landscape image, edge to edge.
- `firinlanmis-pancar.webp` — Asset type: horizontal menu card photograph. A small ivory ceramic plate of roasted ruby beet wedges with thick strained yogurt, toasted walnut halves and a few thyme leaves on deep brown wood. The full dish sits centered in a three-quarter overhead composition, with generous breathing room for a 4:3 crop.
- `gunun-corbasi.webp` — Asset type: horizontal menu card photograph. A low matte cream bowl of smooth orange seasonal vegetable soup, toasted sourdough croutons, a small drizzle of olive oil and fresh herbs. Served on warm dark walnut with a little linen. Full bowl centered in a three-quarter overhead view, composed for a 4:3 crop.
- `tas-firin-tavuk.webp` — Asset type: horizontal menu card photograph. Golden stone-oven roasted chicken pieces, blistered roast potatoes, a charred lemon half and fresh thyme on a matte ceramic plate over walnut. Full plate centered in a three-quarter overhead view with breathing room for a 4:3 crop.
- `mantarli-eriste.webp` — Asset type: horizontal menu card photograph. Turkish wide flat erişte noodles with sautéed brown mushrooms, browned butter and curls of aged kaşar, in a low warm ivory handmade bowl on walnut. Full dish centered in a three-quarter overhead view, composed for a 4:3 crop.
- `kuzu-tandir.webp` — Asset type: horizontal menu card photograph. Slow-roasted Turkish lamb tandır, a compact pile of naturally shredded browned lamb over smoky eggplant purée with roasted onions. A cream stoneware plate on walnut. Full plate centered in a three-quarter overhead view with space for a 4:3 crop.
- `firin-sutlac.webp` — Asset type: horizontal menu card photograph. Turkish oven-baked rice pudding in a small round traditional terracotta bowl, deep golden blistered top, a little cinnamon and crushed roasted hazelnut on one side, cream cloth and dark walnut. Full bowl centered in a three-quarter overhead view, composed for a 4:3 crop.

- `tastan-firin.webp` — Use case: photorealistic-natural. Asset type: portrait photograph for the sign-in and registration panel of a contemporary Turkish stone-oven restaurant website. A fresh, irregular round sourdough pide in the foreground on a walnut peel with a dusting of real flour, and a traditional pale stone oven mouth softly out of focus behind it. Amber oven glow and side window light, warm handmade textures, muted cream and walnut tones, natural editorial food photography. Keep the bread and oven in the center area so the same image crops gracefully as a shallow mobile strip. Authentic restaurant, portrait 4:5 framing. No people, no lettering, no logos, no graphic overlays, no watermarks.
- `aksam-masasi.webp` — Use case: photorealistic-natural. Asset type: landscape photograph for a restaurant table reservation screen. An intimate Turkish bistro table set for two, oatmeal linen napkins, handmade cream plates, two understated water glasses, a single small sprig of olive foliage, and warm walnut. A soft blurred background and golden afternoon window light suggest a welcoming independent restaurant. Center the place settings and keep them recognizable across a half-page crop. Natural texture, warm earth tones and muted olive, similar to high-end editorial restaurant photography. No people, food piles, candles, text, logos, mockup, or watermarks.

## Bilinen sınırlar

Rezervasyonlar 12:00, 13:30, 19:00 ve 20:30 dilimlerinde alınır. Canlı bildirimler tek Uvicorn işçisinde çalışır. Birden fazla işçi için ortak bir mesaj kanalı gerekir. Yerel geliştirme düzeninin yanında `compose.yaml` ile Docker Compose dağıtımı da desteklenir.

Kısmi benzersiz indeksi sınamak için iki farklı müşteriyle aynı masa, tarih ve saat dilimine rezervasyon isteği gönderin. Bir istek 201, diğer istek 409 alır. Bu akış ve veritabanı kısıtı pytest ile de doğrulanır.
