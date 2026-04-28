import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
  Pressable,
  Dimensions,
  GestureResponderEvent
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, getCountFromServer } from 'firebase/firestore';
import Svg, { Polyline, Circle, Line, Text as SvgText, G } from 'react-native-svg';

import { auth, db } from '@/firebaseConfig';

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
  const [workoutCount, setWorkoutCount] = useState(0);
  const [loading, setLoading] = useState(true);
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
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setWorkoutCount(0);
        setLoading(false);
        return;
      }

      try {
        const countSnap = await getCountFromServer(collection(db, 'users', user.uid, 'workouts'));
        setWorkoutCount(countSnap.data().count);
      } catch {
        setWorkoutCount(0);
      } finally {
        setLoading(false);
      }
    });

    return unsub;
  }, []);

  const handleChartTouch = (event: GestureResponderEvent) => {
    const touchX = event.nativeEvent.locationX;
    const paddingX = 20;
    const stepX = (chartWidth - paddingX * 2) / (occupancyTimeline.length - 1);

    // Find the closest point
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

  const displayedOccupancy = selectedTimeIndex !== null
    ? occupancyTimeline[selectedTimeIndex]
    : occupancyTimeline.find(slot => slot.occupancy === currentCapacity) || occupancyTimeline[4];

  // Calculate points for the line chart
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

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.sectionLabel}>Current Capacity</Text>

      <View style={styles.capacityCard}>
        <View style={styles.ring}>
          <Text style={styles.capacityValue}>{displayedOccupancy.occupancy}%</Text>
          <Text style={styles.capacityStatus}>{getStatus(displayedOccupancy.occupancy)}</Text>
          <Text style={styles.capacityTime}>{displayedOccupancy.time}</Text>
        </View>
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{currentCapacity * 0.7}</Text>
          <Text style={styles.statLabel}>People</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{peakSlot.time}</Text>
          <Text style={styles.statLabel}>Peak</Text>
        </View>
        <View style={styles.statCard}>
          {loading ? (
            <ActivityIndicator size="small" color="#4a8f6f" />
          ) : (
            <Text style={styles.statValue}>{workoutCount}</Text>
          )}
          <Text style={styles.statLabel}>Sessions</Text>
        </View>
      </View>

      <View style={styles.chartCard}>
        <Text style={styles.chartTitle}>Today&apos;s Occupancy</Text>
        <Text style={styles.chartSubtitle}>Tap on the chart to see occupancy at different times</Text>

        <Pressable onPress={handleChartTouch} style={styles.chartContainer}>
          <Svg width={chartWidth} height={chartHeight}>
            {/* Grid lines */}
            {[0, 25, 50, 75, 100].map((value) => {
              const y = chartHeight - 20 - (value / 100) * (chartHeight - 40);
              return (
                <Line
                  key={value}
                  x1="20"
                  y1={y}
                  x2={chartWidth - 20}
                  y2={y}
                  stroke="#f0f3f1"
                  strokeWidth="1"
                />
              );
            })}

            {/* Line chart */}
            <Polyline
              points={points.map(p => `${p.x},${p.y}`).join(' ')}
              fill="none"
              stroke="#4a8f6f"
              strokeWidth="3"
            />

            {/* Data points */}
            {points.map((point, index) => (
              <Circle
                key={index}
                cx={point.x}
                cy={point.y}
                r={selectedTimeIndex === index ? 8 : 5}
                fill={selectedTimeIndex === index ? '#2f7d59' : '#4a8f6f'}
                stroke="#ffffff"
                strokeWidth="2"
              />
            ))}

            {/* X-axis labels */}
            {points.map((point, index) => (
              <SvgText
                key={`label-${index}`}
                x={point.x}
                y={chartHeight - 5}
                fontSize="10"
                fill="#6d7471"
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
    backgroundColor: '#f6f8f7',
  },
  container: {
    padding: 16,
    paddingBottom: 32,
    gap: 16,
  },
  sectionLabel: {
    fontSize: 14,
    color: '#6d7471',
    textAlign: 'center',
  },
  capacityCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    paddingVertical: 24,
    alignItems: 'center',
  },
  ring: {
    width: 180,
    height: 180,
    borderRadius: 90,
    borderWidth: 12,
    borderColor: '#4a8f6f',
    alignItems: 'center',
    justifyContent: 'center',
  },
  capacityValue: {
    fontSize: 36,
    fontWeight: '700',
    color: '#121714',
  },
  capacityStatus: {
    marginTop: 4,
    fontSize: 14,
    color: '#6d7471',
  },
  capacityTime: {
    marginTop: 2,
    fontSize: 12,
    color: '#4a8f6f',
    fontWeight: '600',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 14,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 86,
  },
  statValue: {
    fontSize: 20,
    fontWeight: '700',
    color: '#121714',
  },
  statLabel: {
    marginTop: 4,
    fontSize: 12,
    color: '#6d7471',
  },
  chartCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  chartTitle: {
    fontSize: 14,
    color: '#6d7471',
    fontWeight: '600',
  },
  chartSubtitle: {
    fontSize: 11,
    color: '#8a9490',
    fontStyle: 'italic',
    marginTop: -5,
  },
  chartContainer: {
    alignItems: 'center',
    marginTop: 10,
  },
});