import "server-only";

import { cache } from "react";

import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * The signed-in user, checked with Supabase Auth once per page render however
 * many services ask. cache() only holds within a render, so a server action
 * still checks afresh each time. Code that signs in or out, or changes the
 * user, should call auth.getUser() itself.
 */
export const getSessionUser = cache(async function getSessionUser() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();

  return { user: data.user, error };
});
