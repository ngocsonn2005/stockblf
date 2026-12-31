import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme/colors';
import { formatCountdown } from '../utils/formatters';

interface CountdownTimerProps {
  nextResetUtc: string;
  accentColor: string;
  onResetDue?: () => void;
}

export function CountdownTimer({
  nextResetUtc,
  accentColor,
  onResetDue,
}: CountdownTimerProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const firedForTargetRef = useRef<string | null>(null);

  useEffect(() => {
    setNowMs(Date.now());
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, [nextResetUtc]);

  const { formatted, isDue } = formatCountdown(nextResetUtc, nowMs);

  useEffect(() => {
    if (isDue && onResetDue && firedForTargetRef.current !== nextResetUtc) {
      firedForTargetRef.current = nextResetUtc;
      onResetDue();
    }
  }, [isDue, nextResetUtc, onResetDue]);

  return (
    <View style={styles.container}>
      <Text style={styles.caption}>
        {isDue ? 'Đang đến kỳ đặt lại stock' : 'Đặt lại sau'}
      </Text>
      <Text style={[styles.digits, { color: accentColor }]}>{formatted}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 2,
  },
  caption: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  digits: {
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: 1,
    fontVariant: ['tabular-nums'],
  },
});
