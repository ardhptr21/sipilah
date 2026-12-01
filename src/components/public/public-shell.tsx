import { SiteFooter, SiteHeader } from "./site-chrome";

// Shell for public pages (PRD FK11): the landing page's header and footer, so
// residents see one site. Light, readable on low-end phones, no login.

export function PublicShell({
  active,
  children,
}: {
  active?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <SiteHeader active={active} />
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 md:py-12">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}

export function PublicTitle({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-4xl md:text-5xl">{title}</h1>
      <p className="max-w-2xl text-lg text-muted-foreground">{description}</p>
    </div>
  );
}
