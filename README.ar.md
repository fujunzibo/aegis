<div dir="rtl" lang="ar">

# محفظة Aegis

[中文](README.md) · [English](README.en.md) · [Français](README.fr.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Deutsch](README.de.md) · [العربية](README.ar.md)

محفظة Aegis هي تطبيق Android وإضافة المتصفح لسلسلة Aegis. تدير الأصول العامة، وتوفر أيضا حسابا خاصا: بعد إيداع AEG في الرصيد الخاص، يمكن إرسال مبلغ إلى عنوان خاص أو عنوان عام.

السلسلة والعقود وبراهين الخصوصية موجودة في <https://github.com/simonaeg/AEG>. الوثائق العامة موجودة في <https://www.aegscan.com/docs/>.

## الخصوصية

افتح **الحساب الخاص** في المحفظة وأدخل كلمة مرور المحفظة. تعرض الصفحة العنوان الخاص والرصيد الخاص.

- **إيداع**: انقل AEG من الحساب العام إلى رصيدك الخاص.
- **إرسال**: أدخل العنوان الخاص أو العنوان العام للمستلم، والمبلغ. يمكن أن يكون المبلغ أقل من الرصيد الخاص الحالي. يعود الباقي إلى رصيدك الخاص.
- **تحديث الرصيد**: تفحص المحفظة مجمع الخصوصية. رصيد شبكة الاختبار ورصيد الشبكة الرئيسية منفصلان.

تُنشأ البراهين على هذا الجهاز ثم تُرسل إلى مجمع الخصوصية. مفاتيح العرض ومفاتيح الإنفاق مخفية افتراضيا. لا يُشارك خارجيا سوى العنوان الخاص.

| الشبكة | الشبكة في المحفظة | مجمع الخصوصية |
| --- | --- | --- |
| شبكة الاختبار | Aegis Testnet | `0x375A96D51BA7e96628fF052c0b14a207806F93cd` |
| الشبكة الرئيسية | Aegis Mainnet | `0x2206632CE9899B9D85deDf4fD08033E0a7F6fD99` |

الخطوات: <https://www.aegscan.com/docs/#privacy>

**إرسال أصل** ضمن الأصول يقبل فقط عنوانا عاما يبدأ بـ `0x`. التحويل إلى عنوان خاص يتم في صفحة الحساب الخاص.

## وظائف أخرى

- يمكن لعبارة استذكار واحدة إنشاء حسابات ETH وBTC وSolana وAEG.
- الشبكات المدعومة: Aegis Mainnet وAegis Testnet وEthereum وBSC وOptimism وArbitrum وPolygon وAvalanche وSolana وBitcoin وSui.
- التبادل والسيولة ودفتر أوامر Aegis وNFT وشراء العملات الورقية وبيعها.
- لغات الواجهة: 中文 وEnglish وFrançais و日本語 و한국어 وDeutsch والعربية.

## التشغيل محليا

```bash
npm install
npm run dev
```

بناء الإنتاج:

```bash
npm run build
```

- Android: نفّذ `npm run build`، ثم `npx cap sync android`، ثم `gradlew assembleRelease` داخل مجلد `android`. راجع [docs/BUILD_ANDROID_AND_EXTENSION.md](docs/BUILD_ANDROID_AND_EXTENSION.md).
- إضافة المتصفح: بعد البناء، حمّل مجلد `extension`. تضيف الإضافة `window.ethereum` إلى الصفحات.

## المشاركة

```bash
git clone https://github.com/simonaeg/aegis.git
```

الفرع الافتراضي هو `appAndroidIos`.

مشكلات واجهة المحفظة وعمليات الخصوصية تُرسل إلى <https://github.com/simonaeg/aegis/issues>. براهين الخصوصية وعقد مجمع الخصوصية والتحقق لدى العقدة تُرسل إلى <https://github.com/simonaeg/AEG/issues>.

انسخ المستودع قبل تعديل الشيفرة، ثم افتح طلب دمج. لا ترفع المفاتيح الخاصة أو عبارات الاستذكار أو كلمات مرور المحفظة.

التواصل: <admin@aegscan.com>

</div>
