import mapboxgl from 'mapbox-gl';
import React, { useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import geoJson from './chicago-parks.json';
import './Map.css';
import { createNodeId, fetchNodes, upsertNode, upsertNodes } from './nodesApi';

mapboxgl.accessToken =
  'pk.eyJ1IjoibWFwYm94IiwiYSI6ImNpejY4M29iazA2Z2gycXA4N2pmbDZmangifQ.-g_vE53SD2WrJ6tFX7QHmA';

const Node = ({ onClick, children, feature }) => {
  const _onClick = () => {
    onClick(feature.properties.description);
  };

  return (
    <button onClick={_onClick} className="node">
      {children}
    </button>
  );
};

const Map = () => {
  const mapContainerRef = useRef(null);

  // Initialize map when component mounts
  useEffect(() => {
    const map = new mapboxgl.Map({
      container: mapContainerRef.current,
      style: 'mapbox://styles/mapbox/streets-v11',
      center: [-87.65, 41.84],
      zoom: 10,
    });

    const markers = [];
    let isCancelled = false;

    async function loadOrSeedNodes() {
      const existing = await fetchNodes();
      if (existing.length) return existing;

      // Seed from bundled GeoJSON to keep initial UI unchanged.
      const seed = geoJson.features.map((feature) => {
        const [lng, lat] = feature.geometry.coordinates;
        return {
          id: createNodeId(),
          lat,
          lng,
          alt: null,
          content: feature.properties?.description ?? '',
          created_at: new Date().toISOString(),
        };
      });

      return await upsertNodes(seed);
    }

    async function renderNodes() {
      const nodes = await loadOrSeedNodes();
      if (isCancelled) return;

      nodes.forEach((node) => {
        // Create a React ref
        const ref = React.createRef();
        // Create a new DOM node and save it to the React ref
        ref.current = document.createElement('div');
        // Render a Node Component on our new DOM node
        createRoot(ref.current).render(
          <Node
            onClick={nodeClicked}
            feature={{ properties: { description: node.content } }}
          />
        );

        // Create a Mapbox Node at our new DOM node (Mapbox class: `Marker`)
        const marker = new mapboxgl.Marker({
          element: ref.current,
          draggable: true,
        })
          .setLngLat([node.lng, node.lat])
          .addTo(map);

        marker.on('dragend', async () => {
          const { lng, lat } = marker.getLngLat();
          try {
            await upsertNode({
              ...node,
              lng,
              lat,
            });
          } catch (e) {
            // eslint-disable-next-line no-console
            console.error('Failed to persist Node move', e);
          }
        });

        markers.push(marker);
      });
    }

    map.on('load', () => {
      renderNodes().catch((e) => {
        // eslint-disable-next-line no-console
        console.error('Failed to load Nodes from Supabase', e);
      });
    });

    // Add navigation control (the +/- zoom buttons)
    map.addControl(new mapboxgl.NavigationControl(), 'top-right');

    // Clean up on unmount
    return () => {
      isCancelled = true;
      markers.forEach((m) => m.remove());
      map.remove();
    };
  }, []);

  const nodeClicked = (title) => {
    window.alert(title);
  };

  return <div className="map-container" ref={mapContainerRef} />;
};

export default Map;
