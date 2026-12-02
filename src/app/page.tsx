import Link from "next/link";
import { prisma } from "@/lib/db";
import { CreateProjectForm } from "@/components/create-project-form";
import { TagBadges } from "@/components/tag-badges";
import { ProjectRowHeader } from "@/components/project-row-header";
import { CaptureActions } from "@/components/capture-actions";
import type { DotState } from "@/components/status-dot";
import { isSavedNotProcessed, isStuckProcessing } from "@/lib/assets/processing-limits";
import { getTeamMember } from "@/lib/auth/team-member";
import { canClaimProject, canDeleteProject, canViewProject, groupProjects, isAdmin } from "@/lib/auth/team";

const WORKING_STATUSES = ["TRANSCRIBING", "GENERATING"];

type DotAsset = { status: string; errorMessage: string | null; uploadedAt: Date; processingStartedAt: Date | null };

function projectDotState(assets: DotAsset[]): DotState {
  // Cut off by the server's time limit but still marked "Transcribing": saved, not working.
  const working = assets.filter((a) => WORKING_STATUSES.includes(a.status) && !isStuckProcessing(a));
  if (working.length > 0) return "working";
  if (assets.some(isStuckProcessing)) return "held";
  // A recording saved but skipped for length isn't a failure — it gets its own calmer dot.
  if (assets.some((a) => a.status === "ERROR" && !isSavedNotProcessed(a))) return "error";
  if (assets.some(isSavedNotProcessed)) return "held";
  if (assets.some((a) => a.status === "READY")) return "ready";
  return "idle";
}

/** The project with clips being processed right now, if any — recent only, so a long-stuck row doesn't show as "working" forever. */
async function getProcessingBanner(ownerId: string, member: string | null) {
  const since = new Date(Date.now() - 60 * 60 * 1000);
  const allWorking = await prisma.asset.findMany({
    where: {
      status: { in: WORKING_STATUSES as ("TRANSCRIBING" | "GENERATING")[] },
      uploadedAt: { gte: since },
      project: { ownerId },
    },
    select: {
      status: true,
      uploadedAt: true,
      processingStartedAt: true,
      project: { select: { id: true, name: true, createdBy: true } },
    },
  });
  // Items the server gave up on still carry a "working" status; they aren't working. Someone else's project isn't shown.
  const working = allWorking.filter((a) => !isStuckProcessing(a) && canViewProject(member, a.project.createdBy));
  if (working.length === 0) return null;
  const first = working[0].project;
  const count = working.filter((a) => a.project.id === first.id).length;
  return { id: first.id, name: first.name, count };
}

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ tag?: string; all?: string }>;
}) {
  const { tag, all } = await searchParams;
  const user = await prisma.user.findFirst({
    where: { driveConnection: { isNot: null } },
    orderBy: { createdAt: "asc" },
  });

  if (!user) {
    return (
      <main className="mx-auto w-full max-w-2xl px-5 pb-32 pt-10">
        <h1 className="font-display text-2xl font-extrabold tracking-tight">
          Mobile News Bureau<span className="text-mint">.</span>
        </h1>
        <p className="mt-4 text-muted">Connect Google Drive to get started.</p>
        <a href="/api/auth/google/connect" className="btn-primary mt-4">
          Connect Google Drive
        </a>
      </main>
    );
  }

  const member = await getTeamMember();
  // Nick's "See everyone's projects" view; everyone else only ever sees their own plus Unassigned.
  const showEveryone = all === "1" && isAdmin(member);
  const [projects, banner] = await Promise.all([
    prisma.project.findMany({
      where: { ownerId: user.id, ...(tag ? { tags: { has: tag } } : {}) },
      include: {
        _count: { select: { assets: true } },
        assets: { select: { status: true, errorMessage: true, uploadedAt: true, processingStartedAt: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    getProcessingBanner(user.id, member),
  ]);
  const groups = groupProjects(projects, member);
  const sections = [
    { key: "mine", title: "My projects", list: groups.mine, showStarter: false },
    { key: "others", title: "Everyone else's", list: showEveryone ? groups.others : [], showStarter: true },
    { key: "unassigned", title: "Unassigned", list: groups.unassigned, showStarter: false },
  ].filter((section) => section.list.length > 0);

  return (
    <main className="mx-auto w-full max-w-2xl px-5 pb-32 pt-8">
      <header className="flex items-center justify-between">
        <h1 className="font-display text-xl font-extrabold tracking-tight">
          Mobile News Bureau<span className="text-mint">.</span>
        </h1>
        <Link
          href="/who"
          title={member ? `You're ${member} — not you? Tap to switch` : "Choose who you are"}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-surface-2 text-base font-bold text-violet-soft hover:brightness-110"
        >
          <span aria-hidden="true">{(member ?? "?").charAt(0).toUpperCase()}</span>
          <span className="sr-only">{member ? `You're ${member}. Not you? Switch` : "Choose who you are"}</span>
        </Link>
      </header>

      <h2 className="mt-6 font-display text-3xl font-extrabold leading-tight tracking-tight">
        What are you covering?
      </h2>

      <CaptureActions endpoint="/api/quick-capture" goToProject layout="hero" />

      {banner && (
        <Link
          href={`/projects/${banner.id}`}
          className="mt-4 flex items-center gap-3 rounded-2xl bg-mint-deep px-4 py-3.5 text-sm leading-5 text-emerald-50"
        >
          <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-mint" />
          <span>
            <span className="font-bold">{banner.name}</span> · {banner.count} working
          </span>
        </Link>
      )}

      <div className="mt-6">
        <CreateProjectForm />
      </div>

      {tag && (
        <p className="mt-7 text-sm text-muted">
          Showing beat: <span className="font-semibold text-ink">{tag}</span> —{" "}
          <Link href="/" className="text-violet-soft hover:underline">
            clear filter
          </Link>
        </p>
      )}

      {sections.map((section) => (
        <section key={section.key} className="mt-7">
          <h2 className="font-display text-xl font-extrabold">{section.title}</h2>
          {section.key === "unassigned" && (
            <p className="mt-1 text-sm text-muted">
              Projects from before everyone had their own. Everyone can see these: move yours to your projects.
            </p>
          )}
          <ul className="mt-3 flex flex-col gap-3">
            {section.list.map((project) => (
              <li key={project.id} className="rounded-3xl bg-surface px-4 pb-1 pt-1">
                <ProjectRowHeader
                  projectId={project.id}
                  name={project.name}
                  assetCount={project._count.assets}
                  state={projectDotState(project.assets)}
                  canDelete={canDeleteProject(member, project.createdBy)}
                  startedBy={section.showStarter ? (project.createdBy ?? undefined) : undefined}
                  claimable={canClaimProject(member, project.createdBy)}
                />
                {project.tags.length > 0 && (
                  <div className="pb-3 pl-[22px]">
                    <TagBadges tags={project.tags} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}

      {isAdmin(member) && (
        <p className="mt-8 text-center text-sm">
          <Link href={showEveryone ? "/" : "/?all=1"} className="text-violet-soft hover:underline">
            {showEveryone ? "Back to my projects" : "See everyone's projects"}
          </Link>
        </p>
      )}

      {projects.length === 0 && tag && <p className="mt-7 text-sm text-muted">No projects tagged &ldquo;{tag}&rdquo;.</p>}
      {projects.length === 0 && !tag && (
        <p className="mt-7 text-sm text-muted">No projects yet — start a capture above, or create one.</p>
      )}
    </main>
  );
}
