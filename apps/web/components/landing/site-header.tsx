import Link from "next/link";

import { Navbar } from "./chaiui/blocks/navbar";
import { Button } from "./chaiui/ui/button";
import styles from "./landing-page.module.css";

export default function SiteHeader() {
  return (
    <Navbar
      className={styles.header}
      layout="inline"
      logo={
        <a className={styles.wordmark} href="#top" aria-label="CodeDock home">
          <span className={styles.wordmarkMark} aria-hidden="true">
            CD
          </span>
          <span>
            CodeDock<span className={styles.wordmarkDot}>.</span>
          </span>
        </a>
      }
      groups={[
        { label: "Platform", href: "#platform" },
        { label: "Workflow", href: "#workflow" },
        { label: "Inside a sandbox", href: "#workspace" },
      ]}
      actions={
        <div className="flex items-center gap-2">
          <Link
            href="/login"
            className="inline-flex h-10 items-center px-3 text-xs font-semibold text-muted-foreground transition-colors duration-200 hover:text-[#253b80] dark:hover:text-white"
          >
            Sign in
          </Link>
          <Button asChild variant="outline" size="md" iconRight={null}>
            <Link href="/register" data-gsap-hover>
              Get started
            </Link>
          </Button>
        </div>
      }
    />
  );
}
