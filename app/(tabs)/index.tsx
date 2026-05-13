import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  GestureResponderEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';

import { GymTheme } from '@/constants/gymTheme';
import { useToast } from '@/context/ToastContext';
import { useGymUser } from '@/hooks/useGymUser';
import { friendlyFirebaseMessage } from '@/lib/firebaseErrors';
import { repoWorkoutCount } from '@/lib/gymRepository';

const occupancyTimeline = [
  { time: '6AM', occupancy: 20 },
  { time: '9AM', occupancy: 55 },
  { time: '12PM', occupancy: 80 },
  { time: '3PM', occupancy: 50 },
  { time: '6PM', occupancy: 85 },
  { time: '9PM', occupancy: 35 },
];

function getStatus(percentage: number) {
  if (percentage <= 40) {
    return 'Quiet';
  }
  if (percentage <= 70) {
    return 'Moderate';
  }
  return 'Busy';
}

export default function StatsScreen() {
  const toast = useToast();
  const { ready, backend, isCloud } = useGymUser();
  const [workoutCount, setWorkoutCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [countError, setCountError] = useState(false);
  const [selectedTimeIndex, setSelectedTimeIndex] = useState<number | null>(null);
  const currentCapacity = 80;
  const chartWidth = Dimensions.get('window').width - 60;
  const chartHeight = 180;

  const peakSlot = useMemo(() => {
    return occupancyTimeline.reduce((prev, curr) =>
      curr.occupancy > prev.occupancy ? curr : prev
    );
  }, []);

  useEffect(() => {
    if (!ready || !backend) {
      return;
    }
    setLoading(true);
    setCountError(false);
    void (async () => {
      try {
        const count = await repoWorkoutCount(backend);
        setWorkoutCount(count);
      } catch (e) {
        setWorkoutCount(0);
        setCountError(true);
        toast.show(friendlyFirebaseMessage(e, 'Could not load your session count.'), 'error');
      } finally {
        setLoading(false);
      }
    })();
  }, [ready, backend, toast]);

  const points = useMemo(() => {
    const paddingX = 20;
    const paddingY = 20;
    const maxOccupancy = 100;
    const stepX = (chartWidth - paddingX * 2) / (occupancyTimeline.length - 1);

    return occupancyTimeline.map((slot, index) => ({
      x: paddingX + index * stepX,
      y: chartHeight - paddingY - (slot.occupancy / maxOccupancy) * (chartHeight - paddingY * 2),
      occupancy: slot.occupancy,
      time: slot.time,
    }));
  }, [chartWidth, chartHeight]);

  const handleChartTouch = (event: GestureResponderEvent) => {
    const touchX = event.nativeEvent.locationX;

    let closestIndex = 0;
    let minDistance = Infinity;

    points.forEach((point, index) => {
      const distance = Math.abs(point.x - touchX);
      if (distance < minDistance) {
        minDistance = distance;
        closestIndex = index;
      }
    });

    setSelectedTimeIndex(closestIndex);
  };

  const displayedOccupancy =
    selectedTimeIndex !== null
      ? occupancyTimeline[selectedTimeIndex]
      : occupancyTimeline.find((slot) => slot.occupancy === currentCapacity) || occupancyTimeline[4];

  const estPeople = Math.round(currentCapacity * 0.7);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <Text style={styles.eyebrow}>Facility</Text>
          <Text style={styles.title}>Today&apos;s pulse</Text>
          <Text style={styles.subtitle}>
            Live-style occupancy is simulated for class demos. Your saved sessions are real data from this device or
            cloud.
          </Text>
        </View>

        {ready && !isCloud ? (
          <View style={styles.hintBanner}>
            <Text style={styles.hintBannerText}>
              Session count reflects workouts saved on this device. Enable anonymous auth in Firebase to sync across
              devices.
            </Text>
          </View>
        ) : null}

        <Text style={styles.sectionLabel}>Current capacity</Text>

        <View style={styles.capacityCard}>
          <View style={styles.ring}>
            <Text style={styles.capacityValue}>{displayedOccupancy.occupancy}%</Text>
            <Text style={styles.capacityStatus}>{getStatus(displayedOccupancy.occupancy)}</Text>
            <Text style={styles.capacityTime}>{displayedOccupancy.time}</Text>
          </View>
        </View>

        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{estPeople}</Text>
            <Text style={styles.statLabel}>Est. people</Text>
            <Text style={styles.statHint}>Illustrative</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{peakSlot.time}</Text>
            <Text style={styles.statLabel}>Peak today</Text>
            <Text style={styles.statHint}>Typical week</Text>
          </View>
          <View style={styles.statCard}>
            {loading ? (
              <ActivityIndicator size="small" color={GymTheme.primary} />
            ) : (
              <Text style={[styles.statValue, countError && styles.statValueMuted]}>{workoutCount}</Text>
            )}
            <Text style={styles.statLabel}>Your sessions</Text>
            <Text style={styles.statHint}>{isCloud ? 'Cloud' : 'Device'}</Text>
          </View>
        </View>

        <View style={styles.chartCard}>
          <Text style={styles.chartTitle}>Occupancy curve</Text>
          <Text style={styles.chartSubtitle}>Tap the chart to scrub through the day (exploratory UI).</Text>

          <Pressable
            onPress={handleChartTouch}
            style={styles.chartContainer}
            accessibilityRole="adjustable"
            accessibilityLabel="Occupancy chart, tap to select a time">
            <Svg width={chartWidth} height={chartHeight}>
              {[0, 25, 50, 75, 100].map((value) => {
                const y = chartHeight - 20 - (value / 100) * (chartHeight - 40);
                return (
                  <Line
                    key={value}
                    x1="20"
                    y1={y}
                    x2={chartWidth - 20}
                    y2={y}
                    stroke="#e8eeea"
                    strokeWidth="1"
                  />
                );
              })}

              <Polyline
                points={points.map((p) => `${p.x},${p.y}`).join(' ')}
                fill="none"
                stroke={GymTheme.primaryBright}
                strokeWidth="3"
              />

              {points.map((point, index) => (
                <Circle
                  key={index}
                  cx={point.x}
                  cy={point.y}
                  r={selectedTimeIndex === index ? 8 : 5}
                  fill={selectedTimeIndex === index ? GymTheme.primary : GymTheme.primaryBright}
                  stroke="#ffffff"
                  strokeWidth="2"
                />
              ))}

              {points.map((point, index) => (
                <SvgText
                  key={`label-${index}`}
                  x={point.x}
                  y={chartHeight - 5}
                  fontSize="10"
                  fill={GymTheme.muted}
                  textAnchor="middle">
                  {point.time}
                </SvgText>
              ))}
            </Svg>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: GymTheme.canvas,
  },
  container: {
    padding: 18,
    paddingBottom: 36,
    gap: 14,
  },
  header: {
    gap: 6,
    marginBottom: 4,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.1,
    color: GymTheme.primary,
    textTransform: 'uppercase',
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    color: GymTheme.text,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 13,
    color: GymTheme.textSecondary,
    lineHeight: 19,
  },
  hintBanner: {
    backgroundColor: GymTheme.warningBg,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: GymTheme.warningBorder,
  },
  hintBannerText: {
    fontSize: 12,
    lineHeight: 17,
    color: GymTheme.warningText,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: GymTheme.muted,
    textAlign: 'center',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  capacityCard: {
    backgroundColor: GymTheme.surface,
    borderRadius: GymTheme.radiusLg,
    paddingVertical: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: GymTheme.border,
    ...GymTheme.shadow.card,
  },
  ring: {
    width: 180,
    height: 180,
    borderRadius: 90,
    borderWidth: 12,
    borderColor: GymTheme.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: GymTheme.surfaceMuted,
  },
  capacityValue: {
    fontSize: 36,
    fontWeight: '800',
    color: GymTheme.text,
    fontVariant: ['tabular-nums'],
  },
  capacityStatus: {
    marginTop: 4,
    fontSize: 14,
    color: GymTheme.muted,
    fontWeight: '600',
  },
  capacityTime: {
    marginTop: 2,
    fontSize: 12,
    color: GymTheme.primary,
    fontWeight: '700',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  statCard: {
    flex: 1,
    backgroundColor: GymTheme.surface,
    borderRadius: GymTheme.radiusMd,
    padding: 14,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 102,
    borderWidth: 1,
    borderColor: GymTheme.border,
    ...GymTheme.shadow.card,
  },
  statValue: {
    fontSize: 20,
    fontWeight: '800',
    color: GymTheme.text,
    fontVariant: ['tabular-nums'],
  },
  statValueMuted: {
    color: GymTheme.muted,
  },
  statLabel: {
    marginTop: 4,
    fontSize: 11,
    fontWeight: '700',
    color: GymTheme.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  statHint: {
    marginTop: 4,
    fontSize: 10,
    color: GymTheme.subtle,
    fontWeight: '600',
  },
  chartCard: {
    backgroundColor: GymTheme.surface,
    borderRadius: GymTheme.radiusLg,
    padding: 16,
    gap: 8,
    borderWidth: 1,
    borderColor: GymTheme.border,
    ...GymTheme.shadow.card,
  },
  chartTitle: {
    fontSize: 13,
    color: GymTheme.text,
    fontWeight: '700',
  },
  chartSubtitle: {
    fontSize: 12,
    color: GymTheme.muted,
    lineHeight: 17,
  },
  chartContainer: {
    alignItems: 'center',
    marginTop: 10,
  },
});
