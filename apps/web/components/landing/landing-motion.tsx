"use client";

import { gsap } from "gsap";
import { useEffect, useLayoutEffect } from "react";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

export default function LandingMotion() {
  useIsomorphicLayoutEffect(() => {
    const root = document.querySelector<HTMLElement>(
      "[data-landing-motion-root]",
    );
    if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const cleanups: (() => void)[] = [];
    const context = gsap.context(() => {
      const label = root.querySelector("[data-gsap='hero-label']");
      const title = root.querySelector("[data-gsap='hero-title']");
      const lead = root.querySelector("[data-gsap='hero-lead']");
      const actions = root.querySelectorAll(
        "[data-gsap='hero-actions'] > *",
      );

      if (label && title && lead) {
        const intro = gsap.timeline({ defaults: { ease: "power2.out" } });

        intro
          .fromTo(
            label,
            { autoAlpha: 0, y: 7 },
            { autoAlpha: 1, y: 0, duration: 0.32 },
          )
          .fromTo(
            title,
            { autoAlpha: 0, y: 15 },
            { autoAlpha: 1, y: 0, duration: 0.62, ease: "power3.out" },
            "-=0.12",
          )
          .fromTo(
            lead,
            { autoAlpha: 0, y: 8 },
            { autoAlpha: 1, y: 0, duration: 0.4 },
            "-=0.3",
          );

        if (actions.length) {
          intro.fromTo(
            actions,
            { autoAlpha: 0, y: 5 },
            {
              autoAlpha: 1,
              y: 0,
              duration: 0.28,
              stagger: 0.07,
            },
            "-=0.12",
          );
        }
      }

      root
        .querySelectorAll<HTMLElement>("[data-gsap-hover]")
        .forEach((control) => {
          const hover = gsap
            .timeline({ paused: true })
            .to(control, {
              y: -1,
              scale: 1.02,
              duration: 0.18,
              ease: "power2.out",
            });
          const enter = () => hover.play();
          const leave = () => hover.reverse();

          control.addEventListener("pointerenter", enter);
          control.addEventListener("pointerleave", leave);
          control.addEventListener("focusin", enter);
          control.addEventListener("focusout", leave);

          cleanups.push(() => {
            control.removeEventListener("pointerenter", enter);
            control.removeEventListener("pointerleave", leave);
            control.removeEventListener("focusin", enter);
            control.removeEventListener("focusout", leave);
          });
        });
    }, root);

    return () => {
      cleanups.forEach((cleanup) => cleanup());
      context.revert();
    };
  }, []);

  return null;
}
