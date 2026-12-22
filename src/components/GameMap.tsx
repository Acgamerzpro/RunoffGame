import React, { type ReactNode } from 'react';
import { Platform, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import MapView, {
  Circle,
  Marker,
  Polygon,
  PROVIDER_GOOGLE,
  type MapPressEvent,
  type MapStyleElement,
} from 'react-native-maps';
import { toLatLng } from '../lib/geo';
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
  mapRef?: React.RefObject<MapView | null>;
};

// A neutral black map: the red zone and markers are the only colour in it.
const DARK_MAP_STYLE: MapStyleElement[] = [
  { elementType: 'geometry', stylers: [{ color: '#0A0A0A' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#6F6F6F' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#000000' }] },
  { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'administrative', elementType: 'geometry', stylers: [{ color: '#171717' }] },
  { featureType: 'administrative.land_parcel', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi', elementType: 'geometry', stylers: [{ color: '#101010' }] },
  { featureType: 'poi', elementType: 'labels.text.fill', stylers: [{ color: '#575757' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#101410' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#1E1E1E' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#000000' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#2A2A2A' }] },
  { featureType: 'transit', elementType: 'geometry', stylers: [{ color: '#161616' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#050505' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#2E2E2E' }] },
];

export function GameMap({
  initialRegion,
  zone,
  markers = [],
  onPress,
  style,
  children,
  pitchEnabled = false,
  mapRef,
}: Props) {
  return (
    <MapView
      ref={mapRef}
      style={[styles.map, style]}
      // Google Maps on Android (Expo Go ships its own dev key). iOS falls back
      // to Apple Maps, which follows the app's dark appearance. See README to
      // use Google Maps on iOS with a dev build.
      provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
      customMapStyle={DARK_MAP_STYLE}
      initialRegion={initialRegion}
      showsUserLocation={false}
      showsMyLocationButton={false}
      showsCompass={false}
      toolbarEnabled={false}
      pitchEnabled={pitchEnabled}
      rotateEnabled={false}
      onPress={
        onPress
          ? (event: MapPressEvent) => {
              const { latitude, longitude } = event.nativeEvent.coordinate;
              onPress({ lat: latitude, lng: longitude });
            }
          : undefined
      }
    >
      {zone?.type === 'circle' ? (
        <Circle
          center={toLatLng(zone.center)}
          radius={zone.radiusM}
          strokeColor="rgba(172, 7, 7, 0.95)"
          strokeWidth={2}
          fillColor="rgba(172, 7, 7, 0.12)"
        />
      ) : null}

      {zone?.type === 'polygon' && zone.points.length >= 3 ? (
        <Polygon
          coordinates={zone.points.map(toLatLng)}
          strokeColor="rgba(172, 7, 7, 0.95)"
          strokeWidth={2}
          fillColor="rgba(172, 7, 7, 0.12)"
        />
      ) : null}

      {zone?.type === 'polygon' && zone.points.length < 3
        ? zone.points.map((point, index) => (
            <Marker
              key={`vertex-${index}`}
              coordinate={toLatLng(point)}
              anchor={{ x: 0.5, y: 0.5 }}
            >
              <View collapsable={false} style={styles.vertex}>
                <Text style={styles.vertexLabel}>{index + 1}</Text>
              </View>
            </Marker>
          ))
        : null}

      {markers.map((marker) => (
        <Marker
          key={marker.id}
          coordinate={toLatLng(marker.point)}
          anchor={{ x: 0.5, y: 0.5 }}
        >
          <View collapsable={false} style={styles.markerWrap}>
            <View
              style={[
                styles.dot,
                { backgroundColor: marker.color ?? colors.runner },
                marker.faded ? styles.dotFaded : null,
              ]}
            />
            {marker.label ? (
              <Text numberOfLines={1} style={styles.markerLabel}>
                {marker.label}
              </Text>
            ) : null}
          </View>
        </Marker>
      ))}

      {children}
    </MapView>
  );
}

const styles = StyleSheet.create({
  map: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  markerWrap: {
    alignItems: 'center',
    gap: 3,
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#000000',
  },
  dotFaded: {
    opacity: 0.55,
  },
  markerLabel: {
    maxWidth: 96,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
    color: colors.text,
    textShadowColor: '#000000',
    textShadowRadius: 3,
  },
  vertex: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.runner,
    borderWidth: 2,
    borderColor: '#000000',
  },
  vertexLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.black,
  },
});
