/**
 * Serverless Function Vercel: /api/chat
 * Tugas UAS Pengantar Big Data - Arifki Nurkholis (251011701011)
 *
 * Berjalan di sisi server Vercel untuk memanggil OpenRouter API
 * sehingga OPENROUTER_API_KEY tetap aman dan tidak pernah terlihat di browser.
 */

const FALLBACK_FREE_MODELS = [
    'openrouter/free',
    'meta-llama/llama-3.3-70b-instruct:free',
    'google/gemma-3-27b-it:free',
    'mistralai/mistral-small-3.1-24b-instruct:free',
];

module.exports = async function handler(req, res) {
    if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        return res.status(405).json({
            error: 'Metode tidak diizinkan. Gunakan permintaan POST.',
        });
    }

    const apiKey = (process.env.OPENROUTER_API_KEY || '').trim();
    const configuredModel = (process.env.OPENROUTER_MODEL || 'openrouter/free').trim();

    if (!apiKey) {
        return res.status(500).json({
            error: 'OPENROUTER_API_KEY belum diatur pada Environment Variables Vercel.',
        });
    }

    try {
        const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});

        const namaProduk = String(body.namaProduk || '').trim();
        const kategori = String(body.kategori || 'Produk UMKM').trim();
        const keunggulan = String(body.keunggulan || '').trim();
        const platform = String(body.platform || 'Marketplace & Media Sosial').trim();
        const gayaBahasa = String(body.gayaBahasa || 'Ramah dan Persuasif').trim();
        const harga = String(body.harga || '').trim();

        if (!namaProduk || !keunggulan) {
            return res.status(400).json({
                error: 'Nama produk dan keunggulan/bahan utama wajib diisi.',
            });
        }

        if (namaProduk.length > 150 || keunggulan.length > 800) {
            return res.status(400).json({
                error: 'Teks masukan terlalu panjang. Ringkas detail produk Anda.',
            });
        }

        const systemPrompt = [
            'Kamu adalah copywriter profesional khusus UMKM Indonesia.',
            'Tugasmu adalah membuat teks pemasaran produk dalam Bahasa Indonesia yang menarik, jujur, rapi, dan siap pakai.',
            'Gunakan hanya fakta produk yang diberikan pengguna dan jangan mengarang klaim palsu.',
            'Susun jawaban dengan 4 bagian jelas berikut:',
            '1. JUDUL PRODUK: Satu judul menarik dan ramah pencarian.',
            '2. DESKRIPSI PRODUK: Dua paragraf singkat yang menjelaskan manfaat dan kenyamanan produk.',
            '3. KEUNGGULAN UTAMA: Daftar 3 sampai 5 poin keunggulan produk.',
            '4. CAPTION PROMOSI & TAGAR: Caption singkat disertai ajakan membeli (call-to-action) dan 5 tagar relevan.',
        ].join(' ');

        const userPrompt = [
            'Tolong buatkan deskripsi produk dan caption promosi untuk produk UMKM berikut:',
            `- Nama Produk: ${namaProduk}`,
            `- Kategori: ${kategori}`,
            harga ? `- Kisaran Harga: ${harga}` : null,
            `- Bahan / Keunggulan Utama: ${keunggulan}`,
            `- Platform Tujuan: ${platform}`,
            `- Gaya Bahasa: ${gayaBahasa}`,
        ]
            .filter(Boolean)
            .join('\n');

        const candidateModels = [
            configuredModel,
            ...FALLBACK_FREE_MODELS.filter((m) => m !== configuredModel),
        ];

        let lastErrorText = 'Gagal menghubungi model AI di OpenRouter.';
        let lastStatus = 502;

        for (const modelId of candidateModels) {
            const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${apiKey}`,
                    'Content-Type': 'application/json',
                    'HTTP-Referer': process.env.VERCEL_URL
                        ? `https://${process.env.VERCEL_URL}`
                        : 'https://uas-arifki.vercel.app',
                    'X-Title': 'LarisinAI - UAS Pengantar Big Data',
                },
                body: JSON.stringify({
                    model: modelId,
                    messages: [
                        { role: 'system', content: systemPrompt },
                        { role: 'user', content: userPrompt },
                    ],
                    temperature: 0.7,
                    max_tokens: 750,
                }),
            });

            const data = await response.json().catch(() => ({}));

            if (response.ok && data.choices && data.choices[0]?.message?.content) {
                return res.status(200).json({
                    reply: data.choices[0].message.content.trim(),
                    model: data.model || modelId,
                });
            }

            lastStatus = response.status;
            lastErrorText =
                data?.error?.message ||
                `Model ${modelId} sedang sibuk (HTTP ${response.status}).`;

            if (response.status === 401 || response.status === 403) {
                return res.status(response.status).json({
                    error: 'API key OpenRouter tidak valid atau tidak memiliki akses. Periksa OPENROUTER_API_KEY di Vercel.',
                });
            }
        }

        return res.status(lastStatus).json({
            error: `Maaf, layanan model AI sedang penuh: ${lastErrorText}`,
        });
    } catch (err) {
        return res.status(500).json({
            error: 'Terjadi kesalahan pada server saat memproses permintaan AI.',
        });
    }
};
