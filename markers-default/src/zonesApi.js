import { supabase } from "./supabaseClient";

export async function fetchZones() {
  const { data, error } = await supabase
    .from("zones")
    .select("id, type, shape");

  if (error) throw error;
  return data ?? [];
}

