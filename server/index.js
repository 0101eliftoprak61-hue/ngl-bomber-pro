const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;

// Render Environment Variables (Ortam Değişkenleri) üzerinden ayarlanabilir değerler
const TARGET_USERNAME = process.env.TARGET_USERNAME || 'hedef_kullanici_adi';
const INTERVAL_MS = parseInt(process.env.INTERVAL_MS, 10) || 5000; // Varsayılan: 5 saniyede bir
const IS_ACTIVE = process.env.IS_ACTIVE !== 'false'; // Varsayılan: true (aktif)

// Mesaj listesini yükle
let messages = ["Merhaba!", "Nasılsın?", "Selam!"];
try {
    const messagesPath = path.join(__dirname, 'messages.json');
    if (fs.existsSync(messagesPath)) {
        const rawData = fs.readFileSync(messagesPath, 'utf8');
        const parsed = JSON.parse(rawData);
        if (Array.isArray(parsed) && parsed.length > 0) {
            messages = parsed;
        }
    }
} catch (err) {
    console.error('messages.json okunurken hata oluştu, varsayılan mesajlar kullanılacak:', err.message);
}

// İstatistik takibi
let stats = {
    sentCount: 0,
    errorCount: 0,
    lastStatus: 'Bekleniyor...',
    startedAt: new Date().toISOString()
};

// Tekil gönderim fonksiyonu (Server-Side)
async function sendAnonymousMessage() {
    if (!IS_ACTIVE || !TARGET_USERNAME || TARGET_USERNAME === 'hedef_kullanici_adi') {
        stats.lastStatus = 'Durduruldu veya TARGET_USERNAME ayarlanmadı.';
        return;
    }

    const randomMessage = messages[Math.floor(Math.random() * messages.length)];
    const deviceId = crypto.randomUUID();

    try {
        const response = await fetch('https://ngl.link/api/submit', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Origin': 'https://ngl.link',
                'Referer': `https://ngl.link/${TARGET_USERNAME}`
            },
            body: new URLSearchParams({
                username: TARGET_USERNAME,
                question: randomMessage,
                deviceId: deviceId,
                gameSlug: '',
                referrer: ''
            })
        });

        if (response.ok) {
            stats.sentCount++;
            stats.lastStatus = `Başarılı (${new Date().toLocaleTimeString()}) - Mesaj: "${randomMessage}"`;
            console.log(`[+] Gönderildi (${stats.sentCount}): ${TARGET_USERNAME} -> ${randomMessage}`);
        } else {
            stats.errorCount++;
            stats.lastStatus = `Hata Kodu: ${response.status} (${new Date().toLocaleTimeString()})`;
            console.warn(`[!] Başarısız (${response.status}): Hız sınırına (rate-limit) takılmış olabilir.`);
        }
    } catch (error) {
        stats.errorCount++;
        stats.lastStatus = `Bağlantı Hatası: ${error.message}`;
        console.error('[X] İstek hatası:', error.message);
    }
}

// Kullanıcı arayüzü olmadan durum kontrolü (Render Health Check & UptimeRobot için)
app.get('/', (req, res) => {
    res.status(200).json({
        status: 'running',
        mode: 'server-side-only',
        target: TARGET_USERNAME,
        intervalMs: INTERVAL_MS,
        stats
    });
});

// Sunucuyu başlat ve arka plan döngüsünü tetikle
app.listen(PORT, () => {
    console.log(`Sunucu ${PORT} portunda çalışıyor.`);
    console.log(`Hedef: ${TARGET_USERNAME} | Aralık: ${INTERVAL_MS}ms`);
    
    // İlk isteği hemen at ve ardından döngüye al
    sendAnonymousMessage();
    setInterval(sendAnonymousMessage, INTERVAL_MS);
});
