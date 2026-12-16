"use client";

import { useState, useTransition } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";

import { ModalNotice } from "@/components/shared/modal-notice";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import {
  TEAM_DIALOG_CONTENT,
  TEAM_DIALOG_FOOTER,
  TEAM_MODAL_BUTTON,
  TEAM_MODAL_BUTTON_PRIMARY,
  TEAM_MODAL_CONTROL,
} from "@/features/team/components/modal-buttons";
import {
  DIALOG_FOOTER_BAND,
  DialogIconHeader,
  DialogSectionLabel,
} from "@/features/team/components/dialog-icon-header";
import {
  inviteMemberSchema,
  type InviteMemberValues,
} from "@/features/team/schemas/team";
import {
  assignableRoleOptions,
  hasSeatLeft,
  roleOptionDescription,
  roleWithArticle,
  type TeamRole,
  type TeamRoleOption,
  type TeamSeats,
} from "@/features/team/types/team";
import { inviteMemberAction } from "@/features/team/team-actions";
import { Info, TriangleAlert, UserPlus } from "lucide-react";

interface InviteMemberModalProps {
  children?: React.ReactNode;
  /**
   * Seat state at render time. The server re-checks on submit -- this only
   * saves the customer from typing out an invite that was never going to send.
   */
  seats: TeamSeats;
  /**
   * Hides the roles this person may not hand out. Only a Workspace Admin can
   * invite a Workspace Admin or Billing Admin; the server enforces the same rule.
   */
  callerRole: TeamRole | null;
  /** The platform's active staff roles (public.roles). */
  roleOptions: readonly TeamRoleOption[];
}

type InviteForm = {
  email: string;
  /** The tier of `roleId`, kept in step with it. */
  role: TeamRole;
  roleId?: string;
};

export function InviteMemberModal({
  children,
  seats,
  callerRole,
  roleOptions,
}: InviteMemberModalProps) {
  const invitableRoles = assignableRoleOptions(callerRole, roleOptions);
  const defaultRole =
    invitableRoles.find(
      (option) => option.isSystem && option.base === "Agent",
    ) ?? invitableRoles[0];

  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const seatsLeft = hasSeatLeft(seats);

  const {
    control,
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<InviteForm>({
    resolver: zodResolver(inviteMemberSchema),
    defaultValues: {
      email: "",
      role: defaultRole?.base ?? "Agent",
      roleId: defaultRole?.id,
    },
  });

  const onSubmit = (data: InviteForm) => {
    const values: InviteMemberValues = {
      email: data.email,
      role: data.role,
      roleId: data.roleId,
    };
    const roleName =
      roleOptions.find((option) => option.id === data.roleId)?.name ??
      data.role;
    const toastId = toast.loading(`Sending invite to ${values.email}…`);

    reset();
    setOpen(false);

    startTransition(async () => {
      try {
        const result = await inviteMemberAction(values);

        if (!result.ok) {
          toast.error(`Couldn't invite ${values.email}`, {
            id: toastId,
            description: result.message,
          });
          return;
        }

        toast.success(`${values.email} invited`, {
          id: toastId,
          description: `They'll join as ${roleWithArticle(roleName)} once they accept.`,
        });
      } catch (error) {
        console.error("[team] inviteMemberAction failed", error);
        toast.error(`Couldn't invite ${values.email}`, {
          id: toastId,
          description: "Check your connection and try again.",
        });
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {children ?? (
          <Button
            disabled={isPending}
            className="h-10 gap-2 rounded-lg bg-brand-accent px-4 text-sm font-semibold text-brand-accent-foreground shadow-none hover:bg-brand-accent/90"
          >
            <UserPlus className="size-4" aria-hidden />
            Invite member
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className={`sm:max-w-115 ${TEAM_DIALOG_CONTENT}`}>
        <DialogIconHeader
          icon={UserPlus}
          title="Invite a member"
          description={
            <>
              They&apos;ll receive an email invitation. The link expires in 1
              hour - use Resend invite if they miss it.
            </>
          }
        />

        {!seatsLeft && (
          <ModalNotice
            icon={TriangleAlert}
            tone="amber"
            title="All of your seats are in use"
          >
            <span className="text-xs leading-[1.55]">
              Your plan includes {seats.limit} seat
              {seats.limit === 1 ? "" : "s"}. Remove or disable someone on the
              team, or upgrade your plan, to invite anyone else.
            </span>
          </ModalNotice>
        )}

        <form
          id="invite-member-form"
          onSubmit={handleSubmit(onSubmit)}
          className="space-y-4"
        >
          <DialogSectionLabel>Member details</DialogSectionLabel>
          <div className="space-y-1.5">
            <Label htmlFor="email" className="text-sm font-semibold">
              Email address
            </Label>
            <Input
              id="email"
              type="email"
              autoComplete="off"
              placeholder="name@company.com"
              className={`rounded-lg ${TEAM_MODAL_CONTROL}`}
              aria-invalid={Boolean(errors.email)}
              {...register("email")}
            />
            {errors.email && (
              <p className="text-xs text-destructive">{errors.email.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="role" className="text-sm font-semibold">
              Role
            </Label>

            <Controller
              name="roleId"
              control={control}
              render={({ field }) => {
                const selected = invitableRoles.find(
                  (option) => option.id === field.value,
                );

                return (
                  <>
                    <Select
                      value={field.value}
                      onValueChange={(id) => {
                        field.onChange(id);
                        const option = invitableRoles.find(
                          (candidate) => candidate.id === id,
                        );
                        if (option) setValue("role", option.base);
                      }}
                    >
                      <SelectTrigger
                        id="role"
                        className="min-h-10 w-full rounded-lg"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent
                        side="bottom"
                        align="start"
                        position="popper"
                        className="p-1"
                      >
                        {invitableRoles.map((option) => (
                          <SelectItem
                            key={option.id}
                            value={option.id}
                            className="p-2 cursor-pointer"
                          >
                            {option.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    {selected && (
                      <p className="text-xs text-slate-500">
                        {roleOptionDescription(selected)}
                      </p>
                    )}
                  </>
                );
              }}
            />
          </div>
        </form>

        {seatsLeft && (
          <ModalNotice
            icon={Info}
            tone="neutral"
            title="This invitation will count toward your seat limit"
          >
            <span className="text-xs leading-[1.55]">
              The member can access the workspace after accepting the
              invitation.
            </span>
          </ModalNotice>
        )}

        <DialogFooter className={`${TEAM_DIALOG_FOOTER} ${DIALOG_FOOTER_BAND}`}>
          <DialogClose asChild>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isPending}
              className={TEAM_MODAL_BUTTON}
            >
              Cancel
            </Button>
          </DialogClose>
          <Button
            type="submit"
            form="invite-member-form"
            size="sm"
            disabled={isPending || !seatsLeft}
            className={`${TEAM_MODAL_BUTTON} ${TEAM_MODAL_BUTTON_PRIMARY}`}
          >
            {isPending ? "Sending…" : "Send invite"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
