# Sorted: Blind Sort (web)

Sayıları, sıradakini bilmeden küçükten büyüğe sıraladığın tarayıcı oyunu. Telefon, tablet ve bilgisayarda çalışır.
Kurulum, derleme veya dış kütüphane gerekmez.

- **Oynamak:** `index.html` dosyasını tarayıcıda aç.
- **Sunucuyla açmak:** `python -m http.server 5201` ve ardından `http://localhost:5201`
- **Test:** `node --test tests/`

| Dosya | Görevi |
| --- | --- |
| `js/game.js` | Kurallar, günün sayıları, istatistikler (arayüzden bağımsız) |
| `js/strings.js` | Türkçe ve İngilizce metinler |
| `js/app.js` | Ekranlar ve oyun akışı |
| `js/sound.js` | Sesler |
| `js/share.js` | Paylaşım görseli |
| `style.css` | Tasarım ve ekran boyutları |
| `sw.js` | Çevrimdışı çalışma; dosya listesi değişirse `CACHE` adını artır |

Bütün kayıtlar tarayıcıda (`localStorage`) tutulur; sunucuya veri gönderilmez.
`dailySequence` yayından sonra değiştirilmemelidir, yoksa oyunculara aynı gün farklı sayılar gelir.
