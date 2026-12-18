# Pension Helper — Project Status and Handoff

> ဤဖိုင်သည် project အခြေအနေ၊ လက်ရှိ code စစ်ဆေးချက်၊ မပြီးသေးသောအလုပ်များနှင့် ဆက်လုပ်ရန်ညွှန်ကြားချက်ကို တစ်နေရာတည်းတွင် ထိန်းထားရန်ဖြစ်သည်။ နောက်တစ်ကြိမ်အလုပ်စချိန်တွင် ဤဖိုင်နှင့် `AGENTS.md` ကို အရင်ဖတ်ပါ။

## အတည်ပြုပြီးသော နည်းပညာဆုံးဖြတ်ချက်

- **Native Kotlin/Jetpack Compose မသုံးပါ။** ရှိပြီးသား project ကို **React Native + Expo + TypeScript** ဖြင့် ဆက်လုပ်မည်။
- Project က Android ကို အဓိကထားမည်။ လက်ရှိ Expo structure က Android/iOS/Web ကိုထောက်ပံ့ထားသဖြင့် ပြောင်းလဲမှုများတွင် cross-platform ပျက်မသွားစေရန် ဂရုစိုက်ပါ။
- လက်ရှိ Expo SDK **58** ဖြစ်သည် (`package.json` တွင် `expo ~58.1.3`)။ Expo/React Native API ကို ထိမည့်အလုပ်မစမီ `AGENTS.md` တွင်ဖော်ပြထားသည့် SDK 58 versioned docs ကိုဖတ်ပါ။
- အသုံးပြုသူက project ကို ရှိပြီးသား code မှ ဆက်လုပ်ရန် သတ်မှတ်ထားသည်။ Kotlin project အသစ်အဖြစ် မပြောင်းပါနှင့်။
- UI စာသားအားလုံးကို မြန်မာဘာသာဖြင့်ထားပါ။ ထိတွေ့ရလွယ်သော ခလုတ်ကြီးများနှင့် ဖုန်းအသေးမျက်နှာပြင်ကို ဦးစားပေးပါ။
- Offline အလုပ်လုပ်ရမည်။ Analytics/cloud မထည့်ပါနှင့်၊ Android manifest တွင် INTERNET permission မထည့်ပါနှင့်။ PDF အပါအဝင် မြန်မာ font ကို local asset အဖြစ် ထည့်သွင်းအသုံးပြုရမည်။
- ဥပမာနှင့် tests တွင် အတုအယောင် (fake) အချက်အလက်သာ သုံးပါ။ လူအစစ်၏အမည်၊ လစာ၊ စာရွက်စာတမ်းကို မသုံးပါနှင့်။
- အလုပ်ကို အဆင့်လိုက်လုပ်ပါ။ အဆင့်တစ်ခုကို ပြီးစီးအောင်လုပ်ပြီး run စစ်ဆေးရန်လိုအပ်လျှင် စစ်ပါ၊ ပြီးနောက် ရလဒ်နှင့် နောက်အဆင့်ကိုပြောပြီး အသုံးပြုသူ၏ အတည်ပြုချက်ကို စောင့်ပါ။ Phase 2 scanner ကို အသုံးပြုသူက သီးခြားတောင်းမှသာ စပါ။
- Dependency ထည့်မည့်အခါ Expo SDK 58 နှင့် ကိုက်ညီသော version ကို docs ဖြင့်စစ်ပြီး `npx expo install <package>` ကိုသုံးပါ။ Bun lockfile ရှိပါက `AGENTS.md` ၏ package manager ညွှန်ကြားချက်ကို လိုက်နာပါ။
- Project-ийн `AGENTS.md`-ийн дагуу хийх ажлын дараа lint နှင့် TypeScript typecheck ကို run စစ်ဆေးပါ။ ရလဒ်ကို ဤဖိုင်တွင် မှတ်တမ်းတင်ပါ။

## App ရည်ရွယ်ချက်နှင့် လုပ်ဆောင်ချက်များ

ပင်စင်ဌာနဝန်ထမ်းများအတွက် လစာ/ပင်စင်ကျန်နှင့် ထောက်ပံ့ကြေးကို အချိန်ကာလ၊ လစဉ်နှုန်းထားများဖြင့် တွက်ချက်ပြီး ဌာနသုံးပုံစံနှင့်ကိုက်ညီသော စာရွက် preview/PDF ထုတ်ပေးသည့် offline Android-first app ဖြစ်သည်။

### တွက်ချက်မှု စည်းမျဉ်းများ — မပြောင်းလဲရန်

Input သည် စတင်ရက်၊ ပြီးဆုံးရက် (ထိုရက်ပါဝင်သည်)၊ လစဉ် ပင်စင်/လစာနှုန်း (Pen)၊ လစဉ် ထောက်ပံ့ကြေးနှုန်းတို့သာဖြစ်သည်။

1. ကာလကို ပြက္ခဒိန်လပြည့်များနှင့် ကျန်ရက်များအဖြစ်ခွဲပါ။ စတင်/ဆုံးပိုင်းရှိ partial stretch တစ်ခုချင်းစီကို သီးခြား calculation line ပြပါ။ လပြည့်ပိုင်းကို line တစ်ခုတွင် စုဖော်ပြနိုင်သည်၊ partial ရက်ပိုင်းများနှင့် ကာလတစ်ခုတည်းအဖြစ် မပေါင်းရ။
2. လပြည့်ငွေ = လပြည့်အရေအတွက် × လစဉ်နှုန်း။
3. Partial ရက်လိုင်းတစ်ကြောင်းချင်း၏ ငွေ = ထိုလိုင်းရှိ ကျန်ရက်အရေအတွက် × သက်ဆိုင်ရာလစဉ်နှုန်း ÷ divisor။ Divisor သည် **ထို partial လိုင်းကျရောက်သော ပြက္ခဒိန်လ၏ စုစုပေါင်းရက်အရေအတွက်** ဖြစ်သည် (၂၈/၂၉/၃၀/၃၁)။ လိုင်းတစ်ကြောင်းနှင့်တစ်ကြောင်း divisor မတူနိုင်ပြီး ၃၀ ဟု ပုံသေမသတ်မှတ်ရ။
4. Pen နှင့် ထောက်ပံ့ကြေးကို သီးခြားတွက်ပြီး subtotal တစ်ခုစီပြပါ။
5. Grand total = ပုံနှိပ်ထားသော Pen subtotal + ပုံနှိပ်ထားသော allowance subtotal။
6. ပုံနှိပ်မည့် line တစ်ခုချင်းစီကို အနီးဆုံးကျပ်ပြည့်သို့ round လုပ်ပါ။ Subtotal သည် အပေါ်ရှိ ပုံနှိပ်ထားသော rounded lines များ၏ အတိအကျပေါင်းလဒ်ဖြစ်ရမည်။ Grand total သည် ပုံနှိပ်ထားသော subtotal နှစ်ခု၏ အတိအကျပေါင်းလဒ်ဖြစ်ရမည်။
7. တွက်ချက်စာရွက်ပေါ်ရှိ ကိန်းဂဏန်းအားလုံးကို မြန်မာဂဏန်း `၀၁၂၃၄၅၆၇၈၉` ဖြင့်ပြပါ။ အတွင်းတွက်ချက်ရာတွင် JavaScript number ကို သတိထား၍ rounding ကို တစ်နေရာတည်းတွင် သတ်မှတ်ပါ။ ငွေကြေးအတွက် ကျပ်ပြည့် rounding လုပ်နည်း မရှင်းလင်းသည့် case တွေ့ပါက ကိုယ်တိုင်မခန့်မှန်းဘဲ အသုံးပြုသူကို မေးပါ။

**လက်ခံစစ်ဆေးရန် fake worked example**

၁-၂-၂၀၂၆ မှ ၂၂-၈-၂၀၂၆၊ Pen ၅၁,၀၀၀၊ allowance ၆၀,၀၀၀။ ဖေဖော်ဝါရီမှ ဇူလိုင်အထိ ၆ လပြည့်၊ သြဂုတ် ၁ မှ ၂၂ အထိ ၂၂ ရက်၊ divisor ၃၁ ဖြစ်ရမည်။

- Pen: ၆ × ၅၁,၀၀၀ = ၃၀၆,၀၀၀; ၂၂ × ၅၁,၀၀၀ ÷ ၃၁ = ၃၆,၁၉၄; subtotal ၃၄၂,၁၉၄။
- Allowance: ၆ × ၆၀,၀၀၀ = ၃၆၀,၀၀၀; ၂၂ × ၆၀,၀၀၀ ÷ ၃၁ = ၄၂,၅၈၁; subtotal ၄၀၂,၅၈၁။
- Grand total = ၇၄၄,၇၇၅။

### စာရွက် / Preview / PDF

- အပေါ်ညာဘက်တွင် လက်မှတ်ထိုးမည့်နေ့ကို လက်ရေးဖြည့်ရန် ရက်ကိုချန်ပြီး လက်ရှိလ-နှစ်သာ အလိုအလျောက်ပြပါ။ ဥပမာ `ရက်စွဲ  - ၁၂-၂၀၂၆`။ အသုံးပြုသူထံမှ date input မတောင်းပါနှင့်။
- PDF ခေါင်းစဉ်တွင် လျှောက်ထားသည့်အမျိုးအစားမထည့်ပါနှင့်။ ဖိုင်တွဲနံပါတ်နှင့် တပ်ဖွဲ့/ဌာနကို calculator form နှင့် PDF မှ ဖယ်ထားပါ။ PDF ဖိုင်အမည်တွင် အဆင့်/အမည်ကို သန့်စင်ပြီး local timestamp နှင့်ပေါင်းပါ။
- အဆင့်/အမည်နှင့် optional အချက်အလက်များ (Died on, Last Pay old/now, NQS, S/G, Pen old/now, G.E.B, W.E.F, Bank, applicant name, age/date of birth, N/C, father's name, address) သည် စာရွက်တွင်သာပြရန်ဖြစ်ပြီး calculation input မဟုတ်ပါ။ Optional တန်ဖိုးမရှိလျှင် အတန်းကိုမပြပါနှင့်။
- ကာလ၊ Pen calculation lines/subtotal၊ ထောက်ပံ့ကြေး lines/subtotal၊ grand total ကို သတ်မှတ်ထားသည့် အစီအစဉ်နှင့် ရှင်းလင်းသော horizontal separator များဖြင့်ပြပါ။
- Signatory သုံးဦးသည် စာမျက်နှာအောက်ခြေတွင် အမြဲရှိရမည်။ Settings မှသာပြင်ရပြီး calculator screen တွင်မမေးပါနှင့်။
- ဓာတ်ပုံ/ပုံ asset မထည့်ပါနှင့်။ Preview နှင့် A4 PDF သည် layout တူရမည်။ Android Print နှင့် အခြား app သို့ Share လုပ်နိုင်ရမည်။
- Burmese shaping ကို PDF တွင် တကယ်စစ်ဆေးပါ။ မရပါက broken output ကိုတိတ်တဆိတ်မပေးဘဲ၊ အလုပ်လုပ်နိုင်သောနည်းလမ်းကိုရှင်းပြပြီးမှ ဆက်လုပ်ပါ။

## ယခု project ကို စစ်ဆေးတွေ့ရှိထားသော အခြေအနေ

Project root: `/Users/mac/Documents/Projects/Pension_Helper`

- Expo Router route များမှာ `src/app/index.tsx`, `scan.tsx`, `settings.tsx`, `explore.tsx` ဖြစ်သည်။ Layout သည် `src/app/_layout.tsx` ဖြစ်သည်။
- Main calculator UI တွင် ရက်စွဲ picker၊ Pen နှုန်း၊ result preview နှင့် PDF button ရှိသည်။ Allowance ကို calculator field မှဖယ်ထားပြီး Settings history မှဖတ်သည်: `src/app/index.tsx`။
- Calculation engine သည် effective date အလိုက် allowance ကာလခွဲတွက်၊ partial line တစ်ကြောင်းစီအတွက် ထို line ကျရောက်သောလ၏ ရက်အရေအတွက်ကို divisor သုံး၊ printed line amounts ကို ကျပ်ပြည့် round လုပ်ပြီး rounded lines မှ subtotal/grand total စုသည်: `src/utils/calculationEngine.ts`။ Unit test coverage ကို Step 2 အဖြစ် ဆက်လုပ်ရန်ကျန်သည်။
- PDF HTML/print code ရှိသည်: `src/utils/pdfGenerator.ts`။ PDF ဖန်တီးပြီး cache ထဲရေးကာ share sheet ဖွင့်သည်။ Google Fonts URL နှင့် `@import` မရှိပါ။ `font-family: 'Noto Sans Myanmar', 'Myanmar Text', sans-serif` သည် စက်ထဲရှိ font ကိုသာ ရွေးသုံးပြီး network မှ download မလုပ်ပါ။ Share sheet မဖွင့်မီ PDF ready ဖြစ်ကြောင်း UI status ပြသည်။ Android runtime ဖြင့် PDF/Burmese shaping စစ်ရန်နှင့် local Noto font embed လုပ်ရန် ကျန်သည်။ Source audit တွင် app logic အတွင်း `fetch`/Axios/XHR မတွေ့ပါ။ Expo starter Explore page ကို build အတွက်ဖယ်ရှားရသောပျောက်နေသော image imports များကြောင့် app နှင့်ကိုက်ညီသော ရိုးရှင်းသည့်စာမျက်နှာအဖြစ်ပြောင်းထားသည်။
- Calculator မှ ဖိုင်တွဲနံပါတ်၊ တပ်ဖွဲ့/ဌာန input များကို ဖယ်ထားပြီး အဆင့်/အမည် default ကို fake placeholder ပြောင်းထားသည်။ လျှောက်ထားမှုအမျိုးအစားနှင့် PDF filename အသစ်များကို ထည့်ထားသည်။
- `src/app/settings.tsx` တွင် AsyncStorage ဖြင့် signatory များနှင့် allowance effective-date history ကို သိမ်း/ကြည့်/ဖျက်နိုင်သည်။ Allowance record တစ်ခုသည် ရက်စွဲမှစ၍ နောက် record မတိုင်မီအထိ အကျုံးဝင်သည်။
- `src/app/scan.tsx` ကို `ပြုပြင်ဆဲ` placeholder အဖြစ်ပြောင်းထားသည်။ အလယ် tab ကို maintenance state ထားပြီး Phase 2 scanner/OCR ကို အသုံးပြုသူက အတိအကျတောင်းမှသာ စပါ။
- `src/components/app-tabs.web.tsx` တွင် Expo starter content ရှိသေးသည်။
- Native tab icons ကို ပုံ asset များမှ သက်ဆိုင်ရာ icon သို့ပြောင်းထားပြီး ဖြစ်သည်: `src/components/app-tabs.tsx` (calculate, document scanner, settings)။
- `app.json` တွင် Expo Router, splash screen, datetime picker, sharing နှင့် SDK 58 `expo-build-properties` plugins ရှိသည်။ Android application ID `com.pensionhelper.mm`, minSdk 26 နှင့် blocked permissions ကို configure လုပ်ထားပြီး final APK manifest စစ်ရာတွင် `INTERNET` မပါပါ။ Local Myanmar font embed လုပ်ထားခြင်းမရှိသေးပါ။ iOS/Web platform config များရှိနေသဖြင့် Android-only လုပ်မည်ဟုမဆိုဘဲ Android-first Expo app ဟုမှတ်ယူပါ။
- `README.md` သည် Expo starter README ဖြစ်နေသေးသည်။ လိုအပ်ပါက နောက်ပိုင်းတွင် app အကြောင်း README ကိုပြင်နိုင်သည်။

## ပြီးစီးပြီး / မပြီးသေး

### ပြီးစီးပြီး

- [x] ရှိပြီးသား project ကို React Native + Expo ဖြင့် ဆက်သုံးမည်ဟု အတည်ပြုထားသည်။
- [x] Calculator, calculation engine, PDF, settings, scanner UI နှင့် tabs ကိုဖတ်ပြီး အဓိကအခြေအနေကို ဤဖိုင်တွင်မှတ်တမ်းတင်ထားသည်။
- [x] Native tab မဆိုင်သော image icons ကို calculator / document scanner / settings icons ဖြင့်အစားထိုးထားသည်။
- [x] Tab icon ပြောင်းလဲမှုအတွက် `npx expo lint` နှင့် `npx tsc --noEmit` အောင်မြင်ခဲ့သည်။
- [x] Calculator မှ ဖိုင်တွဲနံပါတ်/တပ်ဖွဲ့-ဌာန ဖြုတ်ပြီး PDF မှလည်းဖယ်ထားသည်။
- [x] PDF ခလုတ်သည် PDF ဖိုင်ထုတ်ပြီး share sheet တန်းဖွင့်သည်။ Print အတွက် သီးခြားခလုတ်ရှိသည်။
- [x] Calculator နှင့် PDF ခေါင်းစဉ်မှ လျှောက်ထားမှုအမျိုးအစားရွေးချယ်မှုကို ဖယ်ထားသည်။ PDF ဖိုင်အမည်ကို အဆင့်/အမည်နှင့် timestamp ပေါင်းထားသည်။
- [x] ထောက်ပံ့ကြေးကို calculator မှဖယ်ပြီး Settings တွင် effective date + လစဉ်ငွေ အဖြစ် local သိမ်းသည်။ Calculator က စတင်ရက်နှင့်ကိုက်ညီသော rate မှစ၍ rate change ရက်တိုင်းကာလခွဲတွက်သည်။
- [x] Settings SafeAreaView အောက်ခံအစိမ်းရောင်ကို content နောက်ခံအရောင်နှင့်တူအောင်ပြင်ထားသည်။
- [x] `expo-file-system` (SDK 58 compatible) သုံးပြီး Print မှ base64 PDF ကို app cache ထဲသို့ bytes အဖြစ်ရေးကာ အဲဒီဖိုင်ကို share လုပ်ရန်ပြင်ထားသည်။ အရင် cache-copy ကြိုးစားမှုကို user device က READ permission error ဖြင့်ပယ်ချခဲ့သည်။
- [x] PDF/share နှင့် လျှောက်ထားမှုအမျိုးအစား/ဖိုင်အမည် ပြင်ဆင်မှုအပြီး `npx expo lint` နှင့် `npx tsc --noEmit` အောင်မြင်သည်။ PDF ဖန်တီးနေ/မျှဝေရန်အသင့်ဖြစ်နေ status နှင့် Android runtime စစ်ဆေးမှုသာ ကျန်သည်။

### ကျန်နေသေး

- [ ] **Step 1 — Existing Expo project readiness:** project metadata, Android offline/no-INTERNET permission policy, dependency choice, local Myanmar font asset, folder organization ကို စစ်ပြီး project-specific setup မှတ်တမ်းတင်ရန်။ Kotlin/Gradle project အသစ်မတည်ဆောက်ရ။
- [ ] **Step 2 — Calculation engine:** rules ကို အတိအကျပြင်ပြီး pure TypeScript unit tests ထည့်ရန်။ Test cases: divisor 28/29/30/31 နှင့် leap-year February; partial start/end သီးခြား lines; one-day; full-month-only; worked example; printed rounded line/subtotal/grand-total အားလုံးပေါင်းလဒ်ကိုက်ညီမှု။
- [ ] **Step 3 — Calculator screen:** Burmese UI, beginner-friendly tap targets, live/clear result, validation errors; personal-looking defaults မပါစေရ။
- [ ] **Step 4 — Print preview/PDF:** preview နှင့် A4 PDF layout တူညီမှု၊ Noto Sans Myanmar offline embedding/shaping ကို Android တွင် အတည်ပြုခြင်း၊ print + share, bottom anchored signatories။
- [ ] **Step 5 — Records/settings/backup/PIN:** Room မသုံးနိုင်သော RN app တွင် local persistence ကို Expo-compatible solution ဖြင့်ရွေးပါ (ဥပမာ expo-sqlite; အရင် SDK docs/compatibility စစ်ပါ)။ Records add/list/open/edit/delete/search; Settings persistence; JSON backup/import overwrite warning; optional PIN ကို hash လုပ်ပြီးသိမ်းရန်။
- [ ] **Step 6 — Scanner:** အသုံးပြုသူက အတိအကျတောင်းမှသာ စတင်ရန်။ On-device document scanning/OCR, Burmese ကို manual review/edit, လူစစ်ဆေးပြီးမှသာ save။

### ဆွေးနွေးထားသော feature များနှင့် လုပ်ဆောင်မှုအခြေအနေ

- [x] **တစ်ဦးချင်း ယခင်လစာနှုန်းများ (ပထမအဆင့် code ပြီး):** Calculator ၏ ယခုလစာ label ဘေးရှိ `+` မှ ယခင်လစာနှုန်းနှင့် ၎င်း၏ အဆုံးရက်ကို ထည့်နိုင်သည်။ ကာလအစမှ ယခင်လစာ၏ အဆုံးရက်အထိ ထိုနှုန်းဖြင့်တွက်ပြီး နောက်နေ့မှ နောက်ယခင်လစာ (ရှိလျှင်) သို့မဟုတ် ယခုလစာကို သုံးတွက်သည်။ Lint/typecheck အောင်မြင်ပြီး ဖုန်းပေါ်တွင် အတည်ပြုရန် စောင့်နေသည်။
- [ ] **အတွဲလိုက် သိမ်းဆည်း/ထုတ်ယူမှု:** လူတစ်ဦးချင်းစီ၏ တွက်ချက်မှုအချက်အလက်များကို သိမ်းဆည်းပြီး ရွေးထားသော အချက်အလက်များစွာကို PDF တစ်ဖိုင်နှင့် Print တစ်ကြိမ်တည်းဖြင့် စုပေါင်းထုတ်နိုင်ရန်။ တစ်ယောက်တွက်ချက်ပြီး တစ်ခါ PDF/Print ထုတ်သည့် လက်ရှိပုံစံတစ်ခုတည်းဖြင့် မကန့်သတ်ရန်။ စာမျက်နှာခွဲပုံနှင့် အတွဲရွေးချယ်ပုံကို implementation မတိုင်မီ ဆက်ဆွေးနွေးရန်။

## လုပ်ဆောင်မှုမှတ်တမ်း

- ၂၀၂၆-၁၂-၁၄: PDF HTML တွင် `breakdownItems` နှင့် `miscItems` များကို ဘယ်/ညာ နှစ်ခြမ်းခွဲ၍ သပ်ရပ်စွာ နေရာချပြီး၊ Breakdown ဇယားအောက်တွင် `စုစုပေါင်း` Subtotal လိုင်း ထည့်သွင်းပေးခဲ့သည်၊ ဇယား `td` များထဲမှ Bullet (`• `) များကို ဖယ်ရှားပေးခဲ့သည်။ `npx tsc --noEmit` နှင့် `npx expo lint` အောင်မြင်သည်။

- ၂၀၂۶-၁၂-၁၄: ပင်မစာမျက်နှာရှိ `+` ခလုတ်များဖြင့် ယခင်လစာနှင့် အခြားသောပေးငွေများ ထည့်သွင်းသည့်အခါ ရှုပ်ပွနေသော inline form အစား သပ်ရပ်သေချာသည့် **Popup / Modal Dialog Box** ပုံစံသို့ ပြောင်းလဲပေးခဲ့သည်။ ထို့ပြင် PDF/Print actions များတွင် တစ်ခါတစ်ရံ တန်းလန်းရပ်နေတတ်သည့်ပြဿနာကို ဖြေရှင်းရန် ၂၅ စက္ကန့် **Safety Timeout** ထည့်သွင်းပေးခဲ့ပြီး၊ page အားလုံးတွင် Modern Professional Blue Theme နှင့် StatusBar (`#1565C0`) တသမတ်တည်း ဖြစ်စေရန် အောင်မြင်စွာ ချိန်ညှိပြီး `npx tsc --noEmit` နှင့် `npx expo lint` အောင်မြင်သည်။

- ၂၀၂۶-၁၂-၁۴: ထပ်ဆောင်းချီးမြှင့်ငွေ / ဆုငွေများ (Misc Items) တွင် တွက်ချက်မှု သင်္ကေတများ (`+`, `-`, `×`, `÷`, default `-`) ကို ရွေးချယ်နိုင်အောင် ထည့်သွင်းပေးပြီး၊ Calculation Engine နှင့် PDF တွင် ၎င်းတို့ကို net subtotal အဖြစ် evaluate လုပ်ကာ Grand Total ထဲသို့ ထည့်သွင်းတွက်ချက်ပေးနိုင်ရန် ပြင်ဆင်ပြီး `npx tsc --noEmit` နှင့် `npx expo lint` အောင်မြင်သည်။
- ၂၀၂۶-၁၂-၁၄: ယခင်လစာ (Previous Salary) ထည့်သွင်းသည့် Form တွင် ထောက်ပံ့ကြေးကို ထည့်တွက်မည်/မတွက်ဘူး ရွေးချယ်နိုင်သော **Allowance On/Off Switch** ကို ထည့်သွင်းပေးပြီး၊ Calculation Engine တွင်လည်း segment အလိုက် `includeAllowance` အခြေအနေကို စစ်ဆေး၍ ထောက်ပံ့ကြေး lines များကို ထည့်သွင်း/ဖယ်ရှားတွက်ချက်ပေးနိုင်ရန် အောင်မြင်စွာ ပြင်ဆင်ပြီး `npx tsc --noEmit` နှင့် `npx expo lint` အောင်မြင်သည်။

- ၂၀၂၆-၁၂-၁၄: မှတ်တမ်းများစာမျက်နှာမှ မှတ်တမ်းအများအပြားကို ရွေးချယ်ပြီး အတွဲလိုက် (Batch / Multi-page) PDF/Print ထုတ်နိုင်ရန် (`page-break-after: always`) ပြင်ဆင်ပြီး၊ Calculator မျက်နှာပြင်ရှိ သိမ်းဆည်းရန်/မျှဝေရန်/ပုံနှိပ်ရန် ခလုတ်များကို မျက်စိမနောက်စေရန် တစ်တန်းတည်း (Horizontal Group Row) ရှိ အိုင်ကွန်ပါ သပ်ရပ်သော ခလုတ်များအဖြစ် စုစည်းပေးလိုက်သည်။ `npx tsc --noEmit` နှင့် `npx expo lint` နှစ်ခုစလုံး Error မရှိအောင် အောင်မြင်သည်။
- ၂၀၂၆-၁၂-၁၄: `calculationEngine.ts` တွင် partial line တစ်ကြောင်းစီ၏ divisor ကို ထိုလိုင်းစသည့်လ၏ စုစုပေါင်းရက်အရေအတွက်ဖြင့်တွက်အောင်ပြင်သည်။ UI/native files မပြင်ပါ။ `npx expo lint` နှင့် `npx tsc --noEmit` အောင်မြင်သည်။
- ၂၀၂၆-၁၂-၁၄: Calculator ယခုလစာ label ၏ညာဘက်တွင် ယခင်လစာ ထည့်ရန် အသေးစား `+` ခလုတ်၊ ယခင်နှုန်းနှင့် အဆုံးရက် ထည့်သည့် form၊ ထည့်/ဖယ်ရှားနိုင်မှုကို ပြင်ဆင်သည်။ Engine သည် ယခင်နှုန်းကို သတ်မှတ်ထားသော အဆုံးရက်အထိတွက်ပြီး နောက်နေ့မှ နောက်ယခင်နှုန်း သို့မဟုတ် ယခုနှုန်းကို သုံးသည်။ `npx expo lint` နှင့် `npx tsc --noEmit` အောင်မြင်သည်။ ဖုန်းပေါ်တွင် စစ်ဆေးရန် user အတည်ပြုချက် စောင့်နေသည်။
- ၂၀၂၆-၁၂-၁၄: Calculator/PDF မှ `လစာကျန်` နှင့် `နှစ်လွန်` အမျိုးအစားရွေးချယ်မှုကို ဖယ်ပြီး preview/PDF ခေါင်းစဉ်ကို `တွက်ချက်စာရင်း` ဟုပြောင်းသည်။ `npx expo lint` နှင့် `npx tsc --noEmit` အောင်မြင်သည်။
- ၂၀၂၆-၁၂-၁၄: Local `./gradlew assembleRelease` အောင်မြင်ပြီး release APK ကို `android/app/build/outputs/apk/release/app-release.apk` တွင် ပြန်ထုတ်သည် (106,070,990 bytes; 07:13:26). Gradle `validateSigningRelease` အောင်မြင်သည်။ လက်ရှိ signing config သည် ယခင်မှတ်တမ်းအရ debug keystore ဖြစ်နိုင်သဖြင့် production distribution/update အတွက် သီးသန့် release keystore လိုအပ်သည်။ `apksigner` PATH တွင်မရှိသဖြင့် command-line signature verification မလုပ်နိုင်ခဲ့ပါ။

- ၂၀၂၆-၁၂-၁၃: အလယ် tab ကို `ပြုပြင်ဆဲ` placeholder ပြောင်းပြီး fake scanner/OCR flow ဖယ်ထားသည်။ Logo asset အဖြစ် ရှိပြီးသား `assets/images/icon.png` ကို splash overlay နှင့် icon အတွက်သုံးထားသည်။ Android application ID `com.pensionhelper.mm` သတ်မှတ်သည်။ SDK 58 `expo-build-properties` မှ minSdk 26 သတ်မှတ်ပြီး `INTERNET`, `ACCESS_NETWORK_STATE`, `CAMERA`, `RECORD_AUDIO`, `SYSTEM_ALERT_WINDOW`, external storage permissions များကို block လုပ်ထားသည်။ Android release APK ကို local Gradle `assembleRelease` ဖြင့် build အောင်မြင်သည်။ APK manifest စစ်ဆေးရာတွင် INTERNET permission မပါ၊ minSdk 26 ဖြစ်ကြောင်းအတည်ပြုသည်။ APK: `android/app/build/outputs/apk/release/app-release.apk` (106,068,110 bytes); debug keystore ဖြင့် signed ဖြစ်သည်။ Expo starter route တွင်ပျောက်နေသော asset import များကြောင့် release bundle မအောင်မြင်သဖြင့် starter explore page ကိုရိုးရှင်းစွာပြင်ခဲ့သည်။ နောက်ပိုင်း `npx expo lint` နှင့် `npx tsc --noEmit` နှစ်ခုလုံးအောင်မြင်သည်။

- ၂၀၂၆-၁၂-၁၃: User ၏ Kotlin prompt ကို project အဖြစ်ဆက်လုပ်နိုင်သော React Native + Expo handoff အဖြစ်ပြောင်းရန် ဒီမှတ်တမ်းဖိုင်ကို စတင်ရေးသားခဲ့သည်။ အဓိက source files နှင့် app config ကို စစ်ဆေးပြီး gap များကို အထက်တွင် မှတ်တမ်းတင်ထားသည်။
- `src/components/app-tabs.tsx` တွင် tab icon များပြောင်းထားပြီး lint/typecheck အောင်မြင်ခဲ့သည်။
- User ၏ညွှန်ကြားချက်အရ calculator/PDF မှ file number နှင့် unit/department ကိုဖယ်ခြင်း၊ PDF တန်း share လုပ်ခြင်း၊ print ခလုတ်သီးခြားထားခြင်း၊ settings background အစိမ်းရောင်အောက်ခြေကိုပြင်ခြင်း ပြီးစီးသည်။
- PDF share မှာ `Not allowed to read file under given URL` ဖြစ်ပြီး cache-copy နည်းမှာ `Missing READ permission` ထပ်ဖြစ်ကြောင်း user report လုပ်ခဲ့သည်။ PDF ready status နှင့် offline font fallback ပြင်ဆင်ထားပြီး Android runtime စမ်းသပ်ချက်ကျန်သည်။
- User ရှင်းလင်းချက်အရ `1-5-2023 = 30,000` သည် 2023-12-31 အထိ၊ `1-1-2024 = 60,000` သည် ထိုနေ့မှစ၍ အကျုံးဝင်သည်။ Calculator allowance field ကိုဖယ်၊ Settings history နှင့် period segmentation ထည့်ထားသည်။ Allowance/Pen partial line တစ်ကြောင်းစီအတွက် ထို line ကျရောက်သောလ၏ ရက်အရေအတွက်ကို divisor သုံးပြီး line rounding/subtotal ကိုက်ညီစေထားသည်။
- Settings ထဲရှိ ထောက်ပံ့ကြေး history ကို စီမံရန် ခလုတ်နှိပ်မှ modal ဖွင့်သည့်ပုံစံနှင့် effective date အတွက် system DateTimePicker ကို ထည့်ထားသည်။ User က လက်ရှိအခြေအနေ အဆင်ပြေကြောင်း အတည်ပြုခဲ့ပြီး ထိုအတည်ပြုချက်အပြီး လုပ်ဆောင်ချက်များကို မပြောင်းထားပါ။ `npx expo lint` နှင့် `npx tsc --noEmit` အောင်မြင်သည်။

## နောက်တစ်ဆင့် ဆက်လုပ်ရန်

**APK ကို Android ဖုန်းတွင်တပ်ဆင်ပြီး စစ်ဆေးရန်။** Local release build ကို အောက်ပါနေရာတွင် ထုတ်ထားသည်။ PDF share၊ icon နှင့် Burmese UI ကို ဖုန်းပေါ်တွင် စမ်းပါ။ လက်ရှိ APK သည် debug keystore ဖြင့် signed ဖြစ်သောကြောင့် ရေရှည်ဖြန့်ချိမည့်အခါ သီးသန့် private release keystore ဖန်တီးပြီး သော့ကိုလုံခြုံစွာသိမ်းရန်လိုသည်။ အလယ် tab သည် maintenance state အတိုင်းထားပါ။ Step 2 calculation tests နှင့် Phase 1 ၏ records/backup/PIN လုပ်ဆောင်ချက်များ ကျန်နေသေးသည်။

## နောက်ထပ် AI အတွက် ဆက်လုပ်ရန် prompt

“`PROJECT_STATUS.md` နှင့် `AGENTS.md` ကိုဖတ်ပါ။ Project ကို Kotlin သို့မပြောင်းဘဲ လက်ရှိ React Native + Expo + TypeScript project ဖြင့် ဆက်လုပ်ပါ။ Status file ထဲက next step သာ လုပ်ပါ၊ Expo SDK 58 docs ကို API ထိမီဖတ်ပါ၊ example/test data အားလုံး fake ဖြစ်စေပါ၊ offline/privacy နှင့် calculation rules မချိုးဖောက်ပါနှင့်။ အဆင့်တစ်ခု ပြီးတိုင်း စစ်ဆေးချက်နှင့် လုပ်ပြီး/ကျန်တာကို ဒီဖိုင်တွင် update လုပ်ပြီး အသုံးပြုသူကို အတည်ပြုရန်စောင့်ပါ။ Phase 2 scanner ကို user request မရှိဘဲ မစပါနှင့်။”
