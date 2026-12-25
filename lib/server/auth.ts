import { isAllowedEmail } from "@/lib/config";
import { supabaseAdmin } from "./supabaseAdmin";
import { ApiError, dbError } from "./http";

export interface AuthedUser {
  id: string;
  email: string;
  name: string;
}

/**
 * Verifies the Supabase access token sent as `Authorization: Bearer <token>`
 * and enforces the campus email domain on the server.
 */
export async function requireUser(req: Request): Promise<AuthedUser> {
  const header = req.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) throw new ApiError(401, "Please log in to continue.");

  const { data, error } = await supabaseAdmin().auth.getUser(token);
  if (error || !data.user) throw new ApiError(401, "Your session has expired. Please log in again.");

  const email = data.user.email || "";
  if (!isAllowedEmail(email)) throw new ApiError(403, "Only verified campus accounts can do this.");

  const name = (data.user.user_metadata?.name as string | undefined) || email.split("@")[0] || "Student";
  return { id: data.user.id, email, name: name.slice(0, 80) };
}

export async function isAdmin(userId: string) {
  const { data, error } = await supabaseAdmin().from("profiles").select("role").eq("id", userId).maybeSingle();
  if (error) throw dbError(error);
  return data?.role === "admin";
}

export async function requireAdmin(req: Request): Promise<AuthedUser> {
  const user = await requireUser(req);
  if (!(await isAdmin(user.id))) throw new ApiError(403, "Admins only.");
  return user;
}

/** Validates the [id] segment of a route. */
export function routeId(id: string) {
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) throw new ApiError(400, "Invalid id.");
  return id;
}
