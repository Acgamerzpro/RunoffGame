import React, { useMemo, useState, type ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { colors } from '../theme';
import type { GeoPoint, MapRegion, Zone } from '../types';

export type MapMarker = {
  id: string;
  point: GeoPoint;
  label?: string;
  color?: string;
  faded?: boolean;
};

type Props = {
  initialRegion: MapRegion;
  zone?: Zone | null;
  markers?: MapMarker[];
  onPress?: (point: GeoPoint) => void;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  pitchEnabled?: boolean;
  mapRef?: unknown;
};

/**
 * Browser stand-in for the native map. `react-native-maps` has no web renderer,
 * so the web preview draws the zone and markers from the same data on a dark
 * grid, and keeps tap-to-place working for zone setup.
 */
export function GameMap({ initialRegion, zone, markers = [], onPress, style }: Props) {
  const [box, setBox] = useState({ width: 0, height: 0 });

  const bounds = useMemo(() => {
    const latDelta = Math.max(0.002, initialRegion.latitudeDelta);
    const lngDelta = Math.max(0.002, initialRegion.longitudeDelta);
    return {
      minLat: initialRegion.latitude - latDelta / 2,
      maxLat: initialRegion.latitude + latDelta / 2,
      minLng: initialRegion.longitude - lngDelta / 2,
      maxLng: initialRegion.longitude + lngDelta / 2,
    };
  }, [initialRegion]);

  const project = (point: GeoPoint) => ({
    x: ((point.lng - bounds.minLng) / (bounds.maxLng - bounds.minLng)) * box.width,
    y: ((bounds.maxLat - point.lat) / (bounds.maxLat - bounds.minLat)) * box.height,
  });

  const handleLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setBox({ width, height });
  };

  const handlePress = (event: GestureResponderEvent) => {
    if (!onPress || box.width === 0 || box.height === 0) return;
    const { locationX, locationY } = event.nativeEvent;
    const lng = bounds.minLng + (locationX / box.width) * (bounds.maxLng - bounds.minLng);
    const lat = bounds.maxLat - (locationY / box.height) * (bounds.maxLat - bounds.minLat);
    onPress({ lat, lng });
  };

  const metersPerPixel =
    box.height > 0 ? ((bounds.maxLat - bounds.minLat) * 111_320) / box.height : 0;
  const radiusPx =
    zone?.type === 'circle' && metersPerPixel > 0 ? zone.radiusM / metersPerPixel : 0;
  const circleCenter = zone?.type === 'circle' && box.width > 0 ? project(zone.center) : null;

  const polygonPoints =
    zone?.type === 'polygon' && box.width > 0 ? zone.points.map(project) : [];
  const edges = polygonPoints.map((point, index) => {
    const next = polygonPoints[(index + 1) % polygonPoints.length];
    const dx = next.x - point.x;
    const dy = next.y - point.y;
    const length = Math.hypot(dx, dy);
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    return {
      key: `edge-${index}`,
      left: (point.x + next.x) / 2 - length / 2,
      top: (point.y + next.y) / 2 - 1,
      length,
      angle,
    };
  });

  return (
    <Pressable
      onLayout={handleLayout}
      onPress={handlePress}
      style={[styles.map, style]}
      accessibilityLabel="Map preview"
    >
      {[20, 40, 60, 80].map((percent) => (
        <View
          key={`h-${percent}`}
          pointerEvents="none"
          style={[styles.gridLine, { top: `${percent}%`, left: 0, right: 0, height: 1 }]}
        />
      ))}
      {[20, 40, 60, 80].map((percent) => (
        <View
          key={`v-${percent}`}
          pointerEvents="none"
          style={[styles.gridLine, { left: `${percent}%`, top: 0, bottom: 0, width: 1 }]}
        />
      ))}

      {circleCenter && radiusPx > 0 ? (
        <View
          pointerEvents="none"
          style={[
            styles.zoneCircle,
            {
              left: circleCenter.x - radiusPx,
              top: circleCenter.y - radiusPx,
              width: radiusPx * 2,
              height: radiusPx * 2,
              borderRadius: radiusPx,
            },
          ]}
        />
      ) : null}

      {zone?.type === 'polygon' && polygonPoints.length >= 3
        ? edges.map((edge) => (
            <View
              key={edge.key}
              pointerEvents="none"
              style={[
                styles.zoneEdge,
                {
                  left: edge.left,
                  top: edge.top,
                  width: edge.length,
                  transform: [{ rotate: `${edge.angle}deg` }],
                },
              ]}
            />
          ))
        : null}

      {zone?.type === 'polygon' && box.width > 0
        ? zone.points.map((point, index) => {
            const projected = project(point);
            return (
              <View
                key={`vertex-${index}`}
                pointerEvents="none"
                style={[styles.vertex, { left: projected.x - 9, top: projected.y - 9 }]}
              >
                <Text style={styles.vertexLabel}>{index + 1}</Text>
              </View>
            );
          })
        : null}

      {box.width > 0
        ? markers.map((marker) => {
            const projected = project(marker.point);
            return (
              <View
                key={marker.id}
                pointerEvents="none"
                style={[
                  styles.markerWrap,
                  { left: projected.x - 40, top: projected.y - 7 },
                  marker.faded ? styles.markerFaded : null,
                ]}
              >
                <View
                  style={[
                    styles.markerDot,
                    { backgroundColor: marker.color ?? colors.runner },
                  ]}
                />
                {marker.label ? (
                  <Text numberOfLines={1} style={styles.markerLabel}>
                    {marker.label}
                  </Text>
                ) : null}
              </View>
            );
          })
        : null}

      <Text pointerEvents="none" style={styles.caption}>
        WEB MAP PREVIEW · GOOGLE MAPS RENDERS ON DEVICE
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  map: {
    flex: 1,
    backgroundColor: '#0A0A0A',
    overflow: 'hidden',
  },
  gridLine: {
    position: 'absolute',
    backgroundColor: '#171717',
  },
  zoneCircle: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: 'rgba(172, 7, 7, 0.95)',
    backgroundColor: 'rgba(172, 7, 7, 0.12)',
  },
  zoneEdge: {
    position: 'absolute',
    height: 2,
    backgroundColor: 'rgba(172, 7, 7, 0.95)',
  },
  vertex: {
    position: 'absolute',
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.runner,
    borderWidth: 2,
    borderColor: colors.black,
  },
  vertexLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: colors.black,
  },
  markerWrap: {
    position: 'absolute',
    width: 80,
    alignItems: 'center',
    gap: 3,
  },
  markerFaded: {
    opacity: 0.55,
  },
  markerDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: colors.black,
  },
  markerLabel: {
    maxWidth: 80,
    fontSize: 10,
    fontWeight: '700',
    color: colors.text,
  },
  caption: {
    position: 'absolute',
    left: 10,
    bottom: 8,
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 1,
    color: colors.faint,
  },
});
