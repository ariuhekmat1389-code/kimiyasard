# کیمیاسرد

دامنه اصلی: `https://kimiasar.ir/`

## انتشار

برای فعال‌بودن ورود GitHub، سایت را روی Netlify منتشر کنید تا Netlify Functions هم اجرا شوند. میزبان استاتیک دیگری به یک سرویس توابع سمت سرور سازگار و پیکربندی جداگانه نیاز دارد.

## ورود با GitHub

ورود و ساخت حساب با GitHub از طریق Netlify Functions انجام می‌شود. در GitHub به **Settings → Developer settings → OAuth Apps** بروید و یک OAuth App بسازید. برای انتشار اصلی، مقدار **Authorization callback URL** را دقیقاً این نشانی قرار دهید:

`https://kimiasar.ir/.netlify/functions/github-callback`

در تنظیمات محیطی Netlify این متغیرها را تعریف کنید؛ `GITHUB_CLIENT_SECRET` و `SESSION_SECRET` فقط باید در محیط سرور باشند و هرگز در فایل‌های سایت قرار نگیرند:

| متغیر | مقدار |
|---|---|
| `GITHUB_CLIENT_ID` | Client ID اپلیکیشن OAuth گیت‌هاب |
| `GITHUB_CLIENT_SECRET` | Client secret همان اپلیکیشن |
| `GITHUB_REDIRECT_URI` | نشانی callback بالا |
| `SITE_URL` | `https://kimiasar.ir` |
| `SESSION_SECRET` | مقدار تصادفی و محرمانه با حداقل ۳۲ بایت |

برای ساخت `SESSION_SECRET` از یک مولد امن مانند `openssl rand -base64 48` استفاده کنید و مقدار را فقط در متغیرهای محیطی Netlify نگه دارید.

آدرس callback اپ GitHub و `GITHUB_REDIRECT_URI` باید یکسان باشند. برای دامنهٔ آزمایشی یا اجرای محلی با `netlify dev`، از OAuth App جداگانه با callback همان محیط استفاده کنید. در سایت عمومی HTTPS لازم است؛ HTTP فقط برای `localhost` مجاز است.

این ورود هویت GitHub را تأیید می‌کند، اما همگام‌سازی حسابی ندارد: پیشرفت درس‌ها و فایل‌ها و پیوندهای معلم در همان مرورگر ذخیره می‌شوند. همگام‌سازی بین کاربران یا دستگاه‌ها به API و فضای ذخیره‌سازی سرور جداگانه نیاز دارد.
