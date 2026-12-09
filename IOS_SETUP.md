# تطبيق iOS لبوابة التواصل المؤسسي

التطبيق يغلّف نفس البوابة (Capacitor 8). أي تحديث للبوابة ينتقل للتطبيق بعد بناء نسخة جديدة ورفعها. تطبيق أندرويد من المشروع نفسه، ودليله في `ANDROID_SETUP.md`.

- **معرّف التطبيق (Bundle ID):** `sa.edu.andalus.portal` (في `capacitor.config.ts`، ولا يتغير بعد النشر)
- **يدعم:** iPhone وiPad · iOS 15 فأحدث
- **الخصائص الأصلية:** الإشعارات الفورية، والدخول ببصمة الوجه أو الإصبع، ومشاركة روابط المكتبة، وشاشة البداية وشريط الحالة بألوان الهوية.

## 1. التجهيز على جهاز Mac (مرة واحدة)
1. ثبّت أحدث **Xcode** من App Store وافتحه مرة لقبول الشروط.
2. ثبّت Node.js 22 وpnpm (`npm i -g pnpm`).
3. نزّل المستودع:
   ```bash
   git clone https://github.com/alandalussedu/--communications-portal.git
   cd -- --communications-portal
   pnpm install
   ```

## 2. بناء التطبيق وفتحه في Xcode (بعد كل تحديث)
```bash
git pull
pnpm install
npx vite build
npx cap sync ios
npx cap open ios
```

## 2ب. البناء السحابي بلا Xcode على الجهاز (GitHub Actions)
يبني التطبيق على جهاز macOS من GitHub ويرفعه إلى TestFlight (`.github/workflows/ios.yml`)، فلا يلزم Xcode ولا مساحة على جهازك. المستودع عام، فدقائق macOS مجانية.

**مرة واحدة:**
1. سجّل جهاز iPhone واحدًا على الأقل في developer.apple.com ← Devices (الـ UDID من Finder بعد توصيل الجوال: اضغط السطر الرمادي تحت اسمه). بدونه يفشل البناء بـ «Your team has no devices». **أُنجز:** جوال المدير مسجّل.
2. سجّل المعرّف `sa.edu.andalus.portal` في developer.apple.com ← Certificates, IDs & Profiles ← Identifiers، وفعّل فيه **Push Notifications**.
3. أنشئ التطبيق في App Store Connect (الخطوة 1 من القسم 6).
4. **مفتاح App Store Connect API:** App Store Connect ← Users and Access ← Integrations ← App Store Connect API ← Team Keys ← **+**. الاسم «GitHub iOS»، والصلاحية **Admin** (يلزم للتوقيع التلقائي السحابي). نزّل ملف `.p8` (مرة واحدة فقط) وسجّل **Key ID** و**Issuer ID** من الصفحة نفسها.
5. في GitHub: المستودع ← Settings ← Secrets and variables ← Actions ← New repository secret، وأضف بنفسك:

   | الاسم | القيمة |
   |---|---|
   | `ASC_KEY_ID` | Key ID |
   | `ASC_ISSUER_ID` | Issuer ID |
   | `ASC_KEY_P8` | محتوى ملف `.p8` كاملًا، بما فيه سطرا BEGIN وEND |
   | `APPLE_TEAM_ID` | Team ID من صفحة Membership |

   **لا ترسل شيئًا منها في محادثة ولا تضعه في المستودع.**

**أُنجز كل ما سبق في 3 ديسمبر 2026:** أول نسخة (البناء 3) في TestFlight، ومجموعة المختبرين الداخليين «الفريق» بتوزيع تلقائي (كل بناء جديد يصلها وحده)، وأول مختبر فيها حساب أحمد الحطيبي (Admin في الفريق).

**كل نسخة:** Actions ← **iOS TestFlight** ← Run workflow (نحو 15 دقيقة). رقم البناء = رقم التشغيل تلقائيًا. بعد أن تعالجها Apple تصل مجموعة «الفريق» وتظهر في تطبيق TestFlight. لإضافة مختبر: يُضاف أولًا في Users and Access ثم إلى المجموعة.

**نسخة متجر بلا TestFlight (منذ 9 ديسمبر 2026):** في Run workflow فعّل الخيار «قدّم النسخة لمراجعة Apple بعد الرفع». بعد الرفع ينتظر سير العمل انتهاء معالجة البناء، ثم يرفع نصوص `fastlane/metadata` (ومعها «ما الجديد» في `release_notes.txt`) ويقدّم النسخة المكتوبة في `MARKETING_VERSION` للمراجعة. ولتقديم بناء مرفوع سابقًا دون بناء جديد: Actions ← **iOS submit for review** ← رقم البناء. الإصدار بعد الموافقة يدوي من App Store Connect. ارفع `MARKETING_VERSION` (مثل 1.0.2) واكتب `release_notes.txt` قبل كل نسخة متجر جديدة.

**التحديث المباشر (منذ النسخة 1.0.1):** تعديلات الواجهة (الصفحات والشكل والإصلاحات) تصل التطبيق من الموقع بلا متجر: كل نشر للموقع يكتب `app/update.json`، والتطبيق ينزّل الملفات المتغيرة فقط ويطبّقها عند خروجه إلى الخلفية (`src/lib/liveUpdate.ts`). نسخة المتجر تلزم فقط لتغيير أصلي: إضافة plugin أو إذن أو أيقونة أو شاشة البداية، وحينها ارفع `MIN_NATIVE` في `tools/app_update.mjs` إلى رقم النسخة الجديدة.

**ابتداءً من أبريل 2027** تشترط Apple البناء بـ iOS 27 SDK (Xcode 27)، والبناء يستخدم Xcode الافتراضي في `macos-26` (26.6 حاليًا)؛ إن رُفض الرفع حينها فاختر Xcode 27 في الملف أو انقل إلى صورة أحدث.

## 3. التوقيع والقدرات في Xcode (مرة واحدة)
1. من القائمة الجانبية اختر **App**، ثم الهدف **App**، ثم تبويب **Signing & Capabilities**.
2. **Team:** اختر حسابك في Apple Developer، وأبقِ «Automatically manage signing» مفعّلًا.
3. تأكد أن **Bundle Identifier** هو `sa.edu.andalus.portal`.
4. اضغط **+ Capability** وأضف **Push Notifications**.
5. أضف أيضًا **Background Modes** وفعّل **Remote notifications**.

للتجربة على جوالك: وصّله بالكابل، واختره من أعلى Xcode، ثم ▶.

## 4. مفتاح الإشعارات من Apple (مرة واحدة)
1. افتح developer.apple.com، ثم Account، ثم **Certificates, IDs & Profiles**، ثم **Keys**، ثم **+**.
2. اكتب اسمًا مثل «Portal APNs»، وفعّل **Apple Push Notifications service (APNs)**، ثم Continue، ثم Register.
3. نزّل ملف `.p8`. **ينزل مرة واحدة فقط، احفظه في مكان آمن.**
4. سجّل **Key ID** من نفس الصفحة، و**Team ID** من صفحة Membership.
5. **لا ترسل الملف ولا المفاتيح في أي محادثة، ولا تضعها في المستودع.**

## 5. Supabase (مرة واحدة)
**أُنجز في 3 ديسمبر 2026:** جدول `push_tokens` أُنشئ ودالة `send-push` نُشرت (`verify_jwt` مغلق لأن الدالة تتحقق بنفسها وتقصر الإرسال على مدير المنصة). **المتبقي الخطوة 3 فقط: الأسرار.** إلى أن تُضاف ترد الدالة «الإشعارات غير مهيأة بعد».
1. **الجدول:** افتح SQL Editor في Supabase، والصق محتوى `supabase/push_tokens.sql`، ثم Run. *(أُنجز)*
2. **دالة الإرسال `send-push`:** *(أُنجزت)*
   - **إما من Terminal على الـ Mac:**
     ```bash
     brew install supabase/tap/supabase
     supabase login
     supabase functions deploy send-push --project-ref mzuqpvqqkdolseglgvfy
     ```
   - **أو من لوحة Supabase:** Edge Functions، ثم Deploy a new function، ثم Via Editor. سمِّها `send-push` والصق محتوى `supabase/functions/send-push/index.ts`.
3. **الأسرار:** Edge Functions، ثم Secrets. أضف:

   | الاسم | القيمة |
   |---|---|
   | `APNS_KEY_ID` | Key ID من الخطوة 4 |
   | `APNS_TEAM_ID` | Team ID |
   | `APNS_BUNDLE_ID` | `sa.edu.andalus.portal` |
   | `APNS_PRIVATE_KEY` | محتوى ملف `.p8` كاملًا، بما فيه سطرا BEGIN وEND |

الدالة نفسها ترسل لأندرويد أيضًا عبر Firebase بعد إضافة `FCM_SERVICE_ACCOUNT` (الخطوة 4 في `ANDROID_SETUP.md`).

**للتجربة:** ادخل التطبيق واسمح بالإشعارات. ثم من البوابة: حسابي، ثم إدارة المستخدمين، ثم «إرسال إشعار».

## 6. App Store Connect
1. **Apps، ثم + New App:**
   - المنصة: iOS
   - الاسم: «بوابة التواصل المؤسسي» (إن كان مستخدمًا فجرّب «بوابة الأندلس للتواصل»)
   - اللغة الأساسية: Arabic
   - Bundle ID: `sa.edu.andalus.portal`
   - SKU: `andalus-portal-1`
2. **رفع نسخة:** في Xcode اختر «Any iOS Device (arm64)»، ثم Product، ثم Archive، ثم Distribute App، ثم App Store Connect، ثم Upload.
3. **TestFlight:** أضف نفسك وزملاءك مختبِرين داخليين، وثبّتوا تطبيق TestFlight وجرّبوا.
4. **بيانات المتجر:**
   - **Privacy Policy URL:** https://alandalussedu.github.io/--communications-portal/privacy.html
   - **Support URL:** https://alandalussedu.github.io/--communications-portal/support.html
   - **الفئة:** Business · **التصنيف العمري:** 4+
   - **App Privacy:** Contact Info، ثم Name وPhone Number. الغرض: App Functionality. مرتبطة بالمستخدم. **لا** تتبّع.
   - **Export Compliance:** لا يوجد تشفير خاص (مضبوط في Info.plist).
5. **App Review Information:**
   - فعّل «Sign-in required»، وأدخل رقم جوال وكلمة مرور لحساب مراجِع بدور «مسؤول تواصل». أنشئه من إدارة المستخدمين، وأوقفه بعد الاعتماد.
   - في الملاحظات اذكر: «تطبيق داخلي لموظفي شركة الأندلس التعليمية. الحسابات تنشئها الإدارة. الأقسام العامة تعمل بلا دخول.»
6. **التوزيع غير المُدرج:**
   - قدّم طلب **Unlisted App Distribution** من موقع Apple Developer قبل الإصدار.
   - اختر في الإصدار «Manually release this version».
