// The same basemap as the Divvy app (~/Desktop/divvy/app.js): OpenFreeMap's free
// "Positron" vector style (no API key), with the residential wash hidden and
// buildings faded, exactly as Divvy does in installLayers().

const BASE_STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';

export async function loadCityStyle() {
  const res = await fetch(BASE_STYLE_URL);
  if (!res.ok) throw new Error(`Style request failed: ${res.status}`);
  const style = await res.json();
  style.layers = style.layers.map((layer) => {
    if (layer.id === 'landuse_residential') {
      return { ...layer, layout: { ...layer.layout, visibility: 'none' } };
    }
    if (layer.id === 'building') {
      return { ...layer, paint: { ...layer.paint, 'fill-opacity': 0.35 } };
    }
    return layer;
  });
  return style;
}
