import Link from "next/link";

import { Button } from "@/components/landing/chaiui/ui/button";

export default function ProjectNotFound() {
  return (
    <div className="card-chai mx-auto max-w-lg p-8 text-center">
      <h1 className="font-montserrat text-xl font-semibold">
        Project not found
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        It may have been deleted, or it belongs to another account.
      </p>
      <div className="mt-6 flex justify-center">
        <Button asChild variant="solid" size="md" iconRight={null}>
          <Link href="/dashboard/projects">Back to projects</Link>
        </Button>
      </div>
    </div>
  );
}
