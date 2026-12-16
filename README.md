# کیمیاسرد

دامنهٔ موردنظر: `https://kimiasar.ir/`

## انتشار روی Vercel

این مخزن برای انتشار مستقیم روی Vercel آماده است: فایل‌های سایت از ریشهٔ مخزن ارائه می‌شوند و توابع ورود در پوشهٔ `api/` قرار دارند. در Vercel مخزن GitHub را به‌عنوان پروژه‌ای با **Framework Preset: Other** و **Root Directory: `.`** وارد کنید. برای دامنهٔ اصلی، `kimiasar.ir` را در تنظیمات پروژهٔ Vercel اضافه و دستورهای DNS نمایش‌داده‌شدهٔ Vercel را در سرویس مدیریت دامنه اعمال کنید. سایت تا زمانی که این مراحل و انتشار انجام نشده‌اند عمومی نیست.

## ورود با GitHub

در GitHub به **Settings → Developer settings → OAuth Apps** بروید و یک OAuth App بسازید. پس از افزودن دامنهٔ اصلی به Vercel، مقدار **Authorization callback URL** را دقیقاً این قرار دهید:

`https://kimiasar.ir/api/github-callback`

در Vercel از **Project → Settings → Environment Variables** متغیرهای زیر را برای محیط **Production** تعریف کنید. اگر از دامنهٔ موقت Vercel استفاده می‌کنید، به‌جای `https://kimiasar.ir` از `https://<project>.vercel.app` استفاده کنید و همان میزبان را در تمام نشانی‌ها به کار ببرید.

| متغیر | مقدار |
|---|---|
| `GITHUB_CLIENT_ID` | Client ID اپلیکیشن OAuth گیت‌هاب |
| `GITHUB_CLIENT_SECRET` | Client secret همان اپلیکیشن |
| `GITHUB_REDIRECT_URI` | `https://kimiasar.ir/api/github-callback` (یا callback دامنهٔ Vercel انتخاب‌شده) |
| `SITE_URL` | `https://kimiasar.ir` (یا origin دامنهٔ Vercel انتخاب‌شده، بدون مسیر) |
| `SESSION_SECRET` | مقدار تصادفی محرمانه با حداقل ۳۲ بایت |

`GITHUB_REDIRECT_URI` باید دقیقاً با **Authorization callback URL** در GitHub برابر باشد و origin آن با `SITE_URL` یکسان باشد. برای تولید `SESSION_SECRET` از مولد امنی مانند `openssl rand -base64 48` استفاده کنید. مقادیر محرمانه را فقط در تنظیمات محیطی Vercel وارد کنید؛ آن‌ها را در مخزن، کد سمت مرورگر یا فایل‌های عمومی قرار ندهید. پس از ثبت تنظیمات، دوباره Deploy کنید تا متغیرها اعمال شوند. در صورت نیاز به آزمایش Preview، یک OAuth App جداگانه با callback همان دامنهٔ Preview و متغیرهای مختص **Preview** بسازید؛ callback ثابت OAuth معمولاً با دامنه‌های متغیر Preview سازگار نیست.

در تنظیمات پروژهٔ Vercel، نسخهٔ Node.js را روی **22.x** بگذارید. مسیرهای توابع عبارت‌اند از `/api/github-login`، `/api/github-callback`، `/api/github-session` و `/api/github-logout`.

این ورود هویت GitHub را تأیید می‌کند، اما همگام‌سازی حسابی ندارد: پیشرفت درس‌ها و فایل‌ها و پیوندهای معلم در همان مرورگر ذخیره می‌شوند. همگام‌سازی بین کاربران یا دستگاه‌ها به API و فضای ذخیره‌سازی سرور جداگانه نیاز دارد.
