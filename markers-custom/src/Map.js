import mapboxgl from 'mapbox-gl';
import React, { useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import geoJson from './chicago-parks.json';
import './Map.css';
import {
  createNodeId,
  fetchNodes,
  subscribeToNodesChanges,
  upsertNode,
  upsertNodes,
} from './nodesApi';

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

    const markersById = new Map();
    const rootsById = new Map();
    const nodesById = new Map();
    const lastCommitTimestampById = new Map();
    const markers = [];
    let isCancelled = false;
    let channel = null;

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

    function upsertNodeOnMap(node) {
      if (!node?.id) return;

      nodesById.set(node.id, node);

      const existingMarker = markersById.get(node.id);
      if (existingMarker) {
        existingMarker.setLngLat([node.lng, node.lat]);
        const root = rootsById.get(node.id);
        if (root) {
          root.render(
            <Node
              onClick={nodeClicked}
              feature={{ properties: { description: node.content } }}
            />
          );
        }
        return;
      }

      // Create a new DOM node and render the Node component into it.
      const el = document.createElement('div');
      const root = createRoot(el);
      root.render(
        <Node
          onClick={nodeClicked}
          feature={{ properties: { description: node.content } }}
        />
      );

      // Create a Mapbox Node at our DOM node (Mapbox class: `Marker`)
      const marker = new mapboxgl.Marker({
        element: el,
        draggable: true,
      })
        .setLngLat([node.lng, node.lat])
        .addTo(map);

      marker.on('dragend', async () => {
        const { lng, lat } = marker.getLngLat();
        const latest = nodesById.get(node.id) ?? node;
        try {
          await upsertNode({
            ...latest,
            lng,
            lat,
          });
        } catch (e) {
          // eslint-disable-next-line no-console
          console.error('Failed to persist Node move', e);
        }
      });

      markersById.set(node.id, marker);
      rootsById.set(node.id, root);
      markers.push(marker);
    }

    function removeNodeFromMap(nodeId) {
      const marker = markersById.get(nodeId);
      if (marker) {
        marker.remove();
        markersById.delete(nodeId);
      }
      const root = rootsById.get(nodeId);
      if (root) {
        root.unmount();
        rootsById.delete(nodeId);
      }
      nodesById.delete(nodeId);
      lastCommitTimestampById.delete(nodeId);
    }

    async function renderNodes() {
      const nodes = await loadOrSeedNodes();
      if (isCancelled) return;

      nodes.forEach(upsertNodeOnMap);
    }

    map.on('load', () => {
      renderNodes().catch((e) => {
        // eslint-disable-next-line no-console
        console.error('Failed to load Nodes from Supabase', e);
      });

      channel = subscribeToNodesChanges((payload) => {
        if (isCancelled) return;

        const eventType = payload.eventType;
        const commitTimestamp = payload.commit_timestamp ?? '';

        if (eventType === 'DELETE') {
          const oldId = payload.old?.id;
          if (oldId) removeNodeFromMap(oldId);
          return;
        }

        const node = payload.new;
        if (!node?.id) return;

        const lastTs = lastCommitTimestampById.get(node.id) ?? '';
        if (commitTimestamp && lastTs && commitTimestamp <= lastTs) return;
        if (commitTimestamp) lastCommitTimestampById.set(node.id, commitTimestamp);

        upsertNodeOnMap(node);
      });
    });

    // Add navigation control (the +/- zoom buttons)
    map.addControl(new mapboxgl.NavigationControl(), 'top-right');

    // Clean up on unmount
    return () => {
      isCancelled = true;
      if (channel) {
        // eslint-disable-next-line no-void
        void channel.unsubscribe();
      }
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
