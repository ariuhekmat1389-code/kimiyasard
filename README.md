# کیمیاسرد

دامنه اصلی: `https://kimiasar.ir/`

## انتشار

پوشه این سایت را به Netlify یا هر سرویس استاتیک متصل کنید و دامنه را روی آن تنظیم کنید.

برای Google Sign-In:

1. یک OAuth 2.0 Client ID از نوع Web application در Google Cloud Console بسازید.
2. نشانی‌های این دامنه را در Authorized JavaScript origins اضافه کنید:
   - `https://kimiasar.ir`
   - نشانی آزمایشی میزبان
3. مقدار `window.KIMIASAR_GOOGLE_CLIENT_ID` را در `config.js` قرار دهید.

اطلاعات درس‌ها، پیشرفت و محتوای معلم در مرورگر ذخیره می‌شود. برای سایت چندکاربری واقعی، API و دیتابیس سمت سرور لازم است.
