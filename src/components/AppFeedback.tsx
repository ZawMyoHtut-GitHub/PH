import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  BackHandler,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export interface AppAlertButton {
  text: string;
  onPress?: () => void;
  style?: 'default' | 'cancel' | 'destructive';
}

export interface AppAlertOptions {
  title: string;
  message?: string;
  buttons?: AppAlertButton[];
}

export type AppToastType = 'success' | 'error' | 'info';

interface ToastState {
  id: number;
  message: string;
  type: AppToastType;
}

interface AppFeedbackContextValue {
  alert: AppAlertOptions | null;
  toast: ToastState | null;
  showAlert: {
    (options: AppAlertOptions): void;
    (title: string, message?: string, buttons?: AppAlertButton[]): void;
  };
  showToast: (message: string, type?: AppToastType) => void;
  dismissAlert: (button?: AppAlertButton) => void;
  dismissToast: () => void;
}

const AppFeedbackContext = createContext<AppFeedbackContextValue | null>(null);

export function useAppFeedback(): AppFeedbackContextValue {
  const value = useContext(AppFeedbackContext);
  if (!value) {
    throw new Error('useAppFeedback must be used inside AppFeedbackProvider');
  }
  return value;
}

export function AppFeedbackProvider({ children }: { children: React.ReactNode }) {
  const [alert, setAlert] = useState<AppAlertOptions | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const alertQueue = useRef<AppAlertOptions[]>([]);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastId = useRef(0);

  const showAlert = useCallback(
    (
      optionsOrTitle: AppAlertOptions | string,
      message?: string,
      buttons?: AppAlertButton[],
    ) => {
      const options: AppAlertOptions =
        typeof optionsOrTitle === 'string'
          ? { title: optionsOrTitle, message, buttons }
          : optionsOrTitle;
      setAlert((current) => {
        if (current) {
          alertQueue.current.push(options);
          return current;
        }
        return options;
      });
    },
    [],
  );

  const dismissAlert = useCallback((button?: AppAlertButton) => {
    setAlert(alertQueue.current.shift() ?? null);
    button?.onPress?.();
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimer.current) {
      clearTimeout(toastTimer.current);
      toastTimer.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback(
    (message: string, type: AppToastType = 'success') => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
      toastId.current += 1;
      setToast({ id: toastId.current, message, type });
      toastTimer.current = setTimeout(() => {
        toastTimer.current = null;
        setToast(null);
      }, 2800);
    },
    [],
  );

  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    [],
  );

  const value = useMemo<AppFeedbackContextValue>(
    () => ({ alert, toast, showAlert, showToast, dismissAlert, dismissToast }),
    [alert, toast, showAlert, showToast, dismissAlert, dismissToast],
  );

  return (
    <AppFeedbackContext.Provider value={value}>
      {children}
      <AppFeedbackHost />
    </AppFeedbackContext.Provider>
  );
}

/**
 * Renders the current alert/toast as an absolute overlay.
 * The provider renders one host at the root. Screens that open a native
 * Modal should also render <AppFeedbackHost /> inside that Modal, because
 * a root overlay cannot draw above a native Modal window; the in-modal
 * host shares the same context state.
 */
export function AppFeedbackHost() {
  const { alert, toast, dismissAlert, dismissToast } = useAppFeedback();
  const toastAnim = useRef(new Animated.Value(0)).current;
  const alertAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!toast) return;
    toastAnim.setValue(0);
    Animated.timing(toastAnim, {
      toValue: 1,
      duration: 220,
      useNativeDriver: true,
    }).start();
  }, [toast, toastAnim]);

  useEffect(() => {
    if (!alert) return;
    alertAnim.setValue(0);
    Animated.timing(alertAnim, {
      toValue: 1,
      duration: 180,
      useNativeDriver: true,
    }).start();
  }, [alert, alertAnim]);

  const buttons: AppAlertButton[] =
    alert?.buttons && alert.buttons.length > 0 ? alert.buttons : [{ text: 'အိုကေ' }];
  const cancelButton = buttons.find((button) => button.style === 'cancel');
  const backdropButton =
    cancelButton ?? (buttons.length === 1 ? buttons[0] : undefined);

  useEffect(() => {
    if (!alert) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (backdropButton) dismissAlert(backdropButton);
      return true;
    });
    return () => subscription.remove();
  }, [alert, backdropButton, dismissAlert]);

  return (
    <>
      {toast && (
        <Animated.View
          pointerEvents="box-none"
          style={[
            styles.toastWrap,
            {
              opacity: toastAnim,
              transform: [
                {
                  translateY: toastAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [16, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <TouchableOpacity
            style={[
              styles.toast,
              toast.type === 'error'
                ? styles.toastError
                : toast.type === 'info'
                  ? styles.toastInfo
                  : styles.toastSuccess,
            ]}
            onPress={dismissToast}
            accessibilityRole="button"
            accessibilityLabel={toast.message}
          >
            <Ionicons
              name={
                toast.type === 'error'
                  ? 'alert-circle-outline'
                  : toast.type === 'info'
                    ? 'information-circle-outline'
                    : 'checkmark-circle-outline'
              }
              size={22}
              color="#FFFFFF"
            />
            <Text style={styles.toastText}>{toast.message}</Text>
          </TouchableOpacity>
        </Animated.View>
      )}

      {alert && (
        <Animated.View style={[styles.alertBackdrop, { opacity: alertAnim }]}>
          <TouchableOpacity
            style={styles.alertBackdropTouch}
            activeOpacity={1}
            disabled={!backdropButton}
            onPress={() => backdropButton && dismissAlert(backdropButton)}
            accessibilityRole="button"
            accessibilityLabel="ပိတ်ရန်"
          />
          <View style={styles.alertCard}>
            <Text style={styles.alertTitle}>{alert.title}</Text>
            {!!alert.message && <Text style={styles.alertMessage}>{alert.message}</Text>}
            <View
              style={[
                styles.alertActions,
                buttons.length > 2 && styles.alertActionsColumn,
              ]}
            >
              {buttons.map((button, index) => (
                <TouchableOpacity
                  key={`${button.text}-${index}`}
                  style={[
                    styles.alertButton,
                    button.style === 'destructive'
                      ? styles.alertButtonDestructive
                      : button.style === 'cancel'
                        ? styles.alertButtonCancel
                        : styles.alertButtonDefault,
                  ]}
                  onPress={() => dismissAlert(button)}
                  accessibilityRole="button"
                  accessibilityLabel={button.text}
                >
                  <Text
                    style={[
                      styles.alertButtonText,
                      button.style === 'cancel' && styles.alertButtonTextCancel,
                    ]}
                  >
                    {button.text}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </Animated.View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  toastWrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 96,
    zIndex: 999,
    elevation: 999,
    alignItems: 'center',
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    maxWidth: 520,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
  },
  toastSuccess: { backgroundColor: '#2E7D32' },
  toastError: { backgroundColor: '#C62828' },
  toastInfo: { backgroundColor: '#1565C0' },
  toastText: { flexShrink: 1, color: '#FFFFFF', fontSize: 15, lineHeight: 21, fontWeight: '600' },
  alertBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1000,
    elevation: 1000,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  alertBackdropTouch: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  alertCard: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 8,
  },
  alertTitle: { fontSize: 18, lineHeight: 25, fontWeight: 'bold', color: '#1565C0' },
  alertMessage: { fontSize: 15, lineHeight: 22, color: '#37474F', marginTop: 10 },
  alertActions: { flexDirection: 'row', gap: 10, marginTop: 20 },
  alertActionsColumn: { flexDirection: 'column' },
  alertButton: {
    flex: 1,
    minHeight: 50,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  alertButtonDefault: { backgroundColor: '#1565C0' },
  alertButtonDestructive: { backgroundColor: '#C62828' },
  alertButtonCancel: {
    backgroundColor: '#ECEFF1',
    borderWidth: 1,
    borderColor: '#CFD8DC',
  },
  alertButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700', textAlign: 'center' },
  alertButtonTextCancel: { color: '#37474F' },
});
