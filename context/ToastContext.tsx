import type { ReactNode } from 'react';
import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';

import { GymTheme } from '@/constants/gymTheme';

type ToastKind = 'success' | 'error' | 'info';

type ToastPayload = { message: string; kind: ToastKind };

type ToastContextValue = {
  show: (message: string, kind?: ToastKind) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

const DURATION_MS = 3800;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [visible, setVisible] = useState(false);
  const [payload, setPayload] = useState<ToastPayload | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hide = useCallback(() => {
    Animated.timing(opacity, {
      toValue: 0,
      duration: 180,
      useNativeDriver: true,
    }).start(() => {
      setVisible(false);
      setPayload(null);
    });
  }, [opacity]);

  const show = useCallback(
    (message: string, kind: ToastKind = 'info') => {
      if (hideTimer.current) {
        clearTimeout(hideTimer.current);
      }
      setPayload({ message, kind });
      setVisible(true);
      opacity.setValue(0);
      Animated.timing(opacity, {
        toValue: 1,
        duration: 160,
        useNativeDriver: true,
      }).start();
      hideTimer.current = setTimeout(() => {
        hide();
      }, DURATION_MS);
    },
    [hide, opacity]
  );

  const value = useMemo(() => ({ show }), [show]);

  const bg =
    payload?.kind === 'error'
      ? GymTheme.danger
      : payload?.kind === 'success'
        ? GymTheme.primary
        : GymTheme.text;

  return (
    <ToastContext.Provider value={value}>
      {children}
      {visible && payload ? (
        <Animated.View style={[styles.wrap, { opacity }]} pointerEvents="box-none">
          <Pressable onPress={hide} style={[styles.bar, { backgroundColor: bg }]}>
            <Text style={styles.text}>{payload.message}</Text>
            <Text style={styles.dismiss}>Tap to dismiss</Text>
          </Pressable>
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 88,
    zIndex: 9999,
    alignItems: 'stretch',
  },
  bar: {
    borderRadius: GymTheme.radiusMd,
    paddingVertical: 14,
    paddingHorizontal: 16,
    ...GymTheme.shadow.card,
  },
  text: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
  },
  dismiss: {
    marginTop: 4,
    color: 'rgba(255,255,255,0.75)',
    fontSize: 11,
    fontWeight: '500',
  },
});
