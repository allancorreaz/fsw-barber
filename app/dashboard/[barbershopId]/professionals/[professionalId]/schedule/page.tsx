import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CalendarLink } from "@/app/_components/calendar-link";
import { Flash } from "@/app/_components/flash";
import { ProfessionalScheduleManager } from "@/app/_components/professional-schedule-manager";
import { requireBarbershopRole } from "@/app/_lib/auth";
import { db } from "@/app/_lib/prisma";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ barbershopId: string; professionalId: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
};

export default async function ProfessionalSchedulePage({
  params,
  searchParams,
}: Props) {
  const flash = await searchParams;
  const { barbershopId, professionalId } = await params;
  const { user, membership } = await requireBarbershopRole(barbershopId, [
    "OWNER",
    "MANAGER",
    "BARBER",
  ]);
  if (!user) redirect("/login");
  if (!membership) notFound();
  const professional = await db.professional.findFirst({
    where: { id: professionalId, barbershopId },
    select: { id: true, name: true, userId: true },
  });
  if (!professional) notFound();
  const isManager = user.memberships.some(
    (item) =>
      item.barbershopId === barbershopId &&
      (item.role === "OWNER" || item.role === "MANAGER"),
  );
  if (!isManager && professional.userId !== user.id) notFound();
  return (
    <main className="container-shell min-h-screen py-10">
      <Link
        href={
          isManager
            ? `/dashboard/${barbershopId}/professionals`
            : `/dashboard/${barbershopId}/agenda`
        }
        className="text-sm text-neutral-400 hover:text-white"
      >
        ← Voltar
      </Link>
      <p className="mt-8 text-xs font-bold tracking-[0.2em] text-[#d4d4d8] uppercase">
        Agenda profissional
      </p>
      <h1 className="mt-2 text-3xl font-black">{professional.name}</h1>
      <p className="mt-2 mb-8 text-sm text-neutral-400">
        Configure os períodos de trabalho e bloqueios. A disponibilidade pública
        respeitará esta agenda.
      </p>
      <Flash ok={flash.ok} error={flash.error} />
      <ProfessionalScheduleManager
        barbershopId={barbershopId}
        professionalId={professionalId}
      />
      <div className="mt-8">
        <CalendarLink
          kind="professional"
          id={professionalId}
          returnTo={`/dashboard/${barbershopId}/professionals/${professionalId}/schedule`}
          title={`Calendário de ${professional.name}`}
        />
      </div>
    </main>
  );
}
