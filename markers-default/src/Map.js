import React, { useRef, useEffect } from "react";
import mapboxgl from "mapbox-gl";
import "./Map.css";
import geoJson from "./chicago-parks.json";
import { createNodeId, fetchNodes, upsertNode, upsertNodes } from "./nodesApi";

mapboxgl.accessToken =
  "pk.eyJ1IjoibWFwYm94IiwiYSI6ImNpejY4M29iazA2Z2gycXA4N2pmbDZmangifQ.-g_vE53SD2WrJ6tFX7QHmA";

const Map = () => {
  const mapContainerRef = useRef(null);

  // Initialize map when component mounts
  useEffect(() => {
    const map = new mapboxgl.Map({
      container: mapContainerRef.current,
      style: "mapbox://styles/mapbox/streets-v11",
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
          content: feature.properties?.description ?? feature.properties?.title ?? "",
          created_at: new Date().toISOString(),
        };
      });

      return await upsertNodes(seed);
    }

    async function renderNodes() {
      const nodes = await loadOrSeedNodes();
      if (isCancelled) return;

      nodes.forEach((node) => {
        const marker = new mapboxgl.Marker({ draggable: true })
          .setLngLat([node.lng, node.lat])
          .addTo(map);

        marker.on("dragend", async () => {
          const { lng, lat } = marker.getLngLat();
          try {
            await upsertNode({
              ...node,
              lng,
              lat,
            });
          } catch (e) {
            // eslint-disable-next-line no-console
            console.error("Failed to persist Node move", e);
          }
        });

        markers.push(marker);
      });
    }

    map.on("load", () => {
      renderNodes().catch((e) => {
        // eslint-disable-next-line no-console
        console.error("Failed to load Nodes from Supabase", e);
      });
    });

    // Add navigation control (the +/- zoom buttons)
    map.addControl(new mapboxgl.NavigationControl(), "top-right");

    // Clean up on unmount
    return () => {
      isCancelled = true;
      markers.forEach((m) => m.remove());
      map.remove();
    };
  }, []);

  return <div className="map-container" ref={mapContainerRef} />;
};

export default Map;
