"use client";
import { useState, useCallback, useEffect, useRef } from "react";
import { MapContainer, TileLayer, Marker, Popup, useMapEvents, Circle, useMap, ZoomControl, LayersControl, LayerGroup } from "react-leaflet";
import L from "leaflet";
import { createLayerComponent } from "@react-leaflet/core";
import "@maplibre/maplibre-gl-leaflet";
import { loadCityStyle } from "../lib/cityStyle";

import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import TextField from '@mui/material/TextField';
import InputAdornment from '@mui/material/InputAdornment';
import Slider from '@mui/material/Slider';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Skeleton from '@mui/material/Skeleton';
import LinearProgress from '@mui/material/LinearProgress';
import Alert from '@mui/material/Alert';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import Checkbox from '@mui/material/Checkbox';
import ListItemText from '@mui/material/ListItemText';

const TYPE_OPTIONS = [
  { value: 'restaurant', label: 'Food', emoji: '🥘' },
  { value: 'bars', label: 'Bars', emoji: '🍺' },
  { value: 'supermarket', label: 'Groceries', emoji: '🛒' },
  { value: 'transit_station', label: 'Transit', emoji: '🚌' },
  { value: 'park', label: 'Parks', emoji: '🌳' },
  { value: 'lodging', label: 'Hotels', emoji: '🛏️' },
  { value: 'book_store', label: 'Books', emoji: '📚' },
  { value: 'church', label: 'Churches', emoji: '⛪' },
];

// map a selected type to additional types to include in the search
const TYPE_EXPANSIONS = {
  book_store: ['book_store', 'library'],
  bars: ['bar', 'night_club'],
};

// Google place type -> emoji shown on result cards
const RESULT_EMOJI = {
  restaurant: '🥘', bar: '🍺', night_club: '🍸', supermarket: '🛒',
  transit_station: '🚌', bus_station: '🚌', train_station: '🚆', subway_station: '🚇',
  park: '🌳', lodging: '🛏️', book_store: '📚', library: '📚', church: '⛪',
};

const PRICE_MARKS = [
  { value: 0, label: 'Free' },
  { value: 1, label: '$' },
  { value: 2, label: '$$' },
  { value: 3, label: '$$$' },
  { value: 4, label: '$$$$' },
];

const DEFAULT_VIEW_WIDTH_M = 4828; // ~3 miles
const ACCENT = '#2563eb';
const GRADIENT = 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)';
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services';
const ESRI_ATTR = 'Tiles &copy; Esri &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors, and the GIS user community';

const originIcon = L.divIcon({
  className: 'em-origin',
  html: '<div class="em-origin__pulse"></div><div class="em-origin__dot"></div>',
  iconSize: [20, 20],
  iconAnchor: [10, 10],
});

const pinIcon = (n, active) => L.divIcon({
  className: '',
  html: `<div class="em-pin${active ? ' em-pin--active' : ''}"><span>${n}</span></div>`,
  iconSize: [30, 30],
  iconAnchor: [4, 30],
  popupAnchor: [11, -30],
});

const placeId = (r) => r.place_id || r.id;
const placePos = (r) => r.geometry?.location;
const resultEmoji = (r) => {
  const hit = (r.types || []).find(t => RESULT_EMOJI[t]);
  return hit ? RESULT_EMOJI[hit] : '📍';
};
const priceLabel = (p) => (typeof p === 'number' ? (p === 0 ? 'Free' : '$'.repeat(p)) : null);

// MapLibre vector basemap usable inside react-leaflet's LayersControl
const VectorTileLayer = createLayerComponent(
  ({ style, attribution }, ctx) => ({ instance: L.maplibreGL({ style, attribution }), context: ctx }),
);

const OFM_ATTR = '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/" target="_blank">OpenMapTiles</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>';

function ClickHandler({ onClick }) {
  useMapEvents({
    click(e) { onClick(e.latlng); }
  });
  return null;
}

function MapController({ center, focus, bounds }) {
  const map = useMap();
  useEffect(() => {
    if (bounds) map.flyToBounds(bounds, { padding: [32, 32], maxZoom: 16, duration: 0.6 });
  }, [bounds]);
  useEffect(() => {
    if (!center) return;
    // show an area DEFAULT_VIEW_WIDTH_M wide (east-west) around the center
    const [lat, lng] = center;
    const dLng = (DEFAULT_VIEW_WIDTH_M / 2) / (111320 * Math.cos((lat * Math.PI) / 180));
    map.fitBounds([[lat, lng - dLng], [lat, lng + dLng]], { padding: [0, 0], animate: false });
  }, [center]);
  useEffect(() => {
    if (focus) map.flyTo([focus.lat, focus.lng], Math.max(map.getZoom(), 15), { duration: 0.6 });
  }, [focus]);
  return null;
}

function ResultCard({ r, index, active, onHover, onSelect }) {
  const price = priceLabel(r.price_level);
  return (
    <Box
      onMouseEnter={() => onHover(placeId(r))}
      onMouseLeave={() => onHover(null)}
      onClick={() => onSelect(r)}
      sx={{
        display: 'flex',
        gap: 1.5,
        p: 1.5,
        borderRadius: '14px',
        cursor: 'pointer',
        border: '1px solid',
        borderColor: active ? 'primary.main' : 'divider',
        bgcolor: active ? 'rgba(37, 99, 235, 0.05)' : '#fff',
        transition: 'all 0.15s ease',
        '&:hover': { borderColor: 'primary.main', transform: 'translateY(-1px)', boxShadow: '0 6px 16px rgba(15,23,42,0.06)' },
      }}
    >
      <Box sx={{
        flex: '0 0 44px', height: 44, borderRadius: '12px', bgcolor: '#f1f5f9',
        display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, position: 'relative',
      }}>
        {resultEmoji(r)}
        <Box sx={{
          position: 'absolute', top: -6, left: -6, minWidth: 20, height: 20, px: 0.5, borderRadius: 10,
          bgcolor: active ? 'primary.main' : '#0f172a', color: '#fff', fontSize: 11, fontWeight: 700,
          display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid #fff',
        }}>{index + 1}</Box>
      </Box>
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography variant="body2" fontWeight={600} noWrap>{r.name}</Typography>
        <Typography variant="caption" color="text.secondary" noWrap component="div">
          {r.vicinity || r.location?.address || '—'}
        </Typography>
        <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 0.75 }}>
          <Typography variant="caption" fontWeight={600} sx={{ display: 'flex', alignItems: 'center', gap: 0.4 }}>
            <Box component="span" sx={{ color: '#f59e0b' }}>★</Box>
            {r.rating ? r.rating.toFixed(1) : '—'}
            <Box component="span" sx={{ color: 'text.secondary', fontWeight: 400 }}>
              ({(r.user_ratings_total || 0).toLocaleString()})
            </Box>
          </Typography>
          {price && (
            <Typography variant="caption" sx={{ px: 0.75, py: 0.1, borderRadius: 1, bgcolor: '#ecfdf5', color: '#047857', fontWeight: 600 }}>
              {price}
            </Typography>
          )}
        </Stack>
      </Box>
    </Box>
  );
}

export default function MapClient() {
  const [marker, setMarker] = useState(null);
  const [center, setCenter] = useState([41.8781, -87.6298]);
  const [distance, setDistance] = useState(1000);
  const [distanceInput, setDistanceInput] = useState(String(1000));
  const [placeTypes, setPlaceTypes] = useState(["restaurant"]);
  const [priceRange, setPriceRange] = useState([0, 4]);
  const [limit, setLimit] = useState(30);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [searched, setSearched] = useState(false);
  const [isMock, setIsMock] = useState(false);
  const [hoveredId, setHoveredId] = useState(null);
  const [focus, setFocus] = useState(null);
  const [bounds, setBounds] = useState(null);
  const markerRefs = useRef({});
  const [cityStyle, setCityStyle] = useState(undefined); // undefined = loading, null = failed

  useEffect(() => {
    let alive = true;
    loadCityStyle()
      .then(s => { if (alive) setCityStyle(s); })
      .catch(err => { console.warn('City map style failed, falling back to raster tiles:', err); if (alive) setCityStyle(null); });
    return () => { alive = false; };
  }, []);
  const requestId = useRef(0);

  const setDistanceValue = (v) => {
    setDistanceInput(v);
    if (v === '') {
      setDistance(0);
    } else {
      const n = Number(v);
      if (!Number.isNaN(n)) setDistance(n);
    }
  };

  const runSearch = useCallback(async (latlng) => {
    setMarker(latlng);
    const [minprice, maxprice] = Array.isArray(priceRange) ? priceRange : [0, 4];
    // expand certain selections to include related place types (deduplicated)
    const expandedTypes = Array.from(new Set(placeTypes.flatMap(t => TYPE_EXPANSIONS[t] ?? [t])));
    const qs = new URLSearchParams({
      lat: latlng.lat,
      lng: latlng.lng,
      radius: String(distance),
      types: expandedTypes.join(','),
      minprice: String(minprice),
      maxprice: String(maxprice),
      limit: String(limit)
    }).toString();

    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    setSearched(true);
    try {
      const res = await fetch(`/api/google-places?${qs}`);
      const data = await res.json();
      if (id !== requestId.current) return; // a newer search superseded this one
      if (!res.ok) throw new Error(data.error || 'Search failed');
      setResults(data.results || []);
      setIsMock(!!data.mock);
      // fit the view to the search area and its results
      const pts = [[latlng.lat, latlng.lng], ...(data.results || []).map(placePos).filter(Boolean).map(p => [p.lat, p.lng])];
      if (pts.length > 1) setBounds(L.latLngBounds(pts));
    } catch (e) {
      if (id !== requestId.current) return;
      setResults([]);
      setError(e.message || 'Search failed');
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [distance, placeTypes, limit, priceRange]);

  const selectResult = useCallback((r) => {
    const pos = placePos(r);
    if (!pos) return;
    setFocus({ ...pos, t: Date.now() });
    setTimeout(() => markerRefs.current[placeId(r)]?.openPopup(), 650);
  }, []);

  // ask for browser geolocation once and center the map there
  useEffect(() => {
    if (!('geolocation' in navigator)) return;
    let mounted = true;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (!mounted) return;
        const c = [pos.coords.latitude, pos.coords.longitude];
        setCenter(c);
        setMarker({ lat: c[0], lng: c[1] });
      },
      (err) => {
        // keep default center if user denies or error occurs
        console.warn('Geolocation error:', err);
      },
      { enableHighAccuracy: true, maximumAge: 60_000 }
    );
    return () => { mounted = false; };
  }, []);

  const origin = marker || { lat: center[0], lng: center[1] };


  const card = {
    bgcolor: '#fff',
    borderRadius: '20px',
    border: '1px solid',
    borderColor: 'divider',
    boxShadow: '0 1px 2px rgba(15,23,42,0.04), 0 8px 24px rgba(15,23,42,0.05)',
  };

  return (
    <Box sx={{ display: 'flex', gap: 2, p: 2, flexDirection: { xs: 'column', sm: 'column', md: 'row' }, alignItems: 'stretch' }}>
      {/* Left: parameters panel */}
      <Paper elevation={0} sx={{ ...card, order: 1, width: { xs: '100%', md: 480 }, flexShrink: 0, minWidth: 0, p: 2.5, display: 'flex', flexDirection: 'column', gap: 2.5, alignSelf: 'flex-start', position: 'relative', overflow: 'hidden' }}>
        {loading && <LinearProgress sx={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3 }} />}

        <Stack direction="row" alignItems="center" spacing={1.25}>
          <Box sx={{
            width: 36, height: 36, borderRadius: '10px', fontSize: 20, background: GRADIENT,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 6px 16px rgba(37,99,235,0.35)',
          }}>🗺️</Box>
          <Box>
            <Typography variant="h6" fontWeight={700} sx={{ lineHeight: 1.1, letterSpacing: '-0.02em' }}>EasyMap</Typography>
            <Typography variant="caption" color="text.secondary">Click anywhere on the map to explore nearby</Typography>
          </Box>
        </Stack>

        <Stack direction="row" spacing={1.5} alignItems="center" sx={{ flexWrap: 'nowrap' }}>
          <FormControl size="small" sx={{ flex: '0 0 30%', minWidth: 0 }}>
            <InputLabel id="place-types-label">Places</InputLabel>
            <Select
              labelId="place-types-label"
              multiple
              value={placeTypes}
              onChange={e => setPlaceTypes(typeof e.target.value === 'string' ? e.target.value.split(',') : e.target.value)}
              label="Places"
              renderValue={(selected) => selected.map(s => TYPE_OPTIONS.find(o => o.value === s)?.emoji || s).join(' ')}
              MenuProps={{ slotProps: { paper: { sx: { borderRadius: '14px', mt: 0.5, boxShadow: '0 12px 32px rgba(15,23,42,0.14)' } } } }}
            >
              {TYPE_OPTIONS.map((o) => (
                <MenuItem key={o.value} value={o.value} sx={{ borderRadius: '8px', mx: 0.75, py: 0.25 }}>
                  <Checkbox size="small" checked={placeTypes.includes(o.value)} />
                  <ListItemText primary={`${o.emoji}  ${o.label}`} />
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <TextField
            label="Distance"
            type="number"
            value={distanceInput}
            onChange={e => setDistanceValue(e.target.value)}
            onBlur={() => { if (distanceInput.trim() === '') setDistance(0); }}
            size="small"
            slotProps={{
              htmlInput: { step: 500, min: 0 },
              input: { endAdornment: <InputAdornment position="end">m</InputAdornment> },
            }}
            sx={{ flex: '1 1 70%', minWidth: 0 }}
          />
        </Stack>

        <Stack direction="row" spacing={1.5} alignItems="center" sx={{ flexWrap: 'nowrap' }}>
          <TextField
            label="Max Results"
            type="number"
            value={limit}
            onChange={e => setLimit(Number(e.target.value))}
            slotProps={{ htmlInput: { step: 5, min: 0 } }}
            size="small"
            sx={{ flex: '0 0 30%', minWidth: 0 }}
          />

          <Box sx={{ flex: '1 1 70%', minWidth: 0, px: 2 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600}>Price Range</Typography>
            <Slider
              value={priceRange}
              onChange={(e, newValue) => setPriceRange(Array.isArray(newValue) ? newValue : [0, newValue])}
              min={0}
              max={4}
              step={1}
              marks={PRICE_MARKS}
              size="small"
              sx={{ mb: 0, '& .MuiSlider-markLabel': { fontSize: 11, color: 'text.secondary' } }}
            />
          </Box>
        </Stack>

        <Button
          variant="contained"
          fullWidth
          disabled={loading || placeTypes.length === 0}
          onClick={() => runSearch(origin)}
          sx={{ py: 1, background: GRADIENT }}
        >
          {loading ? 'Searching…' : 'Search here'}
        </Button>
      </Paper>

      {/* Right: map, then results */}
      <Box sx={{ order: 2, width: '100%', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Paper elevation={0} sx={{ ...card, overflow: 'hidden', height: 360 }}>
          <MapContainer center={center} zoom={13} zoomSnap={0.25} zoomControl={false} style={{ height: '100%', width: '100%' }}>
            <MapController center={center} focus={focus} bounds={bounds} />
            <ZoomControl position="bottomright" />
            {cityStyle !== undefined && <LayersControl position="topright">
              {cityStyle && (
                <LayersControl.BaseLayer checked name="City">
                  <VectorTileLayer style={cityStyle} attribution={OFM_ATTR} />
                </LayersControl.BaseLayer>
              )}
              <LayersControl.BaseLayer checked={!cityStyle} name="Streets">
                <TileLayer url={`${ESRI}/World_Street_Map/MapServer/tile/{z}/{y}/{x}`} attribution={ESRI_ATTR} maxZoom={19} />
              </LayersControl.BaseLayer>
              <LayersControl.BaseLayer name="Light gray">
                <LayerGroup>
                  <TileLayer url={`${ESRI}/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}`} attribution={ESRI_ATTR} maxZoom={16} />
                  <TileLayer url={`${ESRI}/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}`} maxZoom={16} />
                </LayerGroup>
              </LayersControl.BaseLayer>
              <LayersControl.BaseLayer name="Satellite">
                <TileLayer url={`${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`} attribution={ESRI_ATTR} maxZoom={19} />
              </LayersControl.BaseLayer>
              <LayersControl.BaseLayer name="OpenStreetMap">
                <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' maxZoom={19} />
              </LayersControl.BaseLayer>
            </LayersControl>}
            <ClickHandler onClick={runSearch} />

            <Circle
              center={[origin.lat, origin.lng]}
              radius={Number(distance) || 0}
              pathOptions={{ color: ACCENT, weight: 1.5, dashArray: '6 6', fillColor: ACCENT, fillOpacity: 0.08 }}
            />
            {marker && (
              <Marker position={[marker.lat, marker.lng]} icon={originIcon}>
                <Popup>{marker.lat.toFixed(5)}, {marker.lng.toFixed(5)}</Popup>
              </Marker>
            )}

            {results.map((r, i) => {
              const pos = placePos(r);
              if (!pos) return null;
              const id = placeId(r);
              return (
                <Marker
                  key={id}
                  position={[pos.lat, pos.lng]}
                  icon={pinIcon(i + 1, hoveredId === id)}
                  zIndexOffset={hoveredId === id ? 1000 : 0}
                  ref={(m) => { if (m) markerRefs.current[id] = m; else delete markerRefs.current[id]; }}
                  eventHandlers={{ mouseover: () => setHoveredId(id), mouseout: () => setHoveredId(null) }}
                >
                  <Popup>
                    <strong>{r.name}</strong><br />
                    <span style={{ color: '#64748b' }}>{r.vicinity}</span>
                  </Popup>
                </Marker>
              );
            })}
          </MapContainer>
        </Paper>

        <Box>
          <Stack direction="row" alignItems="baseline" justifyContent="space-between" sx={{ px: 0.5, mb: 1 }}>
            <Typography variant="subtitle1" fontWeight={700}>
              Results <Box component="span" sx={{ color: 'text.secondary', fontWeight: 500 }}>({loading ? '…' : results.length})</Box>
            </Typography>
            <Stack direction="row" spacing={1} alignItems="center">
              {isMock && !loading && (
                <Typography variant="caption" sx={{ px: 1, py: 0.25, borderRadius: '6px', bgcolor: '#fef3c7', color: '#92400e', fontWeight: 600 }}>
                  Demo data
                </Typography>
              )}
              {searched && !loading && results.length > 0 && (
                <Typography variant="caption" color="text.secondary">sorted by reviews</Typography>
              )}
            </Stack>
          </Stack>

          <Paper elevation={0} sx={{ ...card, maxHeight: 320, overflowY: 'auto', p: 1.5, display: 'flex', flexDirection: 'column', gap: 1 }}>
            {error && <Alert severity="error" sx={{ borderRadius: '14px' }}>{error}</Alert>}

            {loading && Array.from({ length: 3 }).map((_, i) => (
              <Stack key={i} direction="row" spacing={1.5} sx={{ p: 1.5, borderRadius: '14px', border: '1px solid', borderColor: 'divider' }}>
                <Skeleton variant="rounded" width={44} height={44} sx={{ borderRadius: '12px' }} />
                <Box sx={{ flex: 1 }}>
                  <Skeleton width="60%" />
                  <Skeleton width="85%" height={16} />
                </Box>
              </Stack>
            ))}

            {!loading && !error && results.length === 0 && (
              <Box sx={{ textAlign: 'center', py: 3, color: 'text.secondary' }}>
                <Typography sx={{ fontSize: 28, mb: 0.5 }}>{searched ? '🔍' : '📍'}</Typography>
                <Typography variant="body2" fontWeight={600} color="text.primary">{searched ? 'Nothing found' : 'Pick a spot'}</Typography>
                <Typography variant="caption">
                  {searched ? 'Try a bigger distance or different places.' : 'Click the map to find places nearby.'}
                </Typography>
              </Box>
            )}

            {!loading && results.map((r, i) => (
              <ResultCard
                key={placeId(r)}
                r={r}
                index={i}
                active={hoveredId === placeId(r)}
                onHover={setHoveredId}
                onSelect={selectResult}
              />
            ))}
          </Paper>
        </Box>
      </Box>
    </Box>
  );
}
