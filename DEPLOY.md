# النشر (deploy)

الموقع يحتاج خادم Node يعمل، لأن نداءات Gemini والمفتاح كلها على الخادم.
GitHub Pages وحده لا يكفي.

## 1) رفع الكود إلى GitHub

    git remote add origin https://github.com/<user>/nusakh.git
    git push -u origin main

المستودع لا يحتوي أي سر: `data/` و`.env` مستثناة في `.gitignore`.

## 2) خدمة مجانية على Render

1. render.com → New → Blueprint (أو Web Service) واختر المستودع.
2. Runtime: Node. Start command: `node server.js`.
3. أضف متغيّرات البيئة:
   - `GEMINI_API_KEY` = مفتاح Gemini (لا يُكتب في الكود).
   - `OWNER_PASSWORD` = كلمة مرور المالك التي ستدخل بها أنت وحدك.
   - `HOST` = `0.0.0.0`
4. Deploy، ثم افتح الرابط.

ملاحظات:
- على الخطة المجانية نظام الملفات مؤقت: قاعدة `data/copies.db` تُعاد عند كل إعادة نشر.
  النسخ والمحادثات تبقى ما دامت الخدمة تعمل. لتثبيتها لاحقًا: قرص دائم (disk) أو قاعدة خارجية.
- المفتاح على الخادم يُقرأ من `GEMINI_API_KEY`، وصفحة الإعدادات تعرض «متصل (من إعدادات الخادم)».
- لا تضع المفتاح في المستودع ولا في أي ملف يُرفع.
