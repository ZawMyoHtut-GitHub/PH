import { useEffect, useRef } from 'react';
import { useAppFeedback } from '@/components/AppFeedback';
import { checkForAppUpdate, startAppUpdate } from '@/utils/appUpdate';

/**
 * App ဖွင့်ချိန်တွင် Play Store update ရှိမရှိ တစ်ခါ စစ်ပြီး၊ ရှိပါက
 * Burmese alert ပြသည်။ နောက်ဆုံးဗားရှင်း ဖြစ်နေပါက သို့မဟုတ်
 * စစ်၍မရပါက (Play က မသွင်းထားခြင်း / dev build) တိတ်ဆိတ်စွာ
 * ကျော်သွားသည်။ Root layout ရှိ AppFeedbackProvider အတွင်း ထားရမည်။
 */
export function UpdatePrompt() {
  const { showAlert, showToast } = useAppFeedback();
  const checkedRef = useRef(false);

  useEffect(() => {
    if (checkedRef.current) return;
    checkedRef.current = true;
    let cancelled = false;
    (async () => {
      const result = await checkForAppUpdate();
      if (cancelled || result.status !== 'available') return;
      showAlert(
        'Update ရှိပါသည်',
        'ဗားရှင်းအသစ် ရရှိနိုင်ပါပြီ။ နောက်ဆုံးပြင်ဆင်ချက်များ ရရန် အခု update လုပ်ပါ။',
        [
          { text: 'နောက်မှ', style: 'cancel' },
          {
            text: 'Update လုပ်မည်',
            onPress: async () => {
              const started = await startAppUpdate();
              if (!started) {
                showToast('Play Store ကနေ update လုပ်ပေးပါ', 'info');
              }
            },
          },
        ],
      );
    })();
    return () => {
      cancelled = true;
    };
    // App ဖွင့်ချိန် တစ်ခါသာ စစ်ရန်
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}
