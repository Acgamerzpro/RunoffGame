import * as Location from 'expo-location';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type MapView from 'react-native-maps';
import { FALLBACK_REGION, regionFor, zoneFramePoints, zoneIsValid } from '../lib/geo';
import { colors, radii, space } from '../theme';
import type { GeoPoint, MapRegion, Zone } from '../types';
import { GameMap } from './GameMap';
import { Body, Button, Eyebrow, Muted } from './ui';

type Mode = 'circle' | 'polygon';

const RADIUS_PRESETS = [75, 150, 250, 400, 600];

type Props = {
  zone: Zone | null;
  onChange: (zone: Zone | null) => void;
};

/**
 * Zone setup. Tap the map to drop the centre (circle) or a corner (polygon).
 */
export function ZoneEditor({ zone, onChange }: Props) {
  const [mode, setMode] = useState<Mode>(zone?.type ?? 'circle');
  const [locating, setLocating] = useState(false);
  const [hint, setHint] = useState<string | null>(null);

  const mapRef = useRef<MapView | null>(null);
  const initialRegionRef = useRef<MapRegion | null>(null);
  const initialRegion = initialRegionRef.current ?? FALLBACK_REGION;
  const zonePoints = useMemo(() => (zone ? zoneFramePoints(zone) : []), [zone]);

  useEffect(() => {
    if (initialRegionRef.current) return;
    if (zonePoints.length > 0) {
      initialRegionRef.current = regionFor(zonePoints);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const last = await Location.getLastKnownPositionAsync({ maxAge: 300_000 });
        if (!cancelled && last && !initialRegionRef.current) {
          const region: MapRegion = {
            latitude: last.coords.latitude,
            longitude: last.coords.longitude,
            latitudeDelta: 0.01,
            longitudeDelta: 0.01,
          };
          initialRegionRef.current = region;
          mapRef.current?.animateToRegion(region, 400);
        }
      } catch {
        // Keep the fallback region.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [zonePoints]);

  const radius = zone?.type === 'circle' ? zone.radiusM : 150;

  const handlePress = (point: GeoPoint) => {
    setHint(null);
    if (mode === 'circle') {
      onChange({ type: 'circle', center: point, radiusM: radius });
      return;
    }
    const existing = zone?.type === 'polygon' ? zone.points : [];
    const points = [...existing, point].slice(0, 32);
    onChange({ type: 'polygon', points });
  };

  const setRadius = (nextRadius: number) => {
    if (zone?.type === 'circle') {
      onChange({ ...zone, radiusM: nextRadius });
    } else {
      setHint('Tap the map to place the centre first.');
    }
  };

  const undoPoint = () => {
    if (zone?.type !== 'polygon') return;
    const points = zone.points.slice(0, -1);
    onChange(points.length >= 2 ? { type: 'polygon', points } : null);
  };

  const useMySpot = async () => {
    setLocating(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        setHint('Location permission is needed to centre on you.');
        return;
      }
      const current = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const point: GeoPoint = {
        lat: current.coords.latitude,
        lng: current.coords.longitude,
      };
      mapRef.current?.animateToRegion(
        {
          latitude: point.lat,
          longitude: point.lng,
          latitudeDelta: 0.01,
          longitudeDelta: 0.01,
        },
        400,
      );
      setMode('circle');
      onChange({ type: 'circle', center: point, radiusM: radius });
    } catch {
      setHint('Could not read your position. Tap the map instead.');
    } finally {
      setLocating(false);
    }
  };

  const vertexCount = zone?.type === 'polygon' ? zone.points.length : 0;
  const valid = zoneIsValid(zone);

  return (
    <View style={styles.wrap}>
      <View style={styles.mapBox}>
        <GameMap
          initialRegion={initialRegion}
          mapRef={mapRef}
          zone={zone}
          onPress={handlePress}
        />
      </View>

      <View style={styles.row}>
        <View style={styles.segment}>
          <SegmentButton
            label="Circle"
            active={mode === 'circle'}
            onPress={() => {
              setMode('circle');
              setHint(null);
            }}
          />
          <SegmentButton
            label="Area"
            active={mode === 'polygon'}
            onPress={() => {
              setMode('polygon');
              setHint('Tap three or more corners to close the area.');
              onChange(null);
            }}
          />
        </View>
                <Pressable
          onPress={useMySpot}
          disabled={locating}
          style={[styles.chip, styles.chipAccent]}
        >
          <Text style={styles.chipLabel}>{locating ? 'Locating…' : 'Use my spot'}</Text>
        </Pressable>
      </View>

      {mode === 'circle' ? (
        <View style={styles.row}>
          {RADIUS_PRESETS.map((preset) => (
            <Pressable
              key={preset}
              onPress={() => setRadius(preset)}
              style={[styles.radiusChip, radius === preset ? styles.radiusChipActive : null]}
            >
              <Text
                style={[
                  styles.radiusLabel,
                  radius === preset ? styles.radiusLabelActive : null,
                ]}
              >
                {preset >= 1000 ? `${preset / 1000}km` : `${preset}m`}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <View style={styles.row}>
          <Pressable onPress={undoPoint} style={styles.chip} disabled={vertexCount === 0}>
            <Text style={styles.chipLabel}>Undo corner</Text>
          </Pressable>
          <Pressable onPress={() => onChange(null)} style={styles.chip}>
            <Text style={styles.chipLabel}>Clear</Text>
          </Pressable>
          <View style={styles.countChip}>
            <Text style={styles.countLabel}>{vertexCount} corners</Text>
          </View>
        </View>
      )}

      <View style={styles.footer}>
        <Eyebrow>{valid ? 'Zone locked in' : 'No zone yet'}</Eyebrow>
        <Muted>
          {mode === 'circle'
            ? 'Tap the map to place the centre. Anyone outside the circle is out.'
            : 'Tap the map to add corners. Three or more closes the area.'}
        </Muted>
      </View>

      {hint ? <Body style={styles.hint}>{hint}</Body> : null}
    </View>
  );
}

function SegmentButton({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.segmentButton, active ? styles.segmentButtonActive : null]}
    >
      <Text style={[styles.segmentLabel, active ? styles.segmentLabelActive : null]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: space(3),
  },
  mapBox: {
    height: 260,
    borderRadius: radii.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(2),
  },
  segment: {
    flexDirection: 'row',
    flex: 1,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 3,
  },
  segmentButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: space(2),
    borderRadius: radii.sm - 2,
  },
  segmentButtonActive: {
    backgroundColor: colors.surfaceRaised,
  },
  segmentLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.muted,
  },
  segmentLabelActive: {
    color: colors.text,
  },
  chip: {
    paddingHorizontal: space(3),
    paddingVertical: space(2.5),
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  chipAccent: {
    borderColor: 'rgba(172, 7, 7, 0.65)',
    backgroundColor: colors.accentDim,
  },
  chipLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.text,
  },
  radiusChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: space(2),
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  radiusChipActive: {
    borderColor: colors.secondary,
    backgroundColor: colors.accentDim,
  },
  radiusLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.muted,
  },
  radiusLabelActive: {
    color: colors.text,
  },
  countChip: {
    paddingHorizontal: space(3),
    paddingVertical: space(2.5),
  },
  countLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.faint,
  },
  footer: {
    gap: space(1),
  },
  hint: {
    color: colors.amber,
    fontSize: 13,
  },
});
