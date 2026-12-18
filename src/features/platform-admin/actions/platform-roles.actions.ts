"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  CUSTOM_ROLE_BASES,
  ROLE_DESCRIPTION_MAX,
  ROLE_NAME_MAX,
} from "@/features/roles/roles";

import { demoRefusal } from "@/lib/demo-mode";

import { requirePlatformAdmin } from "../services/platform-access";
import { recordPlatformAudit } from "../services/platform-audit.service";
import {
  createPlatformRole,
  deletePlatformRole,
  setPlatformRoleStatus,
  updatePlatformRole,
} from "../services/platform-roles.service";
import { userErrorMessage } from "@/lib/user-error";

type ActionResult =
  | { success: true }
  | {
      success: false;
      message: string;
      fieldErrors?: Record<string, string[] | undefined>;
    };

const name = z
  .string()
  .trim()
  .min(2, "Give the role a name of at least 2 characters.")
  .max(ROLE_NAME_MAX, `Keep the name under ${ROLE_NAME_MAX} characters.`)
  .regex(/[a-z]/i, "The name needs at least one letter.");

const description = z
  .string()
  .trim()
  .max(
    ROLE_DESCRIPTION_MAX,
    `Keep the description under ${ROLE_DESCRIPTION_MAX} characters.`,
  );

const baseRole = z.enum(CUSTOM_ROLE_BASES, "Pick an access level.");

const createSchema = z.object({ name, description, baseRole });

const updateSchema = z.object({
  id: z.uuid(),
  name,
  description,
  // Left out for built-in roles, whose tier is fixed.
  baseRole: baseRole.optional(),
});

const idSchema = z.object({ id: z.uuid() });

const statusSchema = z.object({
  id: z.uuid(),
  status: z.enum(["active", "archived"]),
});

type RoleAudit = {
  action: "create" | "update" | "delete";
  entityId: string | null;
  summary: string;
  meta: Record<string, string>;
};

async function run<T>(
  label: string,
  schema: z.ZodType<T>,
  input: unknown,
  write: (data: T, actorId: string) => Promise<void>,
  audit: (data: T) => RoleAudit,
): Promise<ActionResult> {
  const admin = await requirePlatformAdmin();
  const demo = demoRefusal();
  if (demo) return demo;
  const parsed = schema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      message: "Check the highlighted fields and try again.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<
        string,
        string[] | undefined
      >,
    };
  }

  try {
    await write(parsed.data, admin.id);
  } catch (error) {
    console.error(`[platform] role ${label} failed:`, error);

    return {
      success: false,
      message: userErrorMessage(error, `Couldn't ${label} the role.`),
    };
  }

  // A role belongs to no workspace: a platform-wide audit row.
  await recordPlatformAudit(admin, {
    tenantId: null,
    entity: "role",
    ...audit(parsed.data),
  });
  revalidatePath("/platform/roles");
  // The Team pages list the active roles.
  revalidatePath("/", "layout");

  return { success: true };
}

export async function createPlatformRoleAction(
  input: unknown,
): Promise<ActionResult> {
  return run(
    "create",
    createSchema,
    input,
    (data, actorId) => createPlatformRole(data, actorId),
    (data) => ({
      action: "create",
      entityId: null,
      summary: `Created the ${data.name} role`,
      meta: { name: data.name, base_role: data.baseRole },
    }),
  );
}

export async function updatePlatformRoleAction(
  input: unknown,
): Promise<ActionResult> {
  return run(
    "update",
    updateSchema,
    input,
    (data, actorId) => updatePlatformRole(data, actorId),
    (data) => ({
      action: "update",
      entityId: data.id,
      summary: `Updated the ${data.name} role`,
      meta: {
        name: data.name,
        ...(data.baseRole ? { base_role: data.baseRole } : {}),
      },
    }),
  );
}

export async function setPlatformRoleStatusAction(
  input: unknown,
): Promise<ActionResult> {
  return run(
    "status change",
    statusSchema,
    input,
    (data, actorId) => setPlatformRoleStatus(data.id, data.status, actorId),
    (data) => ({
      action: "update",
      entityId: data.id,
      summary:
        data.status === "archived" ? "Archived a role" : "Restored a role",
      meta: { status: data.status },
    }),
  );
}

export async function deletePlatformRoleAction(
  input: unknown,
): Promise<ActionResult> {
  return run(
    "delete",
    idSchema,
    input,
    (data) => deletePlatformRole(data.id),
    (data) => ({
      action: "delete",
      entityId: data.id,
      summary: "Deleted a role",
      meta: {},
    }),
  );
}
