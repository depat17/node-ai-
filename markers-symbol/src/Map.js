import React, { useRef, useEffect } from "react";
import mapboxgl from "mapbox-gl";
import "./Map.css";
import geoJson from "./chicago-parks.json";
import {
  createNodeId,
  fetchNodes,
  subscribeToNodesChanges,
  upsertNodes,
} from "./nodesApi";
import { fetchZones } from "./zonesApi";
import { evaluateZonesAtLngLat } from "./zoneLogic";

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

    const nodesById = new Map();
    const lastCommitTimestampById = new Map();
    let zones = [];
    let isCancelled = false;
    let channel = null;

    async function ensureZonesLoaded() {
      try {
        zones = await fetchZones();
      } catch (e) {
        // eslint-disable-next-line no-console
        console.warn("Failed to load zones; defaulting to allow-all", e);
        zones = [];
      }
    }

    function setSourceData() {
      const source = map.getSource("nodes");
      if (!source) return;

      source.setData({
        type: "FeatureCollection",
        features: Array.from(nodesById.values()).map((node) => ({
          type: "Feature",
          properties: {
            title: node.content ?? "",
          },
          geometry: {
            type: "Point",
            coordinates: [node.lng, node.lat],
          },
        })),
      });
    }

    map.on("load", function () {
      // Add an image to use as a custom Node
      map.loadImage(
        "https://docs.mapbox.com/mapbox-gl-js/assets/custom_marker.png",
        async function (error, image) {
          if (error) throw error;
          map.addImage("custom-node", image);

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
                // Symbol labels come from `title`, so store title in `content`.
                content: feature.properties?.title ?? "",
                created_at: new Date().toISOString(),
              };
            });

            const filtered = seed.filter((node) => {
              const { decision } = evaluateZonesAtLngLat(zones, node.lng, node.lat);
              return decision !== "block";
            });

            if (!filtered.length) return [];
            return await upsertNodes(filtered);
          }

          let nodes = [];
          try {
            await ensureZonesLoaded();
            nodes = await loadOrSeedNodes();
          } catch (e) {
            // eslint-disable-next-line no-console
            console.error("Failed to load Nodes from Supabase", e);
          }

          nodes.forEach((n) => {
            if (n?.id) nodesById.set(n.id, n);
          });

          // Add a GeoJSON source with multiple Nodes
          map.addSource("nodes", {
            type: "geojson",
            data: {
              type: "FeatureCollection",
              features: Array.from(nodesById.values()).map((node) => ({
                type: "Feature",
                properties: {
                  title: node.content ?? "",
                },
                geometry: {
                  type: "Point",
                  coordinates: [node.lng, node.lat],
                },
              })),
            },
          });
          // Add a symbol layer
          map.addLayer({
            id: "nodes",
            type: "symbol",
            source: "nodes",
            layout: {
              "icon-image": "custom-node",
              // get the title name from the source's "title" property
              "text-field": ["get", "title"],
              "text-font": ["Open Sans Semibold", "Arial Unicode MS Bold"],
              "text-offset": [0, 1.25],
              "text-anchor": "top",
            },
          });

          channel = subscribeToNodesChanges((payload) => {
            if (isCancelled) return;

            const eventType = payload.eventType;
            const commitTimestamp = payload.commit_timestamp ?? "";

            if (eventType === "DELETE") {
              const oldId = payload.old?.id;
              if (oldId) {
                nodesById.delete(oldId);
                lastCommitTimestampById.delete(oldId);
                setSourceData();
              }
              return;
            }

            const node = payload.new;
            if (!node?.id) return;

            const lastTs = lastCommitTimestampById.get(node.id) ?? "";
            if (commitTimestamp && lastTs && commitTimestamp <= lastTs) return;
            if (commitTimestamp) lastCommitTimestampById.set(node.id, commitTimestamp);

            nodesById.set(node.id, node);
            setSourceData();
          });
        }
      );
    });

    // Add navigation control (the +/- zoom buttons)
    map.addControl(new mapboxgl.NavigationControl(), "top-right");

    // Clean up on unmount
    return () => {
      isCancelled = true;
      if (channel) {
        // eslint-disable-next-line no-void
        void channel.unsubscribe();
      }
      map.remove();
    };
  }, []);

  return <div className="map-container" ref={mapContainerRef} />;
};

export default Map;
