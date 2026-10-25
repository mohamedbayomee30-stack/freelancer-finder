Freelancer Finder — تشغيل الموقع وإصلاح التسجيل

مهم جدًا: لا تفتح index.html بالنقر عليه مباشرة. التسجيل وتسجيل الدخول يحتاجان تشغيل خادم الموقع.

تشغيل على Windows:
1) ثبّت Node.js إصدار 18 أو أحدث من https://nodejs.org إذا لم يكن مثبتًا.
2) فك ضغط الملف ZIP بالكامل.
3) افتح مجلد Project.
4) انقر مرتين على start.bat.
5) انتظر حتى يفتح المتصفح على http://localhost:4173.
6) أنشئ حسابًا جديدًا من داخل الموقع. كلمة المرور يجب أن تكون 8 أحرف على الأقل.

تشغيل على macOS / Linux:
1) ثبّت Node.js إصدار 18 أو أحدث.
2) افتح Terminal داخل مجلد Project.
3) شغّل: npm start
4) افتح: http://localhost:4173

إذا لم يعمل التسجيل:
- تأكد أنك على http://localhost:4173 وليس على file:///.../index.html.
- تأكد أن نافذة خادم Node.js لا تعرض خطأ وأن /api/health يردّ بـ {"ok":true}.
- جرّب بريدًا إلكترونيًا جديدًا؛ البريد المستخدم سابقًا لا يمكن تسجيله مرة ثانية.
- كلمة المرور 8 أحرف على الأقل، وتُكتب بنفسها عند تسجيل الدخول.

ما تم الحفاظ عليه:
- نفس صفحات المشروع وتصميمه وألوانه.
- التسجيل وتسجيل الدخول عبر API مع تشفير كلمة المرور باستخدام scrypt.
- ملفات الفريلانسرز وطلبات المشاريع والشات بوت ولوحة العميل.
- أضيفت رسائل واضحة عند فتح الصفحة مباشرة كملف أو عند عدم تشغيل الخادم.

ملاحظة تقنية:
- البيانات المحلية تحفظ في data/freelancer_platform.json.
- الجلسات محفوظة في ذاكرة الخادم وتنتهي عند إعادة تشغيله.
- هذه نسخة محلية وليست منشورة على الإنترنت. النشر العام يتطلب استضافة وقاعدة بيانات دائمة وHTTPS ومراجعة أمنية.


Added collaboration features:
- Freelancer profile has 15 questions/fields covering skills, experience, tools, portfolio, work preferences, languages, and response time.
- Client dashboard can send offers to a freelancer profile. Offers are saved in data/freelancer_platform.json and appear in the freelancer account. Freelancers can accept or decline offers.
- Client and freelancer can open a private one-to-one conversation; messages are saved in data/freelancer_platform.json and refreshed while the page is open.
- Profiles saved by freelancers appear in the client directory with questionnaire details.

Important: this is a local prototype. Before public launch, run `npm ci`, then `npm run build`, then `npm test`; verify all flows on the built production server. Email delivery, production hosting, a durable database, backups, HTTPS, and a security review still need separate setup.


إصلاحات الأمان في النسخة الحالية:
- التسجيل العام يسمح بدور client أو freelancer فقط؛ لا يمكن إنشاء أدمن من صفحة التسجيل.
- كلمات المرور الجديدة تحفظ باستخدام scrypt مع salt، ويتم ترقية بصمات SHA-256 القديمة عند نجاح تسجيل الدخول.
- إنشاء المشاريع وتقديم العروض والرسائل الخاصة والإعدادات المالية والمعاملات محمية بتسجيل الدخول والصلاحيات.
- لا توجد بيانات أدمن افتراضية ثابتة. لإعداد أدمن محلي على Windows افتح Command Prompt داخل Project واكتب: set ADMIN_EMAIL=admin@example.com ثم set ADMIN_PASSWORD=ضع_كلمة_مرور_طويلة_هنا ثم start.bat. يجب أن تكون كلمة المرور 12 حرفًا على الأقل. على macOS/Linux استخدم export ADMIN_EMAIL=... و export ADMIN_PASSWORD=... قبل npm start. في أول تشغيل تُنشأ قاعدة البيانات بالأدمن، أو يُضاف للأدمن عند تحميل قاعدة بيانات لا تحتوي على أدمن. لا تستخدم كلمة المرور المكتوبة في هذا المثال حرفيًا.
- معاملات الأموال في النسخة التجريبية موسومة demo_only؛ لا يوجد دفع حقيقي ولا تحويل أموال حقيقي.
- الاختبار الآلي: npm test. يتطلب تثبيت الحزم عبر npm install عند وجود مشكلة في node_modules.

تحديث التعاون الأخير:
- بعد حفظ أسئلة الفريلانسر الأولى، ينتقل مباشرة إلى لوحة التحكم دون ظهور استمارة ثانية مكررة.
- تبويب الملف الشخصي يعرض البيانات المحفوظة مع خيار تعديل اختياري.
- ملف الفريلانسر المكتمل يظهر للعميل مع تفاصيله، وتظهر للفريلانسر تفاصيل طلب العميل بما فيها موعد التسليم والميزانية والوصف.
- أضيفت واجهات عروض خاصة ومحادثات مباشرة ثنائية الاتجاه. الرسائل تظهر للطرفين فقط وتُحفظ محليًا في data/freelancer_platform.json.
- الشات بوت كما هو ولم يتم تغيير محتواه أو سلوكه.
- اختبارات npm test نجحت في بيئة التطوير.
