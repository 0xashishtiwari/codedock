import Link from "next/link";

import { Footer } from "./chaiui/blocks/footer";
import { CtaPanel } from "./chaiui/blocks/cta-panel";
import { Button } from "./chaiui/ui/button";
import LandingMotion from "./landing-motion";
import Reveal from "./reveal";
import SiteHeader from "./site-header";
import styles from "./landing-page.module.css";

const environments = [
  {
    number: "01",
    name: "Node.js",
    description:
      "A ready-to-use environment for JavaScript and TypeScript projects.",
    kind: "node",
  },
  {
    number: "02",
    name: "Python",
    description:
      "A dedicated workspace for Python applications and experiments.",
    kind: "python",
  },
  {
    number: "03",
    name: "Custom",
    description:
      "An environment that can be configured around your project requirements.",
    kind: "custom",
  },
] as const;

const environmentPositions = {
  node: styles.environmentnode,
  python: styles.environmentpython,
  custom: styles.environmentcustom,
};

const workflow = [
  {
    number: "01",
    name: "Create",
    description: "Create a new sandbox.",
  },
  {
    number: "02",
    name: "Configure",
    description: "Choose the runtime and environment.",
  },
  {
    number: "03",
    name: "Execute",
    description: "Run commands and processes.",
  },
  {
    number: "04",
    name: "Preview",
    description: "Access your running application.",
  },
];

export default function LandingPage() {
  return (
    <div className={styles.page} id="top" data-landing-motion-root>
      <div className={styles.dustTexture} aria-hidden="true">
        <svg
          className={styles.dustTextureSvg}
          xmlns="http://www.w3.org/2000/svg"
          preserveAspectRatio="none"
        >
          <filter id="codedock-dust">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.82"
              numOctaves="3"
              seed="12"
              stitchTiles="stitch"
            />
            <feColorMatrix type="saturate" values="0" />
          </filter>
          <rect width="100%" height="100%" filter="url(#codedock-dust)" />
        </svg>
      </div>
      <SiteHeader />
      <LandingMotion />

      <main>
        <section className={styles.hero} aria-labelledby="hero-title">
          <div className={`${styles.container} ${styles.heroGrid}`}>
            <div className={styles.heroCopy}>
              <p className={styles.eyebrow} data-gsap="hero-label">
                CodeDock / Cloud development infrastructure
              </p>
              <h1
                className={styles.headline}
                id="hero-title"
                data-gsap="hero-title"
              >
                Your code.
                <br />
                <span className={styles.headlineAccent}>Its own universe.</span>
              </h1>
              <p className={styles.heroLead} data-gsap="hero-lead">
                Create isolated cloud environments, execute code, manage files
                and run applications without setting up everything on your local
                machine.
              </p>
              <div className={styles.heroActions} data-gsap="hero-actions">
                <Button asChild variant="solid" size="lg">
                  <Link href="/register" data-gsap-hover>
                    Launch a Sandbox
                  </Link>
                </Button>
                <Button asChild variant="outline" size="lg" iconRight={null}>
                  <a href="#platform" data-gsap-hover>
                    Explore the Platform
                  </a>
                </Button>
              </div>
            </div>
          </div>
        </section>

        <section
          className={`${styles.section} ${styles.platformSection}`}
          id="platform"
          aria-labelledby="platform-title"
        >
          <div className={styles.container}>
            <Reveal className={styles.sectionIntro}>
              <p className={styles.eyebrow}>Nothing shares a workspace</p>
              <h2 className={styles.sectionTitle} id="platform-title">
                Every project gets its own space.
              </h2>
              <p className={styles.sectionLead}>
                Create independent environments for different projects. Keep
                their files, processes and runtime configurations separated.
              </p>
            </Reveal>

            <Reveal className={styles.environmentGrid} delay={0.08}>
              {environments.map((environment) => (
                <article
                  className={`${styles.environmentPanel} ${environmentPositions[environment.kind]}`}
                  key={environment.number}
                >
                  <div className={styles.environmentHeading}>
                    <span className={styles.environmentNumber}>
                      {environment.number}
                    </span>
                    <span className={styles.environmentSlash}>/</span>
                  </div>
                  <h3 className={styles.environmentTitle}>
                    {environment.name}
                  </h3>
                  <p className={styles.environmentDescription}>
                    {environment.description}
                  </p>
                  <div
                    className={styles.environmentGlyph}
                    data-kind={environment.kind}
                    aria-hidden="true"
                  >
                    <span className={styles.glyphCube} />
                    <span className={styles.glyphOrbit} />
                    <span className={styles.glyphNode} />
                  </div>
                </article>
              ))}
            </Reveal>
          </div>
        </section>

        <section
          className={`${styles.section} ${styles.workflowSection}`}
          id="workflow"
          aria-labelledby="workflow-title"
        >
          <div className={styles.container}>
            <Reveal className={styles.workflowIntro}>
              <div>
                <p className={styles.eyebrow}>From zero to running</p>
                <h2 className={styles.sectionTitle} id="workflow-title">
                  Four steps. A running environment.
                </h2>
              </div>
              <p className={styles.sectionLead}>
                One clear path from a blank project to an application you can
                reach.
              </p>
            </Reveal>

            <Reveal delay={0.08}>
              <ol className={styles.workflowTrack}>
                {workflow.map((step) => (
                  <li className={styles.workflowStep} key={step.number}>
                    <span
                      className={styles.workflowMarker}
                      aria-hidden="true"
                    />
                    <span className={styles.workflowNumber}>
                      {step.number}
                    </span>
                    <h3 className={styles.workflowName}>{step.name}</h3>
                    <p className={styles.workflowDescription}>
                      {step.description}
                    </p>
                  </li>
                ))}
              </ol>
            </Reveal>
          </div>
        </section>

        <section
          className={`${styles.section} ${styles.workspaceSection}`}
          id="workspace"
          aria-labelledby="workspace-title"
        >
          <div className={styles.container}>
            <Reveal className={styles.workspaceIntro}>
              <div>
                <p className={styles.eyebrow}>A closer look</p>
                <h2 className={styles.sectionTitle} id="workspace-title">
                  Everything you need. Inside the environment.
                </h2>
              </div>
              <p className={styles.workspaceConcept}>
                Illustrative workspace, not a live session
              </p>
            </Reveal>

            <div
              className={styles.workspace}
              aria-label="Visual concept of a CodeDock development workspace"
            >
              <div className={styles.workspaceBar}>
                <div className={styles.windowDots} aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </div>
                <span className={styles.workspaceTitle}>
                  CodeDock <span>/</span> my-project
                </span>
              </div>

              <div className={styles.workspaceGrid}>
                <aside className={styles.explorer} aria-label="Project files">
                  <p className={styles.explorerHeading}>Explorer</p>
                  <ul className={styles.fileList}>
                    <li className={styles.fileFolder}>
                      <span className={styles.fileCaret} aria-hidden="true">
                        ▾
                      </span>
                      <span
                        className={styles.fileFolderGlyph}
                        aria-hidden="true"
                      >
                        /
                      </span>
                      <span>src/</span>
                    </li>
                    <li className={styles.file}>
                      <span className={styles.fileGlyph} aria-hidden="true">
                        {"{}"}
                      </span>
                      <span>package.json</span>
                    </li>
                    <li className={styles.file}>
                      <span className={styles.fileGlyph} aria-hidden="true">
                        #
                      </span>
                      <span>README.md</span>
                    </li>
                  </ul>
                  <div className={styles.explorerRule} />
                  <p className={styles.explorerCaption}>PROJECT FILES</p>
                </aside>

                <div className={styles.terminal}>
                  <div className={styles.terminalHeader}>
                    <span>TERMINAL</span>
                    <span className={styles.terminalSession}>bash / 01</span>
                  </div>
                  <div className={styles.terminalBody}>
                    <p className={styles.terminalCommand}>
                      <span className={styles.terminalPrompt}>$</span> npm
                      install
                    </p>
                    <p className={styles.terminalOutput}>
                      <span className={styles.terminalCheck}>✓</span>{" "}
                      Dependencies installed
                    </p>
                    <p
                      className={`${styles.terminalCommand} ${styles.terminalCommandGap}`}
                    >
                      <span className={styles.terminalPrompt}>$</span> npm run
                      dev
                    </p>
                    <p className={styles.terminalOutput}>
                      <span className={styles.terminalCheck}>✓</span>{" "}
                      Development server started
                    </p>
                  </div>
                  <div className={styles.terminalStatus}>
                    <span className={styles.statusIndicator} />
                    PROCESS OUTPUT
                  </div>
                </div>

                <aside className={styles.workspaceAside}>
                  <div className={styles.environmentMeta}>
                    <p className={styles.asideHeading}>Environment</p>
                    <dl>
                      <div className={styles.metaRow}>
                        <dt>Runtime</dt>
                        <dd>Node.js 24</dd>
                      </div>
                      <div className={styles.metaRow}>
                        <dt>Status</dt>
                        <dd>
                          <span className={styles.statusIndicator} />
                          Running
                        </dd>
                      </div>
                      <div className={styles.metaRow}>
                        <dt>Workspace</dt>
                        <dd>my-project</dd>
                      </div>
                    </dl>
                  </div>

                  <div className={styles.preview}>
                    <div className={styles.previewBar}>
                      <span className={styles.previewLock} aria-hidden="true">
                        ◈
                      </span>
                      <span>localhost:3000</span>
                    </div>
                    <div className={styles.previewCanvas} aria-hidden="true">
                      <span className={styles.previewLogo}>your app</span>
                      <span className={styles.previewHero} />
                      <span className={styles.previewLine} />
                      <span className={styles.previewLineShort} />
                      <span className={styles.previewAction} />
                    </div>
                  </div>
                </aside>
              </div>
            </div>
            <p className={styles.workspaceNote}>
              A visual product concept. Sandbox creation and execution are not
              connected on this page.
            </p>
          </div>
        </section>

        <div className={`${styles.container} ${styles.ctaWrap}`} id="contact">
          <CtaPanel
            heading={
              <>
                Stop configuring.
                <br />
                Start creating.
              </>
            }
            tagline="Give every project a dedicated place to run."
            action={{ label: "Create Your Sandbox", href: "/register" }}
            className={styles.ctaPanel}
          />
        </div>
      </main>

      <Footer
        logo={
          <a className={styles.footerWordmark} href="#top">
            CODEDOCK<span>.</span>
          </a>
        }
        tagline={
          <span className={styles.footerTagline}>
            Cloud development environments built for developers.
          </span>
        }
        owner="CodeDock"
        sections={[
          {
            title: "Explore",
            links: [
              { label: "GitHub", href: "https://github.com", external: true },
              { label: "Documentation", href: "#workflow" },
              { label: "Contact", href: "#contact" },
            ],
          },
        ]}
        className={styles.footer}
      />
    </div>
  );
}
