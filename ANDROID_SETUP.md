# تطبيق أندرويد لبوابة التواصل المؤسسي

التطبيق يغلّف نفس البوابة (Capacitor 8)، مثل تطبيق iOS تمامًا (`IOS_SETUP.md`). أي تحديث للبوابة ينتقل للتطبيق بعد بناء نسخة جديدة ورفعها.

- **معرّف التطبيق (Package name):** `sa.edu.andalus.portal` (لا يتغير بعد النشر)
- **يدعم:** أندرويد 7 فأحدث (API 24)، والهدف أندرويد 16 (API 36) كما يطلب Google Play
- **الخصائص الأصلية:**
  - الدخول ببصمة الإصبع أو الوجه، وبيانات الدخول في Android Keystore.
  - المشاركة، وشاشة البداية والأيقونة بألوان الهوية.
  - زر الرجوع: يغلق النافذة المفتوحة أولًا، ثم يرجع للصفحة السابقة، ثم يخرج من التطبيق.
  - الإشعارات بعد تجهيز Firebase (الخطوة 4).
- **الأمان:** لا نسخ احتياطي سحابي لبيانات التطبيق، لأنها تحمل جلسة دخول الموظف.

## 1. التجهيز (مرة واحدة، على Windows أو Mac)
1. ثبّت **Android Studio** من developer.android.com/studio وافتحه مرة. يثبّت معه Android SDK وJava.
2. ثبّت Node.js 22 وpnpm (`npm i -g pnpm`).
3. نزّل المستودع:
   ```bash
   git clone https://github.com/alandalussedu/--communications-portal.git
   cd -- --communications-portal
   pnpm install
   ```

## 2. بناء التطبيق وفتحه (بعد كل تحديث)
```bash
git pull
pnpm install
npx vite build --mode android
npx cap sync android
npx cap open android
```
`--mode android` يقرأ `.env.android`، وفيه مفتاح تشغيل الإشعارات فقط. البناء العادي للموقع يبقى `npx vite build`.

**للتجربة على جوالك:**
1. فعّل «خيارات المطوّر» و«تصحيح USB» في الجوال.
2. وصّله بالكابل، واختره من أعلى Android Studio، ثم ▶.

## 3. مفتاح التوقيع (مرة واحدة)
Google Play يطلب أن تكون كل نسخة موقّعة بمفتاح الرفع نفسه.
1. في Android Studio: **Build**، ثم **Generate Signed App Bundle or APK**، ثم **Android App Bundle**، ثم **Create new…**.
2. احفظ ملف المفتاح (`.jks`) وكلمتي المرور في مكان آمن خارج المستودع، مع نسخة احتياطية.
3. **لا ترسل الملف ولا كلمات المرور في أي محادثة، ولا تضعها في المستودع.** المستودع يتجاهل `*.jks` و`keystore.properties` تلقائيًا.

اختياري، للبناء من سطر الأوامر: أنشئ `android/keystore.properties` على جهازك فقط:
```
storeFile=/المسار/الكامل/portal-upload.jks
storePassword=...
keyAlias=upload
keyPassword=...
```
ثم ابنِ بهذا الأمر من مجلد `android`:
```bash
./gradlew bundleRelease
```
الملف الناتج: `android/app/build/outputs/bundle/release/app-release.aab`.

## 4. الإشعارات عبر Firebase (مرة واحدة)
بدون هذه الخطوة يعمل التطبيق كاملًا، لكن بلا إشعارات على أندرويد.
1. **مشروع Firebase:**
   - افتح console.firebase.google.com، وأنشئ مشروعًا (مثل «Andalus Portal»). Google Analytics غير لازم.
   - من **Add app**، ثم **Android**: الـ Package name هو `sa.edu.andalus.portal`. سجّل التطبيق.
2. **ملف الإعدادات:** نزّل `google-services.json` وضعه في `android/app/`.
   - المستودع يتجاهله، فيبقى على جهاز البناء وحده.
3. **تشغيل الإشعارات في التطبيق:** في `.env.android` غيّر `VITE_ANDROID_PUSH=off` إلى `on`، ثم ابنِ من جديد (الخطوة 2).
   - **انتبه:** لا تجعلها `on` قبل وضع الملف، لأن التطبيق يتوقف عند طلب الإشعارات.
4. **مفتاح الإرسال للخادم:**
   - في Firebase افتح **Project settings**، ثم **Service accounts**، ثم **Generate new private key**. ينزل ملف JSON.
   - في Supabase افتح Edge Functions، ثم Secrets، وأضف:

     | الاسم | القيمة |
     |---|---|
     | `FCM_SERVICE_ACCOUNT` | محتوى ملف JSON كاملًا |

   - **لا ترسل الملف في أي محادثة، ولا تضعه في المستودع.** احذفه من جهازك بعد إضافته.
5. **جدول الأجهزة ودالة الإرسال:** إن لم تُنفَّذ بعد، نفّذ الخطوة 5 في `IOS_SETUP.md`:
   - شغّل `supabase/push_tokens.sql`.
   - انشر `send-push`.
   - الدالة نفسها ترسل لآيفون عبر Apple ولأندرويد عبر Firebase. المنصّة التي لم تُضف مفاتيحها تُتخطّى وتظهر في نتيجة الإرسال.

**للتجربة:** ادخل التطبيق واسمح بالإشعارات. ثم من البوابة: حسابي، ثم إدارة المستخدمين، ثم «إرسال إشعار».

## 5. Google Play Console
1. **حساب المطوّر:**
   - من play.google.com/console سجّل حساب **منظمة** باسم الشركة (رسوم لمرة واحدة).
   - حساب المنظمة يطلب رقم **D-U-N-S** للشركة.
   - الحساب الشخصي الجديد يُلزَم باختبار مغلق مع 12 مختبِرًا لمدة 14 يومًا قبل النشر العام، وحساب المنظمة لا يُلزَم بذلك.
2. **Create app:**
   - الاسم: «بوابة التواصل المؤسسي»
   - اللغة الافتراضية: العربية
   - النوع: App · مجاني
3. **أول رفع:** من **Testing**، ثم **Internal testing**، ثم Create release.
   - وافق على **Play App Signing**: Google يحفظ مفتاح التوقيع النهائي، ومفتاحك يصير مفتاح رفع يمكن استبداله إن ضاع.
   - ارفع ملف `.aab`.
   - أضف بريد زملائك مختبِرين، وأرسل لهم رابط الاشتراك.
4. **بيانات المتجر:**
   - **Privacy policy:** https://alandalussedu.github.io/--communications-portal/privacy.html
   - **الدعم:** https://alandalussedu.github.io/--communications-portal/support.html
   - **الفئة:** Business
   - **صور المتجر:** الأيقونة 512×512 من `public/icons/icon-512.png`، وصورة عرض 1024×500، ولقطتان من الجوال على الأقل.
5. **App content:**
   - **Data safety:**
     - تُجمع **الاسم ورقم الجوال**، و**معرّفات الجهاز** (رمز الإشعارات).
     - الغرض: App functionality. لا مشاركة مع أي جهة.
     - البيانات مشفّرة أثناء النقل، ويمكن طلب الحذف (الطريقة في صفحة الخصوصية).
   - **Ads:** لا · **Target audience:** 18 فأكثر · **Content rating:** املأ الاستبيان (أداة عمل بلا محتوى حساس).
   - **App access:** «All or some functionality is restricted».
     - أدخل رقم جوال وكلمة مرور لحساب مراجِع بدور «مسؤول تواصل». أنشئه من إدارة المستخدمين، وأوقفه بعد الاعتماد.
     - اكتب في الملاحظات: «تطبيق داخلي لموظفي شركة الأندلس التعليمية. الحسابات تنشئها الإدارة. الأقسام العامة تعمل بلا دخول.»
6. **التوزيع لموظفي الشركة فقط:**
   - **الأبسط:** إبقاء التطبيق على **Internal testing**، وحدّها 100 مختبِر.
   - **أو Closed testing:** قائمة بريد أو مجموعة Google.
   - **أو تطبيق خاص (Private app)** عبر Managed Google Play، إن كانت أجهزة الموظفين مُدارة بحساب Google Workspace للشركة.
   - النشر العام (Production) ممكن أيضًا، لأن التطبيق لا يُستخدم بلا حساب تنشئه الإدارة.

## 6. كل نسخة جديدة
1. في `android/app/build.gradle` زِد `versionCode` بواحد، وغيّر `versionName` (مثل `1.1`). Google Play يرفض رقمًا مكررًا.
2. نفّذ الخطوة 2، ثم أنشئ ملف `.aab` موقّعًا (الخطوة 3)، وارفعه في الإصدار المطلوب.
