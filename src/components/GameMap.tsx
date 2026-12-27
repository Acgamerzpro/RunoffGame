import React, { useEffect, useMemo, useRef, useState, type ComponentType, type Ref, type RefObject } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { WebView as RawWebView, type WebViewMessageEvent } from 'react-native-webview';
import { colors } from '../theme';
import type { GeoPoint, MapRegion, Zone } from '../types';
import { LEAFLET_CSS, LEAFLET_JS } from './leafletAssets';

// react-native-webview 14 types WebView as a class with a default generic of
// `undefined`, which turns its props into `never` under strict TypeScript. Pin
// the props we use here instead of casting at every call site.
type WebViewRef = { injectJavaScript: (script: string) => void };
type MapWebViewProps = {
  ref?: Ref<WebViewRef | null>;
  style?: StyleProp<ViewStyle>;
  source?: { html: string };
  originWhitelist?: string[];
  onMessage?: (event: WebViewMessageEvent) => void;
  javaScriptEnabled?: boolean;
  domStorageEnabled?: boolean;
  setSupportMultipleWindows?: boolean;
  scrollEnabled?: boolean;
  bounces?: boolean;
  overScrollMode?: 'always' | 'never' | 'ifContentScrolls';
  showsVerticalScrollIndicator?: boolean;
  showsHorizontalScrollIndicator?: boolean;
  androidLayerType?: 'none' | 'software' | 'hardware';
  allowFileAccess?: boolean;
  allowsBackForwardNavigationGestures?: boolean;
};
const WebView = RawWebView as unknown as ComponentType<MapWebViewProps>;

export type MapMarker = {
  id: string;
  point: GeoPoint;
  label?: string;
  color?: string;
  faded?: boolean;
};

/** Imperative controls exposed through the `mapRef` prop. */
export type MapHandle = {
  animateToRegion: (region: MapRegion, durationMs?: number) => void;
};

type Props = {
  initialRegion: MapRegion;
  zone?: Zone | null;
  markers?: MapMarker[];
  onPress?: (point: GeoPoint) => void;
  style?: StyleProp<ViewStyle>;
  mapRef?: RefObject<MapHandle | null>;
};

// Free Esri "Dark Gray Canvas" tiles. No API key, no account. The base layer
// draws the map and the reference layer draws the labels on top. Attribution
// is shown on the map, as the tile terms require.
const TILE_BASE_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}';
const TILE_LABEL_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}';
const TILE_ATTRIBUTION =
  'Tiles &copy; Esri &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors, and the GIS user community';

function zoomForRegion(region: MapRegion): number {
  const delta = Math.max(0.0005, region.longitudeDelta * 1.15);
  return Math.max(1, Math.min(19, Math.log2(360 / delta)));
}

function pageHtml(initialRegion: MapRegion): string {
  const center: [number, number] = [initialRegion.latitude, initialRegion.longitude];
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<style>${LEAFLET_CSS}</style>
<style>
  html, body, #map { height: 100%; margin: 0; padding: 0; background: ${colors.bg}; }
  .leaflet-container { background: #0A0A0A; font-family: -apple-system, "Segoe UI", Roboto, sans-serif; }
  .leaflet-control-attribution { background: rgba(0, 0, 0, 0.72) !important; color: #8A8A8A !important; font-size: 8px !important; line-height: 1.3 !important; padding: 0 4px !important; }
  .leaflet-control-attribution a { color: #A8A8A8 !important; }
  .mk { width: 110px; margin-left: -55px; margin-top: -8px; display: flex; flex-direction: column; align-items: center; gap: 3px; pointer-events: none; }
  .mk .dot { width: 16px; height: 16px; border-radius: 8px; border: 2px solid #000; box-sizing: border-box; }
  .mk .lbl { max-width: 100px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 10px; font-weight: 700; letter-spacing: 0.4px; color: ${colors.text}; text-shadow: 0 0 3px #000, 0 0 3px #000; }
  .mk.faded { opacity: 0.55; }
  .vtx { width: 22px; height: 22px; margin-left: -11px; margin-top: -11px; border-radius: 11px; background: ${colors.runner}; border: 2px solid #000; box-sizing: border-box; display: flex; align-items: center; justify-content: center; font-size: 10px; font-weight: 800; color: #000; pointer-events: none; }
</style>
</head>
<body>
<div id="map"></div>
<script>${LEAFLET_JS}</script>
<script>
(function () {
  function post(message) {
    try { window.ReactNativeWebView.postMessage(JSON.stringify(message)); } catch (e) {}
  }
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function zoomFor(delta) {
    var d = Math.max(0.0005, (Number(delta) || 0.02) * 1.15);
    return Math.max(1, Math.min(19, Math.log2(360 / d)));
  }
  var ZONE_STYLE = { color: 'rgba(172, 7, 7, 0.95)', weight: 2, fillColor: 'rgba(172, 7, 7, 1)', fillOpacity: 0.12 };

  var map = L.map('map', {
    zoomControl: false,
    attributionControl: true,
    zoomSnap: 0,
    minZoom: 1,
    maxZoom: 19,
    fadeAnimation: false,
    zoomAnimation: false,
    markerZoomAnimation: false
  });
  map.setView(${JSON.stringify(center)}, ${zoomForRegion(initialRegion)});
  map.attributionControl.setPrefix(false);
  L.tileLayer(${JSON.stringify(TILE_BASE_URL)}, {
    maxZoom: 19,
    attribution: ${JSON.stringify(TILE_ATTRIBUTION)}
  }).addTo(map);
  L.tileLayer(${JSON.stringify(TILE_LABEL_URL)}, {
    maxZoom: 19,
    zIndex: 2
  }).addTo(map);

  var layer = L.layerGroup().addTo(map);

  map.on('click', function (event) {
    post({ type: 'press', lat: event.latlng.lat, lng: event.latlng.lng });
  });

  window.__runoffSet = function (data) {
    layer.clearLayers();
    var zone = data.zone;
    if (zone && zone.type === 'circle' && zone.center) {
      L.circle([zone.center.lat, zone.center.lng], Object.assign({ radius: zone.radiusM }, ZONE_STYLE)).addTo(layer);
    } else if (zone && zone.type === 'polygon' && Array.isArray(zone.points)) {
      if (zone.points.length >= 3) {
        L.polygon(zone.points.map(function (p) { return [p.lat, p.lng]; }), ZONE_STYLE).addTo(layer);
      } else {
        zone.points.forEach(function (p, index) {
          L.marker([p.lat, p.lng], {
            interactive: false,
            icon: L.divIcon({ className: '', html: '<div class="vtx">' + (index + 1) + '</div>', iconSize: [0, 0], iconAnchor: [0, 0] })
          }).addTo(layer);
        });
      }
    }
    (data.markers || []).forEach(function (marker) {
      if (!marker || !marker.point) return;
      var color = marker.color || ${JSON.stringify(colors.runner)};
      var html = '<div class="mk' + (marker.faded ? ' faded' : '') + '">' +
        '<span class="dot" style="background:' + esc(color) + '"></span>' +
        (marker.label ? '<span class="lbl">' + esc(marker.label) + '</span>' : '') +
        '</div>';
      L.marker([marker.point.lat, marker.point.lng], {
        interactive: false,
        icon: L.divIcon({ className: '', html: html, iconSize: [0, 0], iconAnchor: [0, 0] })
      }).addTo(layer);
    });
  };

  window.__runoffMove = function (region, durationMs) {
    var target = [region.latitude, region.longitude];
    var zoom = zoomFor(region.longitudeDelta);
    if (durationMs > 0) {
      map.flyTo(target, zoom, { duration: durationMs / 1000 });
    } else {
      map.setView(target, zoom);
    }
  };

  window.addEventListener('resize', function () { map.invalidateSize(); });
  setTimeout(function () { map.invalidateSize(); }, 0);
  post({ type: 'ready' });
})();
</script>
</body>
</html>`;
}

/**
 * Map view built on Leaflet + Esri tiles inside a WebView, so the app
 * needs no Google Maps key, no billing and no map native module.
 */
export function GameMap({ initialRegion, zone, markers = [], onPress, style, mapRef }: Props) {
  const webRef = useRef<WebViewRef>(null);
  const [ready, setReady] = useState(false);
  const pendingMove = useRef<{ region: MapRegion; durationMs: number } | null>(null);

  // The page is built once with the first region, so re-renders with the same
  // region never reload the WebView.
  const [html] = useState(() => pageHtml(initialRegion));

  const inject = (script: string) => {
    webRef.current?.injectJavaScript(`${script};true;`);
  };

  const payload = useMemo(
    () => JSON.stringify({ zone: zone ?? null, markers: markers ?? [] }),
    [zone, markers],
  );

  const publish = (data: string) => {
    inject(`window.__runoffSet && window.__runoffSet(${data})`);
  };

  useEffect(() => {
    if (ready) publish(payload);
  }, [ready, payload]);

  useEffect(() => {
    if (!mapRef) return;
    mapRef.current = {
      animateToRegion: (region, durationMs = 400) => {
        if (ready) {
          inject(`window.__runoffMove && window.__runoffMove(${JSON.stringify(region)}, ${durationMs})`);
        } else {
          pendingMove.current = { region, durationMs };
        }
      },
    };
    return () => {
      mapRef.current = null;
    };
  }, [ready, mapRef]);

  const handleMessage = (event: WebViewMessageEvent) => {
    let message: { type?: string; lat?: number; lng?: number };
    try {
      message = JSON.parse(event.nativeEvent.data);
    } catch {
      return;
    }
    if (message.type === 'ready') {
      setReady(true);
      publish(payload);
      const move = pendingMove.current;
      pendingMove.current = null;
      if (move) {
        inject(`window.__runoffMove && window.__runoffMove(${JSON.stringify(move.region)}, ${move.durationMs})`);
      }
      return;
    }
    if (message.type === 'press' && onPress) {
      if (typeof message.lat === 'number' && typeof message.lng === 'number') {
        onPress({ lat: message.lat, lng: message.lng });
      }
    }
  };

  return (
    <WebView
      ref={webRef}
      style={[styles.map, style]}
      source={{ html }}
      originWhitelist={['*']}
      onMessage={handleMessage}
      javaScriptEnabled
      domStorageEnabled={false}
      setSupportMultipleWindows={false}
      scrollEnabled={false}
      bounces={false}
      overScrollMode="never"
      showsVerticalScrollIndicator={false}
      showsHorizontalScrollIndicator={false}
      androidLayerType="hardware"
      allowFileAccess={false}
      allowsBackForwardNavigationGestures={false}
    />
  );
}

const styles = StyleSheet.create({
  map: {
    flex: 1,
    backgroundColor: colors.bg,
  },
});
