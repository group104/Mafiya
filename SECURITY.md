# Xavfsizlik qoidalari (Mafiya — Tungi Shahar)

## 1. Rollar va o‘yin mantig‘i (faqat 3 rol)
- **Mafiya** (6–7: 1, 8–11: 2, 12–16: 3), **Shifokor** (1), **Aholi** (qolganlar).
- Rol tarqatish (`crypto.randomInt`), taymerlar, ovoz hisoblash va g‘olibni aniqlash **faqat serverda** bajariladi.

## 2. Maxfiylik chegarasi
- Har bir mijozga `projectStateForPlayer` orqali shaxsiy proyeksiya yuboriladi.
- Boshqa o‘yinchilarning `role` maydoni mijozga **hech qachon yuborilmaydi** (faqat mafiya sheriklari bir-birini ko‘radi va `RESULTS` bosqichida barcha rollar ochiladi).
- Tungi tanlovlar (`nightKillTargetId`, `doctorTargetId`, `lastDoctorTargetId`, `doctorSelfHealUsed`) faqat o‘z egasiga yuboriladi.

## 3. Chat qoidalari
- `public`: Kunduzgi umumiy chat. Tunda yopiq. O‘lganlar **hech qayerda** yoza olmaydi (faqat kuzatadi).
- `mafia`: Faqat tirik `mafia` a'zolari tunda yoza oladi; boshqalar bu xabarlarni server javobida umuman olmaydi.

## 4. Ovozli boshlovchi (TTS) xavfsizligi
- `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION` va `GEMINI_API_KEY` **faqat serverda** (`process.env`) saqlanadi va mijozga hech qachon yuborilmaydi.
- Azure Speech (`uz-UZ-SardorNeural`) sozlanmagan bo‘lsa, server avtomatik ravishda `gemini-3.8-flash-lite-tts` orqali tabiiy o‘zbek ovozini yaratadi.
- `POST /api/tts` faqat ruxsat etilgan doimiy iboralar ro‘yxati hamda `"Bu tunda {ism} halok bo‘ldi"` va `"{ism} ovoz berishda chiqarildi"` shablonlarini qabul qiladi — rol nomi ovozda hech qachon aytilmaydi.
- Doimiy iboralar diskda (`.tts-cache/`), ismli e’lonlar esa server xotirasida keshlanadi.
