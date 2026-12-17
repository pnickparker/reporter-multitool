import { getTeamMember, knownTeamNames } from "@/lib/auth/team-member";

/** Asked once per phone after the passphrase: whose projects are "mine" here. */
export default async function WhoPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { next, error } = await searchParams;
  const [names, current] = await Promise.all([knownTeamNames(), getTeamMember()]);
  const nextPath = next && next.startsWith("/") ? next : "/";

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-6 py-10">
      <h1 className="font-display text-3xl font-extrabold leading-tight tracking-tight">
        Who are you<span className="text-mint">?</span>
      </h1>
      <p className="mt-2 text-sm text-muted">
        Only you see the projects you start, and only you can delete them. Nick can open them to help if something goes wrong.
      </p>

      <div className="mt-6 flex flex-col gap-2">
        {names.map((name) => (
          <form key={name} method="POST" action="/api/who">
            <input type="hidden" name="next" value={nextPath} />
            <input type="hidden" name="name" value={name} />
            <button type="submit" className={`w-full ${current === name ? "btn-primary" : "btn-secondary"}`}>
              {name}
              {current === name && <span className="sr-only"> (current)</span>}
            </button>
          </form>
        ))}
      </div>

      <form method="POST" action="/api/who" className="mt-6 flex flex-col gap-3">
        <input type="hidden" name="next" value={nextPath} />
        <label htmlFor="who-name" className="text-sm font-semibold">
          Not on the list? Add your name
        </label>
        <input id="who-name" name="name" placeholder="First name" maxLength={40} autoComplete="given-name" className="field" />
        <button type="submit" className="btn-secondary">
          That&apos;s me
        </button>
        {error && <p className="text-sm text-danger">Type a name first.</p>}
      </form>
    </main>
  );
}
