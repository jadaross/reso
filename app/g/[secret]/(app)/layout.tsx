import { currentMember } from "@/lib/identity/guard";

import { BareShell, Shell } from "./shell";

/**
 * The frame around every signed-in screen: the top bar, then the page.
 *
 * It lives in a layout so that moving between the timeline and Admin swaps only
 * the content, and a page the phone cached from before a deploy cannot come
 * back wearing an older bar.
 *
 * /start stays outside this frame: a direct visit still shows the
 * notifications and install steps on their own.
 */
export default async function AppLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ secret: string }>;
}) {
  const { secret } = await params;
  const member = await currentMember();

  if (!member) return <BareShell>{children}</BareShell>;

  return (
    <Shell secret={secret} member={member}>
      {children}
    </Shell>
  );
}
