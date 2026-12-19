<div align="center">

🌐 **Dil / Language:** [🇹🇷 Türkçe](README.tr.md) | [🇬🇧 English](../README.md) | [🇩🇪 Deutsch](README.de.md) | [🇪🇸 Español](README.es.md) | [🇫🇷 Français](README.fr.md) | [🇸🇦 العربية](README.ar.md) | [🇨🇳 中文](README.zh.md) | [🇯🇵 日本語](README.ja.md)

# 📽️ Projektör Yaşayan Duvar Stüdyosu

**Herhangi bir akıllı projektörü 100 inçlik yaşayan bir duvar enstalasyonuna ve çok oyunculu parti sahnesine dönüştürün — uygulama kurmadan, bulut olmadan, yalnızca telefonla QR kod okutarak.**

[![Lisans: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](../LICENSE)
[![Node.js >= 18](https://img.shields.io/badge/Node.js-%3E%3D18-339933.svg)](../package.json)

[**🌐 Canlı Vitrin**](https://huseyinyalciinn.github.io/projector-living-wall-studio/) · [**🚀 Hızlı Başlangıç**](#-hızlı-başlangıç) · [**🔒 Güvenlik Modeli**](../SECURITY.md) · [**🤝 Katkı Rehberi**](../CONTRIBUTING.md)

</div>

<table>
  <tr>
    <td width="79%" align="center">
      <img src="../screenshots/wall-1920x1080.png" alt="1920x1080 Projektör Yaşayan Duvar (#000000 Optik Siyah Çerçeve)" />
      <br /><sub><b>100&quot; Projektör Duvarı (1920×1080)</b> — Saf <code>#000000</code> optik siyah çerçeve, canlı hava portalı ve köşe QR</sub>
    </td>
    <td width="21%" align="center">
      <img src="../screenshots/phone-390x844.png" alt="390x844 QR Telefon Kumandası ve Çiz-Bil Ekranı" />
      <br /><sub><b>QR Telefon Kumandası (390×844)</b> — Kurulumsuz</sub>
    </td>
  </tr>
</table>

![Projektör Duvar Stüdyosu Mimarisi](../screenshots/architecture.svg)

## 🎮 İçindeki 5 İnteraktif Mod

1. **🌌 Gerçek Zamanlı Yaşayan Duvar Portalı (Hibrit Canlı Gerçek Video / Manzara + Nano Banana AI):** Seçtiğiniz şehrin (*İstanbul, Bingöl, Ankara, Tokyo, Reykjavik...*) anlık hava durumunun yanı sıra internetten otomatik olarak **o şehrin gerçek HD videolarını ve ikonik manzaralarını** çeker (kutudan çıktığı anda `$0` anahtarsız Wikimedia Commons HD `.webm` videoları & 1920p manzaraları, opsiyonel `$0` `PEXELS_API_KEY` ile 1080p stok videolar ve opsiyonel `GEMINI_API_KEY` ile SHA-256 disk önbellekli + günlük FinOps tavanlı **🍌 Nano Banana `gemini-nano-banana-2.1`** fotogerçekçi AI sahne üretimi). Üzerine 60 FPS cama süzülen yağmur damlaları, şimşek, kar ve Ken Burns kamera hareketi bindirerek `#000000` optik siyah kemer içinde duvarda süzülür.
2. **🪟 Sahte Pencere Koleksiyonu:** *Cyberpunk Tokyo Yağmuru*, *İsviçre Alpleri Gece Treni*, *Uluslararası Uzay İstasyonu (ISS)*, *Akdeniz Gün Batımı* ve *Kuzey Işıkları Dağ Kulübesi*.
3. **🎵 60 FPS Müzik Görselleştirici:** 4 farklı gerçek zamanlı shader sahnesi (*Warp Neon Tünel*, *Süpernova Mandala*, *Synthwave Ekolayzer*, *Parçacık Fırtınası*), 3 dahili sentezleyici ritim motoru ve canlı mikrofon FFT senkronu.
4. **🎨 QR Kodlu Ortak Duvar Çizimi & Çift Dilli "Çiz-Bil" (TR / EN):** Duvardaki QR kodu okutan herkes kendi telefonundan aynı anda 100 inçlik duvara neon fırçalarla resim çizebilir veya **120+ Türkçe & İngilizce gizli kelimeyle Çiz & Bil (Pictionary)** oynayabilir (otomatik `Screen Wake Lock` ekran uyanık tutma ve `sessionToken` skor/renk kurtarma korumalı).
5. **🔫 Telefon Işık Tabancası (Light Gun):** Telefonunuzu duvara doğrultarak (Jiroskop veya 120Hz Lazer Dokunmatik Ped ile) uçan neon ördekleri ve dronları vurabileceğiniz çok oyunculu nişan arenası.
- **❄️ Kar Yağışı & Kış Penceresi Katmanı (Tüm Sahnelerin Üzerinde):** Herhangi bir şehir, pencere veya modun üzerinde akan 60 FPS 3 katmanlı `arctic-dark` paralaks kar taneleri ve hafif cam kırağı köşe parıltısı — Aralık–Şubat aylarında kendiliğinden açılır (`WINTER_SNOW_DEFAULT=auto`) ve telefon kumandasından tek dokunuşla anında açılıp kapatılır.

## 🚀 Hızlı Başlangıç

```bash
git clone https://github.com/huseyinyalciinn/projector-living-wall-studio.git
cd projector-living-wall-studio
npm install
npm start
```

- **Windows'ta:** Klasördeki `Projeksiyonu_Baslat.bat` dosyasına çift tıklayabilirsiniz.
- **Projektör / TV tarayıcısında:** `http://<BILGISAYAR_IP>:3080/` adresini açın.
- **Telefonlarda:** Duvardaki QR kodu okutun (veya `http://<BILGISAYAR_IP>:3080/phone` adresine girin).

> **Windows Güvenlik Duvarı notu:** İlk çalıştırmada Node.js için **Özel Ağlar (Private Networks)** iznini onaylamanız telefonların bağlanabilmesi için yeterlidir.

## 🧪 Doğrulama Testi

Kendi geçici test sunucusunu otomatik başlatıp durduran 21 senaryolu WebSocket, i18n, kış atmosferi ve güvenlik test paketini çalıştırmak için:

```bash
npm test
```

## 🌤️ Hava Durumu Atfı & Ticari Dağıtım Kapısı

- Portal modundaki canlı hava durumu [Open-Meteo](https://open-meteo.com/) üzerinden **CC BY 4.0** lisansı ile sağlanır (*Weather data by Open-Meteo.com*, yalnızca ticari olmayan kullanım içindir).
- Dış hava durumu isteklerini tamamen kapatmak için `WEATHER_PROVIDER=off` (varsayılan: `open-meteo`) ortam değişkeni kullanılabilir. **Ticari dağıtımlarda `WEATHER_PROVIDER=off` kullanılması zorunludur.**

---

👨‍💻 **Hüseyin Yalçın tarafından geliştirilmiştir** · Lisans: [MIT](../LICENSE)
🌐 [yalcinailesi.org.tr](https://yalcinailesi.org.tr) · 𝕏 [@Huseyinyallcin](https://x.com/Huseyinyallcin) · 💻 [GitHub](https://github.com/huseyinyalciinn) · ✉️ [huseyinyalciinn@gmail.com](mailto:huseyinyalciinn@gmail.com)
