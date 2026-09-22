import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { memberships, orgs } from "@/db/schema";
import { currentUser } from "@/lib/tenant";

export default async function Home() {
  const user = await currentUser();
  if (!user) redirect("/login");
  const rows = await db.select({ slug: orgs.slug })
    .from(memberships)
    .innerJoin(orgs, eq(orgs.id, memberships.orgId))
    .where(eq(memberships.userId, user.id))
    .limit(1);
  redirect(rows.length ? `/o/${rows[0].slug}` : "/onboarding");
}
