import { supabase } from "./supabaseClient";

export function subscribeToNodesChanges(onChange) {
  const channel = supabase
    .channel("nodes-realtime")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "nodes" },
      (payload) => onChange(payload)
    )
    .subscribe();

  return channel;
}

export async function fetchNodes() {
  const { data, error } = await supabase
    .from("nodes")
    .select("id, lat, lng, alt, content, created_at")
    .order("created_at", { ascending: true });

  if (error) throw error;
  return data ?? [];
}

export async function upsertNodes(nodes) {
  if (!nodes.length) return [];
  const { data, error } = await supabase
    .from("nodes")
    .upsert(nodes, { onConflict: "id" })
    .select("id, lat, lng, alt, content, created_at");

  if (error) throw error;
  return data ?? [];
}

export async function upsertNode(node) {
  const { data, error } = await supabase
    .from("nodes")
    .upsert(node, { onConflict: "id" })
    .select("id, lat, lng, alt, content, created_at")
    .single();

  if (error) throw error;
  return data;
}

export function createNodeId() {
  // Prefer UUIDs when available (matches Supabase default `uuid` usage),
  // but we keep it string-based to support `text` primary keys too.
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
